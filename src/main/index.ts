
import {
  app,
  shell,
  type WebContents,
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

// Ảnh bìa tự chọn: không đọc file lớn hơn mức cache chấp nhận (libraryService cũng kiểm tra lại)
const MAX_CUSTOM_ARTWORK_BYTES = 5 * 1024 * 1024

// Services
import { getSongMetadata, UnsupportedFormatError } from './services/metadataService'
import type { ImportProgress, ImportResult } from '../shared/types'

import {
  findAudioFiles,
  mapWithConcurrency,
  scanSong,
  SUPPORTED_AUDIO_EXTENSIONS
} from './services/scanService'

import { lookupArtwork } from './services/artworkLookupService'

import {
  loadPlaybackState,
  parsePlaybackSnapshot,
  resumePlaybackStateWrites,
  savePlaybackState,
  savePlaybackStateSync
} from './services/playbackStateService'

import { parsePlayerStatus, updateTaskbar } from './services/taskbarService'

import { getSettings, initSettings, updateSettings } from './services/settingsService'

import { messagesFor, resolveLanguage, type Messages } from '../shared/i18n'

import type { CustomArtworkResult, SettingsInfo } from '../shared/types'

import type { ArtworkLookupResult, M3uImportResult, PlayerCommand } from '../shared/types'

import {
  addSongsToPlaylist,
  cleanPlaylistName,
  createPlaylist,
  deletePlaylist,
  forgetSongsInPlaylists,
  getPlaylist,
  getPlaylistsState,
  initPlaylists,
  movePlaylistSong,
  removeSongFromPlaylist,
  renamePlaylist,
  setLiked,
  setLikedMany
} from './services/playlistService'

import { clearRecent, forgetSongsInStats, getStats, initStats, recordPlay } from './services/statsService'

import { buildM3u, MAX_M3U_BYTES, parseM3u } from './services/m3uService'

import {
  addSongs,
  getLibrarySongs,
  getStoredFilePaths,
  getStoredSongs,
  getStoredStamp,
  ARTWORK_PROTOCOL,
  resolveArtworkRequest,
  hasSong,
  initLibrary,
  markArtworkNotFound,
  removeSongs,
  setSongArtwork,
  setCustomArtwork,
  toLibrarySongs,
  updateScannedSongs,
  type FileStamp,
  type ScannedSong
} from './services/libraryService'

const supportedAudioExtensions = SUPPORTED_AUDIO_EXTENSIONS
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
  },
  {
    // Ảnh bìa trong cache (userData/artwork) — xem libraryService.resolveArtworkRequest
    scheme: ARTWORK_PROTOCOL,
    privileges: {
      standard: true,
      secure: true
    }
  }
])

// ========================================
// DANH TÍNH APP + THƯ MỤC DỮ LIỆU
// ========================================

// Windows dùng ID này để gộp cửa sổ trên taskbar, hiển thị bảng media (SMTC)...
const APP_USER_MODEL_ID = 'com.sao.musicplayer'

// Thư mục dữ liệu CỐ ĐỊNH, không theo tên app. Mặc định Electron đặt theo tên: bản dev ("music-app")
// và bản cài đặt ("SAO Music Player") sẽ ở hai nơi khác nhau → cài app xong thư viện trống trơn.
// Test / đo hiệu năng chỉ định thư mục tạm qua SAO_USER_DATA_DIR — KHÔNG BAO GIỜ ghi vào dữ liệu thật.
app.setPath('userData', process.env.SAO_USER_DATA_DIR || join(app.getPath('appData'), 'music-app'))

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

// Kết quả kiểm tra file thư viện gần nhất: file còn tồn tại → dấu vết (kích thước + thời điểm sửa)
let lastFileCheck: { at: number; files: Map<string, FileStamp> } | null = null

// Dùng lại kết quả kiểm tra nếu vừa làm (library:get rồi ngay sau đó library:refresh)
const FILE_CHECK_REUSE_MS = 30_000

