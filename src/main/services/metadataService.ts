
import { parseFile } from 'music-metadata/node'
import { basename, extname } from 'node:path'

// 1. Cấu trúc thông tin bài hát nằm ở shared/types
import type { SongMetadata } from '../../shared/types'

export type { SongMetadata }

// ========================================
// CODEC CHROMIUM KHÔNG PHÁT ĐƯỢC
// Đã kiểm tra bằng canPlayType trong Electron 44: KHÔNG có ALAC, AC-3, E-AC-3, DTS.
// (Có: MP3, AAC, FLAC, Vorbis, Opus, PCM/WAV.) Chuỗi codec theo cách music-metadata đặt tên.
// ========================================

const UNSUPPORTED_CODECS: Array<[RegExp, string]> = [
  [/alac|apple lossless/i, 'Apple Lossless (ALAC)'],
  [/e-?ac-?3/i, 'Dolby Digital Plus (E-AC-3)'],
  [/(^|[^e-])ac-?3/i, 'Dolby Digital (AC-3)'],
  [/dts/i, 'DTS']
]

// Tên dễ đọc của codec không phát được, hoặc null nếu phát được
export function unsupportedCodecName(codec: string | undefined): string | null {
  if (!codec) return null

  return UNSUPPORTED_CODECS.find(([pattern]) => pattern.test(codec))?.[1] ?? null
}

export class UnsupportedFormatError extends Error {
  constructor(
    readonly fileName: string,
    readonly formatName: string
  ) {
    super(`${fileName} uses ${formatName}, which cannot be played`)
  }
}

// 2. Đọc Metadata và Album Artwork
export async function getSongMetadata(
  filePath: string
): Promise<SongMetadata> {

  // 3. Đọc thông tin file nhạc
  const metadata = await parseFile(filePath, {
    duration: true
  })

  // File có đuôi .mp3 nhưng nội dung không phải âm thanh: music-metadata KHÔNG báo lỗi,
  // chỉ trả về format rỗng. Không từ chối ở đây thì nó thành một "bài hát" không phát được.
  const { codec, sampleRate, duration } = metadata.format

  if (!codec && !sampleRate && !duration) {
    throw new Error(`Not a valid audio file: ${basename(filePath)}`)
  }

  // Đọc được nhưng Chromium không phát được (vd. .m4a chứa ALAC) → từ chối ngay lúc import,
  // thay vì để người dùng bấm phát rồi mới gặp lỗi khó hiểu
  const unsupported = unsupportedCodecName(codec)

  if (unsupported) {
    throw new UnsupportedFormatError(basename(filePath), unsupported)
  }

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

    // 7. Tag bổ sung
    albumArtist: cleanText(metadata.common.albumArtist),
    trackNumber: positiveInteger(metadata.common.trackNumber),
    discNumber: positiveInteger(metadata.common.discNumber),
    year: validYear(metadata.common.year),
    genre: cleanText(metadata.common.genres?.filter(Boolean).join(', ')),

    hasVideo: metadata.format.hasVideo === true,

    trackGain: replayGain(metadata.common.replayGainTrackGain?.dB),
    albumGain: replayGain(metadata.common.replayGainAlbumGain?.dB),

    artworkDataUrl: artworkDataUrl,
    artworkSource: artworkDataUrl ? 'embedded' : 'none'
  }
}

// ========================================
// 8. TAG HELPERS
// ========================================

// Chuỗi rỗng / toàn khoảng trắng → null
function cleanText(value: string | undefined | null): string | null {
  const text = value?.trim()

  return text ? text : null
}

// Số thứ tự track / disc: chỉ nhận số nguyên dương
function positiveInteger(value: number | null | undefined): number | null {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : null
}

// ReplayGain hợp lý nằm trong khoảng vài chục dB; ngoài đó là tag hỏng
function replayGain(value: number | undefined): number | null {
  return typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= 60 ? value : null
}

// Năm phát hành hợp lý (tag hỏng hay ghi 0 hoặc 9999)
function validYear(value: number | undefined): number | null {
  return typeof value === 'number' && value >= 1000 && value <= 2100 ? value : null
}
