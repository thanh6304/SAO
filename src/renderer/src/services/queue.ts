// ========================================
// PLAYBACK QUEUE
// Hàm thuần (pure): nhận state cũ → trả state mới. Không đụng React, không đụng audio.
//
// Mô hình (giống Spotify):
// - upNext:  hàng đợi người dùng tự thêm ("Play next" / "Add to queue"), luôn phát TRƯỚC
// - ngữ cảnh: danh sách người dùng đang xem lúc bấm phát (album, kết quả tìm kiếm, danh sách đã
//            sắp xếp...) hoặc cả thư viện; xáo trộn khi bật shuffle
// - anchor:  bài ngữ cảnh phát gần nhất. Lưu bằng ĐƯỜNG DẪN, không bằng index,
//            để import / xoá bài giữa chừng không làm lệch vị trí.
// ========================================

import type { RepeatMode } from '../../../shared/types'

export type { RepeatMode }

export interface QueueState {
  // Bài đang nạp vào player
  current: string | null

  // Bài ngữ cảnh phát gần nhất (current có thể là bài từ upNext, khi đó anchor ≠ current)
  anchor: string | null

  // Hàng đợi người dùng
  upNext: string[]

  shuffle: boolean
  repeat: RepeatMode

  // Thứ tự ngữ cảnh khi shuffle bật (null = không xáo)
  shuffledOrder: string[] | null

  // Danh sách đang xem lúc bấm phát. null = cả thư viện (bài mới import tự nối vào).
  context: string[] | null
}

export const initialQueueState: QueueState = {
  current: null,
  anchor: null,
  upNext: [],
  shuffle: false,
  repeat: 'off',
  shuffledOrder: null,
  context: null
}

// Bài có phát được không (còn trong thư viện + file còn tồn tại)
export type IsPlayable = (filePath: string) => boolean

// ========================================
// 1. HELPERS
// ========================================

// Fisher–Yates. `random` truyền vào được để test có kết quả cố định.
export function shuffleArray<T>(items: T[], random: () => number = Math.random): T[] {
  const result = [...items]

  for (let index = result.length - 1; index > 0; index--) {
    const swapIndex = Math.floor(random() * (index + 1))

    ;[result[index], result[swapIndex]] = [result[swapIndex], result[index]]
  }

  return result
}

// Danh sách gốc của ngữ cảnh (chưa xáo), chỉ gồm bài còn trong thư viện
function contextBase(state: QueueState, library: string[]): string[] {
  if (!state.context) return library

  const inLibrary = new Set(library)

  return state.context.filter((filePath) => inLibrary.has(filePath))
}

// Thứ tự ngữ cảnh hiện tại
// Shuffle: giữ thứ tự đã xáo, bỏ bài đã bị xoá, nối bài mới vào cuối
// (bài mới chỉ có khi ngữ cảnh là cả thư viện — vừa import thêm)
export function contextOrder(state: QueueState, library: string[]): string[] {
  const base = contextBase(state, library)

  if (!state.shuffle || !state.shuffledOrder) {
    return base
  }

  const inBase = new Set(base)
  const order = state.shuffledOrder.filter((filePath) => inBase.has(filePath))
  const inOrder = new Set(order)

  return [...order, ...base.filter((filePath) => !inOrder.has(filePath))]
}

// Tìm bài phát được kế tiếp trong ngữ cảnh, tính từ vị trí `from` (không tính chính nó)
function findInContext(
  order: string[],
  from: number,
  direction: 1 | -1,
  wrap: boolean,
  isPlayable: IsPlayable
): string | null {

  for (let step = 1; step <= order.length; step++) {
    let index = from + step * direction

    if (index < 0 || index >= order.length) {
      if (!wrap) return null

      index = ((index % order.length) + order.length) % order.length
    }

    // Đã quay vòng về đúng chỗ xuất phát
    if (index === from) return null

    if (isPlayable(order[index])) return order[index]
  }

  return null
}

// ========================================
// 2. START
// ========================================

