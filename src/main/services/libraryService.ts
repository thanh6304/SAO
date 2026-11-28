import { createHash } from 'node:crypto'
import { promises as fs } from 'node:fs'
import { basename, join } from 'node:path'

import type {
  ArtworkSource,
  ArtworkStatus,
  LibrarySong,
  SongMetadata
} from '../../shared/types'
import { isYouTubeSong, youtubeSongPath } from '../../shared/youtube'
import { getDataDir } from './dataLocationService'
import { pathKey, type PathMove } from './pathUtils'

// ========================================
// 1. STORAGE LAYOUT
// ========================================
//
// userData/
// ├── library.json          danh sách bài + metadata (KHÔNG chứa ảnh)
// └── artwork/<sha1>.jpg    ảnh bìa, đặt tên theo hash nội dung
//
// Ảnh tách khỏi JSON: base64 nhét vào JSON làm file phình rất nhanh.
// Đặt tên theo hash: cả album dùng chung một ảnh chỉ lưu một file.

const LIBRARY_VERSION = 1

// Giới hạn ảnh lưu vào cache
const MAX_ARTWORK_BYTES = 5 * 1024 * 1024

const ARTWORK_EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif'
}

const EXTENSION_TYPES: Record<string, string> = Object.fromEntries(
  Object.entries(ARTWORK_EXTENSIONS).map(([type, extension]) => [extension, type])
)

// Tên file ảnh hợp lệ — chặn path traversal nếu library.json bị sửa tay
const ARTWORK_FILE_PATTERN = /^[0-9a-f]{40}\.(jpg|png|webp|gif)$/

function getLibraryPath(): string {
  return join(getDataDir(), 'library.json')
}

function getArtworkDir(): string {
  return join(getDataDir(), 'artwork')
}

// ========================================
// 2. STORED DATA
// ========================================

// Dạng lưu trên đĩa của một bài
export interface StoredSong {
  filePath: string
  fileName: string
  title: string
  artist: string
  album: string
  duration: number | null
  format: string

  albumArtist: string | null
  trackNumber: number | null
  discNumber: number | null
  year: number | null
  genre: string | null
  hasVideo: boolean
  trackGain: number | null
  albumGain: number | null

  artworkSource: ArtworkSource
  artworkFile: string | null
  artworkStatus: ArtworkStatus

  // Dấu vết file lúc đọc metadata — đổi thì đọc lại (tag bị sửa bằng app khác).
  // null = bản ghi cũ trước Phase 5, chưa có → sẽ được đọc lại một lần.
  fileSize: number | null
  fileModifiedAt: number | null

  // Người dùng đã tự sửa tên / nghệ sĩ / album → đọc lại tag không được ghi đè
  edited?: boolean

  addedAt: number
}

// Kích thước + thời điểm sửa file, dùng để phát hiện file thay đổi
export interface FileStamp {
  size: number
  modifiedAt: number
}

// Metadata vừa đọc + dấu vết file tại thời điểm đọc
export interface ScannedSong {
  metadata: SongMetadata
  stamp: FileStamp
}

interface LibraryFile {
  version: number
  songs: StoredSong[]
}

// Thư viện trong bộ nhớ — nguồn sự thật duy nhất
let songs: StoredSong[] = []

// ========================================
// 3. VALIDATION
// ========================================

function isString(value: unknown): value is string {
  return typeof value === 'string'
}

function optionalText(value: unknown): string | null {
  return isString(value) && value.trim() ? value : null
}

function optionalNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

