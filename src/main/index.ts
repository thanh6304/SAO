
import {
  app,
  shell,
  BrowserWindow,
  ipcMain,
  dialog,
  protocol
} from 'electron'

import { extname, join, resolve } from 'path'
import { promises as fs } from 'fs'
import { randomUUID } from 'crypto'

import {
  electronApp,
  optimizer,
  is
} from '@electron-toolkit/utils'

import icon from '../../resources/icon.png?asset'

// Services
import { getSongMetadata } from './services/metadataService'

import { lookupArtwork } from './services/artworkLookupService'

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


// ========================================
// CREATE MAIN WINDOW
// ========================================

function createWindow(): void {

  const mainWindow = new BrowserWindow({
    width: 900,
    height: 670,
    show: false,
    autoHideMenuBar: true,

    ...(process.platform === 'linux' ? { icon } : {}),

    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}


// ========================================
// APP INITIALIZATION
// ========================================

app.whenReady().then(() => {

  electronApp.setAppUserModelId('com.electron')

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
  // IPC: OPEN LOCAL MUSIC FILES
  // ========================================

  ipcMain.handle('music:open-files', async () => {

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

    if (result.canceled) {
      return []
    }

    const files = await Promise.all(
      result.filePaths.map(async (filePath) => {
        const realPath = await fs.realpath(filePath)
        const stats = await fs.stat(realPath)

        if (!stats.isFile() || !supportedAudioExtensions.has(extname(realPath).toLowerCase())) {
          throw new Error('Invalid audio file selected')
        }

        authorizedAudioFiles.add(realPath)
        return realPath
      })
    )

    return files
  })


  // ========================================
  // IPC: GET MUSIC METADATA
  // ========================================

  ipcMain.handle(
    'music:get-metadata',
    async (_, filePath: string) => {

      // Chỉ đọc file đã được người dùng chọn qua dialog
      const authorizedPath = await getAuthorizedAudioPath(filePath)

      return await getSongMetadata(authorizedPath)
    }
  )

  // Renderer receives an opaque internal URL instead of direct file:// access.
  ipcMain.handle('music:get-audio-source', async (_, filePath: string) => {
    const authorizedPath = await getAuthorizedAudioPath(filePath)
    const token = randomUUID()

    audioSources.set(token, authorizedPath)

    return `sao-audio://${token}`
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
      return await lookupArtwork(song)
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
