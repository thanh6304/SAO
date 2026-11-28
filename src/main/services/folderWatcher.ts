import { watch, type FSWatcher } from 'node:fs'

// ========================================
// FOLDER WATCHER
// Chỉ làm một việc: "có gì đó đổi trong thư mục theo dõi" → gọi onChange.
// KHÔNG tin chi tiết sự kiện (fs.watch báo thiếu / trùng tuỳ hệ điều hành) — nơi nhận quét lại và so sánh.
// ========================================

// Chép một album sinh ra hàng trăm sự kiện → đợi yên một lúc mới quét
const QUIET_MS = 1500

// Nhưng không đợi mãi nếu thư mục bị ghi liên tục (đang tải file lớn)
const MAX_WAIT_MS = 15_000

export interface FolderWatcher {
  // Thay toàn bộ danh sách thư mục đang theo dõi
  watch: (folders: string[]) => void
  close: () => void
}

export function createFolderWatcher(onChange: () => void): FolderWatcher {
  let watchers: FSWatcher[] = []
  let timer: NodeJS.Timeout | undefined
  let firstEventAt: number | null = null

  const schedule = (): void => {
    firstEventAt ??= Date.now()
    clearTimeout(timer)

    const delay = Math.max(0, Math.min(QUIET_MS, firstEventAt + MAX_WAIT_MS - Date.now()))

    timer = setTimeout(() => {
      firstEventAt = null
      onChange()
    }, delay)
  }

  const close = (): void => {
    watchers.forEach((watcher) => watcher.close())
    watchers = []
    clearTimeout(timer)
    firstEventAt = null
  }

  return {
    watch: (folders) => {
      close()

      for (const folder of folders) {
        try {
          const watcher = watch(folder, { recursive: true }, schedule)

          // Thư mục bị xoá / ổ đĩa bị rút → quét một lần để đánh dấu file mất, rồi thôi theo dõi nó
          watcher.on('error', () => {
            watcher.close()
            schedule()
          })

          watchers.push(watcher)
        } catch (error) {
          // Thư mục không tồn tại lúc này (ổ đĩa chưa cắm) — "Quét lại" trong Cài đặt sẽ thử lại
          console.warn('Cannot watch folder:', folder, error)
        }
      }
    },
    close
  }
}