// Người dùng bấm vào một bài trong danh sách → phát bài đó, ngữ cảnh bắt đầu từ đây.
// `context`: danh sách đang hiển thị (album, kết quả tìm kiếm...). Bỏ trống = cả thư viện.
export function startFrom(
  state: QueueState,
  library: string[],
  filePath: string,
  random?: () => number,
  context: string[] | null = null
): QueueState {

  const next: QueueState = { ...state, current: filePath, anchor: filePath, context }
  const base = contextBase(next, library)

  return {
    ...next,

    // Shuffle: xáo lại, bài vừa chọn đứng đầu
    shuffledOrder: state.shuffle
      ? [filePath, ...shuffleArray(base.filter((item) => item !== filePath), random)]
      : null
  }
}

// ========================================
// 3. NEXT / PREVIOUS
// ========================================

// Bài kế tiếp. Trả về null nếu không còn bài nào (hết danh sách, repeat off).
// `auto`: true khi bài hiện tại phát xong (để áp dụng repeat one)
export function advance(
  state: QueueState,
  library: string[],
  isPlayable: IsPlayable,
  auto = false
): QueueState | null {

  // 1. Repeat one: chỉ áp dụng khi bài tự hết — bấm Next vẫn sang bài khác
  if (auto && state.repeat === 'one' && state.current && isPlayable(state.current)) {
    return state
  }

  // 2. Hàng đợi người dùng được ưu tiên. Bỏ qua bài không phát được.
  const upNext = [...state.upNext]

  while (upNext.length > 0) {
    const candidate = upNext.shift()!

    if (isPlayable(candidate)) {
      return { ...state, current: candidate, upNext }
    }
  }

  // 3. Tiếp tục ngữ cảnh từ anchor
  const order = contextOrder(state, library)
  const from = state.anchor ? order.indexOf(state.anchor) : -1
  const next = findInContext(order, from, 1, state.repeat === 'all', isPlayable)

  if (next) {
    return { ...state, current: next, anchor: next, upNext }
  }

  // Repeat all mà chỉ còn đúng một bài phát được → phát lại chính nó
  if (state.repeat === 'all' && state.anchor && from >= 0 && isPlayable(state.anchor)) {
    return { ...state, current: state.anchor, upNext }
  }

  return null
}

// Bài trước. Trả về null nếu không có.
export function retreat(
  state: QueueState,
  library: string[],
  isPlayable: IsPlayable
): QueueState | null {

  const order = contextOrder(state, library)
  const from = state.anchor ? order.indexOf(state.anchor) : -1

  // Đang phát bài từ hàng đợi người dùng → quay về bài ngữ cảnh ngay trước nó
  if (state.anchor && state.current !== state.anchor && from >= 0 && isPlayable(state.anchor)) {
    return { ...state, current: state.anchor }
  }

  if (from < 0) return null

  const previous = findInContext(order, from, -1, state.repeat === 'all', isPlayable)

  if (!previous) return null

  return { ...state, current: previous, anchor: previous }
}

// ========================================
// 4. MODES
// ========================================

export function toggleShuffle(
  state: QueueState,
  library: string[],
  random?: () => number
): QueueState {

  if (state.shuffle) {
    // Tắt: quay về thứ tự thư viện, tiếp tục từ bài ngữ cảnh hiện tại
    return { ...state, shuffle: false, shuffledOrder: null }
  }

  // Bật: bài ĐANG PHÁT đứng đầu, phần còn lại xáo trộn (giống Spotify).
  // Bài đang phát có thể đến từ hàng đợi người dùng (current ≠ anchor) — vẫn lấy current,
  // nếu không nó sẽ xuất hiện lại trong "Next from library".
  const head = state.current ?? state.anchor
  const base = contextBase(state, library)

  return {
    ...state,
    anchor: head,
    shuffle: true,
    shuffledOrder: head
      ? [head, ...shuffleArray(base.filter((item) => item !== head), random)]
      : shuffleArray(base, random)
  }
}

const repeatCycle: Record<RepeatMode, RepeatMode> = {
  off: 'all',
  all: 'one',
  one: 'off'
}

export function cycleRepeat(state: QueueState): QueueState {
  return { ...state, repeat: repeatCycle[state.repeat] }
}

// ========================================
// 5. USER QUEUE
// ========================================

