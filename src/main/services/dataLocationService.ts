import { app } from 'electron'
import { existsSync, promises as fs, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { isInside, pathKey } from './pathUtils'

// ========================================
// NƠI LƯU DỮ LIỆU
//
// Mặc định: userData (%APPDATA%/music-app). Người dùng có thể chuyển sang thư mục khác.
// userData LUÔN giữ file chỉ đường `data-location.json` (và cache của Chromium, khoá một-bản-app).
//
// AN TOÀN DỮ LIỆU:
// - Đổi chỗ chỉ GHI YÊU CẦU, việc chép chạy ở lần khởi động sau, TRƯỚC khi service nào mở file
//   → không có lần ghi nào chen vào giữa chừng.
// - Chỉ CHÉP, không xoá bản cũ. Dữ liệu có sẵn ở đích được dời vào backup-<thời điểm> trước.
// - Chép lỗi → giữ nơi cũ.
// - Nơi lưu không truy cập được (rút ổ) → KHÔNG âm thầm bắt đầu thư viện trống.
// ========================================

// Mọi thứ app lưu
export const DATA_ITEMS = [
  'library.json', 'artwork', 'playlists.json', 'stats.json', 'playback.json', 'settings.json', 'folders.json', 'sync-index.json'
]

// Đánh dấu "thư mục này là kho dữ liệu SAO"
export const DATA_MARKER = 'sao-data.json'

// Thư mục đã chọn không trống → tạo thư mục con, không trộn file vào đồ của người dùng
export const DATA_SUBFOLDER = 'SAO Music Data'

const POINTER_FILE = 'data-location.json'

interface Pointer {
  // undefined = mặc định
  path?: string

  // Yêu cầu đổi chỗ, thực hiện ở lần khởi động sau
  pending?: { to: string; mode: 'copy' | 'use' }
}

let dataDir: string | null = null
let migrationFailed = false

export function getDefaultDataDir(): string {
  return app.getPath('userData')
}

// Mọi service đọc / ghi dữ liệu qua hàm này
export function getDataDir(): string {
  return dataDir ?? getDefaultDataDir()
}

export function isCustomDataDir(): boolean {
  return pathKey(getDataDir()) !== pathKey(getDefaultDataDir())
}

export function didMigrationFail(): boolean {
  return migrationFailed
}

// ========================================
// 1. POINTER
// ========================================

const pointerPath = (): string => join(getDefaultDataDir(), POINTER_FILE)

function readPointer(): Pointer {
  try {
    const data = JSON.parse(readFileSync(pointerPath(), 'utf8')) as Record<string, unknown>
    const pending = data.pending as Record<string, unknown> | undefined

    return {
      path: typeof data.path === 'string' && data.path ? data.path : undefined,
      pending: pending && typeof pending.to === 'string' && (pending.mode === 'copy' || pending.mode === 'use')
        ? { to: pending.to, mode: pending.mode }
        : undefined
    }
  } catch {
    return {}
  }
}

function writePointer(pointer: Pointer): void {
  const temp = `${pointerPath()}.tmp`

  writeFileSync(temp, JSON.stringify(pointer, null, 2), 'utf8')
  renameSync(temp, pointerPath())
}

// ========================================
// 2. KIỂM TRA THƯ MỤC ĐÍCH
// ========================================

export function hasData(folder: string): boolean {
  return existsSync(join(folder, DATA_MARKER)) || existsSync(join(folder, 'library.json'))
}

export type TargetPlan =
  | { kind: 'same' }
  | { kind: 'inside' }
  | { kind: 'new'; dir: string }
  | { kind: 'existing'; dir: string }

// Người dùng chọn `chosen` → dữ liệu sẽ nằm ở đâu
export async function planTarget(chosen: string): Promise<TargetPlan> {
  const current = getDataDir()

  if (pathKey(chosen) === pathKey(current)) return { kind: 'same' }

  // Quay về mặc định: dùng đúng thư mục đó (nó luôn có file của Chromium)
  if (pathKey(chosen) === pathKey(getDefaultDataDir())) {
    return { kind: hasData(chosen) ? 'existing' : 'new', dir: chosen }
  }

  if (isInside(current, chosen)) return { kind: 'inside' }

  if (hasData(chosen)) return { kind: 'existing', dir: chosen }

  const entries = await fs.readdir(chosen).catch(() => [])

  if (entries.length === 0) return { kind: 'new', dir: chosen }

  const dir = join(chosen, DATA_SUBFOLDER)

  if (pathKey(dir) === pathKey(current)) return { kind: 'same' }

  return { kind: hasData(dir) ? 'existing' : 'new', dir }
}

// Ghi thử được vào đích không (ổ chỉ đọc, thư mục không có quyền)
export async function canWrite(dir: string): Promise<boolean> {
  const probe = join(dir, `.sao-write-test-${process.pid}`)

  try {
    await fs.mkdir(dir, { recursive: true })
    await fs.writeFile(probe, '')
    await fs.rm(probe)

    return true
  } catch {
    return false
  }
}

export function requestMove(to: string, mode: 'copy' | 'use'): void {
  writePointer({ ...readPointer(), pending: { to, mode } })
}

// ========================================
// 3. CHÉP DỮ LIỆU
// ========================================

// Tổng số file + số byte, để kiểm tra bản chép
async function measure(path: string): Promise<{ files: number; bytes: number }> {
  const stats = await fs.stat(path).catch(() => null)

  if (!stats) return { files: 0, bytes: 0 }
  if (!stats.isDirectory()) return { files: 1, bytes: stats.size }

  let files = 0
  let bytes = 0

  for (const entry of await fs.readdir(path)) {
    const child = await measure(join(path, entry))

    files += child.files
    bytes += child.bytes
  }

  return { files, bytes }
}

export async function copyData(from: string, to: string): Promise<void> {
  await fs.mkdir(to, { recursive: true })

  // 1. Đích đang có dữ liệu → dời vào backup, không ghi đè
  const existing = DATA_ITEMS.filter((item) => existsSync(join(to, item)))
  const backup = join(to, `backup-${Date.now()}`)

  if (existing.length > 0) {
    await fs.mkdir(backup)

    for (const item of existing) await fs.rename(join(to, item), join(backup, item))
  }

  const copied: string[] = []

  try {
    // 2. Chép rồi đối chiếu số file + dung lượng
    for (const item of DATA_ITEMS) {
      const source = join(from, item)

      if (!existsSync(source)) continue

      copied.push(item)
      await fs.cp(source, join(to, item), { recursive: true })

      const [before, after] = await Promise.all([measure(source), measure(join(to, item))])

      if (before.files !== after.files || before.bytes !== after.bytes) {
        throw new Error(`Copy of ${item} is incomplete`)
      }
    }

    await fs.writeFile(join(to, DATA_MARKER), JSON.stringify({ app: 'sao-music-player' }), 'utf8')
  } catch (error) {
    // 3. Lỗi → gỡ phần vừa chép, trả dữ liệu cũ của đích về chỗ
    for (const item of copied) await fs.rm(join(to, item), { recursive: true, force: true })
    for (const item of existing) await fs.rename(join(backup, item), join(to, item))

    throw error
  }
}

// ========================================
// 4. KHỞI ĐỘNG
// ========================================

export type DataLocationStatus = { status: 'ok' } | { status: 'unavailable'; path: string }

// Gọi TRƯỚC mọi service đọc dữ liệu. Gọi lại được (nút "Thử lại").
export async function initDataLocation(): Promise<DataLocationStatus> {
  let pointer = readPointer()

  // 1. Có yêu cầu đổi chỗ đang chờ
  if (pointer.pending) {
    const { to, mode } = pointer.pending
    const from = pointer.path ?? getDefaultDataDir()
    const toDefault = pathKey(to) === pathKey(getDefaultDataDir())

    try {
      if (mode === 'copy') {
        // Nguồn không còn đó (ổ vừa rút) thì không được "chép rỗng" rồi chuyển sang
        if (pointer.path && !hasData(from)) throw new Error('Source data is not available')

        await copyData(from, to)
      } else if (!hasData(to)) {
        throw new Error('No data in the target folder')
      }

      pointer = { path: toDefault ? undefined : to }
    } catch (error) {
      console.error('Cannot move data folder:', error)
      migrationFailed = true
      pointer = { path: pointer.path }
    }

    writePointer(pointer)
  }

  // 2. Nơi lưu riêng phải truy cập được
  if (pointer.path && !hasData(pointer.path)) {
    return { status: 'unavailable', path: pointer.path }
  }

  dataDir = pointer.path ?? null

  return { status: 'ok' }
}

// Người dùng chọn "Dùng vị trí mặc định" khi nơi lưu riêng không truy cập được
export function forgetCustomDataDir(): void {
  writePointer({})
  dataDir = null
}
