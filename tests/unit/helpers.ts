import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// Thư mục userData tạm cho mỗi file test (electron.app.getPath được mock trỏ vào đây)
export function createTempUserData(prefix: string): string {
  return mkdtempSync(join(tmpdir(), `sao-test-${prefix}-`))
}

// Ảnh PNG 1×1 hợp lệ — dùng làm ảnh bìa
export const PNG_A =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='

export const PNG_B =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
