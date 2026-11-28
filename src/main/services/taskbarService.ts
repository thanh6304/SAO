
import { nativeImage, type BrowserWindow, type NativeImage } from 'electron'

import type { PlayerCommand, PlayerStatus } from '../../shared/types'
import type { Messages } from '../../shared/i18n'

// ========================================
// 1. ICON DRAWING
// ========================================
//
// Nút thumbar (dưới ảnh thu nhỏ của cửa sổ trên taskbar Windows) cần NativeImage.
// nativeImage không đọc được SVG → vẽ thẳng bằng pixel, cùng hình dạng với icons.tsx.
// Toạ độ theo lưới 24×24 giống SVG, vẽ ra bitmap 32×32 (scaleFactor 2 = 16px logic).

type Point = [number, number]

type Shape =
  | { kind: 'rect'; x1: number; y1: number; x2: number; y2: number }
  | { kind: 'triangle'; points: [Point, Point, Point] }

const ICON_SHAPES: Record<'play' | 'pause' | 'previous' | 'next', Shape[]> = {
  play: [
    { kind: 'triangle', points: [[8, 5], [8, 19], [19, 12]] }
  ],
  pause: [
    { kind: 'rect', x1: 7, y1: 4, x2: 10.5, y2: 20 },
    { kind: 'rect', x1: 13.5, y1: 4, x2: 17, y2: 20 }
  ],
  previous: [
    { kind: 'rect', x1: 6, y1: 5, x2: 8.5, y2: 19 },
    { kind: 'triangle', points: [[20, 5], [20, 19], [9.5, 12]] }
  ],
  next: [
    { kind: 'rect', x1: 15.5, y1: 5, x2: 18, y2: 19 },
    { kind: 'triangle', points: [[4, 5], [4, 19], [14.5, 12]] }
  ]
}

function insideTriangle([px, py]: Point, [a, b, c]: [Point, Point, Point]): boolean {
  const sign = (p1: Point, p2: Point): number =>
    (px - p2[0]) * (p1[1] - p2[1]) - (p1[0] - p2[0]) * (py - p2[1])

  const d1 = sign(a, b)
  const d2 = sign(b, c)
  const d3 = sign(c, a)

  const hasNegative = d1 < 0 || d2 < 0 || d3 < 0
  const hasPositive = d1 > 0 || d2 > 0 || d3 > 0

  return !(hasNegative && hasPositive)
}

function insideShape(point: Point, shape: Shape): boolean {
  if (shape.kind === 'rect') {
    return point[0] >= shape.x1 && point[0] <= shape.x2 && point[1] >= shape.y1 && point[1] <= shape.y2
  }

  return insideTriangle(point, shape.points)
}

const BITMAP_SIZE = 32
const SUPERSAMPLE = 4

// Vẽ icon trắng trên nền trong suốt, khử răng cưa bằng lấy mẫu 4×4 mỗi pixel
function drawIcon(shapes: Shape[]): NativeImage {
  const buffer = Buffer.alloc(BITMAP_SIZE * BITMAP_SIZE * 4)
  const scale = 24 / BITMAP_SIZE

  for (let y = 0; y < BITMAP_SIZE; y++) {
    for (let x = 0; x < BITMAP_SIZE; x++) {
      let covered = 0

      for (let sy = 0; sy < SUPERSAMPLE; sy++) {
        for (let sx = 0; sx < SUPERSAMPLE; sx++) {
          const point: Point = [
            (x + (sx + 0.5) / SUPERSAMPLE) * scale,
            (y + (sy + 0.5) / SUPERSAMPLE) * scale
          ]

          if (shapes.some((shape) => insideShape(point, shape))) covered++
        }
      }

      // BGRA, premultiplied alpha: màu trắng → mọi kênh bằng alpha
      const alpha = Math.round((covered / (SUPERSAMPLE * SUPERSAMPLE)) * 255)
      const offset = (y * BITMAP_SIZE + x) * 4

      buffer[offset] = alpha
      buffer[offset + 1] = alpha
      buffer[offset + 2] = alpha
      buffer[offset + 3] = alpha
    }
  }

  return nativeImage.createFromBitmap(buffer, {
    width: BITMAP_SIZE,
    height: BITMAP_SIZE,
    scaleFactor: 2
  })
}

// Vẽ một lần, dùng lại
let icons: Record<keyof typeof ICON_SHAPES, NativeImage> | null = null

function getIcons(): Record<keyof typeof ICON_SHAPES, NativeImage> {
  icons ??= {
    play: drawIcon(ICON_SHAPES.play),
    pause: drawIcon(ICON_SHAPES.pause),
    previous: drawIcon(ICON_SHAPES.previous),
    next: drawIcon(ICON_SHAPES.next)
  }

  return icons
}

// ========================================
// 2. THUMBAR + WINDOW TITLE
// ========================================

const APP_TITLE = 'SAO Music Player'

// Cập nhật nút taskbar và tiêu đề cửa sổ theo trạng thái player
export function updateTaskbar(
  window: BrowserWindow,
  status: PlayerStatus,
  sendCommand: (command: PlayerCommand) => void,
  labels: Messages['system']
): void {

  // Tiêu đề hiện trên taskbar / Alt+Tab
  window.setTitle(
    status.title
      ? `${status.title}${status.artist ? ` — ${status.artist}` : ''} · ${APP_TITLE}`
      : APP_TITLE
  )

  // Thumbar chỉ có trên Windows
  if (process.platform !== 'win32') {
    return
  }

  const icon = getIcons()

  // Windows không cho đổi SỐ LƯỢNG nút sau lần đầu → luôn đủ 3 nút, chỉ bật / tắt
  window.setThumbarButtons([
    {
      tooltip: labels.previous,
      icon: icon.previous,
      flags: status.hasPrevious ? [] : ['disabled'],
      click: () => sendCommand('previous')
    },
    {
      tooltip: status.isPlaying ? labels.pause : labels.play,
      icon: status.isPlaying ? icon.pause : icon.play,
      flags: status.hasSong ? [] : ['disabled'],
      click: () => sendCommand('toggle')
    },
    {
      tooltip: labels.next,
      icon: icon.next,
      flags: status.hasNext ? [] : ['disabled'],
      click: () => sendCommand('next')
    }
  ])
}

// Kiểm tra dữ liệu renderer gửi lên
export function parsePlayerStatus(value: unknown): PlayerStatus | null {
  if (!value || typeof value !== 'object') return null

  const data = value as Record<string, unknown>
  const text = (item: unknown): string | null =>
    typeof item === 'string' && item.length > 0 ? item.slice(0, 300) : null

  return {
    hasSong: data.hasSong === true,
    isPlaying: data.isPlaying === true,
    hasPrevious: data.hasPrevious === true,
    hasNext: data.hasNext === true,
    title: text(data.title),
    artist: text(data.artist),
    linkPlaying: data.linkPlaying === true,
    artworkUrl: text(data.artworkUrl)
  }
}
