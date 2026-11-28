import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

import { CHUNK_BYTES, createFileStream, parseByteRange } from '../../src/main/services/mediaStream'
import { createTempUserData } from './helpers'

vi.mock('electron', () => ({ app: { getPath: () => '' } }))

const { findAudioFiles } = await import('../../src/main/services/scanService')

describe('đọc file theo luồng', () => {
  // Nội dung đoán được: byte thứ i = i % 251
  const make = async (size: number): Promise<{ file: string; data: Buffer }> => {
    const file = join(createTempUserData('stream'), 'v.mp4')
    const data = Buffer.from(Array.from({ length: size }, (_, index) => index % 251))

    await fs.writeFile(file, data)

    return { file, data }
  }

  const read = async (stream: ReadableStream<Uint8Array>): Promise<Buffer[]> => {
    const chunks: Buffer[] = []

    for await (const chunk of stream as unknown as AsyncIterable<Uint8Array>) chunks.push(Buffer.from(chunk))

    return chunks
  }

  it('trả đúng đoạn, chia khúc không quá CHUNK_BYTES', async () => {
    const { file, data } = await make(CHUNK_BYTES * 2 + 100)
    const whole = await read(createFileStream(file, 0, data.length - 1))

    expect(whole.length).toBe(3)
    expect(Math.max(...whole.map((chunk) => chunk.length))).toBe(CHUNK_BYTES)
    expect(Buffer.concat(whole).equals(data)).toBe(true)

    const part = Buffer.concat(await read(createFileStream(file, 10, 19)))

    expect(part.equals(data.subarray(10, 20))).toBe(true)
  })

  it('huỷ giữa chừng thì đóng file (xoá được ngay trên Windows); file rỗng → không có gì', async () => {
    const { file } = await make(CHUNK_BYTES * 3)
    const reader = createFileStream(file, 0, CHUNK_BYTES * 3 - 1).getReader()

    await reader.read()
    await reader.cancel()
    await fs.rm(file)

    const empty = await make(0)

    expect(await read(createFileStream(empty.file, 0, -1))).toEqual([])
  })

  it('header Range: đầu-cuối, mở cuối, N byte cuối; sai / ngoài file → null', () => {
    expect(parseByteRange('bytes=0-99', 1000)).toEqual({ start: 0, end: 99 })
    expect(parseByteRange('bytes=500-', 1000)).toEqual({ start: 500, end: 999 })
    expect(parseByteRange('bytes=-100', 1000)).toEqual({ start: 900, end: 999 })
    expect(parseByteRange('bytes=0-5000', 1000)).toEqual({ start: 0, end: 999 })

    for (const bad of ['bytes=-', 'bytes=1000-', 'bytes=9-2', 'items=0-1', 'bytes=0-1,3-4']) {
      expect(parseByteRange(bad, 1000), bad).toBeNull()
    }
  })
})

describe('quét file video', () => {
  it('MP4 / WebM được nhận; MKV, AVI... được báo là chưa hỗ trợ', async () => {
    const dir = createTempUserData('scan-video')

    for (const name of ['a.mp4', 'b.WEBM', 'c.mkv', 'd.avi', 'e.txt']) await fs.writeFile(join(dir, name), 'x')

    const found = await findAudioFiles([dir])

    expect(found.files).toEqual([join(dir, 'a.mp4'), join(dir, 'b.WEBM')])
    expect(found.unsupported).toEqual([join(dir, 'c.mkv'), join(dir, 'd.avi')])

    const chosen = await findAudioFiles([join(dir, 'c.mkv'), join(dir, 'e.txt')])

    expect(chosen.unsupported).toEqual([join(dir, 'c.mkv')])
    expect(chosen.rejected).toEqual([join(dir, 'e.txt')])
  })
})