// Kiểm tra toàn bộ file trong thư viện: MỘT lần stat mỗi file → biết còn tồn tại (cấp quyền phát)
// VÀ có bị sửa không (refresh). Đã đo với 5.000 bài: cách cũ realpath + stat 3 lần mỗi file
// (10.000 realpath, 15.000 stat) làm nghẽn thread pool, library:get mất ~1,5 giây.
//
// Không cần realpath ở đây: thư viện đã lưu đường dẫn THẬT lúc import. Khi phát,
// getAuthorizedAudioPath vẫn realpath lại — nếu file bị thay bằng symlink trỏ chỗ khác, đường
// dẫn thật sẽ khác đường dẫn đã cấp quyền → bị từ chối.
async function checkLibraryFiles(): Promise<Map<string, FileStamp>> {
  const files = new Map<string, FileStamp>()

  await mapWithConcurrency(getStoredFilePaths(), async (filePath) => {
    try {
      const stats = await fs.stat(filePath)

      if (stats.isFile() && supportedAudioExtensions.has(extname(filePath).toLowerCase())) {
        authorizedAudioFiles.add(filePath)
        files.set(filePath, { size: stats.size, modifiedAt: Math.round(stats.mtimeMs) })
      }
    } catch {
      // Không còn tồn tại / ổ đĩa bị rút
    }
  }, undefined, 64)

  lastFileCheck = { at: Date.now(), files }

  return files
}

// ========================================
// IMPORT
// ========================================

function emptyImportResult(): ImportResult {
  return { added: [], skipped: 0, failed: [], truncated: false, unsupported: [] }
}

// Gửi tiến độ cho renderer, tối đa ~10 lần/giây (import vài nghìn file không spam IPC)
function createProgressReporter(sender: WebContents): (progress: ImportProgress, force?: boolean) => void {
  let lastSent = 0

  return (progress, force = false) => {
    const now = Date.now()

    if (!force && now - lastSent < 100) return

    lastSent = now

    if (!sender.isDestroyed()) {
      sender.send('library:import-progress', progress)
    }
  }
}

// Quy trình import chung cho chọn file / chọn thư mục / kéo thả.
// `selectedPaths` PHẢI đến từ lựa chọn của người dùng (dialog hoặc file thật được thả vào) —
// mọi file nhạc tìm thấy bên trong sẽ được cấp quyền phát.
async function importPaths(selectedPaths: string[], sender: WebContents): Promise<ImportResult> {
  try {
    return await runImport(selectedPaths, sender)
  } finally {
    // Báo "xong" ở MỌI đường import (nút, kéo thả, M3U...) kể cả khi lỗi —
    // nếu để từng nơi gọi tự xoá thanh tiến độ, sẽ có nơi quên (đã xảy ra với M3U)
    if (!sender.isDestroyed()) sender.send('library:import-progress', null)
  }
}

async function runImport(selectedPaths: string[], sender: WebContents): Promise<ImportResult> {

  const result = emptyImportResult()
  const report = createProgressReporter(sender)

  // 1. Tìm file nhạc (thư mục → quét đệ quy)
  report({ phase: 'scanning', done: 0, total: 0 }, true)

  const found = await findAudioFiles(selectedPaths, (count) => {
    report({ phase: 'scanning', done: count, total: 0 })
  })

  result.truncated = found.truncated
  result.failed.push(...found.rejected.map((filePath) => basename(filePath)))

  // 2. Cấp quyền + bỏ bài đã có trong thư viện
  const newPaths: string[] = []
  const seen = new Set<string>()

  for (const filePath of found.files) {
    const authorizedPath = await authorizeAudioFile(filePath)

    if (!authorizedPath) {
      result.failed.push(basename(filePath))
    } else if (hasSong(authorizedPath)) {
      result.skipped++
    } else if (!seen.has(authorizedPath)) {
      seen.add(authorizedPath)
      newPaths.push(authorizedPath)
    }
  }

  // 3. Đọc metadata — một file hỏng không làm hỏng cả lượt import
  report({ phase: 'reading', done: 0, total: newPaths.length }, true)

  const scanResults = await mapWithConcurrency(newPaths, scanSong, (done) => {
    report({ phase: 'reading', done, total: newPaths.length })
  })

  const scanned = scanResults.flatMap((item, index): ScannedSong[] => {
    if (item.status === 'fulfilled') return [item.value]

    if (item.reason instanceof UnsupportedFormatError) {
      result.unsupported.push(`${item.reason.fileName} (${item.reason.formatName})`)
      return []
    }

    console.error('Cannot read metadata:', newPaths[index], item.reason)
    result.failed.push(basename(newPaths[index]))
    return []
  })

  // 4. Lưu vào thư viện
  const added = await addSongs(scanned)

  result.added = await toLibrarySongs(added, () => true)

  return result
}

