import { promises as fs } from 'node:fs'
import { basename, dirname, extname, join } from 'node:path'
import { parseFile } from 'music-metadata/node'

import type { Lyrics, LyricsLine } from '../../shared/types'

// ========================================
// LỜI BÀI HÁT
// 1. File .lrc cùng tên cạnh file nhạc (người dùng chủ động đặt → ưu tiên)
// 2. Lời nhúng trong tag (đồng bộ hoặc chữ thường)
// ========================================

const MAX_LRC_BYTES = 512 * 1024
const MAX_LINES = 2000

// [phút:giây] hoặc [phút:giây.phần trăm]
const TIME_TAG = /\[(\d{1,3}):(\d{1,2})(?:[.:](\d{1,3}))?\]/g

// Tag thông tin: [ar:...], [ti:...], [offset:+200]
const META_TAG = /^\s*\[([a-z#]+):(.*)\]\s*$/i

type Parsed = { synced: boolean; lines: LyricsLine[] }

// Chữ → lời. Có mốc thời gian → đồng bộ; không → giữ nguyên từng dòng.
export function parseLyricsText(text: string): Parsed | null {
  const rows = text.split(String.fromCharCode(10)).map((row) => row.trimEnd())
  const synced: Array<{ time: number; text: string }> = []
  let offsetMs = 0

  for (const row of rows) {
    const meta = META_TAG.exec(row)

    if (meta) {
      if (meta[1].toLowerCase() === 'offset') offsetMs = Number(meta[2]) || 0
      continue
    }

    const times = [...row.matchAll(TIME_TAG)]

    if (times.length === 0) continue

    // Một dòng có thể mang nhiều mốc (điệp khúc lặp lại)
    const words = row.replace(TIME_TAG, '').trim()

    for (const [, minutes, seconds, fraction = '0'] of times) {
      synced.push({ time: Number(minutes) * 60 + Number(seconds) + Number(`0.${fraction}`), text: words })
    }
  }

  if (synced.length > 0) {
    // offset dương = lời hiện SỚM hơn (quy ước của định dạng LRC)
    const lines = synced
      .map((line) => ({ ...line, time: Math.max(0, line.time - offsetMs / 1000) }))
      .sort((a, b) => a.time - b.time)

    return { synced: true, lines: lines.slice(0, MAX_LINES) }
  }

  const plain = rows.filter((row) => !META_TAG.test(row))

  // Bỏ dòng trống đầu / cuối, giữ dòng trống giữa các đoạn
  while (plain.length > 0 && !plain[0].trim()) plain.shift()
  while (plain.length > 0 && !plain[plain.length - 1].trim()) plain.pop()

  return plain.length > 0
    ? { synced: false, lines: plain.slice(0, MAX_LINES).map((row) => ({ time: null, text: row.trim() })) }
    : null
}

// File .lrc hay được lưu UTF-16 (Notepad "Unicode") — đọc nhầm UTF-8 sẽ ra rác
export function decodeText(data: Buffer): string {
  if (data[0] === 0xff && data[1] === 0xfe) return data.subarray(2).toString('utf16le')

  if (data[0] === 0xfe && data[1] === 0xff) {
    const body = Buffer.from(data.subarray(2, data.length - (data.length % 2)))

    return body.swap16().toString('utf16le')
  }

  const text = data.toString('utf8')

  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
}

interface EmbeddedLyrics {
  text?: string
  timeStampFormat?: number
  syncText?: Array<{ text: string; timestamp?: number }>
}

// ID3 SYLT: timeStampFormat 1 = đếm khung MPEG (không đổi ra giây được) → bỏ qua phần đồng bộ
const MPEG_FRAMES = 1

export function pickEmbedded(entries: EmbeddedLyrics[]): Parsed | null {
  for (const entry of entries) {
    const timed = (entry.syncText ?? []).filter((item) => typeof item.timestamp === 'number')

    if (timed.length > 0 && entry.timeStampFormat !== MPEG_FRAMES) {
      return {
        synced: true,
        lines: timed.slice(0, MAX_LINES).map((item) => ({ time: item.timestamp! / 1000, text: item.text.trim() }))
      }
    }
  }

  for (const entry of entries) {
    const parsed = entry.text ? parseLyricsText(entry.text) : null

    if (parsed) return parsed
  }

  return null
}

async function readLrcFile(audioPath: string): Promise<Parsed | null> {
  const lrcPath = join(dirname(audioPath), `${basename(audioPath, extname(audioPath))}.lrc`)

  try {
    // lstat: không đi theo symlink (có thể trỏ tới file bất kỳ trên máy)
    const stats = await fs.lstat(lrcPath)

    if (!stats.isFile() || stats.size > MAX_LRC_BYTES) return null

    return parseLyricsText(decodeText(await fs.readFile(lrcPath)))
  } catch {
    return null
  }
}

// `audioPath` PHẢI là bài đã được cấp quyền (xem index.ts)
export async function getLyrics(audioPath: string): Promise<Lyrics | null> {
  const fromFile = await readLrcFile(audioPath)

  if (fromFile) return { source: 'lrc', ...fromFile }

  try {
    const metadata = await parseFile(audioPath, { skipCovers: true })
    const embedded = pickEmbedded(metadata.common.lyrics ?? [])

    return embedded ? { source: 'embedded', ...embedded } : null
  } catch (error) {
    console.error('Cannot read lyrics:', error)
    return null
  }
}
