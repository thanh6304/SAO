
import {
  addSongs,
  getAllStored,
  getStoredStamp,
  relocateSongs,
  updateScannedSongs,
  type FileStamp,
  type ScannedSong,
  type StoredSong
} from './libraryService'
import { findAudioFiles, getFileStamp, mapWithConcurrency, scanSong } from './scanService'
import { isYouTubeSong } from '../../shared/youtube'
import { isInside, matchRenamed, pathKey, type PathMove, type StampedPath } from './pathUtils'

// ========================================
// LIBRARY SYNC
// So thư mục theo dõi với thư viện:
//   file mới            → thêm
//   file đổi tên / dời  → đổi đường dẫn (giữ playlist, lượt nghe, ảnh bìa)
//   file sửa tag        → đọc lại
//   file biến mất       → ĐÁNH DẤU mất, KHÔNG xoá khỏi thư viện (có thể chỉ là ổ đĩa chưa cắm)
//   file xuất hiện lại  → bỏ đánh dấu
// ========================================

// Số lần stat đồng thời
const STAT_CONCURRENCY = 64

export interface SyncOptions {
  folders: string[]

  // Bài người dùng đã xoá khỏi thư viện
  isIgnored: (filePath: string) => boolean

  // Bài đang được coi là mất — sync CẬP NHẬT tập này
  missing: Set<string>

  // Cấp quyền phát, trả đường dẫn thật (xem index.ts: authorizeAudioFile)
  authorize: (filePath: string) => Promise<string | null>
}

export interface SyncOutcome {
  added: StoredSong[]
  updated: StoredSong[]
  moves: PathMove[]

  // Chỉ những bài VỪA đổi trạng thái
  missing: string[]
  restored: string[]
}

// stat nhiều file; file không còn → không có trong kết quả
async function stampFiles(filePaths: string[]): Promise<Map<string, FileStamp>> {
  const results = await mapWithConcurrency(filePaths, getFileStamp, undefined, STAT_CONCURRENCY)
  const stamps = new Map<string, FileStamp>()

  results.forEach((result, index) => {
    if (result.status === 'fulfilled') stamps.set(filePaths[index], result.value)
  })

  return stamps
}

async function scanAll(filePaths: string[]): Promise<ScannedSong[]> {
  const results = await mapWithConcurrency(filePaths, scanSong)

  // File đang chép dở / file hỏng: bỏ qua trong im lặng, lần quét sau thử lại
  return results.flatMap((result) => (result.status === 'fulfilled' ? [result.value] : []))
}

export async function syncLibrary(options: SyncOptions): Promise<SyncOutcome> {
  const { folders, isIgnored, missing, authorize } = options

  // 1. File đang có trong các thư mục
  const found = await findAudioFiles(folders)
  const onDisk = new Map(found.files.map((filePath) => [pathKey(filePath), filePath]))

  const stored = getAllStored()
  const known = new Set(stored.map((song) => pathKey(song.filePath)))
  const newFiles = found.files.filter((filePath) => !known.has(pathKey(filePath)) && !isIgnored(filePath))

  // 2. Bài nào cần kiểm tra còn tồn tại: bài thuộc thư mục theo dõi, bài đang bị đánh dấu mất,
  //    và (khi có file mới — có thể là bài dời từ ngoài vào) cả thư viện
  const toCheck = stored
    .map((song) => song.filePath)
    // Bài từ link không có file để mà mất
    .filter((filePath) => !isYouTubeSong(filePath))
    .filter((filePath) =>
      newFiles.length > 0 || missing.has(filePath) || folders.some((folder) => isInside(folder, filePath))
    )

  const stamps = await stampFiles(toCheck)
  const gone = toCheck.filter((filePath) => !stamps.has(filePath))

  // 3. File mới trùng dấu vết với bài đã mất → đó là đổi tên / di chuyển
  let moves: PathMove[] = []

  if (gone.length > 0 && newFiles.length > 0) {
    const before = gone.flatMap((filePath): StampedPath[] => {
      const stamp = getStoredStamp(filePath)

      return stamp ? [{ filePath, ...stamp }] : []
    })

    const after = [...await stampFiles(newFiles)].map(([filePath, stamp]) => ({ filePath, ...stamp }))

    moves = []

    for (const move of matchRenamed(before, after)) {
      const authorized = await authorize(move.to)

      if (authorized) moves.push({ from: move.from, to: authorized })
    }

    moves = await relocateSongs(moves)
  }

  const movedFrom = new Set(moves.map((move) => move.from))
  const movedTo = new Set(moves.map((move) => pathKey(move.to)))

  // 4. File thật sự mới → thêm vào thư viện
  const authorizedNew: string[] = []

  for (const filePath of newFiles) {
    if (movedTo.has(pathKey(filePath))) continue

    const authorized = await authorize(filePath)

    if (authorized) authorizedNew.push(authorized)
  }

  const added = await addSongs(await scanAll(authorizedNew))

  // 5. Bài đã có nhưng file bị sửa (gồm cả bài vừa đổi tên: tên bài lấy từ tên file cần đọc lại)
  const present = await stampFiles(
    getAllStored()
      .map((song) => song.filePath)
      .filter((filePath) => onDisk.has(pathKey(filePath)))
  )

  const addedPaths = new Set(added.map((song) => song.filePath))

  const changed = [...present].flatMap(([filePath, current]): string[] => {
    if (addedPaths.has(filePath)) return []

    const previous = getStoredStamp(filePath)
    const renamed = movedTo.has(pathKey(filePath))
    const modified = !previous || previous.size !== current.size || previous.modifiedAt !== current.modifiedAt

    return renamed || modified ? [filePath] : []
  })

  const updated = await updateScannedSongs(await scanAll(changed))

  // 6. Trạng thái mất / xuất hiện lại
  const newlyMissing = gone.filter((filePath) => !movedFrom.has(filePath) && !missing.has(filePath))
  const restored: string[] = []

  for (const filePath of [...missing]) {
    if (movedFrom.has(filePath)) {
      missing.delete(filePath)
    } else if (stamps.has(filePath) && await authorize(filePath)) {
      missing.delete(filePath)
      restored.push(filePath)
    }
  }

  newlyMissing.forEach((filePath) => missing.add(filePath))

  return { added, updated, moves, missing: newlyMissing, restored }
}
