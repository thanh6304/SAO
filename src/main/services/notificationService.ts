import { Notification, nativeImage } from 'electron'

import type { PlayerStatus } from '../../shared/types'
import { resolveArtworkRequest } from './libraryService'

// ========================================
// THÔNG BÁO KHI ĐỔI BÀI
// Chỉ khi cửa sổ KHÔNG được focus (đang nhìn app thì đã thấy bài mới).
// ========================================

export interface NotificationDecision {
  // Bài đã "thấy" gần nhất — lưu lại cho lần sau
  key: string | null
  show: boolean
}

export function decideNotification(
  previousKey: string | null,
  status: PlayerStatus,
  options: { enabled: boolean; focused: boolean }
): NotificationDecision {

  // Chưa phát (tạm dừng, khôi phục bài lúc mở app) → không tính là đổi bài
  if (!status.isPlaying || !status.title) return { key: previousKey, show: false }

  const key = JSON.stringify([status.title, status.artist])

  return { key, show: key !== previousKey && options.enabled && !options.focused }
}

let current: Notification | null = null

export function showSongNotification(status: PlayerStatus, onClick: () => void): void {
  if (!Notification.isSupported() || !status.title) return

  // Ảnh bìa: chỉ file trong cache ảnh (URL sao-artwork hợp lệ)
  const artwork = status.artworkUrl ? resolveArtworkRequest(status.artworkUrl) : null
  const icon = artwork ? nativeImage.createFromPath(artwork.filePath) : null

  current?.close()
  current = new Notification({
    title: status.title,
    body: status.artist ?? '',
    silent: true,
    ...(icon && !icon.isEmpty() ? { icon } : {})
  })
  current.on('click', onClick)
  current.show()
}
