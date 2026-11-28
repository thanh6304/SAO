// ========================================
// LISTENING — khi nào tính là "một lần nghe"
// Hàm thuần, test được.
// ========================================

// Chuẩn phổ biến (Spotify / Last.fm): nghe ít nhất 30 giây,
// hoặc nửa bài nếu bài ngắn hơn 1 phút
const MIN_LISTEN_SECONDS = 30

export function playCountThreshold(duration: number | null): number {
  if (duration === null || !Number.isFinite(duration) || duration <= 0) {
    return MIN_LISTEN_SECONDS
  }

  return Math.min(MIN_LISTEN_SECONDS, duration / 2)
}

// `timeupdate` bắn ~4 lần/giây → bước nhảy bình thường < 1 giây.
// Bước nhảy lớn hơn hoặc âm = người dùng TUA → không tính là thời gian đã nghe.
const MAX_NATURAL_STEP_SECONDS = 1.5

export function listenedDelta(previousTime: number, currentTime: number): number {
  const delta = currentTime - previousTime

  return delta > 0 && delta <= MAX_NATURAL_STEP_SECONDS ? delta : 0
}