// Kiểm tra từng bài đọc từ JSON — file có thể bị hỏng hoặc sửa tay
function parseStoredSong(value: unknown): StoredSong | null {

  if (!value || typeof value !== 'object') {
    return null
  }

  const song = value as Record<string, unknown>

  if (
    !isString(song.filePath) ||
    !isString(song.fileName) ||
    !isString(song.title) ||
    !isString(song.artist) ||
    !isString(song.album) ||
    !isString(song.format)
  ) {
    return null
  }

  const duration =
    typeof song.duration === 'number' && Number.isFinite(song.duration)
      ? song.duration
      : null

  const artworkFile =
    isString(song.artworkFile) && ARTWORK_FILE_PATTERN.test(song.artworkFile)
      ? song.artworkFile
      : null

  const artworkSource: ArtworkSource =
    artworkFile && (song.artworkSource === 'embedded' || song.artworkSource === 'online' || song.artworkSource === 'custom')
      ? song.artworkSource
      : 'none'

  const artworkStatus: ArtworkStatus = artworkFile
    ? 'done'
    : song.artworkStatus === 'not-found'
      ? 'not-found'
      : 'pending'

  return {
    filePath: song.filePath,
    fileName: song.fileName,
    title: song.title,
    artist: song.artist,
    album: song.album,
    duration,
    format: song.format,

    albumArtist: optionalText(song.albumArtist),
    trackNumber: optionalNumber(song.trackNumber),
    discNumber: optionalNumber(song.discNumber),
    year: optionalNumber(song.year),
    genre: optionalText(song.genre),
    hasVideo: song.hasVideo === true,
    trackGain: optionalNumber(song.trackGain),
    albumGain: optionalNumber(song.albumGain),

    artworkSource,
    artworkFile,
    artworkStatus,

    // Bản ghi lưu trước Phase 11 chưa đọc ReplayGain → bỏ dấu vết để lần refresh đọc lại file một lần
    fileSize: song.trackGain === undefined ? null : optionalNumber(song.fileSize),
    fileModifiedAt: optionalNumber(song.fileModifiedAt),

    edited: song.edited === true,

    addedAt: typeof song.addedAt === 'number' ? song.addedAt : Date.now()
  }
}

// ========================================
// 4. ARTWORK CACHE
// ========================================

interface ParsedImage {
  mimeType: string
  data: Buffer
}

// Tách data URL thành MIME type + dữ liệu, chỉ nhận định dạng ảnh cho phép
export function parseImageDataUrl(dataUrl: string): ParsedImage | null {

  const match = /^data:(image\/[a-z+.-]+);base64,([A-Za-z0-9+/]+={0,2})$/.exec(dataUrl)

  if (!match) {
    return null
  }

  // music-metadata đôi khi trả "image/jpg"
  const mimeType = match[1] === 'image/jpg'
    ? 'image/jpeg'
    : match[1]

  if (!ARTWORK_EXTENSIONS[mimeType]) {
    return null
  }

  const data = Buffer.from(match[2], 'base64')

  if (data.byteLength === 0 || data.byteLength > MAX_ARTWORK_BYTES) {
    return null
  }

  return { mimeType, data }
}

