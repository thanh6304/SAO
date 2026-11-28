
import {
  app,
  shell,
  BrowserWindow,
  ipcMain,
  dialog,
  protocol
} from 'electron'

import { basename, extname, join, resolve } from 'path'
import { promises as fs } from 'fs'
import { randomUUID } from 'crypto'

import {
  electronApp,
  optimizer,
  is
} from '@electron-toolkit/utils'

import icon from '../../resources/icon.png?asset'

// Services
import { getSongMetadata, type SongMetadata } from './services/metadataService'
import type { ImportResult } from '../shared/types'

import { lookupArtwork } from './services/artworkLookupService'

import {
  loadPlaybackState,
  parsePlaybackSnapshot,
  resumePlaybackStateWrites,
  savePlaybackState,
  savePlaybackStateSync
} from './services/playbackStateService'

import { parsePlayerStatus, updateTaskbar } from './services/taskbarService'

import type { PlayerCommand } from '../shared/types'

import {
  addSongs,
  getLibrarySongs,
  getStoredFilePaths,
  hasSong,
  initLibrary,
  markArtworkNotFound,
  removeSongs,
  setSongArtwork,
  toLibrarySongs
} from './services/libraryService'

const supportedAudioExtensions = new Set([
  '.mp3', '.wav', '.flac', '.aac', '.m4a', '.ogg'
])
const authorizedAudioFiles = new Set<string>()
const audioSources = new Map<string, string>()
const audioContentTypes: Record<string, string> = {
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.flac': 'audio/flac',
  '.aac': 'audio/aac',
  '.m4a': 'audio/mp4',
  '.ogg': 'audio/ogg'
}

protocol.registerSchemesAsPrivileged([
  {
    scheme: 'sao-audio',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true
    }
  }
])

async function getAuthorizedAudioPath(filePath: string): Promise<string> {
  if (typeof filePath !== 'string' || !filePath.trim()) {
    throw new Error('Invalid music file path')
  }

  const resolvedPath = resolve(filePath)

  if (!supportedAudioExtensions.has(extname(resolvedPath).toLowerCase())) {
    throw new Error('Unsupported audio file format')
  }

  const realPath = await fs.realpath(resolvedPath)
  const stats = await fs.stat(realPath)

  if (!stats.isFile() || !authorizedAudioFiles.has(realPath)) {
    throw new Error('Audio file is not authorized for playback')
  }

  return realPath
}

// Cấp quyền phát cho một file — chỉ gọi với đường dẫn người dùng đã chọn qua dialog
// hoặc đường dẫn main tự lưu trong library.json. KHÔNG gọi với dữ liệu từ renderer.
async function authorizeAudioFile(filePath: string): Promise<string | null> {
  try {
    const realPath = await fs.realpath(filePath)
    const stats = await fs.stat(realPath)

    if (!stats.isFile() || !supportedAudioExtensions.has(extname(realPath).toLowerCase())) {
      return null
    }

    authorizedAudioFiles.add(realPath)
    return realPath
  } catch {
    // File không còn tồn tại / ổ đĩa bị rút
    return null
  }
}

// Kiểm tra lại toàn bộ file trong thư viện, cấp quyền cho file còn tồn tại
async function authorizeLibraryFiles(): Promise<Set<string>> {
  const available = new Set<string>()

  await Promise.all(
    getStoredFilePaths().map(async (filePath) => {
      const realPath = await authorizeAudioFile(filePath)

      if (realPath === filePath) {
        available.add(filePath)
      }
    })
  )

  return available
}

// Renderer chỉ được thao tác trên bài đã có trong thư viện
function assertLibraryPath(filePath: unknown): string {
  if (typeof filePath !== 'string' || !hasSong(filePath)) {
    throw new Error('Song is not in the library')
  }

  return filePath
}


// ========================================
// CREATE MAIN WINDOW
// ========================================

// Cửa sổ chính — dùng để gửi lệnh từ nút taskbar về renderer
let mainWindow: BrowserWindow | null = null

function sendPlayerCommand(command: PlayerCommand): void {
  mainWindow?.webContents.send('player:command', command)
}

function createWindow(): void {

  resumePlaybackStateWrites()

  mainWindow = new BrowserWindow({
    width: 1180,
    height: 760,
    minWidth: 760,
    minHeight: 520,
    backgroundColor: '#07111f',
    show: false,
    autoHideMenuBar: true,

    ...(process.platform === 'linux' ? { icon } : {}),

    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true
    }
  })

  const window = mainWindow

  window.on('ready-to-show', () => {
    window.show()
  })

  window.on('closed', () => {
    if (mainWindow === window) mainWindow = null
  })

  window.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    window.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    window.loadFile(join(__dirname, '../renderer/index.html'))
  }
}


// ========================================
// APP INITIALIZATION
// ========================================

