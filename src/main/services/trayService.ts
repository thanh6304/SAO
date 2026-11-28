import { Menu, Tray, nativeImage } from 'electron'

import type { PlayerCommand, PlayerStatus } from '../../shared/types'
import type { Messages } from '../../shared/i18n'

// ========================================
// KHAY HỆ THỐNG
// Có khi bật "đóng cửa sổ thì thu xuống khay": nhạc chạy tiếp, điều khiển từ menu khay.
// ========================================

export interface TrayHandlers {
  show: () => void
  quit: () => void
  command: (command: PlayerCommand) => void
}

export interface TrayOptions {
  iconPath: string
  labels: Messages['system']
  status: PlayerStatus | null
  handlers: TrayHandlers
}

let tray: Tray | null = null

// Menu chỉ dựng lại khi nội dung đổi — dựng lại liên tục sẽ đóng menu người dùng đang mở
let menuKey = ''

// Tạo (nếu chưa có) và cập nhật menu theo bài / ngôn ngữ hiện tại
export function showTray({ iconPath, labels, status, handlers }: TrayOptions): void {
  if (!tray) {
    tray = new Tray(nativeImage.createFromPath(iconPath).resize({ width: 16, height: 16 }))
    tray.on('click', () => handlers.show())
    menuKey = ''
  }

  tray.setToolTip(status?.title ? `${status.title} · SAO Music Player` : 'SAO Music Player')

  const key = JSON.stringify([
    labels.showApp, status?.hasSong, status?.isPlaying, status?.hasPrevious, status?.hasNext
  ])

  if (key === menuKey) return

  menuKey = key
  tray.setContextMenu(Menu.buildFromTemplate([
    { label: labels.showApp, click: handlers.show },
    { type: 'separator' },
    {
      label: status?.isPlaying ? labels.pause : labels.play,
      enabled: status?.hasSong === true,
      click: () => handlers.command('toggle')
    },
    { label: labels.previous, enabled: status?.hasPrevious === true, click: () => handlers.command('previous') },
    { label: labels.next, enabled: status?.hasNext === true, click: () => handlers.command('next') },
    { type: 'separator' },
    { label: labels.quit, click: handlers.quit }
  ]))
}

export function hideTray(): void {
  tray?.destroy()
  tray = null
}

export function hasTray(): boolean {
  return tray !== null
}
