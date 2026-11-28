import { createHash } from 'node:crypto'
import { createReadStream, promises as fs } from 'node:fs'
import { basename, extname, join } from 'node:path'

import type { SyncProgress, SyncReport } from '../../shared/types'
import { isVideoId, youtubeIdOf } from '../../shared/youtube'
import { getDataDir } from './dataLocationService'
import {
  addLinkSong,
  addSongs,
  editSongs,
  findSongPath,
  getAllStored,
  type StoredSong
} from './libraryService'
import { getText, getToFile, putFile, putText, type S3Target } from './s3Client'
import { scanSong, SUPPORTED_MEDIA_EXTENSIONS } from './scanService'
import type { VideoLookup } from './youtubeService'

// ========================================
// ĐỒNG BỘ ONLINE
//
// Trên kho:
//   sao-library.json        danh sách bài
//   files/<sha256><đuôi>    nội dung file, đặt tên theo mã băm → một bài chỉ tải lên một lần
//
// Quy tắc:
// - Máy có mà kho chưa có → tải lên. Kho có mà máy chưa TỪNG có → tải về.
// - Xoá không lan: xoá ở một máy không xoá trên kho, và máy đó không tải lại (nhờ `known`).
// - Danh sách trên kho là dữ liệu KHÔNG TIN CẬY: kiểm tra từng field, làm sạch tên file, nội dung tải
//   về phải khớp mã băm VÀ đọc được như file nhạc.
// ========================================

export const MANIFEST_KEY = 'sao-library.json'

const MAX_ENTRIES = 50_000
const MAX_FILE_BYTES = 5 * 1024 * 1024 * 1024

export interface RemoteSong {
  // sha256 của nội dung, hoặc "youtube:<videoId>"
  id: string
  fileName: string
  size: number
  title: string
  artist: string
  album: string
  edited: boolean
  addedAt: number
}

const SHA256 = /^[0-9a-f]{64}$/

// ========================================
// 1. HÀM THUẦN
// ========================================

// Tên file an toàn trên Windows, hoặc null nếu đuôi không phải nhạc / video được hỗ trợ
export function safeFileName(input: string): string | null {
  const forbidden = '<>:"/|?*' + String.fromCharCode(92)
  const cleaned = Array.from(input)
    .map((char) => (char.charCodeAt(0) < 32 || forbidden.includes(char) ? '_' : char))
    .join('')

  const extension = extname(cleaned).toLowerCase()

  if (!SUPPORTED_MEDIA_EXTENSIONS.has(extension)) return null

  // Bỏ dấu chấm / khoảng trắng đầu cuối, giới hạn độ dài
  let stem = cleaned.slice(0, -extension.length).slice(0, 120)

  while (stem.startsWith('.') || stem.startsWith(' ')) stem = stem.slice(1)
  while (stem.endsWith('.') || stem.endsWith(' ')) stem = stem.slice(0, -1)

  // Tên thiết bị của Windows (CON, NUL, COM1...) không đặt được cho file
  if (/^(con|prn|aux|nul|com[0-9]|lpt[0-9])([.]|$)/i.test(stem)) stem = `_${stem}`

  return `${stem || 'song'}${extension}`
}

function parseRemoteSong(value: unknown): RemoteSong | null {
  const data = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>
  const text = (item: unknown): string => (typeof item === 'string' ? item.slice(0, 300) : '')
  const id = text(data.id)
  const isLink = youtubeIdOf(id) !== null

  if (!isLink && !SHA256.test(id)) return null

  const fileName = isLink ? '' : safeFileName(text(data.fileName))
  const size = isLink ? 0 : data.size

  if (fileName === null || !Number.isInteger(size) || (size as number) < 0 || (size as number) > MAX_FILE_BYTES) {
    return null
  }

  return {
    id,
    fileName,
    size: size as number,
    title: text(data.title) || fileName || 'YouTube',
    artist: text(data.artist) || 'Unknown',
    album: text(data.album) || 'Unknown',
    edited: data.edited === true,
    addedAt: typeof data.addedAt === 'number' ? data.addedAt : 0
  }
}

// Danh sách trên kho. Không đọc được → NÉM LỖI (không được coi là trống rồi ghi đè lên).
export function parseManifest(text: string): RemoteSong[] {
  const data = JSON.parse(text) as { version?: unknown; songs?: unknown }

  if (data?.version !== 1 || !Array.isArray(data.songs)) {
    throw new Error('Unknown manifest format')
  }

  const byId = new Map<string, RemoteSong>()

  for (const item of data.songs.slice(0, MAX_ENTRIES)) {
    const song = parseRemoteSong(item)

    if (song) byId.set(song.id, song)
  }

  return [...byId.values()]
}

export const objectKey = (song: Pick<RemoteSong, 'id' | 'fileName'>): string =>
  `files/${song.id}${extname(song.fileName).toLowerCase()}`

