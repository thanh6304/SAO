import type { NormalizationMode } from '../../../shared/types'

// ========================================
// ÂM LƯỢNG — HÀM THUẦN
// ========================================

// Khi bật cân bằng, hạ nền mọi bài 6 dB để bài nhỏ (gain dương) còn chỗ tăng lên.
// Thẻ <audio> không phát to hơn 1.0 được; làm vậy thì không cần Web Audio và không bao giờ vỡ tiếng.
export const PREAMP_DB = -6

export interface SongGain {
  trackGain: number | null
  albumGain: number | null
}

// Hệ số nhân vào âm lượng người dùng (0..1)
export function normalizationFactor(mode: NormalizationMode, song: SongGain | undefined): number {
  if (mode === 'off') return 1

  // Chế độ album thiếu tag album → dùng tag bài, và ngược lại. Không có tag nào → coi như 0 dB.
  const preferred = mode === 'album' ? song?.albumGain : song?.trackGain
  const fallback = mode === 'album' ? song?.trackGain : song?.albumGain
  const gain = preferred ?? fallback ?? 0

  return Math.min(1, 10 ** ((gain + PREAMP_DB) / 20))
}

// Crossfade "công suất không đổi": tổng năng lượng hai bài giữ nguyên, không bị hụt ở giữa
export function crossfadeLevels(progress: number): { incoming: number; outgoing: number } {
  const angle = Math.min(Math.max(progress, 0), 1) * (Math.PI / 2)

  return { incoming: Math.sin(angle), outgoing: Math.cos(angle) }
}

// Bài quá ngắn: không chồng quá nửa bài
export function effectiveCrossfade(seconds: number, duration: number): number {
  return Number.isFinite(duration) ? Math.min(seconds, duration / 2) : 0
}
