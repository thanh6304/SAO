import { useCallback, useEffect, useState } from 'react'

import type { Library } from './useLibrary'
import type { Player } from './usePlayer'

// ========================================
// MỞ FILE BẰNG APP (double-click trong File Explorer)
// 1. Chờ thư viện + trạng thái phát lần trước khôi phục xong (nếu không sẽ bị ghi đè)
// 2. Lấy file đang chờ ở main (main import vào thư viện)
// 3. Chờ bài xuất hiện trong danh sách rồi phát
// ========================================

export function useOpenedFiles(library: Library, player: Player): void {
  const [pending, setPending] = useState<string[] | null>(null)

  const { takeOpenedFiles, songs } = library
  const { ready, playSong } = player

  const take = useCallback((): void => {
    void takeOpenedFiles().then((paths) => {
      if (paths.length > 0) setPending(paths)
    })
  }, [takeOpenedFiles])

  // File truyền lúc khởi động + file mở thêm khi app đang chạy
  useEffect(() => {
    if (!ready) return

    take()

    return window.api.files.onOpened(take)
  }, [ready, take])

  useEffect(() => {
    if (!pending) return

    const byPath = new Map(songs.map((song) => [song.filePath, song]))

    if (!pending.every((filePath) => byPath.has(filePath))) return

    const first = pending.map((filePath) => byPath.get(filePath)!).find((song) => song.available)

    // Mở một file → "Next" đi tiếp theo thư viện; mở nhiều file → đi theo đúng nhóm đó
    if (first) void playSong(first, pending.length > 1 ? pending : null)

    // Hoãn một nhịp: không setState đồng bộ trong effect
    queueMicrotask(() => setPending((current) => (current === pending ? null : current)))
  }, [pending, songs, playSong])
}
