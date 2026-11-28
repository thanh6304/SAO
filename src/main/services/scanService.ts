
import { promises as fs, type Dirent } from 'node:fs'
import { extname, join } from 'node:path'

import { getSongMetadata } from './metadataService'
import type { FileStamp, ScannedSong } from './libraryService'

// ========================================
// 1. CONFIGURATION
// ========================================

// Âm thanh + video (MV). Chromium phát được MP4 (H.264 / AAC) và WebM.
export const SUPPORTED_MEDIA_EXTENSIONS = new Set([
  '.mp3', '.wav', '.flac', '.aac', '.m4a', '.ogg', '.mp4', '.webm'
])

// Video người dùng có thể tưởng là mở được → báo rõ lúc import thay vì lặng lẽ bỏ qua
const UNSUPPORTED_VIDEO_EXTENSIONS = new Set(['.mkv', '.avi', '.wmv', '.mov', '.flv'])

// Chặn trường hợp chọn nhầm cả ổ đĩa có hàng trăm nghìn file
const MAX_FILES = 50_000

// Số file đọc metadata cùng lúc — đủ nhanh mà không mở hàng nghìn file một lượt
const READ_CONCURRENCY = 8

export function isSupportedMediaFile(filePath: string): boolean {
  return SUPPORTED_MEDIA_EXTENSIONS.has(extname(filePath).toLowerCase())
}

// ========================================
// 2. FIND AUDIO FILES
// ========================================

export interface FindResult {
  files: string[]

  // Đường dẫn người dùng chọn nhưng không phải file nhạc / thư mục hợp lệ
  rejected: string[]

  // Video định dạng chưa phát được
  unsupported: string[]

  // Dừng sớm vì vượt MAX_FILES
  truncated: boolean
}

// Tìm file nhạc trong các đường dẫn người dùng chọn (file hoặc thư mục, quét đệ quy).
// - Bỏ qua symlink: tránh vòng lặp vô hạn (thư mục trỏ ngược lên cha)
// - Thư mục không đọc được (vd. "System Volume Information") → bỏ qua, quét tiếp
export async function findAudioFiles(
  roots: string[],
  onProgress?: (found: number) => void
): Promise<FindResult> {

  const files: string[] = []
  const rejected: string[] = []
  const unsupported: string[] = []
  let truncated = false

  const walk = async (directory: string): Promise<void> => {
    let entries: Dirent[]

    try {
      entries = await fs.readdir(directory, { withFileTypes: true })
    } catch {
      return
    }

    // Sắp xếp để thứ tự import ổn định (theo tên file)
    entries.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))

    for (const entry of entries) {
      if (files.length >= MAX_FILES) {
        truncated = true
        return
      }

      if (entry.isSymbolicLink()) continue

      const fullPath = join(directory, entry.name)

      if (entry.isDirectory()) {
        await walk(fullPath)
      } else if (entry.isFile() && UNSUPPORTED_VIDEO_EXTENSIONS.has(extname(fullPath).toLowerCase())) {
        unsupported.push(fullPath)
      } else if (entry.isFile() && isSupportedMediaFile(fullPath)) {
        files.push(fullPath)

        if (files.length % 50 === 0) onProgress?.(files.length)
      }
    }
  }

  for (const root of roots) {
    try {
      const stats = await fs.stat(root)

      if (stats.isDirectory()) {
        await walk(root)
      } else if (stats.isFile() && isSupportedMediaFile(root)) {
        files.push(root)
      } else if (stats.isFile() && UNSUPPORTED_VIDEO_EXTENSIONS.has(extname(root).toLowerCase())) {
        unsupported.push(root)
      } else {
        rejected.push(root)
      }
    } catch {
      rejected.push(root)
    }
  }

  onProgress?.(files.length)

  return { files, rejected, unsupported, truncated }
}

// ========================================
// 3. READ METADATA
// ========================================

export async function getFileStamp(filePath: string): Promise<FileStamp> {
  const stats = await fs.stat(filePath)

  return { size: stats.size, modifiedAt: Math.round(stats.mtimeMs) }
}

// Đọc metadata kèm dấu vết file (để sau này biết file có bị sửa không)
export async function scanSong(filePath: string): Promise<ScannedSong> {
  // Lấy stamp TRƯỚC khi đọc: nếu file bị sửa giữa chừng, lần sau sẽ đọc lại
  const stamp = await getFileStamp(filePath)
  const metadata = await getSongMetadata(filePath)

  return { metadata, stamp }
}

// Chạy `task` cho từng phần tử, tối đa `limit` việc cùng lúc. Giữ nguyên thứ tự kết quả.
export async function mapWithConcurrency<T, R>(
  items: T[],
  task: (item: T, index: number) => Promise<R>,
  onProgress?: (done: number) => void,
  limit = READ_CONCURRENCY
): Promise<PromiseSettledResult<R>[]> {

  const results: PromiseSettledResult<R>[] = new Array(items.length)
  let nextIndex = 0
  let done = 0

  const worker = async (): Promise<void> => {
    while (nextIndex < items.length) {
      const index = nextIndex++

      try {
        results[index] = { status: 'fulfilled', value: await task(items[index], index) }
      } catch (reason) {
        results[index] = { status: 'rejected', reason }
      }

      done++
      onProgress?.(done)
    }
  }

  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, worker)
  )

  return results
}
