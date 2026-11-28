import { dirname, extname, isAbsolute, join, normalize, relative, sep } from 'node:path'

// ========================================
// PATH HELPERS — hàm thuần, không đụng đĩa
// ========================================

// Khoá so sánh đường dẫn. Windows không phân biệt hoa / thường: "e:/Music" và "E:/music" là MỘT file.
// So chuỗi trực tiếp sẽ nhập trùng bài (đã gặp chuyện ổ đĩa hoa / thường ở Phase 7).
export function pathKey(filePath: string): string {
  const normalized = normalize(filePath)

  return process.platform === 'win32' ? normalized.toLowerCase() : normalized
}

// `filePath` nằm trong `folder` (ở bất kỳ độ sâu nào)
export function isInside(folder: string, filePath: string): boolean {
  const path = relative(pathKey(folder), pathKey(filePath))

  return path !== '' && path !== '..' && !path.startsWith('..' + sep) && !isAbsolute(path)
}

// ========================================
// NHẬN RA FILE ĐỔI TÊN / DI CHUYỂN
// ========================================

export interface StampedPath {
  filePath: string
  size: number
  modifiedAt: number
}

export interface PathMove {
  from: string
  to: string
}

// Đổi tên / di chuyển giữ nguyên kích thước và thời điểm sửa. Ghép bài "mất" với file "mới" khi
// trùng cả hai (và cùng đuôi). CHỈ ghép khi mỗi bên đúng MỘT ứng viên — hai bản giống hệt nhau thì
// không đoán, để người dùng tự chỉ.
export function matchRenamed(missing: StampedPath[], found: StampedPath[]): PathMove[] {
  const keyOf = (item: StampedPath): string =>
    `${extname(item.filePath).toLowerCase()}|${item.size}|${item.modifiedAt}`

  const group = (items: StampedPath[]): Map<string, string[]> => {
    const groups = new Map<string, string[]>()

    for (const item of items) {
      const key = keyOf(item)

      groups.set(key, [...(groups.get(key) ?? []), item.filePath])
    }

    return groups
  }

  const foundGroups = group(found)

  return [...group(missing)].flatMap(([key, from]): PathMove[] => {
    const to = foundGroups.get(key)

    return from.length === 1 && to?.length === 1 ? [{ from: from[0], to: to[0] }] : []
  })
}

// ========================================
// TÌM LẠI CẢ THƯ MỤC
// ========================================

// Người dùng chỉ chỗ mới của MỘT file (from → to). Các file mất khác nằm cùng cây thư mục cũ nhiều
// khả năng đã dời theo → gợi ý đường dẫn mới cho chúng. Chỉ là GỢI Ý: nơi gọi phải kiểm tra file có thật.
//
//   D:/Music/Rock/a.mp3 → E:/Backup/Rock/a.mp3  ⇒  mọi thứ dưới D:/Music dời sang E:/Backup
export function suggestRelocations(from: string, to: string, missing: string[]): PathMove[] {
  const oldParts = normalize(from).split(sep)
  const newParts = normalize(to).split(sep)

  // Bỏ phần đuôi giống nhau (giữ lại ít nhất phần gốc ổ đĩa của mỗi bên)
  let common = 0

  while (
    common < Math.min(oldParts.length, newParts.length) - 1 &&
    pathKey(oldParts[oldParts.length - 1 - common]) === pathKey(newParts[newParts.length - 1 - common])
  ) {
    common++
  }

  // Tên file cũng đổi → các file cùng thư mục dời theo thư mục
  const oldPrefix = common > 0 ? oldParts.slice(0, -common).join(sep) : dirname(from)
  const newPrefix = common > 0 ? newParts.slice(0, -common).join(sep) : dirname(to)

  return missing.flatMap((filePath): PathMove[] => {
    if (pathKey(filePath) === pathKey(from) || !isInside(oldPrefix + sep, filePath)) return []

    const target = join(newPrefix + sep, relative(oldPrefix + sep, filePath))

    return pathKey(target) === pathKey(filePath) ? [] : [{ from: filePath, to: target }]
  })
}