// Renderer chỉ được thao tác trên bài đã có trong thư viện
function assertLibraryPath(filePath: unknown): string {
  if (typeof filePath !== 'string' || !hasSong(filePath)) {
    throw new Error('Song is not in the library')
  }

  return filePath
}

// Danh sách đường dẫn từ renderer → chỉ giữ bài có trong thư viện
function libraryPathList(value: unknown, limit = 10_000): string[] {
  if (!Array.isArray(value) || value.length > limit) {
    throw new Error('Invalid song list')
  }

  return value.filter((item): item is string => typeof item === 'string' && hasSong(item))
}


// ========================================
// CREATE MAIN WINDOW
// ========================================

// Cửa sổ chính — dùng để gửi lệnh từ nút taskbar về renderer
let mainWindow: BrowserWindow | null = null

function sendPlayerCommand(command: PlayerCommand): void {
  mainWindow?.webContents.send('player:command', command)
}

// ========================================
// LANGUAGE
// Chuỗi main tự hiện (tiêu đề hộp thoại, nút taskbar) theo cài đặt ngôn ngữ.
// ========================================

function systemLanguage(): ReturnType<typeof resolveLanguage> {
  return resolveLanguage('auto', app.getPreferredSystemLanguages())
}

function systemText(): Messages['system'] {
  return messagesFor(resolveLanguage(getSettings().language, app.getPreferredSystemLanguages())).system
}

