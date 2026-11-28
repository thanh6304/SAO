import { promises as fs, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import type { PlaybackSnapshot, RepeatMode } from '../../shared/types'
import { getDataDir } from './dataLocationService'

// ========================================
// 1. STORAGE
// ========================================
//
// userData/playback.json — bài đang nghe, vị trí, âm lượng, hàng đợi, shuffle / repeat.
//
// BẢO MẬT: file này chứa đường dẫn do RENDERER gửi lên. Main chỉ lưu và trả lại,
// KHÔNG BAO GIỜ dùng nó để cấp quyền phát (authorizeAudioFile). Renderer khôi phục bài
// bằng music:get-audio-source như bình thường — chỉ bài trong thư viện mới phát được.

// Giới hạn để renderer không ghi được file khổng lồ
const MAX_LIST_LENGTH = 20_000
const MAX_PATH_LENGTH = 4096

function getPlaybackPath(): string {
  return join(getDataDir(), 'playback.json')
}

// ========================================
// 2. VALIDATION
// ========================================

function isPath(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= MAX_PATH_LENGTH
}

function parsePathList(value: unknown): string[] | null {
  if (!Array.isArray(value) || value.length > MAX_LIST_LENGTH || !value.every(isPath)) {
    return null
  }

  return value
}

function clamp(value: unknown, min: number, max: number, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(Math.max(value, min), max)
    : fallback
}

const REPEAT_MODES: RepeatMode[] = ['off', 'all', 'one']

// Kiểm tra dữ liệu từ renderer hoặc từ file. Trả về null nếu không hợp lệ.
export function parsePlaybackSnapshot(value: unknown): PlaybackSnapshot | null {

  if (!value || typeof value !== 'object') {
    return null
  }

  const data = value as Record<string, unknown>

  const upNext = parsePathList(data.upNext)

  if (!upNext) {
    return null
  }

  const shuffledOrder = data.shuffledOrder === null
    ? null
    : parsePathList(data.shuffledOrder)

  // Thiếu (file lưu trước Phase 5) hoặc không hợp lệ → null = cả thư viện
  const context = Array.isArray(data.context)
    ? parsePathList(data.context)
    : null

  return {
    current: isPath(data.current) ? data.current : null,
    position: clamp(data.position, 0, 7 * 24 * 3600, 0),

    volume: clamp(data.volume, 0, 1, 1),
    muted: data.muted === true,

    shuffle: data.shuffle === true,
    repeat: REPEAT_MODES.includes(data.repeat as RepeatMode) ? data.repeat as RepeatMode : 'off',

    anchor: isPath(data.anchor) ? data.anchor : null,
    upNext,
    shuffledOrder,
    context
  }
}

// ========================================
// 3. LOAD / SAVE
// ========================================

export async function loadPlaybackState(): Promise<PlaybackSnapshot | null> {
  try {
    const raw = await fs.readFile(getPlaybackPath(), 'utf8')

    return parsePlaybackSnapshot(JSON.parse(raw))
  } catch {
    // Chưa có file hoặc file hỏng → bắt đầu mới, không cần báo lỗi
    return null
  }
}

// Hàng đợi ghi: các lần lưu chạy nối tiếp, không ghi chồng lên nhau
let writeQueue: Promise<void> = Promise.resolve()

// Đã ghi bản cuối lúc đóng cửa sổ → bỏ các lần ghi bất đồng bộ còn xếp hàng,
// tránh bản cũ ghi đè bản mới
let finalStateWritten = false

export function savePlaybackState(snapshot: PlaybackSnapshot): Promise<void> {

  const content = JSON.stringify(snapshot)

  const write = writeQueue.then(async () => {
    if (finalStateWritten) return

    const filePath = getPlaybackPath()
    const tempPath = `${filePath}.tmp`

    await fs.writeFile(tempPath, content, 'utf8')
    await fs.rename(tempPath, filePath)
  })

  writeQueue = write.catch((error) => {
    console.error('Failed to save playback state:', error)
  })

  return write
}

// Bài đổi đường dẫn → trạng thái phát đã lưu trỏ theo, để lần khôi phục sau không mất hàng đợi.
// (Renderer đang chạy cũng tự đổi trong state của nó rồi lưu lại.)
export async function remapPlaybackState(moves: Map<string, string>): Promise<void> {
  const snapshot = await loadPlaybackState()

  if (!snapshot) return

  const one = (filePath: string | null): string | null => (filePath ? moves.get(filePath) ?? filePath : null)
  const many = (list: string[]): string[] => list.map((filePath) => moves.get(filePath) ?? filePath)

  await savePlaybackState({
    ...snapshot,
    current: one(snapshot.current),
    anchor: one(snapshot.anchor),
    upNext: many(snapshot.upNext),
    shuffledOrder: snapshot.shuffledOrder && many(snapshot.shuffledOrder),
    context: snapshot.context && many(snapshot.context)
  })
}

// Gọi khi tạo cửa sổ mới (macOS: đóng cửa sổ không thoát app, mở lại thì phải lưu tiếp được)
export function resumePlaybackStateWrites(): void {
  finalStateWritten = false
}

// Ghi đồng bộ — CHỈ dùng khi cửa sổ sắp đóng, lúc không còn thời gian chờ ghi bất đồng bộ
export function savePlaybackStateSync(snapshot: PlaybackSnapshot): void {
  finalStateWritten = true

  try {
    const filePath = getPlaybackPath()
    const tempPath = `${filePath}.tmp`

    writeFileSync(tempPath, JSON.stringify(snapshot), 'utf8')
    renameSync(tempPath, filePath)
  } catch (error) {
    console.error('Failed to save playback state on exit:', error)
  }
}
