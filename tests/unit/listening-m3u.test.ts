import { describe, expect, it } from 'vitest'

import { buildM3u, parseM3u } from '../../src/main/services/m3uService'
import { listenedDelta, playCountThreshold } from '../../src/renderer/src/services/listening'

// Ký tự đặc biệt tạo bằng mã — KHÔNG viết escape trong code (xem CLAUDE.md, mục escape)
const BS = String.fromCharCode(92)
const CR = String.fromCharCode(13)
const LF = String.fromCharCode(10)
const BOM = String.fromCharCode(0xfeff)
const winPath = (...parts: string[]): string => parts.join(BS)

describe('khi nào tính là một lượt nghe', () => {
  it('ngưỡng: 30 giây, hoặc nửa bài nếu bài ngắn', () => {
    expect(playCountThreshold(240)).toBe(30)
    expect(playCountThreshold(40)).toBe(20)
    expect(playCountThreshold(null)).toBe(30)
    expect(playCountThreshold(Number.NaN)).toBe(30)
    expect(playCountThreshold(0)).toBe(30)
  })

  it('chỉ cộng nhịp phát tự nhiên, không cộng đoạn tua', () => {
    expect(listenedDelta(10, 10.25)).toBe(0.25)
    expect(listenedDelta(10, 70)).toBe(0)
    expect(listenedDelta(70, 10)).toBe(0)
    expect(listenedDelta(10, 10)).toBe(0)
  })

  it('nghe liên tục 31 giây → đạt; nghe 5 giây rồi tua tới cuối → không đạt', () => {
    let listened = 0
    for (let t = 0; t < 31; t += 0.25) listened += listenedDelta(t, t + 0.25)
    expect(listened).toBeGreaterThanOrEqual(30)

    listened = 0
    let t = 0
    for (let i = 0; i < 20; i++) {
      listened += listenedDelta(t, t + 0.25)
      t += 0.25
    }
    listened += listenedDelta(t, t + 200)
    expect(listened).toBeLessThan(30)
  })
})

describe('đọc M3U', () => {
  const song = winPath('C:', 'Music', 'Sơn Tùng', 'Lạc Trôi.mp3')
  const content = BOM + [
    '#EXTM3U',
    '#EXTINF:240,Artist - Title',
    song,
    '',
    'sub/relative.mp3',
    '..' + BS + 'up.flac',
    'file:///D:/Nh%E1%BA%A1c/song.mp3',
    'http://radio.example/stream.mp3',
    'smb://nas/share/x.mp3',
    '# comment',
    '  D:/spaced.mp3  '
  ].join(CR + LF)

  const result = parseM3u(content, winPath('E:', 'Lists', 'mine.m3u8'))

  it('đường dẫn Windows có dấu gạch ngược + tiếng Việt giữ nguyên', () => {
    expect(result.paths[0]).toBe(song)
  })

  it('đường dẫn tương đối tính từ thư mục file .m3u', () => {
    expect(result.paths[1]).toBe(winPath('E:', 'Lists', 'sub', 'relative.mp3'))
    expect(result.paths[2]).toBe(winPath('E:', 'up.flac'))
  })

  it('file:/// có ký tự mã hoá → đường dẫn thường', () => {
    expect(result.paths[3]).toBe(winPath('D:', 'Nhạc', 'song.mp3'))
  })

  it('http / smb bị bỏ qua; BOM, CRLF, comment, khoảng trắng không lọt vào', () => {
    expect(result.paths).toHaveLength(5)
    expect(result.skipped).toBe(2)
    expect(result.paths[4]).toMatch(/^D:.spaced\.mp3$/)
  })

  it('file rỗng; xuống dòng kiểu Unix', () => {
    expect(parseM3u('', 'x.m3u').paths).toEqual([])
    expect(parseM3u(['a.mp3', 'b.mp3'].join(LF), '/m/list.m3u').paths).toHaveLength(2)
  })
})

describe('ghi M3U', () => {
  const song = winPath('C:', 'Music', 'Lạc Trôi.mp3')
  const out = buildM3u([
    { filePath: song, title: 'Lạc' + LF + 'Trôi', artist: 'Sơn Tùng M-TP', duration: 233.6 },
    { filePath: 'D:/x.mp3', title: 'No artist', artist: null, duration: null }
  ])
  const lines = out.split(CR + LF)

  it('định dạng EXTM3U, làm tròn giây, bỏ xuống dòng trong tên', () => {
    expect(lines[0]).toBe('#EXTM3U')
    expect(lines[1]).toBe('#EXTINF:234,Sơn Tùng M-TP - Lạc Trôi')
    expect(lines[2]).toBe(song)
    expect(lines[3]).toBe('#EXTINF:-1,No artist')
  })

  it('ghi rồi đọc lại ra đúng danh sách', () => {
    expect(parseM3u(out, 'C:/any.m3u8').paths).toEqual([song, 'D:/x.mp3'])
  })
})