// Tìm ảnh online: biến môi trường (e2e) tắt CỨNG, ngoài ra theo Cài đặt
const onlineArtworkForcedOff = (): boolean => process.env.SAO_DISABLE_ONLINE_ARTWORK === '1'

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

    // Windows / Linux: icon cửa sổ (bản cài đặt Windows lấy icon từ file .exe)
    ...(process.platform !== 'darwin' ? { icon } : {}),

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

  // Thả file vào cửa sổ mặc định sẽ ĐIỀU HƯỚNG sang file đó (mất app). Renderer đã chặn
  // sự kiện drop, đây là lớp chặn thứ hai: trang không bao giờ được rời khỏi app.
  window.webContents.on('will-navigate', (event) => {
    event.preventDefault()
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

  electronApp.setAppUserModelId(APP_USER_MODEL_ID)

  // Đọc thư viện đã lưu trước khi mở cửa sổ.
  // Playlist / thống kê đọc SAU thư viện: bài không còn trong thư viện bị bỏ.
  await initSettings()
  await initLibrary()
  await initPlaylists(hasSong)
  await initStats(hasSong)

  // Ảnh bìa: chỉ phục vụ file <sha1>.<ext> trong thư mục cache.
  // Tên file là hash nội dung → ảnh không bao giờ đổi dưới cùng một URL → cache vĩnh viễn.
  protocol.handle(ARTWORK_PROTOCOL, async (request) => {
    const target = resolveArtworkRequest(request.url)

    if (!target) {
      return new Response('Not found', { status: 404 })
    }

    try {
      const data = await fs.readFile(target.filePath)

      return new Response(data, {
        headers: {
          'Content-Type': target.mimeType,
          'Content-Length': String(data.byteLength),
          'Cache-Control': 'public, max-age=31536000, immutable'
        }
      })
    } catch {
      return new Response('Not found', { status: 404 })
    }
  })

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

    const available = await checkLibraryFiles()

    return await getLibrarySongs((filePath) => available.has(filePath))
  })

  // Chọn FILE qua dialog → import
  ipcMain.handle('library:import', async (event) => {

    const result = await dialog.showOpenDialog({
      title: systemText().selectMusicFiles,
      properties: ['openFile', 'multiSelections'],
      filters: [
        {
          name: systemText().audioFiles,
          extensions: [...SUPPORTED_AUDIO_EXTENSIONS].map((extension) => extension.slice(1))
        }
      ]
    })

    return result.canceled
      ? emptyImportResult()
      : await importPaths(result.filePaths, event.sender)
  })

  // Chọn THƯ MỤC qua dialog → quét đệ quy → import
  ipcMain.handle('library:import-folder', async (event) => {

    const result = await dialog.showOpenDialog({
      title: systemText().selectMusicFolders,
      properties: ['openDirectory', 'multiSelections']
    })

    return result.canceled
      ? emptyImportResult()
      : await importPaths(result.filePaths, event.sender)
  })

  // Kéo thả file / thư mục vào cửa sổ.
  // Đường dẫn do PRELOAD lấy từ object File thật bằng webUtils.getPathForFile —
  // trang web không tự tạo được File trỏ tới ổ đĩa, nên đây vẫn là lựa chọn của người dùng.
  ipcMain.handle('library:import-dropped', async (event, paths: unknown) => {

    if (
      !Array.isArray(paths) ||
      paths.length > 10_000 ||
      !paths.every((item) => typeof item === 'string' && item.length > 0)
    ) {
      throw new Error('Invalid dropped files')
    }

    return await importPaths(paths, event.sender)
  })

  // Đọc lại metadata của những file đã bị sửa (so kích thước + thời điểm sửa).
  // Trả về các bài đã thay đổi.
  ipcMain.handle('library:refresh', async () => {

    // Vừa kiểm tra lúc library:get → dùng lại, không stat lần nữa
    const available = lastFileCheck && Date.now() - lastFileCheck.at < FILE_CHECK_REUSE_MS
      ? lastFileCheck.files
      : await checkLibraryFiles()

    // 1. Tìm file thay đổi (hoặc bản ghi cũ chưa có dấu vết)
    const changed: string[] = []

    for (const [filePath, current] of available) {
      const stored = getStoredStamp(filePath)

      if (!stored || stored.size !== current.size || stored.modifiedAt !== current.modifiedAt) {
        changed.push(filePath)
      }
    }

    if (changed.length === 0) {
      return []
    }

    // 2. Đọc lại
    const results = await mapWithConcurrency(changed, scanSong)

    const scanned = results.flatMap((item, index): ScannedSong[] => {
      if (item.status === 'fulfilled') return [item.value]

      console.error('Cannot re-read metadata:', changed[index], item.reason)
      return []
    })

    // 3. Lưu và trả về
    const updated = await updateScannedSongs(scanned)

    return await toLibrarySongs(updated, (filePath) => available.has(filePath))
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

    // Bỏ khỏi playlist, Yêu thích, lịch sử nghe
    await forgetSongsInPlaylists(removed)
    await forgetSongsInStats(removed)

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

  // Người dùng chọn file ảnh trên máy làm ảnh bìa cho một / nhiều bài.
  // 1. Bài phải có trong thư viện  2. Main tự mở hộp thoại chọn ảnh (renderer không gửi đường dẫn ảnh)
  // 3. Kiểm tra kích thước TRƯỚC khi đọc  4. Định dạng nhận theo magic bytes (setCustomArtwork)
  ipcMain.handle('library:choose-artwork', async (event, filePaths: unknown): Promise<CustomArtworkResult> => {

    const songPaths = libraryPathList(filePaths)

    if (songPaths.length === 0) {
      throw new Error('No songs')
    }

    const window = BrowserWindow.fromWebContents(event.sender)
    const options: Electron.OpenDialogOptions = {
      title: systemText().chooseArtwork,
      properties: ['openFile'],
      filters: [{ name: systemText().images, extensions: ['jpg', 'jpeg', 'png', 'webp', 'gif'] }]
    }

    const result = window
      ? await dialog.showOpenDialog(window, options)
      : await dialog.showOpenDialog(options)

    if (result.canceled || result.filePaths.length === 0) {
      return { status: 'cancelled' }
    }

    const imagePath = result.filePaths[0]

    try {
      const stats = await fs.stat(imagePath)

      if (!stats.isFile() || stats.size > MAX_CUSTOM_ARTWORK_BYTES) {
        return { status: 'invalid' }
      }

      const saved = await setCustomArtwork(songPaths, await fs.readFile(imagePath))

      return saved ? { status: 'done', ...saved } : { status: 'invalid' }
    } catch (error) {
      console.error('Failed to read custom artwork:', error)
      return { status: 'invalid' }
    }
  })


  // ========================================
  // IPC: SETTINGS
  // ========================================

  ipcMain.handle('settings:get', (): SettingsInfo => ({
    settings: getSettings(),
    systemLanguage: systemLanguage(),
    onlineArtworkForcedOff: onlineArtworkForcedOff(),
    dataPath: app.getPath('userData'),
    version: app.getVersion()
  }))

  // updateSettings tự kiểm tra từng field, field lạ bị bỏ
  ipcMain.handle('settings:set', (_, patch: unknown) => updateSettings(patch))

  // Mở thư mục dữ liệu trong File Explorer — đường dẫn do MAIN quyết định, không nhận từ renderer
  ipcMain.handle('system:open-data-folder', async () => {
    await shell.openPath(app.getPath('userData'))
  })


  // ========================================
  // IPC: PLAYLISTS, LIKED, STATS
  // Mọi đường dẫn từ renderer phải là bài CÓ TRONG THƯ VIỆN (libraryPathList / assertLibraryPath)
  // ========================================

  ipcMain.handle('playlists:get', () => getPlaylistsState())

  ipcMain.handle('playlists:create', (_, name: unknown, songs: unknown) =>
    createPlaylist(name, songs === undefined ? [] : libraryPathList(songs), hasSong)
  )

  ipcMain.handle('playlists:rename', (_, id: unknown, name: unknown) => renamePlaylist(id, name))

  ipcMain.handle('playlists:delete', (_, id: unknown) => deletePlaylist(id))

  ipcMain.handle('playlists:add-songs', (_, id: unknown, songs: unknown) =>
    addSongsToPlaylist(id, libraryPathList(songs), hasSong)
  )

  ipcMain.handle('playlists:remove-song', (_, id: unknown, filePath: unknown) =>
    removeSongFromPlaylist(id, filePath)
  )

  ipcMain.handle('playlists:move-song', (_, id: unknown, from: unknown, to: unknown) =>
    movePlaylistSong(id, from, to)
  )

  ipcMain.handle('liked:set', (_, filePath: unknown, liked: unknown) =>
    setLiked(assertLibraryPath(filePath), liked === true)
  )

  ipcMain.handle('liked:set-many', (_, filePaths: unknown, liked: unknown) =>
    setLikedMany(libraryPathList(filePaths), liked === true)
  )

  ipcMain.handle('stats:get', () => getStats())

  ipcMain.handle('stats:record-play', (_, filePath: unknown) => recordPlay(assertLibraryPath(filePath)))

  ipcMain.handle('stats:clear-recent', () => clearRecent())

  // Xuất playlist ra file .m3u8 (mở được bằng VLC, foobar2000...)
  ipcMain.handle('playlists:export-m3u', async (event, id: unknown) => {

    const playlist = getPlaylist(id)
    const window = BrowserWindow.fromWebContents(event.sender)
    const safeName = playlist.name.replace(/[\\/:*?"<>|]+/g, '_')

    const options = {
      title: systemText().exportPlaylist,
      defaultPath: join(app.getPath('music'), `${safeName}.m3u8`),
      filters: [{ name: systemText().m3uPlaylist, extensions: ['m3u8', 'm3u'] }]
    }

    const result = window
      ? await dialog.showSaveDialog(window, options)
      : await dialog.showSaveDialog(options)

    if (result.canceled || !result.filePath) return false

    const songs = getStoredSongs(playlist.songs)
    const byPath = new Map(songs.map((song) => [song.filePath, song]))

    const content = buildM3u(
      playlist.songs.flatMap((filePath) => {
        const song = byPath.get(filePath)

        return song
          ? [{
            filePath,
            title: song.title,
            artist: song.artist === 'Unknown' ? null : song.artist,
            duration: song.duration
          }]
          : []
      })
    )

    await fs.writeFile(result.filePath, content, 'utf8')

    return true
  })

  // Nhập playlist từ file .m3u / .m3u8: bài chưa có trong thư viện sẽ được import luôn.
  // Người dùng tự chọn file M3U → các bài liệt kê trong đó coi như được người dùng chọn.
  ipcMain.handle('playlists:import-m3u', async (event): Promise<M3uImportResult | null> => {

    const result = await dialog.showOpenDialog({
      title: systemText().importPlaylist,
      properties: ['openFile'],
      filters: [{ name: systemText().m3uPlaylist, extensions: ['m3u8', 'm3u'] }]
    })

    if (result.canceled || result.filePaths.length === 0) return null

    const m3uPath = result.filePaths[0]
    const stats = await fs.stat(m3uPath)

    if (stats.size > MAX_M3U_BYTES) {
      throw new Error('Playlist file is too large')
    }

    // 1. Đọc danh sách, chỉ giữ file nhạc (không cho M3U kéo theo cả thư mục)
    const { paths, skipped } = parseM3u(await fs.readFile(m3uPath, 'utf8'), m3uPath)
    const audioPaths = paths.filter((filePath) => supportedAudioExtensions.has(extname(filePath).toLowerCase()))

    // 2. Import bài chưa có trong thư viện
    const importResult = await importPaths(audioPaths, event.sender)

    // 3. Đường dẫn trong M3U → đường dẫn thật trong thư viện (giữ thứ tự)
    const songs: string[] = []

    for (const filePath of audioPaths) {
      const realPath = await fs.realpath(filePath).catch(() => null)

      if (realPath && hasSong(realPath)) songs.push(realPath)
    }

    const missing = paths.length - songs.length + skipped
    const name = cleanPlaylistName(basename(m3uPath, extname(m3uPath))) ?? 'Imported playlist'

    const playlist = songs.length > 0
      ? await createPlaylist(name, songs, hasSong)
      : null

    return { playlist, import: importResult, missing }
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
      updateTaskbar(window, status, sendPlayerCommand, systemText())
    }
  })


  // ========================================
  // IPC: MATCH ONLINE ARTWORK
  // ========================================

  ipcMain.handle(
    'music:match-artwork',
    async (_, filePath: string): Promise<ArtworkLookupResult> => {

      // 1. Chỉ tìm ảnh cho file đã được cấp quyền
      const authorizedPath = await getAuthorizedAudioPath(filePath)

      // Tắt tìm ảnh online (e2e: không phụ thuộc mạng / không gọi API công cộng mỗi lần chạy).
      // Không ghi "not-found" vào thư viện — bật lại thì vẫn tìm được.
      // Người dùng tắt trong Cài đặt cũng vậy: main THỰC THI, không chỉ trông vào giao diện.
      if (onlineArtworkForcedOff() || !getSettings().onlineArtwork) {
        return { status: 'not-found' }
      }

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
