import { promises as fs } from 'node:fs'

// ========================================
// ĐỌC FILE THEO LUỒNG
// Video vài trăm MB không được nạp cả đoạn vào bộ nhớ: đọc từng khúc, khi trình duyệt cần.
// ========================================

export const CHUNK_BYTES = 256 * 1024

// Các byte [start, end] (tính cả end) của file. Trình duyệt huỷ giữa chừng (tua) → đóng file.
export function createFileStream(filePath: string, start: number, end: number): ReadableStream<Uint8Array> {
  let handle: fs.FileHandle | null = null
  let position = start

  const close = async (): Promise<void> => {
    const open = handle
    handle = null

    await open?.close()
  }

  return new ReadableStream<Uint8Array>({
    async start() {
      handle = await fs.open(filePath, 'r')
    },

    async pull(controller) {
      const length = Math.min(CHUNK_BYTES, end - position + 1)

      if (!handle || length <= 0) {
        await close()
        controller.close()
        return
      }

      const buffer = new Uint8Array(length)
      const { bytesRead } = await handle.read(buffer, 0, length, position)

      // File bị cắt ngắn giữa chừng
      if (bytesRead === 0) {
        await close()
        controller.close()
        return
      }

      position += bytesRead
      controller.enqueue(bytesRead === length ? buffer : buffer.subarray(0, bytesRead))
    },

    cancel: close
  })
}

// Header Range "bytes=a-b" → đoạn cần trả; null = không hợp lệ / ngoài file
export function parseByteRange(range: string, fileSize: number): { start: number; end: number } | null {
  const match = /^bytes=(\d*)-(\d*)$/.exec(range)

  if (!match || (!match[1] && !match[2])) return null

  // "bytes=-500" = 500 byte cuối
  const start = match[1] ? Number(match[1]) : Math.max(0, fileSize - Number(match[2]))
  const end = match[1] && match[2] ? Math.min(Number(match[2]), fileSize - 1) : fileSize - 1

  return start <= end && start < fileSize ? { start, end } : null
}
