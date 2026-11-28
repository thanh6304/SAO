
import { parseFile } from 'music-metadata/node'
import { basename, extname } from 'node:path'

// 1. Cấu trúc thông tin bài hát nằm ở shared/types
import type { SongMetadata } from '../../shared/types'

export type { SongMetadata }

// 2. Đọc Metadata và Album Artwork
export async function getSongMetadata(
  filePath: string
): Promise<SongMetadata> {

  // 3. Đọc thông tin file nhạc
  const metadata = await parseFile(filePath, {
    duration: true
  })

  // 4. Tìm ảnh bìa trong file nhạc
  const pictures = metadata.common.picture ?? []

  const artwork =
    pictures.find((picture) => picture.type === 'Cover (front)') ??
    pictures[0]

  // 5. Chuyển ảnh thành Data URL
  let artworkDataUrl: string | null = null

  if (artwork && artwork.format.startsWith('image/')) {
    const base64 = Buffer.from(artwork.data).toString('base64')

    artworkDataUrl = `data:${artwork.format};base64,${base64}`
  }

  // 6. Trả về toàn bộ thông tin bài hát
  return {
    filePath: filePath,
    fileName: basename(filePath),

    // Không có tag title → dùng tên file, bỏ đuôi (.mp3, .flac...)
    title: metadata.common.title?.trim() || basename(filePath, extname(filePath)),
    artist: metadata.common.artist || 'Unknown',
    album: metadata.common.album || 'Unknown',

    duration: metadata.format.duration ?? null,
    format: metadata.format.container || 'Unknown',

    artworkDataUrl: artworkDataUrl,
    artworkSource: artworkDataUrl ? 'embedded' : 'none'
  }
}