// Một hoặc nhiều bài. Nhiều bài: giữ ĐÚNG THỨ TỰ truyền vào (Play next [1, 2, 3] → phát 1, 2, 3
// rồi mới tới hàng đợi cũ — không phải 3, 2, 1).
export function playNext(state: QueueState, filePaths: string | readonly string[]): QueueState {
  const items = typeof filePaths === 'string' ? [filePaths] : filePaths

  return { ...state, upNext: [...items, ...state.upNext] }
}

export function addToQueue(state: QueueState, filePaths: string | readonly string[]): QueueState {
  const items = typeof filePaths === 'string' ? [filePaths] : filePaths

  return { ...state, upNext: [...state.upNext, ...items] }
}

export function removeFromQueue(state: QueueState, index: number): QueueState {
  if (index < 0 || index >= state.upNext.length) return state

  return { ...state, upNext: state.upNext.filter((_, itemIndex) => itemIndex !== index) }
}

export function moveInQueue(state: QueueState, from: number, to: number): QueueState {
  const length = state.upNext.length

  if (from === to || from < 0 || from >= length || to < 0 || to >= length) {
    return state
  }

  const upNext = [...state.upNext]
  const [item] = upNext.splice(from, 1)

  upNext.splice(to, 0, item)

  return { ...state, upNext }
}

export function clearQueue(state: QueueState): QueueState {
  return { ...state, upNext: [] }
}

// ========================================
// 6. LIBRARY CHANGES
// ========================================

// Bài bị xoá khỏi thư viện: dọn khỏi hàng đợi, giữ vị trí ngữ cảnh hợp lý
// `previousLibrary`: thư viện TRƯỚC khi xoá — để tìm bài đứng trước anchor
export function pruneRemoved(
  state: QueueState,
  previousLibrary: string[],
  library: string[]
): QueueState {

  const inLibrary = new Set(library)

  let anchor = state.anchor

  // Anchor bị xoá → lùi về bài còn lại gần nhất đứng trước nó,
  // để "Next" vẫn đi tiếp từ đúng chỗ
  if (anchor && !inLibrary.has(anchor)) {
    const order = contextOrder(state, previousLibrary)
    const index = order.indexOf(anchor)

    anchor = null

    for (let cursor = index - 1; cursor >= 0; cursor--) {
      if (inLibrary.has(order[cursor])) {
        anchor = order[cursor]
        break
      }
    }
  }

  return {
    ...state,
    current: state.current && inLibrary.has(state.current) ? state.current : null,
    anchor,
    upNext: state.upNext.filter((filePath) => inLibrary.has(filePath)),
    shuffledOrder: state.shuffledOrder?.filter((filePath) => inLibrary.has(filePath)) ?? null,
    context: state.context?.filter((filePath) => inLibrary.has(filePath)) ?? null
  }
}

// Bài đổi đường dẫn (file bị dời / đổi tên) → hàng đợi trỏ theo, không mất vị trí
export function remapPaths(state: QueueState, moves: ReadonlyMap<string, string>): QueueState {
  const one = (filePath: string | null): string | null => (filePath ? moves.get(filePath) ?? filePath : null)
  const many = (list: string[]): string[] => list.map((filePath) => moves.get(filePath) ?? filePath)

  return {
    ...state,
    current: one(state.current),
    anchor: one(state.anchor),
    upNext: many(state.upNext),
    shuffledOrder: state.shuffledOrder && many(state.shuffledOrder),
    context: state.context && many(state.context)
  }
}

// ========================================
// 7. VIEW
// ========================================

// Các bài sẽ phát tiếp từ ngữ cảnh (cho panel hàng đợi), không tính upNext
export function upcomingFromContext(
  state: QueueState,
  library: string[],
  isPlayable: IsPlayable,
  limit: number
): string[] {

  const order = contextOrder(state, library)
  const from = state.anchor ? order.indexOf(state.anchor) : -1
  const result: string[] = []

  for (let step = 1; step <= order.length && result.length < limit; step++) {
    let index = from + step

    if (index >= order.length) {
      if (state.repeat !== 'all') break

      index %= order.length
    }

    if (index === from) break

    if (isPlayable(order[index])) {
      result.push(order[index])
    }
  }

  return result
}