// ========================================
// 2. TRẠNG THÁI CỦA MÁY NÀY
// <kho dữ liệu>/sync-index.json: mã băm đã tính + các bài máy này từng có (theo từng kho online)
// ========================================

interface SyncIndex {
  hashes: Record<string, { size: number; modifiedAt: number; hash: string }>
  known: Record<string, string[]>
}

const indexPath = (): string => join(getDataDir(), 'sync-index.json')

async function loadIndex(): Promise<SyncIndex> {
  try {
    const data = JSON.parse(await fs.readFile(indexPath(), 'utf8')) as Partial<SyncIndex>

    return { hashes: data.hashes ?? {}, known: data.known ?? {} }
  } catch {
    return { hashes: {}, known: {} }
  }
}

async function saveIndex(index: SyncIndex): Promise<void> {
  const temp = `${indexPath()}.tmp`

  await fs.writeFile(temp, JSON.stringify(index), 'utf8')
  await fs.rename(temp, indexPath())
}

async function hashFile(filePath: string, signal?: AbortSignal): Promise<string> {
  const hash = createHash('sha256')

  for await (const chunk of createReadStream(filePath, { signal })) hash.update(chunk as Buffer)

  return hash.digest('hex')
}

// ========================================
// 3. CHẠY MỘT LƯỢT ĐỒNG BỘ
// ========================================

export interface SyncDeps {
  authorize: (filePath: string) => Promise<string | null>
  lookupVideo: (videoId: string) => Promise<VideoLookup>
  lock: <T>(task: () => Promise<T>) => Promise<T>
  onProgress: (progress: SyncProgress) => void
  signal: AbortSignal
}

export interface SyncOutcome extends SyncReport {
  added: StoredSong[]
}

interface LocalSong {
  entry: RemoteSong
  filePath: string
}

async function listLocal(index: SyncIndex, deps: SyncDeps): Promise<LocalSong[]> {
  const stored = [...getAllStored()]
  const result: LocalSong[] = []

  for (const [position, song] of stored.entries()) {
    deps.signal.throwIfAborted()
    deps.onProgress({ phase: 'checking', done: position, total: stored.length, name: song.title })

    const entry = {
      title: song.title,
      artist: song.artist,
      album: song.album,
      edited: song.edited === true,
      addedAt: song.addedAt
    }

    if (youtubeIdOf(song.filePath)) {
      result.push({ filePath: song.filePath, entry: { ...entry, id: song.filePath, fileName: '', size: 0 } })
      continue
    }

    const stats = await fs.stat(song.filePath).catch(() => null)
    const fileName = safeFileName(basename(song.filePath))

    // File đang mất (ổ rút...) → bỏ qua lượt này
    if (!stats?.isFile() || !fileName || stats.size > MAX_FILE_BYTES) continue

    const modifiedAt = Math.round(stats.mtimeMs)
    let cached = index.hashes[song.filePath]

    // Chỉ băm lại khi file đổi
    if (!cached || cached.size !== stats.size || cached.modifiedAt !== modifiedAt) {
      cached = { size: stats.size, modifiedAt, hash: await hashFile(song.filePath, deps.signal) }
      index.hashes[song.filePath] = cached
    }

    result.push({ filePath: song.filePath, entry: { ...entry, id: cached.hash, fileName, size: stats.size } })
  }

  return result
}

// Tên chưa có file nào dùng trong thư mục tải về
async function freePath(folder: string, fileName: string): Promise<string> {
  const extension = extname(fileName)
  const stem = fileName.slice(0, -extension.length)

  for (let number = 1; ; number++) {
    const candidate = join(folder, number === 1 ? fileName : `${stem} (${number})${extension}`)

    if (!(await fs.stat(candidate).catch(() => null))) return candidate
  }
}

async function downloadFile(
  target: S3Target,
  folder: string,
  song: RemoteSong,
  onBytes: (bytes: number) => void,
  deps: SyncDeps
): Promise<StoredSong> {

  await fs.mkdir(folder, { recursive: true })

  const destination = await freePath(folder, song.fileName)
  const partial = `${destination}.${process.pid}.part`

  await fs.rm(partial, { force: true })

  try {
    const received = await getToFile(target, objectKey(song), partial, song.size, onBytes, deps.signal)

    if (received.sha256 !== song.id || received.size !== song.size) {
      throw new Error('Downloaded content does not match')
    }

    await fs.rename(partial, destination)
  } catch (error) {
    await fs.rm(partial, { force: true })
    throw error
  }

  const authorized = await deps.authorize(destination)

  try {
    if (!authorized) throw new Error('Not a media file')

    // Đọc được như file nhạc mới nhận
    const scanned = await scanSong(authorized)

    return await deps.lock(async () => {
      await addSongs([scanned])

      const path = findSongPath(authorized) ?? authorized

      if (song.edited) await editSongs([path], { title: song.title, artist: song.artist, album: song.album })

      return getAllStored().find((item) => item.filePath === path)!
    })
  } catch (error) {
    await fs.rm(destination, { force: true })
    throw error
  }
}

