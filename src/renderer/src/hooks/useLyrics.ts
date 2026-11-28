import { useEffect, useState } from 'react'

import type { Lyrics } from '../../../shared/types'

// ========================================
// LỜI CỦA BÀI ĐANG PHÁT
// ========================================

// undefined = đang tải; null = không có lời
export function useLyrics(filePath: string | null): Lyrics | null | undefined {
  const [loaded, setLoaded] = useState<{ filePath: string; lyrics: Lyrics | null } | null>(null)

  useEffect(() => {
    if (!filePath) return

    let cancelled = false

    window.api.lyrics
      .get(filePath)
      .catch((error) => {
        console.error('Cannot load lyrics:', error)
        return null
      })
      .then((lyrics) => {
        if (!cancelled) setLoaded({ filePath, lyrics })
      })

    return () => {
      cancelled = true
    }
  }, [filePath])

  if (!filePath) return null

  // Kết quả của bài trước không được hiện cho bài mới
  return loaded?.filePath === filePath ? loaded.lyrics : undefined
}
