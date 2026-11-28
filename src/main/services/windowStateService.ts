import { app, screen, type Rectangle } from 'electron'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

// ========================================
// VỊ TRÍ + KÍCH THƯỚC CỬA SỔ
// userData/window-state.json — theo TỪNG MÁY (không nằm trong kho dữ liệu có thể chuyển / đồng bộ).
// ========================================

export interface WindowState {
  main?: Rectangle & { maximized: boolean }
  mini?: Rectangle
}

// Phải còn thấy ít nhất chừng này của cửa sổ thì mới kéo lại được
const VISIBLE_WIDTH = 120
const VISIBLE_HEIGHT = 60

// Hàm thuần: cửa sổ còn nằm trên một màn hình nào không (màn hình phụ có thể đã bị rút)
export function isOnScreen(bounds: Rectangle, areas: Rectangle[]): boolean {
  return areas.some((area) => {
    const width = Math.min(bounds.x + bounds.width, area.x + area.width) - Math.max(bounds.x, area.x)
    const height = Math.min(bounds.y + bounds.height, area.y + area.height) - Math.max(bounds.y, area.y)

    // Thanh tiêu đề không được nằm phía trên màn hình
    return width >= VISIBLE_WIDTH && height >= VISIBLE_HEIGHT && bounds.y >= area.y - 8
  })
}

function parseBounds(value: unknown): Rectangle | null {
  const data = value as Rectangle | null

  return data && [data.x, data.y, data.width, data.height].every(Number.isFinite) && data.width > 0 && data.height > 0
    ? { x: data.x, y: data.y, width: data.width, height: data.height }
    : null
}

export function parseWindowState(value: unknown): WindowState {
  const data = (value ?? {}) as Record<string, unknown>
  const main = parseBounds(data.main)
  const mini = parseBounds(data.mini)

  return {
    ...(main ? { main: { ...main, maximized: (data.main as { maximized?: unknown }).maximized === true } } : {}),
    ...(mini ? { mini } : {})
  }
}

const statePath = (): string => join(app.getPath('userData'), 'window-state.json')

let state: WindowState | null = null

function load(): WindowState {
  if (!state) {
    try {
      state = parseWindowState(JSON.parse(readFileSync(statePath(), 'utf8')))
    } catch {
      state = {}
    }
  }

  return state
}

// Trạng thái đã lưu, bỏ phần không còn nằm trên màn hình nào
export function getWindowState(): WindowState {
  const areas = screen.getAllDisplays().map((display) => display.workArea)
  const { main, mini } = load()

  return {
    ...(main && isOnScreen(main, areas) ? { main } : {}),
    ...(mini && isOnScreen(mini, areas) ? { mini } : {})
  }
}

export function saveWindowState(patch: WindowState): void {
  state = { ...load(), ...patch }

  try {
    writeFileSync(statePath(), JSON.stringify(state), 'utf8')
  } catch (error) {
    console.error('Cannot save window state:', error)
  }
}
