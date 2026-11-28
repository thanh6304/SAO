
import {
  app,
  shell,
  type WebContents,
  BrowserWindow,
  ipcMain,
  dialog,
  protocol,
  session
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
  SUPPORTED_MEDIA_EXTENSIONS
} from './services/scanService'

import { lookupArtwork } from './services/artworkLookupService'

import {
  loadPlaybackState,
  remapPlaybackState,
  parsePlaybackSnapshot,
  resumePlaybackStateWrites,
  savePlaybackState,
  savePlaybackStateSync
} from './services/playbackStateService'

import { parsePlayerStatus, updateTaskbar } from './services/taskbarService'

import { getSettings, initSettings, updateSettings } from './services/settingsService'

import { messagesFor, resolveLanguage, type Messages } from '../shared/i18n'

import type {
  CustomArtworkResult,
  DataMoveResult,
  AddLinkResult,
  SyncConnectResult,
  SyncRunResult,
  LibraryChanges,
  Lyrics,
  PlayerStatus,
  LocateResult,
  OpenedFiles,
  SettingsInfo,
  WatchedFolder
} from '../shared/types'

import {
  addWatchedFolders,
  getWatchedFolders,
  ignorePaths,
  initFolders,
  isIgnored,
  removeWatchedFolder,
  unignorePaths
} from './services/foldersService'

import {
  canWrite,
  didMigrationFail,
  forgetCustomDataDir,
  getDataDir,
  getDefaultDataDir,
  initDataLocation,
  isCustomDataDir,
  planTarget,
  requestMove
} from './services/dataLocationService'
import { getLyrics } from './services/lyricsService'
import { decideNotification, showSongNotification } from './services/notificationService'
import { hasTray, hideTray, showTray } from './services/trayService'
import { createFolderWatcher } from './services/folderWatcher'
import { syncLibrary } from './services/librarySyncService'
import { extractAudioArgs } from './services/openFilesService'
import { createFileStream, parseByteRange } from './services/mediaStream'
import { getText, S3Error } from './services/s3Client'
import {
  getSyncConfigView,
  getSyncTarget,
  parseSyncInput,
  removeSyncTarget,
  saveSyncFolder,
  saveSyncTarget
} from './services/syncConfigService'
import { MANIFEST_KEY, parseManifest, runSync } from './services/syncService'
import { enterMini, isMini, leaveMini, normalBoundsWhileMini, resetMini } from './services/miniWindowService'
import { getWindowState, saveWindowState } from './services/windowStateService'
import { APP_REFERER, lookupVideo, PLAYER_CSP, PLAYER_PAGE, PLAYER_SCHEME } from './services/youtubeService'
import { isVideoId, isYouTubeSong, parseYouTubeLink, watchUrl, youtubeIdOf, youtubeSongPath } from '../shared/youtube'
import { suggestRelocations, type PathMove } from './services/pathUtils'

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
  remapSongsInPlaylists,
  removeSongFromPlaylist,
  renamePlaylist,
  setLiked,
  setLikedMany
} from './services/playlistService'

import {
  clearRecent,
  forgetSongsInStats,
  getStats,
  initStats,
  recordPlay,
  remapSongsInStats
} from './services/statsService'

import { buildM3u, MAX_M3U_BYTES, parseM3u } from './services/m3uService'

