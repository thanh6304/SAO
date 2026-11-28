// ========================================
// SELECTION — chọn nhiều bài
// Hàm thuần (pure): nhận state cũ → trả state mới. Có test (tests/unit/selection.test.ts).
//
// Quy ước giống File Explorer:
// - Ctrl + click: thêm / bỏ một bài, bài đó thành "mốc" (anchor)
// - Shift + click: chọn dải từ mốc tới bài vừa bấm (THAY selection hiện tại, mốc giữ nguyên)
// - Ctrl + Shift + click: thêm dải vào selection hiện tại
// ========================================

export interface Selection {
  paths: ReadonlySet<string>

  // Bài bấm gần nhất bằng Ctrl + click (điểm đầu của dải khi Shift + click)
  anchor: string | null
}

export const emptySelection: Selection = { paths: new Set(), anchor: null }

export type SelectMode = 'toggle' | 'range' | 'range-add'

// `list`: thứ tự bài ĐANG HIỂN THỊ (dải được tính theo thứ tự này)
export function clickSelect(
  selection: Selection,
  list: readonly string[],
  filePath: string,
  mode: SelectMode
): Selection {

  if (mode === 'toggle') {
    const paths = new Set(selection.paths)

    if (paths.has(filePath)) paths.delete(filePath)
    else paths.add(filePath)

    return { paths, anchor: filePath }
  }

  const target = list.indexOf(filePath)

  if (target < 0) return selection

  // Chưa có mốc (hoặc mốc không nằm trong danh sách này) → dải chỉ gồm bài vừa bấm
  const anchorIndex = selection.anchor ? list.indexOf(selection.anchor) : -1
  const from = anchorIndex >= 0 ? anchorIndex : target
  const [start, end] = from <= target ? [from, target] : [target, from]
  const range = list.slice(start, end + 1)

  const paths = mode === 'range-add'
    ? new Set([...selection.paths, ...range])
    : new Set(range)

  return { paths, anchor: anchorIndex >= 0 ? selection.anchor : filePath }
}

export function selectAll(list: readonly string[]): Selection {
  return { paths: new Set(list), anchor: list[0] ?? null }
}

// Bài bị xoá khỏi thư viện / không còn hiển thị → bỏ khỏi selection
export function pruneSelection(selection: Selection, keep: (filePath: string) => boolean): Selection {
  const paths = [...selection.paths].filter(keep)

  if (paths.length === selection.paths.size) return selection

  return {
    paths: new Set(paths),
    anchor: selection.anchor && keep(selection.anchor) ? selection.anchor : null
  }
}

// Các bài đang chọn THEO THỨ TỰ HIỂN THỊ (thao tác như "Play next" giữ đúng thứ tự người dùng thấy).
// Bài đã chọn nhưng không có trong `list` (vd. đã đổi bộ lọc) xếp sau, theo thứ tự đã chọn.
export function orderedSelection(selection: Selection, list: readonly string[]): string[] {
  const inList = list.filter((filePath) => selection.paths.has(filePath))
  const shown = new Set(inList)

  return [...inList, ...[...selection.paths].filter((filePath) => !shown.has(filePath))]
}