async function addRemoteLink(song: RemoteSong, deps: SyncDeps): Promise<StoredSong> {
  const videoId = youtubeIdOf(song.id)

  if (!isVideoId(videoId)) throw new Error('Invalid link')

  // Lấy ảnh thu nhỏ; không lấy được thì vẫn thêm bằng tên trên kho
  const lookup = await deps.lookupVideo(videoId)
  const thumbnail = lookup.status === 'ok' ? lookup.info.thumbnail : null

  return deps.lock(async () => {
    const added = await addLinkSong(videoId, { title: song.title, author: song.artist, thumbnail })

    await editSongs([added.filePath], { title: song.title, artist: song.artist, album: song.album })

    return added
  })
}

export async function runSync(
  target: S3Target,
  folder: string,
  deps: SyncDeps
): Promise<SyncOutcome> {

  const outcome: SyncOutcome = { uploaded: 0, downloaded: 0, failed: [], added: [], remoteSongs: 0, remoteBytes: 0 }
  const repository = `${target.endpoint}/${target.bucket}`

  // 1. Danh sách trên kho (lỗi ở đây dừng cả lượt)
  const readRemote = async (): Promise<RemoteSong[]> => {
    const text = await getText(target, MANIFEST_KEY, deps.signal)

    return text === null ? [] : parseManifest(text)
  }

  const remote = new Map((await readRemote()).map((song) => [song.id, song]))

  // 2. Bài trên máy
  const index = await loadIndex()
  const local = await listLocal(index, deps)
  const localIds = new Set(local.map((song) => song.entry.id))
  const known = new Set(index.known[repository] ?? [])

  localIds.forEach((id) => known.add(id))

  const uploaded: RemoteSong[] = []

  try {
    // 3. Tải lên
    const toUpload = [...new Map(local.map((song) => [song.entry.id, song])).values()]
      .filter((song) => !remote.has(song.entry.id))

    for (const [position, song] of toUpload.entries()) {
      deps.signal.throwIfAborted()

      let bytes = 0
      const report = (more: number): void => {
        bytes += more
        deps.onProgress({
          phase: 'uploading', done: position, total: toUpload.length, name: song.entry.title, bytes, size: song.entry.size
        })
      }

      report(0)

      try {
        if (!youtubeIdOf(song.entry.id)) {
          const file = { path: song.filePath, size: song.entry.size, sha256: song.entry.id }

          await putFile(target, objectKey(song.entry), file, report, deps.signal)
        }

        uploaded.push(song.entry)
        remote.set(song.entry.id, song.entry)
        outcome.uploaded++
      } catch (error) {
        if (deps.signal.aborted) throw error

        console.error('Upload failed:', song.filePath, error)
        outcome.failed.push(song.entry.title)
      }
    }

    // 4. Tải về
    const toDownload = [...remote.values()].filter((song) =>
      !localIds.has(song.id) && !known.has(song.id)
    )

    for (const [position, song] of toDownload.entries()) {
      deps.signal.throwIfAborted()

      let bytes = 0
      const report = (more: number): void => {
        bytes += more
        deps.onProgress({
          phase: 'downloading', done: position, total: toDownload.length, name: song.title, bytes, size: song.size
        })
      }

      report(0)

      try {
        const added = youtubeIdOf(song.id)
          ? await addRemoteLink(song, deps)
          : await downloadFile(target, folder, song, report, deps)

        known.add(song.id)
        outcome.added.push(added)
        outcome.downloaded++
      } catch (error) {
        if (deps.signal.aborted) throw error

        console.error('Download failed:', song.title, error)
        outcome.failed.push(song.title)
      }
    }
  } finally {
    // 5. Ghi lại kể cả khi bị huỷ giữa chừng: phần đã xong không phải làm lại.
    //    Đọc lại danh sách trước khi ghi: máy kia có thể vừa thêm bài.
    if (uploaded.length > 0) {
      const latest = new Map((await getText(target, MANIFEST_KEY).then((text) => (text ? parseManifest(text) : [])))
        .map((song) => [song.id, song]))

      for (const song of uploaded) latest.set(song.id, song)

      await putText(target, MANIFEST_KEY, JSON.stringify({ version: 1, songs: [...latest.values()] }))
    }

    index.known[repository] = [...known]
    await saveIndex(index)
  }

  outcome.remoteSongs = remote.size
  outcome.remoteBytes = [...remote.values()].reduce((total, song) => total + song.size, 0)

  return outcome
}