// Nhận dạng ảnh theo MAGIC BYTES — không tin đuôi file người dùng chọn
export function detectImageType(data: Uint8Array): string | null {

  const startsWith = (bytes: number[], offset = 0): boolean =>
    data.length >= offset + bytes.length && bytes.every((byte, index) => data[offset + index] === byte)

  if (startsWith([0xff, 0xd8, 0xff])) return 'image/jpeg'
  if (startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'image/png'
  if (startsWith([0x47, 0x49, 0x46, 0x38])) return 'image/gif'

  // RIFF....WEBP
  if (startsWith([0x52, 0x49, 0x46, 0x46]) && startsWith([0x57, 0x45, 0x42, 0x50], 8)) return 'image/webp'

  return null
}

// Dữ liệu ảnh thô (đọc từ file) → ParsedImage; sai định dạng / quá lớn → null
export function parseImageData(data: Buffer): ParsedImage | null {

  const mimeType = detectImageType(data)

  if (!mimeType || data.byteLength === 0 || data.byteLength > MAX_ARTWORK_BYTES) {
    return null
  }

  return { mimeType, data }
}

// Ghi ảnh vào cache, trả về tên file (đã tồn tại thì không ghi lại)
async function saveArtwork(source: string | ParsedImage): Promise<string | null> {

  const image = typeof source === 'string' ? parseImageDataUrl(source) : source

  if (!image) {
    return null
  }

  const hash = createHash('sha1').update(image.data).digest('hex')
  const fileName = `${hash}.${ARTWORK_EXTENSIONS[image.mimeType]}`
  const filePath = join(getArtworkDir(), fileName)

  try {
    await fs.access(filePath)
  } catch {
    await fs.mkdir(getArtworkDir(), { recursive: true })
    await fs.writeFile(filePath, image.data)
  }

  return fileName
}

// ========================================
// 4b. PROTOCOL sao-artwork://
// Giao diện tải ảnh bìa qua URL thay vì nhận base64 (xem index.ts: protocol.handle)
// ========================================

export const ARTWORK_PROTOCOL = 'sao-artwork'

// Tên file đã kiểm tra → URL. Host cố định "art" (scheme "standard" bắt buộc có host).
export function artworkUrlFor(fileName: string): string {
  return `${ARTWORK_PROTOCOL}://art/${fileName}`
}

// URL từ request → đường dẫn file trong cache + MIME type.
// CHỈ nhận đúng dạng <sha1>.<ext> — không có "..", không có "/" → không thoát ra ngoài cache được.
export function resolveArtworkRequest(url: string): { filePath: string; mimeType: string } | null {
  let fileName: string

  try {
    const parsed = new URL(url)

    if (parsed.hostname !== 'art') return null

    fileName = decodeURIComponent(parsed.pathname.replace(/^\//, ''))
  } catch {
    return null
  }

  if (!ARTWORK_FILE_PATTERN.test(fileName)) return null

  const mimeType = EXTENSION_TYPES[fileName.split('.').pop() ?? '']

  return mimeType ? { filePath: join(getArtworkDir(), fileName), mimeType } : null
}

// Xoá ảnh không còn bài nào dùng
async function removeOrphanArtwork(fileNames: Iterable<string>): Promise<void> {

  const inUse = new Set(
    songs
      .map((song) => song.artworkFile)
      .filter((fileName): fileName is string => fileName !== null)
  )

  for (const fileName of fileNames) {
    if (inUse.has(fileName) || !ARTWORK_FILE_PATTERN.test(fileName)) {
      continue
    }

    await fs.rm(join(getArtworkDir(), fileName), { force: true })
  }
}

// ========================================
// 5. PERSISTENCE
// ========================================

// Hàng đợi ghi: các lần lưu chạy nối tiếp, không ghi chồng lên nhau
let writeQueue: Promise<void> = Promise.resolve()

// Ghi an toàn: ghi ra file tạm rồi rename
// Nếu app crash giữa chừng, library.json cũ vẫn còn nguyên
function persist(): Promise<void> {

  const snapshot: LibraryFile = {
    version: LIBRARY_VERSION,
    songs: songs.map((song) => ({ ...song }))
  }

  const write = writeQueue.then(async () => {
    const libraryPath = getLibraryPath()
    const tempPath = `${libraryPath}.tmp`

    await fs.mkdir(getDataDir(), { recursive: true })
    await fs.writeFile(tempPath, JSON.stringify(snapshot, null, 2), 'utf8')
    await fs.rename(tempPath, libraryPath)
  })

  writeQueue = write.catch((error) => {
    console.error('Failed to save library:', error)
  })

  return write
}

// Đọc thư viện khi khởi động app
export async function initLibrary(): Promise<void> {

  const libraryPath = getLibraryPath()

  let raw: string

  try {
    raw = await fs.readFile(libraryPath, 'utf8')
  } catch {
    // Lần chạy đầu tiên: chưa có file
    songs = []
    return
  }

  try {
    const data = JSON.parse(raw) as Partial<LibraryFile>

    const parsed = Array.isArray(data.songs)
      ? data.songs.map(parseStoredSong)
      : []

    // Bỏ bài hỏng và bài trùng đường dẫn
    const seen = new Set<string>()

    songs = parsed.filter((song): song is StoredSong => {
      if (!song || seen.has(song.filePath)) return false

      seen.add(song.filePath)
      return true
    })

  } catch (error) {

    // File hỏng: giữ bản sao để không mất dữ liệu, rồi bắt đầu thư viện trống
    const backupPath = `${libraryPath}.corrupt-${Date.now()}`

    console.error(`Library file is corrupt, moved to ${backupPath}:`, error)

    await fs.rename(libraryPath, backupPath).catch(() => undefined)
    songs = []
  }
}

// ========================================
// 6. QUERIES
// ========================================

export function getStoredFilePaths(): string[] {
  return songs.map((song) => song.filePath)
}

export function hasSong(filePath: string): boolean {
  return songs.some((song) => song.filePath === filePath)
}

// Dấu vết file lúc đọc metadata lần trước (null = chưa có)
export function getAllStored(): readonly StoredSong[] {
  return songs
}

// Khoá so sánh → đường dẫn đang lưu. Dựng lại khi mảng songs được thay
let pathIndex: { source: StoredSong[]; map: Map<string, string> } | null = null

// Bài đã có trong thư viện, KHÔNG phân biệt hoa / thường trên Windows
export function findSongPath(filePath: string): string | null {
  if (pathIndex?.source !== songs) {
    pathIndex = { source: songs, map: new Map(songs.map((song) => [pathKey(song.filePath), song.filePath])) }
  }

  return pathIndex.map.get(pathKey(filePath)) ?? null
}

// Đổi đường dẫn của bài (file bị dời / đổi tên). Giữ nguyên ảnh bìa, ngày thêm.
// Đích đã là một bài khác trong thư viện → gộp: bỏ bản ghi cũ, giữ bản ở đích.
// Trả về các lần đổi thực sự đã làm. `to` PHẢI là đường dẫn main tự xác minh.
export async function relocateSongs(moves: PathMove[]): Promise<PathMove[]> {
  const applied: PathMove[] = []
  const replacedArtwork: string[] = []

  // Tra cứu bằng Map: dời cả thư mục vài nghìn bài không được thành vòng lặp lồng nhau
  const byPath = new Map(songs.map((song) => [song.filePath, song]))
  const byKey = new Map(songs.map((song) => [pathKey(song.filePath), song]))
  const dropped = new Set<StoredSong>()

  for (const { from, to } of moves) {
    const source = byPath.get(from)

    if (!source || from === to) continue

    const found = byKey.get(pathKey(to))
    const target = found === source ? undefined : found

    if (target) {
      // Ảnh người dùng tự chọn đi theo bài
      if (source.artworkSource === 'custom' && target.artworkSource !== 'custom') {
        if (target.artworkFile) replacedArtwork.push(target.artworkFile)

        target.artworkFile = source.artworkFile
        target.artworkSource = 'custom'
        target.artworkStatus = 'done'
      }

      if (source.artworkFile) replacedArtwork.push(source.artworkFile)

      dropped.add(source)
      applied.push({ from, to: target.filePath })
    } else {
      byKey.delete(pathKey(from))
      source.filePath = to
      source.fileName = basename(to)
      byKey.set(pathKey(to), source)
      applied.push({ from, to })
    }
  }

  if (applied.length === 0) return []

  // Mảng MỚI: chỉ mục của findSongPath dựng lại
  songs = songs.filter((song) => !dropped.has(song))
  await persist()
  await removeOrphanArtwork(replacedArtwork)

  return applied
}

export function getStoredStamp(filePath: string): FileStamp | null {
  const song = songs.find((item) => item.filePath === filePath)

  if (!song || song.fileSize === null || song.fileModifiedAt === null) {
    return null
  }

  return { size: song.fileSize, modifiedAt: song.fileModifiedAt }
}

export function getStoredSongs(filePaths: string[]): StoredSong[] {
  const wanted = new Set(filePaths)

  return songs.filter((song) => wanted.has(song.filePath))
}

// Chuyển dữ liệu lưu trữ thành dạng gửi cho renderer
export async function toLibrarySongs(
  storedSongs: StoredSong[],
  isAvailable: (filePath: string) => boolean
): Promise<LibrarySong[]> {

  // Ảnh gửi dưới dạng URL (sao-artwork://), KHÔNG đọc file thành base64.
  // Chỉ cần biết file ảnh còn trong cache không: đọc danh sách thư mục MỘT lần.
  const existingArtwork = new Set(await fs.readdir(getArtworkDir()).catch(() => [] as string[]))

  return storedSongs.map((song): LibrarySong => {

    const artworkUrl = song.artworkFile && existingArtwork.has(song.artworkFile)
      ? artworkUrlFor(song.artworkFile)
      : null

    const hasArtwork = artworkUrl !== null

    return {
      filePath: song.filePath,
      fileName: song.fileName,
      title: song.title,
      artist: song.artist,
      album: song.album,
      duration: song.duration,
      format: song.format,

      albumArtist: song.albumArtist,
      trackNumber: song.trackNumber,
      discNumber: song.discNumber,
      year: song.year,
      genre: song.genre,
      hasVideo: song.hasVideo,
      trackGain: song.trackGain,
      albumGain: song.albumGain,

      artworkUrl,
      artworkSource: hasArtwork ? song.artworkSource : 'none',
      artworkStatus: hasArtwork
        ? 'done'
        : song.artworkStatus === 'not-found' ? 'not-found' : 'pending',

      available: isAvailable(song.filePath),
      addedAt: song.addedAt
    }
  })
}

export async function getLibrarySongs(
  isAvailable: (filePath: string) => boolean
): Promise<LibrarySong[]> {
  return toLibrarySongs(songs, isAvailable)
}

// ========================================
// 7. MUTATIONS
// ========================================

// Các field lấy thẳng từ metadata (dùng chung cho thêm mới và đọc lại)
function metadataFields(metadata: SongMetadata, stamp: FileStamp): Pick<
  StoredSong,
  'fileName' | 'title' | 'artist' | 'album' | 'duration' | 'format' | 'albumArtist' |
  'trackNumber' | 'discNumber' | 'year' | 'genre' | 'hasVideo' | 'trackGain' | 'albumGain' | 'fileSize' | 'fileModifiedAt'
> {
  return {
    fileName: metadata.fileName,
    title: metadata.title,
    artist: metadata.artist,
    album: metadata.album,
    duration: metadata.duration,
    format: metadata.format,

    albumArtist: metadata.albumArtist,
    trackNumber: metadata.trackNumber,
    discNumber: metadata.discNumber,
    year: metadata.year,
    genre: metadata.genre,
    hasVideo: metadata.hasVideo,
    trackGain: metadata.trackGain,
    albumGain: metadata.albumGain,

    fileSize: stamp.size,
    fileModifiedAt: stamp.modifiedAt
  }
}

// Thêm bài mới, bỏ qua bài đã có. Trả về những bài thực sự được thêm.
export async function addSongs(
  scanned: ScannedSong[]
): Promise<StoredSong[]> {

  const added: StoredSong[] = []
  const known = new Set(songs.map((song) => song.filePath))

  for (const { metadata, stamp } of scanned) {

    if (known.has(metadata.filePath)) {
      continue
    }

    known.add(metadata.filePath)

    // Ảnh nhúng cũng lưu vào cache, để lần sau không phải đọc lại file nhạc
    const artworkFile = metadata.artworkDataUrl
      ? await saveArtwork(metadata.artworkDataUrl)
      : null

    added.push({
      filePath: metadata.filePath,
      ...metadataFields(metadata, stamp),

      artworkSource: artworkFile ? metadata.artworkSource : 'none',
      artworkFile,
      artworkStatus: artworkFile ? 'done' : 'pending',

      addedAt: Date.now()
    })
  }

  if (added.length > 0) {
    songs = [...songs, ...added]
    await persist()
  }

  return added
}

// Cập nhật bài đã có sau khi đọc lại file (tag bị sửa bằng app khác).
// Ảnh bìa: file có ảnh nhúng → dùng ảnh nhúng; ảnh nhúng bị gỡ khỏi file → bỏ ảnh;
// ảnh online người dùng đã chọn → giữ nguyên.
export async function updateScannedSongs(
  scanned: ScannedSong[]
): Promise<StoredSong[]> {

  const updated: StoredSong[] = []
  const replacedArtwork: string[] = []

  for (const { metadata, stamp } of scanned) {

    const song = songs.find((item) => item.filePath === metadata.filePath)

    if (!song) continue

    const kept = song.edited
      ? { title: song.title, artist: song.artist, album: song.album, albumArtist: song.albumArtist }
      : null

    Object.assign(song, metadataFields(metadata, stamp), kept)

    const previousFile = song.artworkFile

    // Ảnh người dùng tự chọn: giữ nguyên dù file nhạc có / mất ảnh nhúng
    if (song.artworkSource === 'custom') {
      // không đổi ảnh
    } else if (metadata.artworkDataUrl) {
      const artworkFile = await saveArtwork(metadata.artworkDataUrl)

      if (artworkFile) {
        song.artworkFile = artworkFile
        song.artworkSource = 'embedded'
        song.artworkStatus = 'done'
      }
    } else if (song.artworkSource === 'embedded') {
      song.artworkFile = null
      song.artworkSource = 'none'
      song.artworkStatus = 'pending'
    }

    if (previousFile && previousFile !== song.artworkFile) {
      replacedArtwork.push(previousFile)
    }

    updated.push(song)
  }

  if (updated.length > 0) {
    await persist()
    await removeOrphanArtwork(replacedArtwork)
  }

  return updated
}

// Gán ảnh bìa cho một bài
export async function setSongArtwork(
  filePath: string,
  dataUrl: string,
  source: ArtworkSource
): Promise<boolean> {

  const song = songs.find((item) => item.filePath === filePath)

  if (!song) {
    return false
  }

  const artworkFile = await saveArtwork(dataUrl)

  if (!artworkFile) {
    return false
  }

  const previousFile = song.artworkFile

  song.artworkFile = artworkFile
  song.artworkSource = source
  song.artworkStatus = 'done'

  await persist()

  if (previousFile && previousFile !== artworkFile) {
    await removeOrphanArtwork([previousFile])
  }

  return true
}

// Bài từ link YouTube: không có file. Ảnh thu nhỏ lưu vào cache như ảnh bìa thường.
export async function addLinkSong(
  videoId: string,
  info: { title: string; author: string | null; thumbnail: Buffer | null }
): Promise<StoredSong> {

  const filePath = youtubeSongPath(videoId)
  const existing = songs.find((song) => song.filePath === filePath)

  if (existing) return existing

  const image = info.thumbnail ? parseImageData(info.thumbnail) : null
  const artworkFile = image ? await saveArtwork(image) : null

  const song: StoredSong = {
    filePath,
    fileName: '',
    title: info.title,
    artist: info.author ?? 'Unknown',
    album: 'Unknown',
    duration: null,
    format: 'YouTube',
    albumArtist: null,
    trackNumber: null,
    discNumber: null,
    year: null,
    genre: null,
    hasVideo: true,
    trackGain: null,
    albumGain: null,
    artworkSource: artworkFile ? 'online' : 'none',
    artworkFile,
    artworkStatus: artworkFile ? 'done' : 'not-found',
    fileSize: null,
    fileModifiedAt: null,
    addedAt: Date.now()
  }

  songs = [...songs, song]
  await persist()

  return song
}

export interface SongEdit {
  title?: string
  artist?: string
  album?: string
}

// Người dùng sửa thông tin. CHỈ lưu trong thư viện, không ghi vào file nhạc.
export async function editSongs(filePaths: string[], changes: SongEdit): Promise<StoredSong[]> {
  const targets = new Set(filePaths)
  const edited = songs.filter((song) => targets.has(song.filePath))

  for (const song of edited) {
    if (changes.title !== undefined) song.title = changes.title || song.title
    if (changes.album !== undefined) song.album = changes.album || 'Unknown'

    if (changes.artist !== undefined) {
      song.artist = changes.artist || 'Unknown'
      // Gom nhóm ưu tiên album artist → phải bỏ, nếu không bài vẫn nằm dưới nghệ sĩ cũ
      song.albumArtist = null
    }

    song.edited = true
  }

  if (edited.length > 0) await persist()

  return edited
}

// Thời lượng của link chỉ biết sau khi trình phát nạp video
export async function setLinkDuration(filePath: string, duration: number): Promise<void> {
  const song = songs.find((item) => item.filePath === filePath)

  if (!song || !isYouTubeSong(filePath) || song.duration === duration) return

  song.duration = duration
  await persist()
}

// Người dùng chọn file ảnh trên máy cho một / nhiều bài.
// Lưu ảnh MỘT lần (tên theo hash), ghi library.json MỘT lần. Trả URL ảnh, hoặc null nếu ảnh không hợp lệ.
export async function setCustomArtwork(
  filePaths: string[],
  data: Buffer
): Promise<{ artworkUrl: string; filePaths: string[] } | null> {

  const image = parseImageData(data)

  if (!image) {
    return null
  }

  const targets = new Set(filePaths)
  const affected = songs.filter((song) => targets.has(song.filePath))

  if (affected.length === 0) {
    return null
  }

  const artworkFile = await saveArtwork(image)

  if (!artworkFile) {
    return null
  }

  const replaced: string[] = []

  for (const song of affected) {
    if (song.artworkFile && song.artworkFile !== artworkFile) replaced.push(song.artworkFile)

    song.artworkFile = artworkFile
    song.artworkSource = 'custom'
    song.artworkStatus = 'done'
  }

  await persist()
  await removeOrphanArtwork(replaced)

  return { artworkUrl: artworkUrlFor(artworkFile), filePaths: affected.map((song) => song.filePath) }
}

// Ghi nhận không có ảnh (không tìm thấy hoặc người dùng từ chối)
export async function markArtworkNotFound(
  filePath: string
): Promise<void> {

  const song = songs.find((item) => item.filePath === filePath)

  if (!song || song.artworkFile) {
    return
  }

  song.artworkStatus = 'not-found'

  await persist()
}

// Xoá bài khỏi thư viện (KHÔNG xoá file nhạc trên ổ đĩa)
export async function removeSongs(
  filePaths: string[]
): Promise<string[]> {

  const targets = new Set(filePaths)

  const removed = songs.filter((song) => targets.has(song.filePath))

  if (removed.length === 0) {
    return []
  }

  songs = songs.filter((song) => !targets.has(song.filePath))

  await persist()

  await removeOrphanArtwork(
    removed
      .map((song) => song.artworkFile)
      .filter((fileName): fileName is string => fileName !== null)
  )

  return removed.map((song) => song.filePath)
}
