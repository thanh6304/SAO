import type { LyricsLine } from '../../../shared/types'

// ========================================
// LỜI ĐỒNG BỘ — HÀM THUẦN
// ========================================

// Hiện dòng sớm một chút: mắt cần thấy chữ trước khi ca sĩ hát
const LEAD_SECONDS = 0.2

// Dòng đang hát: dòng cuối cùng có mốc <= thời gian hiện tại. -1 = chưa tới dòng đầu.
// Tìm nhị phân vì gọi ~4 lần mỗi giây. `lines` đã sắp theo thời gian.
export function findLyricLine(lines: readonly LyricsLine[], currentTime: number): number {
  const target = currentTime + LEAD_SECONDS
  let low = 0
  let high = lines.length - 1
  let found = -1

  while (low <= high) {
    const middle = (low + high) >> 1

    if ((lines[middle].time ?? 0) <= target) {
      found = middle
      low = middle + 1
    } else {
      high = middle - 1
    }
  }

  return found
}