import {
  addSongs,
  addLinkSong,
  editSongs,
  setLinkDuration,
  findSongPath,
  relocateSongs,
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

const supportedMediaExtensions = SUPPORTED_MEDIA_EXTENSIONS
const authorizedAudioFiles = new Set<string>()
const audioSources = new Map<string, string>()
const MAX_AUDIO_TOKENS = 3
const mediaContentTypes: Record<string, string> = {
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
  '.flac': 'audio/flac',
  '.aac': 'audio/aac',
  '.m4a': 'audio/mp4',
  '.ogg': 'audio/ogg',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm'
}

protocol.registerSchemesAsPrivileged([
  {
    // Trang trình phát YouTube, cách ly (xem youtubeService)
    scheme: PLAYER_SCHEME,
    privileges: {
      standard: true,
      secure: true
    }
  },
  {
    scheme: 'sao-audio',
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      // Thẻ <video> / <audio> mặc định đợi cả phản hồi; stream = nhận dần
      stream: true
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

// Chỉ chạy MỘT bản app: double-click thêm file nhạc → file được chuyển cho bản đang chạy.
// Khoá gắn với userData, nên phải xin SAU setPath (test dùng thư mục riêng → không đụng app thật).
const isPrimaryInstance = app.requestSingleInstanceLock()

if (!isPrimaryInstance) {
  app.quit()
}

// File được mở bằng app nhưng giao diện chưa lấy
let pendingOpenFiles: string[] = extractAudioArgs(process.argv, process.cwd())
let openSignalTimer: NodeJS.Timeout | undefined

// Explorer mở nhiều file = nhiều tiến trình liên tiếp → gom lại rồi mới báo giao diện một lần
const OPEN_SIGNAL_DELAY_MS = 300

app.on('second-instance', (_, argv, workingDirectory) => {
  pendingOpenFiles.push(...extractAudioArgs(argv, workingDirectory))

  showMainWindow()

  clearTimeout(openSignalTimer)
  openSignalTimer = setTimeout(() => mainWindow?.webContents.send('files:opened'), OPEN_SIGNAL_DELAY_MS)
})

// Các thao tác ghi thư viện (import, đồng bộ, xoá, tìm lại) chạy NỐI TIẾP: hai lượt cùng lúc
// có thể thêm một file hai lần hoặc đổi đường dẫn của bài vừa bị xoá.
let libraryQueue: Promise<unknown> = Promise.resolve()

function withLibraryLock<T>(task: () => Promise<T>): Promise<T> {
  const result = libraryQueue.then(task)

  libraryQueue = result.catch(() => undefined)

  return result
}

// Bài đang được coi là mất file
const missingFiles = new Set<string>()

async function getAuthorizedAudioPath(filePath: string): Promise<string> {
  if (typeof filePath !== 'string' || !filePath.trim()) {
    throw new Error('Invalid music file path')
  }

  const resolvedPath = resolve(filePath)

  if (!supportedMediaExtensions.has(extname(resolvedPath).toLowerCase())) {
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

    if (!stats.isFile() || !supportedMediaExtensions.has(extname(realPath).toLowerCase())) {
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

  await mapWithConcurrency(getStoredFilePaths().filter((filePath) => !isYouTubeSong(filePath)), async (filePath) => {
    try {
      const stats = await fs.stat(filePath)

      if (stats.isFile() && supportedMediaExtensions.has(extname(filePath).toLowerCase())) {
        authorizedAudioFiles.add(filePath)
        files.set(filePath, { size: stats.size, modifiedAt: Math.round(stats.mtimeMs) })
      }
    } catch {
      // Không còn tồn tại / ổ đĩa bị rút
    }
  }, undefined, 64)

  lastFileCheck = { at: Date.now(), files }

  missingFiles.clear()
  getStoredFilePaths()
    .filter((filePath) => !files.has(filePath) && !isYouTubeSong(filePath))
    .forEach((filePath) => missingFiles.add(filePath))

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
    return await withLibraryLock(() => runImport(selectedPaths, sender))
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
  result.unsupported.push(...found.unsupported.map((filePath) => basename(filePath)))

  // 2. Cấp quyền + bỏ bài đã có trong thư viện
  const newPaths: string[] = []
  const seen = new Set<string>()

  const chosen: string[] = []

  for (const filePath of found.files) {
    const authorizedPath = await authorizeAudioFile(filePath)

    if (authorizedPath) chosen.push(authorizedPath)

    if (!authorizedPath) {
      result.failed.push(basename(filePath))
    } else if (findSongPath(authorizedPath)) {
      result.skipped++
    } else if (!seen.has(authorizedPath)) {
      seen.add(authorizedPath)
      newPaths.push(authorizedPath)
    }
  }

  // Người dùng tự import → bài từng bị xoá khỏi thư mục theo dõi được theo dõi lại
  await unignorePaths(chosen)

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

// ========================================
// LIBRARY CHANGES — thư mục theo dõi + tìm lại file
// ========================================

const emptyChanges = (): LibraryChanges => ({ added: [], updated: [], relocated: [], missing: [], restored: [] })

const hasChanges = (changes: LibraryChanges): boolean =>
  Object.values(changes).some((list: unknown[]) => list.length > 0)

// Bài đổi đường dẫn: mọi nơi nhắc tới đường dẫn cũ phải đổi theo
async function applyMoves(moves: PathMove[]): Promise<LibraryChanges['relocated']> {
  if (moves.length === 0) return []

  const map = new Map(moves.map((move) => [move.from, move.to]))

  await remapSongsInPlaylists(map)
  await remapSongsInStats(map)
  await remapPlaybackState(map)

  for (const { from, to } of moves) {
    authorizedAudioFiles.delete(from)
    missingFiles.delete(from)

    // Bài đang phát bị dời: token đang dùng trỏ sang chỗ mới → phát tiếp được
    for (const [token, sourcePath] of audioSources) {
      if (sourcePath === from) audioSources.set(token, to)
    }
  }

  const songs = await toLibrarySongs([...getStoredSongs(moves.map((move) => move.to))], () => true)
  const byPath = new Map(songs.map((song) => [song.filePath, song]))

  return moves.flatMap(({ from, to }) => {
    const song = byPath.get(to)

    return song ? [{ from, song }] : []
  })
}

function syncWatchedFolders(): Promise<LibraryChanges> {
  return withLibraryLock(async () => {
    const folders = getWatchedFolders()

    if (folders.length === 0) return emptyChanges()

    const outcome = await syncLibrary({
      folders,
      isIgnored,
      missing: missingFiles,
      authorize: authorizeAudioFile
    })

    const available = (filePath: string): boolean => !missingFiles.has(filePath)

    return {
      added: await toLibrarySongs(outcome.added, available),
      updated: await toLibrarySongs(outcome.updated, available),
      relocated: await applyMoves(outcome.moves),
      missing: outcome.missing,
      restored: outcome.restored
    }
  })
}

// Thay đổi trong thư mục theo dõi → đồng bộ rồi đẩy cho giao diện
const folderWatcher = createFolderWatcher(() => {
  syncWatchedFolders()
    .then((changes) => {
      if (hasChanges(changes)) mainWindow?.webContents.send('library:changed', changes)
    })
    .catch((error) => console.error('Cannot sync watched folders:', error))
})

async function listWatchedFolders(): Promise<WatchedFolder[]> {
  return Promise.all(getWatchedFolders().map(async (path) => ({
    path,
    available: await fs.stat(path).then((stats) => stats.isDirectory(), () => false)
  })))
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
// KHAY HỆ THỐNG + THÔNG BÁO
// ========================================

// Đang thoát thật → đóng cửa sổ thì không thu xuống khay nữa
let isQuitting = false

let lastStatus: PlayerStatus | null = null
let notifiedSong: string | null = null

app.on('before-quit', () => {
  isQuitting = true
})

// Cửa sổ có thể đang thu nhỏ hoặc ẩn trong khay
function showMainWindow(): void {
  if (!mainWindow) return

  if (mainWindow.isMinimized()) mainWindow.restore()

  mainWindow.show()
  mainWindow.focus()
}

// Khay chỉ tồn tại khi bật "đóng thì thu xuống khay". Gọi lại khi cài đặt / bài / ngôn ngữ đổi.
function refreshTray(): void {
  if (!getSettings().closeToTray) {
    hideTray()
    return
  }

  showTray({
    iconPath: icon,
    labels: systemText(),
    status: lastStatus,
    handlers: { show: showMainWindow, quit: () => app.quit(), command: sendPlayerCommand }
  })
}

// ========================================
// CỬA SỔ MINI
// ========================================

// Chờ một nhịp sau khi mất focus: bấm nút thu nhỏ cũng làm mất focus, lúc đó KHÔNG được bật mini
const BLUR_SETTLE_MS = 120

function setMini(window: BrowserWindow, mini: boolean): void {
  // Rời mini: nhớ chỗ người dùng đã đặt khung
  if (!mini && isMini()) saveWindowState({ mini: window.getBounds() })

  const changed = mini ? enterMini(window, getWindowState().mini) : leaveMini(window)

  if (changed) window.webContents.send('window:mini-changed', mini)
}

// Nhớ vị trí + kích thước cho lần mở sau
function rememberWindow(window: BrowserWindow): void {
  if (window.isDestroyed() || window.isMinimized() || window.isFullScreen()) return

  if (isMini()) {
    const normal = normalBoundsWhileMini()

    saveWindowState({ mini: window.getBounds(), ...(normal ? { main: normal } : {}) })
  } else {
    saveWindowState({ main: { ...window.getNormalBounds(), maximized: window.isMaximized() } })
  }
}

// Đang phát link YouTube mà người dùng chuyển sang app khác → giữ trình phát trên màn hình
function handleBlur(window: BrowserWindow): void {
  setTimeout(() => {
    if (window.isDestroyed() || window.isFocused() || window.isMinimized() || !window.isVisible()) return

    if (getSettings().miniOnBlur && lastStatus?.linkPlaying) setMini(window, true)
  }, BLUR_SETTLE_MS)
}

// ========================================
// ĐỒNG BỘ ONLINE
// ========================================

// Một lượt đồng bộ tại một thời điểm
let syncRun: AbortController | null = null

// Gửi tiến độ tối đa vài lần mỗi giây
const SYNC_PROGRESS_MS = 150

function syncFailure(error: unknown): 'denied' | 'no-bucket' | 'offline' | 'error' {
  if (error instanceof S3Error) {
    if (error.status === 401 || error.status === 403) return 'denied'

    return error.message.includes('NoSuchBucket') ? 'no-bucket' : 'error'
  }

  const code = (error as NodeJS.ErrnoException)?.code ?? ''

  return code.startsWith('E') || (error as Error)?.message === 'Connection timed out' ? 'offline' : 'error'
}

// ========================================
// ĐỔI NƠI LƯU DỮ LIỆU
// ========================================

// Mọi nút "đổi nơi lưu" đi qua đây. Main tự hỏi xác nhận — renderer không quyết.
async function moveDataTo(chosen: string, window: BrowserWindow | null): Promise<DataMoveResult> {
  const plan = await planTarget(chosen)

  if (plan.kind === 'same') return { status: 'same' }
  if (plan.kind === 'inside' || !(await canWrite(plan.dir))) return { status: 'invalid' }

  const text = systemText()
  const existing = plan.kind === 'existing'
  const options: Electron.MessageBoxOptions = {
    type: 'question',
    message: existing ? text.dataExistsMessage : text.dataMoveMessage,
    detail: plan.dir + String.fromCharCode(10, 10) + (existing ? text.dataExistsDetail : text.dataMoveDetail),
    buttons: existing ? [text.useThatData, text.replaceData, text.cancel] : [text.moveAndRestart, text.cancel],
    cancelId: existing ? 2 : 1,
    defaultId: 0
  }

  const { response } = window
    ? await dialog.showMessageBox(window, options)
    : await dialog.showMessageBox(options)

  if (response === options.cancelId) return { status: 'cancelled' }

  requestMove(plan.dir, existing && response === 0 ? 'use' : 'copy')

  // Khởi động lại để chép khi chưa service nào mở file. Bỏ file nhạc khỏi tham số: không mở lại chúng.
  app.relaunch({
    args: process.argv.slice(1).filter((argument) => extractAudioArgs(['', argument], '.').length === 0)
  })
  app.quit()

  return { status: 'restarting' }
}

// Nơi lưu riêng không truy cập được → hỏi, KHÔNG âm thầm mở thư viện trống. false = thoát.
async function openDataLocation(): Promise<boolean> {
  for (;;) {
    const location = await initDataLocation()

    if (location.status === 'ok') return true

    // Chưa đọc được cài đặt (nằm trong kho dữ liệu) → theo ngôn ngữ hệ điều hành
    const text = messagesFor(systemLanguage()).system
    const choice = dialog.showMessageBoxSync({
      type: 'warning',
      message: text.dataMissingMessage,
      detail: location.path + String.fromCharCode(10, 10) + text.dataMissingDetail,
      buttons: [text.retry, text.useDefaultLocation, text.quit],
      defaultId: 0,
      cancelId: 2
    })

    if (choice === 2) return false
    if (choice === 1) forgetCustomDataDir()
  }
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

  const remembered = getWindowState().main

  mainWindow = new BrowserWindow({
    width: remembered?.width ?? 1180,
    height: remembered?.height ?? 760,
    ...(remembered ? { x: remembered.x, y: remembered.y } : {}),
    minWidth: 760,
    minHeight: 520,
    backgroundColor: '#07111f',
    show: false,
    autoHideMenuBar: true,

    // Windows / Linux: icon cửa sổ (bản cài đặt Windows lấy icon từ file .exe)
    ...(process.platform !== 'darwin' ? { icon } : {}),

    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      // Cửa sổ có nội dung bên thứ ba (khung YouTube) → bật sandbox. Preload chỉ dùng API được phép.
      sandbox: true,
      contextIsolation: true
    }
  })

  const window = mainWindow

  resetMini()
  window.on('blur', () => handleBlur(window))

  window.on('close', (event) => {
    if (!isQuitting && getSettings().closeToTray && hasTray()) {
      event.preventDefault()
      setMini(window, false)
      window.hide()
    }
  })

  // Windows đăng xuất / tắt máy: không được giữ cửa sổ lại
  window.on('query-session-end', () => {
    isQuitting = true
  })

  // Kéo / đổi kích thước bắn liên tục → ghi sau khi yên
  let rememberTimer: NodeJS.Timeout | undefined
  const scheduleRemember = (): void => {
    clearTimeout(rememberTimer)
    rememberTimer = setTimeout(() => rememberWindow(window), 400)
  }

  window.on('resize', scheduleRemember)
  window.on('move', scheduleRemember)
  window.on('close', () => {
    clearTimeout(rememberTimer)
    rememberWindow(window)
  })

  window.on('ready-to-show', () => {
    if (remembered?.maximized) window.maximize()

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
    // Nội dung bên thứ ba (trình phát YouTube) cũng gọi vào đây: chỉ chuyển https cho hệ điều hành
    if (details.url.startsWith('https://')) void shell.openExternal(details.url)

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

  // Bản thứ hai đang thoát: không đọc / ghi gì vào thư mục dữ liệu
  if (!isPrimaryInstance) return

  electronApp.setAppUserModelId(APP_USER_MODEL_ID)

  // Đọc thư viện đã lưu trước khi mở cửa sổ.
  // Playlist / thống kê đọc SAU thư viện: bài không còn trong thư viện bị bỏ.
  // Xác định kho dữ liệu TRƯỚC khi đọc bất cứ file nào
  if (!(await openDataLocation())) {
    app.quit()
    return
  }

  await initSettings()
  await initLibrary()
  await initPlaylists(hasSong)
  await initStats(hasSong)
  await initFolders()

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
      const { size } = await fs.stat(filePath)
      const headers: Record<string, string> = {
        'Content-Type': mediaContentTypes[extname(filePath).toLowerCase()] ?? 'application/octet-stream',
        'Accept-Ranges': 'bytes'
      }
      const rangeHeader = request.headers.get('range')

      if (!rangeHeader) {
        headers['Content-Length'] = String(size)

        return new Response(createFileStream(filePath, 0, size - 1), { headers })
      }

      const range = parseByteRange(rangeHeader, size)

      if (!range) {
        return new Response('Requested range is not satisfiable', {
          status: 416,
          headers: { 'Content-Range': `bytes */${size}` }
        })
      }

      headers['Content-Length'] = String(range.end - range.start + 1)
      headers['Content-Range'] = `bytes ${range.start}-${range.end}/${size}`

      return new Response(createFileStream(filePath, range.start, range.end), { status: 206, headers })
    } catch (error) {
      console.error('Failed to read authorized audio source:', error)
      return new Response('Audio source could not be read', { status: 500 })
    }
  })

  // Trình phát YouTube: trang tĩnh, và tự giới thiệu app với YouTube theo đúng tài liệu của họ
  protocol.handle(PLAYER_SCHEME, (request) => {
    if (new URL(request.url).pathname !== '/player.html') return new Response('Not found', { status: 404 })

    return new Response(PLAYER_PAGE, {
      headers: { 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': PLAYER_CSP }
    })
  })

  session.defaultSession.webRequest.onBeforeSendHeaders(
    { urls: ['https://www.youtube.com/embed/*'] },
    (details, callback) => {
      const headers = details.requestHeaders

      callback({ requestHeaders: headers.Referer ? headers : { ...headers, Referer: APP_REFERER } })
    }
  )

  // Electron mặc định ĐỒNG Ý mọi yêu cầu quyền. App chỉ cần toàn màn hình.
  session.defaultSession.setPermissionRequestHandler((_, permission, callback) => {
    callback(permission === 'fullscreen')
  })
  session.defaultSession.setPermissionCheckHandler((_, permission) => permission === 'fullscreen')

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

    return await getLibrarySongs((filePath) => available.has(filePath) || isYouTubeSong(filePath))
  })

  // Chọn FILE qua dialog → import
  ipcMain.handle('library:import', async (event) => {

    const result = await dialog.showOpenDialog({
      title: systemText().selectMusicFiles,
      properties: ['openFile', 'multiSelections'],
      filters: [
        {
          name: systemText().audioFiles,
          extensions: [...SUPPORTED_MEDIA_EXTENSIONS].map((extension) => extension.slice(1))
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

    const removed = await withLibraryLock(() => removeSongs(filePaths as string[]))

    // Bài trong thư mục theo dõi: nhớ là đã xoá, nếu không lần quét sau lại tự thêm
    await ignorePaths(removed)
    removed.forEach((filePath) => missingFiles.delete(filePath))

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
    dataPath: getDataDir(),
    customDataPath: isCustomDataDir(),
    dataMoveFailed: didMigrationFail(),
    version: app.getVersion()
  }))

  // updateSettings tự kiểm tra từng field, field lạ bị bỏ
  ipcMain.handle('settings:set', async (_, patch: unknown) => {
    const saved = await updateSettings(patch)

    refreshTray()

    return saved
  })

  // Đổi nơi lưu dữ liệu: thư mục CHỈ đến từ hộp thoại do main mở
  ipcMain.handle('data:choose', async (event): Promise<DataMoveResult> => {

    const window = BrowserWindow.fromWebContents(event.sender)
    const options: Electron.OpenDialogOptions = {
      title: systemText().chooseDataFolder,
      properties: ['openDirectory', 'createDirectory']
    }

    const result = window
      ? await dialog.showOpenDialog(window, options)
      : await dialog.showOpenDialog(options)

    if (result.canceled || result.filePaths.length === 0) return { status: 'cancelled' }

    return moveDataTo(result.filePaths[0], window)
  })

  ipcMain.handle('data:reset', (event): Promise<DataMoveResult> =>
    moveDataTo(getDefaultDataDir(), BrowserWindow.fromWebContents(event.sender))
  )

  // Lời bài hát: chỉ cho bài trong thư viện, đọc ở main
  ipcMain.handle('lyrics:get', async (_, filePath: unknown): Promise<Lyrics | null> => {
    const songPath = await getAuthorizedAudioPath(assertLibraryPath(filePath)).catch(() => null)

    return songPath ? getLyrics(songPath) : null
  })

  // Mở thư mục dữ liệu trong File Explorer — đường dẫn do MAIN quyết định, không nhận từ renderer
  ipcMain.handle('system:open-data-folder', async () => {
    await shell.openPath(getDataDir())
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

    const songs = getStoredSongs(playlist.songs).filter((song) => !isYouTubeSong(song.filePath))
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
    const audioPaths = paths.filter((filePath) => supportedMediaExtensions.has(extname(filePath).toLowerCase()))

    // 2. Import bài chưa có trong thư viện
    const importResult = await importPaths(audioPaths, event.sender)

    // 3. Đường dẫn trong M3U → đường dẫn thật trong thư viện (giữ thứ tự)
    const songs: string[] = []

    for (const filePath of audioPaths) {
      const realPath = await fs.realpath(filePath).catch(() => null)

      const songPath = realPath && findSongPath(realPath)

      if (songPath) songs.push(songPath)
    }

    const missing = paths.length - songs.length + skipped
    const name = cleanPlaylistName(basename(m3uPath, extname(m3uPath))) ?? 'Imported playlist'

    const playlist = songs.length > 0
      ? await createPlaylist(name, songs, hasSong)
      : null

    return { playlist, import: importResult, missing }
  })


  // ========================================
  // IPC: WATCHED FOLDERS, MISSING FILES, OPENED FILES
  // ========================================

  // Quét lại thư mục theo dõi (lúc mở app và nút "Quét lại") — đồng thời lập lại việc theo dõi
  ipcMain.handle('library:sync', async (): Promise<LibraryChanges> => {
    folderWatcher.watch(getWatchedFolders())

    return syncWatchedFolders()
  })

  // Tìm lại một file bị mất: người dùng chỉ chỗ mới. Các bài mất khác dời cùng thư mục được tìm luôn.
  ipcMain.handle('library:locate', async (event, filePath: unknown): Promise<LocateResult> => {

    const from = assertLibraryPath(filePath)
    const window = BrowserWindow.fromWebContents(event.sender)
    const options: Electron.OpenDialogOptions = {
      title: systemText().locateFile,
      properties: ['openFile'],
      filters: [
        {
          name: systemText().audioFiles,
          extensions: [...SUPPORTED_MEDIA_EXTENSIONS].map((extension) => extension.slice(1))
        }
      ]
    }

    const result = window
      ? await dialog.showOpenDialog(window, options)
      : await dialog.showOpenDialog(options)

    if (result.canceled || result.filePaths.length === 0) return { status: 'cancelled' }

    const to = await authorizeAudioFile(result.filePaths[0])

    // File phải đọc được như file nhạc — không gắn một bài vào file hỏng
    const readable = to !== null && await scanSong(to).then(() => true, () => false)

    if (!to || !readable) return { status: 'invalid' }

    return withLibraryLock(async (): Promise<LocateResult> => {

      // 1. File người dùng chỉ + các bài mất khác có file ở vị trí tương ứng
      const moves: PathMove[] = [{ from, to }]
      const others = getStoredFilePaths().filter((item) => item !== from && missingFiles.has(item))

      for (const candidate of suggestRelocations(from, to, others)) {
        const authorized = await authorizeAudioFile(candidate.to)

        if (authorized) moves.push({ from: candidate.from, to: authorized })
      }

      // 2. Đổi đường dẫn rồi đọc lại tag ở chỗ mới
      const applied = await relocateSongs(moves)
      const targets = applied.map((move) => move.to)
      const rescanned = await mapWithConcurrency(targets, scanSong)

      await updateScannedSongs(rescanned.flatMap((item) => (item.status === 'fulfilled' ? [item.value] : [])))
      await unignorePaths(targets)

      return { status: 'done', changes: { ...emptyChanges(), relocated: await applyMoves(applied) } }
    })
  })

  ipcMain.handle('folders:get', () => listWatchedFolders())

  // Thêm thư mục theo dõi: CHỈ qua hộp thoại. Nội dung được import ngay (có tiến độ + thông báo)
  ipcMain.handle('folders:add', async (event): Promise<ImportResult> => {

    const result = await dialog.showOpenDialog({
      title: systemText().selectMusicFolders,
      properties: ['openDirectory', 'multiSelections']
    })

    if (result.canceled) return emptyImportResult()

    const folders: string[] = []

    for (const folder of result.filePaths) {
      const realPath = await fs.realpath(folder).catch(() => null)

      if (realPath && (await fs.stat(realPath)).isDirectory()) folders.push(realPath)
    }

    await addWatchedFolders(folders)

    const imported = await importPaths(folders, event.sender)

    folderWatcher.watch(getWatchedFolders())

    return imported
  })

  ipcMain.handle('folders:remove', async (_, folder: unknown) => {

    await removeWatchedFolder(folder)
    folderWatcher.watch(getWatchedFolders())

    return listWatchedFolders()
  })

  // Giao diện lấy các file được mở bằng app (double-click). Đường dẫn đến từ dòng lệnh do hệ điều hành
  // truyền — là lựa chọn của người dùng, nên được import và cấp quyền như khi chọn qua hộp thoại.
  ipcMain.handle('files:take-opened', async (event): Promise<OpenedFiles> => {

    const opened = pendingOpenFiles
    pendingOpenFiles = []

    if (opened.length === 0) return { result: emptyImportResult(), paths: [] }

    const result = await importPaths(opened, event.sender)
    const paths: string[] = []

    for (const filePath of opened) {
      const realPath = await fs.realpath(filePath).catch(() => null)
      const songPath = realPath && findSongPath(realPath)

      if (songPath && !paths.includes(songPath)) paths.push(songPath)
    }

    return { result, paths }
  })


  ipcMain.on('window:set-mini', (event, mini: unknown) => {
    const window = BrowserWindow.fromWebContents(event.sender)

    if (window && typeof mini === 'boolean') setMini(window, mini)
  })

  // ========================================
  // IPC: ONLINE SYNC
  // Khoá bí mật chỉ đi MỘT chiều: giao diện → main. Thư mục tải về chỉ đến từ hộp thoại của main.
  // ========================================

  ipcMain.handle('sync:get-config', () => getSyncConfigView())

  // Thử kết nối trước, được mới lưu
  ipcMain.handle('sync:connect', async (_, input: unknown): Promise<SyncConnectResult> => {
    const target = parseSyncInput(input)

    if (!target) return 'invalid'

    try {
      const manifest = await getText(target, MANIFEST_KEY)

      if (manifest !== null) parseManifest(manifest)

      await saveSyncTarget(target)
      return 'ok'
    } catch (error) {
      console.error('Cannot connect to storage:', (error as Error).message)
      return syncFailure(error)
    }
  })

  ipcMain.handle('sync:disconnect', async () => {
    syncRun?.abort()
    await removeSyncTarget()
  })

  ipcMain.handle('sync:choose-folder', async (event) => {
    const window = BrowserWindow.fromWebContents(event.sender)
    const options: Electron.OpenDialogOptions = {
      title: systemText().chooseSyncFolder,
      properties: ['openDirectory', 'createDirectory']
    }
    const result = window ? await dialog.showOpenDialog(window, options) : await dialog.showOpenDialog(options)

    if (!result.canceled && result.filePaths[0]) await saveSyncFolder(result.filePaths[0])

    return getSyncConfigView()
  })

  ipcMain.handle('sync:cancel', () => {
    syncRun?.abort()
  })

  ipcMain.handle('sync:run', async (event): Promise<SyncRunResult> => {
    if (syncRun) return { status: 'busy' }

    const controller = new AbortController()
    syncRun = controller

    try {
      const target = await getSyncTarget()

      if (!target) return { status: 'not-configured' }

      let lastSent = 0
      const { added, ...report } = await runSync(target, target.folder, {
        authorize: authorizeAudioFile,
        lookupVideo,
        lock: withLibraryLock,
        signal: controller.signal,
        onProgress: (progress) => {
          const now = Date.now()

          if (now - lastSent < SYNC_PROGRESS_MS || event.sender.isDestroyed()) return

          lastSent = now
          event.sender.send('sync:progress', progress)
        }
      })

      return {
        status: 'done',
        report,
        added: await toLibrarySongs(added, (filePath) => !missingFiles.has(filePath))
      }
    } catch (error) {
      if (controller.signal.aborted) return { status: 'cancelled' }

      console.error('Sync failed:', (error as Error).message)
      const failure = syncFailure(error)

      return { status: failure === 'no-bucket' ? 'error' : failure }
    } finally {
      syncRun = null
    }
  })

  // ========================================
  // IPC: YOUTUBE LINKS
  // Renderer chỉ gửi CHỮ người dùng dán; main tự tách mã video và tự dựng mọi địa chỉ.
  // ========================================

  ipcMain.handle('links:add', async (_, input: unknown): Promise<AddLinkResult> => {

    const videoId = typeof input === 'string' && input.length <= 2000 ? parseYouTubeLink(input) : null

    if (!isVideoId(videoId)) return { status: 'invalid' }

    const filePath = youtubeSongPath(videoId)
    const toResult = async (status: 'added' | 'exists' | 'restricted'): Promise<AddLinkResult> => {
      const [song] = await toLibrarySongs(getStoredSongs([filePath]), () => true)

      return { status, song }
    }

    if (hasSong(filePath)) return toResult('exists')

    const lookup = await lookupVideo(videoId)

    if (lookup.status === 'offline' || lookup.status === 'not-found') return { status: lookup.status }

    // Cấm nhúng: vẫn lưu link (mở được trên YouTube), tên tạm để người dùng đổi
    const info = lookup.status === 'ok'
      ? lookup.info
      : { title: `YouTube ${videoId}`, author: null, thumbnail: null }

    await withLibraryLock(() => addLinkSong(videoId, info))

    return toResult(lookup.status === 'ok' ? 'added' : 'restricted')
  })

  // Sửa tên / nghệ sĩ / album trong thư viện (không ghi vào file). Tên bài chỉ sửa khi chọn MỘT bài.
  ipcMain.handle('library:edit-songs', async (_, filePaths: unknown, changes: unknown) => {

    const paths = libraryPathList(filePaths)
    const data = (changes && typeof changes === 'object' ? changes : {}) as Record<string, unknown>
    const text = (value: unknown): string | undefined =>
      typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, 300) : undefined

    const edited = await withLibraryLock(() => editSongs(paths, {
      title: paths.length === 1 ? text(data.title) : undefined,
      artist: text(data.artist),
      album: text(data.album)
    }))

    return toLibrarySongs(edited, (filePath) => !missingFiles.has(filePath))
  })

  ipcMain.handle('links:set-duration', async (_, filePath: unknown, duration: unknown) => {
    if (typeof duration !== 'number' || !(duration > 0 && duration < 7 * 24 * 3600)) return

    const songPath = assertLibraryPath(filePath)

    await withLibraryLock(() => setLinkDuration(songPath, duration))
  })

  ipcMain.handle('links:open', async (_, filePath: unknown) => {
    const videoId = youtubeIdOf(assertLibraryPath(filePath))

    if (videoId) await shell.openExternal(watchUrl(videoId))
  })


  // ========================================
  // IPC: PLAYBACK
  // ========================================

  // Renderer receives an opaque internal URL instead of direct file:// access.
  ipcMain.handle('music:get-audio-source', async (_, filePath: string) => {
    const authorizedPath = await getAuthorizedAudioPath(filePath)
    const token = randomUUID()

    audioSources.set(token, authorizedPath)

    // Cùng lúc cần tối đa 3 nguồn: bài đang phát, bài đang fade ra, bài nạp sẵn.
    // Token cũ hơn hết hiệu lực (Map giữ thứ tự thêm vào) — không để Map phình mãi.
    for (const old of [...audioSources.keys()].slice(0, -MAX_AUDIO_TOKENS)) {
      audioSources.delete(old)
    }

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

      lastStatus = status
      refreshTray()

      const decision = decideNotification(notifiedSong, status, {
        enabled: getSettings().notifications,
        focused: window.isFocused()
      })

      notifiedSong = decision.key

      if (decision.show) showSongNotification(status, showMainWindow)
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
  refreshTray()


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

  folderWatcher.close()

  if (process.platform !== 'darwin') {
    app.quit()
  }

})
