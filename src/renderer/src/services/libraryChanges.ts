import type { LibraryChanges, LibrarySong } from '../../../shared/types'
import type { LibraryItem } from '../types'

// ========================================
// ÁP THAY ĐỔI TỪ MAIN VÀO DANH SÁCH BÀI — hàm thuần
// Bài không đổi giữ NGUYÊN object (SongRow memo không vẽ lại).
// ========================================

export function applyLibraryChanges(
  songs: LibraryItem[],
  changes: LibraryChanges,
  toItem: (song: LibrarySong) => LibraryItem
): LibraryItem[] {

  const replacements = new Map<string, LibrarySong>()

  // 1. Bài đổi đường dẫn (khoá theo đường dẫn CŨ) và bài được đọc lại
  const moved = new Map(changes.relocated.map(({ from, song }) => [from, song]))

  for (const [from, song] of moved) replacements.set(from, song)
  for (const song of changes.updated) replacements.set(song.filePath, song)

  // Bài đã đổi đường dẫn VÀ được đọc lại: lấy bản đọc lại (mới hơn)
  const updated = new Map(changes.updated.map((song) => [song.filePath, song]))
  const missing = new Set(changes.missing)
  const restored = new Set(changes.restored)
  const seen = new Set<string>()
  const result: LibraryItem[] = []

  // Đích đã là một bài khác trong danh sách (gộp) → giữ bài ở đích, bỏ bản cũ
  const existing = new Set(songs.map((song) => song.filePath))

  for (const current of songs) {
    const relocated = moved.get(current.filePath)

    if (relocated && existing.has(relocated.filePath)) continue

    const fresh = replacements.get(current.filePath)
    let next = current

    if (fresh) {
      const latest = updated.get(fresh.filePath) ?? fresh

      // Đang tìm ảnh dở mà file vẫn chưa có ảnh → giữ trạng thái đó
      next = latest.artworkUrl
        ? toItem(latest)
        : { ...toItem(latest), artworkLookup: current.artworkLookup, artworkOptions: current.artworkOptions }
    }

    if (missing.has(next.filePath) && next.available) next = { ...next, available: false }
    if (restored.has(next.filePath) && !next.available) next = { ...next, available: true }

    if (seen.has(next.filePath)) continue

    seen.add(next.filePath)
    result.push(next)
  }

  // 2. Bài mới
  for (const song of changes.added) {
    if (!seen.has(song.filePath)) {
      seen.add(song.filePath)
      result.push(toItem(song))
    }
  }

  const unchanged = result.length === songs.length && result.every((song, index) => song === songs[index])

  return unchanged ? songs : result
}
