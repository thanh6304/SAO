import { screen, type BrowserWindow, type Rectangle } from 'electron'

// ========================================
// CỬA SỔ MINI
// Cửa sổ chính thu thành khung video nhỏ, luôn nằm trên cùng. Nhờ vậy chuyển sang app khác mà trình
// phát YouTube vẫn ĐANG HIỆN (quy định của YouTube: không được phát từ trình phát bị che / ẩn).
// ========================================

export const MINI_SIZE = { width: 480, height: 360 }

// Trình phát phải ≥ 200×200 — không cho thu nhỏ hơn thế
const MINI_MINIMUM = { width: 340, height: 300 }

const MARGIN = 16

interface Saved {
  bounds: Rectangle
  maximized: boolean
  minimum: number[]
}

let saved: Saved | null = null

export function isMini(): boolean {
  return saved !== null
}

// `remembered`: vị trí + kích thước cửa sổ mini lần trước (người dùng đã kéo)
export function enterMini(window: BrowserWindow, remembered?: Rectangle): boolean {
  if (saved || window.isFullScreen()) return false

  const maximized = window.isMaximized()

  if (maximized) window.unmaximize()

  saved = { bounds: window.getBounds(), maximized, minimum: window.getMinimumSize() }

  // Góc dưới bên phải màn hình đang chứa cửa sổ
  const area = screen.getDisplayMatching(saved.bounds).workArea

  window.setMinimumSize(MINI_MINIMUM.width, MINI_MINIMUM.height)
  window.setBounds(remembered ?? {
    x: area.x + area.width - MINI_SIZE.width - MARGIN,
    y: area.y + area.height - MINI_SIZE.height - MARGIN,
    ...MINI_SIZE
  })
  window.setAlwaysOnTop(true, 'floating')

  return true
}

export function leaveMini(window: BrowserWindow): boolean {
  if (!saved) return false

  const { bounds, maximized, minimum } = saved

  saved = null
  window.setAlwaysOnTop(false)
  window.setBounds(bounds)
  window.setMinimumSize(minimum[0], minimum[1])

  if (maximized) window.maximize()

  return true
}

// Đang mini thì kích thước "thật" của cửa sổ là cái đã cất đi
export function normalBoundsWhileMini(): (Rectangle & { maximized: boolean }) | null {
  return saved ? { ...saved.bounds, maximized: saved.maximized } : null
}

// Cửa sổ mới → không còn gì để khôi phục
export function resetMini(): void {
  saved = null
}
