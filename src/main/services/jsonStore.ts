
import { app } from 'electron'
import { promises as fs } from 'node:fs'
import { join } from 'node:path'

// ========================================
// JSON STORE
// Một file JSON trong userData: đọc có kiểm tra, ghi atomic (file tạm → rename),
// các lần ghi chạy nối tiếp nên không ghi chồng lên nhau.
//
// libraryService / playbackStateService có bản riêng viết trước helper này;
// service mới nên dùng helper.
// ========================================

export interface JsonStore<T> {
  // Đọc file. Chưa có file → `fallback`. File hỏng → đổi tên `.corrupt-<ts>` rồi trả `fallback`.
  load: () => Promise<T>
  save: (data: T) => Promise<void>
}

export function createJsonStore<T>(
  fileName: string,
  parse: (value: unknown) => T,
  fallback: () => T
): JsonStore<T> {

  const getPath = (): string => join(app.getPath('userData'), fileName)

  let writeQueue: Promise<void> = Promise.resolve()

  const load = async (): Promise<T> => {
    const filePath = getPath()
    let raw: string

    try {
      raw = await fs.readFile(filePath, 'utf8')
    } catch {
      return fallback()
    }

    try {
      return parse(JSON.parse(raw))
    } catch (error) {
      const backupPath = `${filePath}.corrupt-${Date.now()}`

      console.error(`${fileName} is corrupt, moved to ${backupPath}:`, error)
      await fs.rename(filePath, backupPath).catch(() => undefined)

      return fallback()
    }
  }

  const save = (data: T): Promise<void> => {
    // Chụp nội dung NGAY để lần ghi phản ánh đúng state lúc gọi
    const content = JSON.stringify(data, null, 2)

    const write = writeQueue.then(async () => {
      const filePath = getPath()
      const tempPath = `${filePath}.tmp`

      await fs.mkdir(app.getPath('userData'), { recursive: true })
      await fs.writeFile(tempPath, content, 'utf8')
      await fs.rename(tempPath, filePath)
    })

    writeQueue = write.catch((error) => {
      console.error(`Failed to save ${fileName}:`, error)
    })

    return write
  }

  return { load, save }
}

// ========================================
// VALIDATION HELPERS
// ========================================

export const MAX_PATH_LENGTH = 4096

export function isPath(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= MAX_PATH_LENGTH
}

// Lọc mảng đường dẫn hợp lệ, bỏ phần tử sai kiểu (không ném lỗi cả mảng)
export function pathList(value: unknown, limit = 100_000): string[] {
  return Array.isArray(value) ? value.filter(isPath).slice(0, limit) : []
}