app.whenReady().then(async () => {

  electronApp.setAppUserModelId('com.electron')

  // Đọc thư viện đã lưu trước khi mở cửa sổ
  await initLibrary()

  protocol.handle('sao-audio', async (request) => {
    const token = new URL(request.url).hostname
    const filePath = audioSources.get(token)

    if (is.dev) {
      console.log('Audio protocol request:', request.url, request.headers.get('range') ?? 'full file')
    }

    if (!filePath) {
      return new Response('Audio source not found', { status: 404 })
    }

    try {
      const stats = await fs.stat(filePath)
      const fileSize = stats.size
      const contentType = audioContentTypes[extname(filePath).toLowerCase()]
      const range = request.headers.get('range')

      if (range) {
        const match = /^bytes=(\d*)-(\d*)$/.exec(range)

        if (!match) {
          return new Response('Invalid byte range', { status: 416 })
        }

        const start = match[1] ? Number(match[1]) : 0
        const requestedEnd = match[2] ? Number(match[2]) : fileSize - 1
        const end = Math.min(requestedEnd, fileSize - 1)

        if (start > end || start >= fileSize) {
          return new Response('Requested range is not satisfiable', {
            status: 416,
            headers: { 'Content-Range': `bytes */${fileSize}` }
          })
        }

        const length = end - start + 1
        const handle = await fs.open(filePath, 'r')

        try {
          const audioData = Buffer.alloc(length)
          await handle.read(audioData, 0, length, start)

          return new Response(audioData, {
            status: 206,
            headers: {
              'Content-Type': contentType ?? 'application/octet-stream',
              'Accept-Ranges': 'bytes',
              'Content-Length': String(length),
              'Content-Range': `bytes ${start}-${end}/${fileSize}`
            }
          })
        } finally {
          await handle.close()
        }
      }

      const audioData = await fs.readFile(filePath)

      return new Response(audioData, {
        headers: {
          'Content-Type': contentType ?? 'application/octet-stream',
          'Accept-Ranges': 'bytes',
          'Content-Length': String(audioData.byteLength)
        }
      })
    } catch (error) {
      console.error('Failed to read authorized audio source:', error)
      return new Response('Audio source could not be read', { status: 500 })
    }
  })

  // Development shortcuts
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)

    if (is.dev) {
      window.webContents.on('console-message', (event) => {
        console.log(`Renderer console [${event.level}] ${event.sourceId}:${event.lineNumber} ${event.message}`)
      })
    }
  })


  // ========================================
  // IPC: SYSTEM
  // ========================================

  ipcMain.handle('system:ping', async () => {

    console.log('Received ping from Renderer')

    return 'pong'
  })


  // ========================================
  // IPC: LIBRARY
  // ========================================

  // Toàn bộ thư viện, kèm trạng thái file còn tồn tại hay không
  ipcMain.handle('library:get', async () => {

    const available = await authorizeLibraryFiles()

    return await getLibrarySongs((filePath) => available.has(filePath))
  })

  // Chọn file qua dialog → đọc metadata → thêm vào thư viện
  // Trả về những bài MỚI được thêm (bài đã có thì bỏ qua)
  ipcMain.handle('library:import', async () => {

    const result = await dialog.showOpenDialog({
      title: 'Select Music Files',

      properties: [
        'openFile',
        'multiSelections'
      ],

      filters: [
        {
          name: 'Audio Files',
          extensions: [
            'mp3',
            'wav',
            'flac',
            'aac',
            'm4a',
            'ogg'
          ]
        }
      ]
    })

    const importResult: ImportResult = {
      added: [],
      skipped: 0,
      failed: []
    }

    if (result.canceled) {
      return importResult
    }

    // 1. Cấp quyền cho file người dùng vừa chọn
    const newPaths: string[] = []

    for (const selectedPath of result.filePaths) {
      const authorizedPath = await authorizeAudioFile(selectedPath)

      if (!authorizedPath) {
        importResult.failed.push(basename(selectedPath))
      } else if (hasSong(authorizedPath)) {
        importResult.skipped++
      } else if (!newPaths.includes(authorizedPath)) {
        newPaths.push(authorizedPath)
      }
    }

    // 2. Đọc metadata — một file hỏng không làm hỏng cả lượt import
    const metadataResults = await Promise.allSettled(
      newPaths.map((filePath) => getSongMetadata(filePath))
    )

    const metadataList = metadataResults.flatMap((item, index): SongMetadata[] => {
      if (item.status === 'fulfilled') {
        return [item.value]
      }

      console.error('Cannot read metadata:', newPaths[index], item.reason)
      importResult.failed.push(basename(newPaths[index]))
      return []
    })

    // 3. Lưu vào thư viện
    const added = await addSongs(metadataList)

    importResult.added = await toLibrarySongs(added, () => true)

    return importResult
  })

  // Xoá bài khỏi thư viện — file nhạc trên ổ đĩa KHÔNG bị xoá
  ipcMain.handle('library:remove', async (_, filePaths: unknown) => {

    if (!Array.isArray(filePaths) || !filePaths.every((item) => typeof item === 'string')) {
      throw new Error('Invalid file list')
    }

    const removed = await removeSongs(filePaths)

    // Thu hồi quyền phát và token đang trỏ tới các file đã xoá
    for (const filePath of removed) {
      authorizedAudioFiles.delete(filePath)

      for (const [token, sourcePath] of audioSources) {
        if (sourcePath === filePath) {
          audioSources.delete(token)
        }
      }
    }

    return removed
  })

  // Người dùng chọn một ảnh bìa trong ArtworkPicker
  ipcMain.handle('library:set-artwork', async (_, filePath: unknown, dataUrl: unknown) => {

    const songPath = assertLibraryPath(filePath)

    if (typeof dataUrl !== 'string') {
      throw new Error('Invalid artwork')
    }

    // setSongArtwork tự kiểm tra định dạng + kích thước ảnh
    const saved = await setSongArtwork(songPath, dataUrl, 'online')

    if (!saved) {
      throw new Error('Artwork could not be saved')
    }
  })

  // Người dùng từ chối mọi ảnh gợi ý → không tự tìm lại nữa
  ipcMain.handle('library:reject-artwork', async (_, filePath: unknown) => {

    await markArtworkNotFound(assertLibraryPath(filePath))
  })


  // ========================================
  // IPC: PLAYBACK
  // ========================================

  // Renderer receives an opaque internal URL instead of direct file:// access.
  ipcMain.handle('music:get-audio-source', async (_, filePath: string) => {
    const authorizedPath = await getAuthorizedAudioPath(filePath)
    const token = randomUUID()

    // App chỉ có một thẻ <audio>: cấp token mới thì token cũ hết hiệu lực
    // (trước đây Map này chỉ phình lên mãi)
    audioSources.clear()
    audioSources.set(token, authorizedPath)

    return `sao-audio://${token}`
  })

  // Trạng thái phát đã lưu (bài, vị trí, âm lượng, hàng đợi...)
  // Chỉ lưu / trả lại — KHÔNG dùng đường dẫn trong đó để cấp quyền phát
  ipcMain.handle('playback:get', async () => {
    return await loadPlaybackState()
  })

  ipcMain.handle('playback:save', async (_, value: unknown) => {
    const snapshot = parsePlaybackSnapshot(value)

    if (!snapshot) {
      throw new Error('Invalid playback state')
    }

    await savePlaybackState(snapshot)
  })

  // Gửi lúc cửa sổ sắp đóng: ghi đồng bộ vì không còn thời gian chờ
  ipcMain.on('playback:save-on-exit', (_, value: unknown) => {
    const snapshot = parsePlaybackSnapshot(value)

    if (snapshot) {
      savePlaybackStateSync(snapshot)
    }
  })

  // Renderer báo trạng thái player → cập nhật nút taskbar + tiêu đề cửa sổ
  ipcMain.on('player:status', (event, value: unknown) => {
    const status = parsePlayerStatus(value)
    const window = BrowserWindow.fromWebContents(event.sender)

    if (status && window) {
      updateTaskbar(window, status, sendPlayerCommand)
    }
  })


  // ========================================
  // IPC: MATCH ONLINE ARTWORK
  // ========================================

  ipcMain.handle(
    'music:match-artwork',
    async (_, filePath: string) => {

      // 1. Chỉ tìm ảnh cho file đã được cấp quyền
      const authorizedPath = await getAuthorizedAudioPath(filePath)

      // 2. Đọc lại metadata ở main — không tin dữ liệu renderer gửi lên
      const song = await getSongMetadata(authorizedPath)

      // 3. MusicBrainz → chấm điểm → tải ảnh
      const result = await lookupArtwork(song)

      // 4. Lưu kết quả chắc chắn vào thư viện
      // ('multiple' chờ người dùng chọn qua library:set-artwork / library:reject-artwork)
      if (hasSong(authorizedPath)) {
        if (result.status === 'matched') {
          await setSongArtwork(authorizedPath, result.option.artworkDataUrl, 'online')
        } else if (result.status === 'not-found') {
          await markArtworkNotFound(authorizedPath)
        }
      }

      return result
    }
  )


  // ========================================
  // CREATE WINDOW
  // ========================================

  createWindow()


  // Re-create window on macOS
  app.on('activate', () => {

    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow()
    }

  })

})


// ========================================
// APP QUIT
// ========================================

app.on('window-all-closed', () => {

  if (process.platform !== 'darwin') {
    app.quit()
  }

})
