import { existsSync, promises as fs } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import type { PlayerStatus } from '../../src/shared/types'
import { findLyricLine } from '../../src/renderer/src/services/lyrics'
import { createTempUserData } from './helpers'

const { userData } = vi.hoisted(() => ({ userData: { path: '' } }))

vi.mock('electron', () => ({ app: { getPath: () => userData.path }, Notification: {}, nativeImage: {} }))

const lyrics = await import('../../src/main/services/lyricsService')
const data = await import('../../src/main/services/dataLocationService')
const { decideNotification } = await import('../../src/main/services/notificationService')

const NL = String.fromCharCode(10)
const lines = (...rows: string[]): string => rows.join(NL)

// ========================================
// 1. LỜI BÀI HÁT
// ========================================

describe('lời bài hát', () => {
  it('LRC: nhiều mốc một dòng, sắp theo thời gian, offset, bỏ tag thông tin', () => {
    const parsed = lyrics.parseLyricsText(lines('[ar: Someone]', '[offset:+500]', '[00:10.50][01:00]chorus', '[00:02]intro'))

    expect(parsed?.synced).toBe(true)
    expect(parsed?.lines).toEqual([
      { time: 1.5, text: 'intro' },
      { time: 10, text: 'chorus' },
      { time: 59.5, text: 'chorus' }
    ])
  })

  it('chữ thường: giữ dòng trống giữa đoạn, bỏ dòng trống đầu / cuối; rỗng → null', () => {
    expect(lyrics.parseLyricsText(lines('', 'one', '', 'two', ''))).toEqual({
      synced: false,
      lines: [{ time: null, text: 'one' }, { time: null, text: '' }, { time: null, text: 'two' }]
    })
    expect(lyrics.parseLyricsText(lines('', '  '))).toBeNull()
  })

  it('lời nhúng: ưu tiên phần đồng bộ; mốc theo khung MPEG thì dùng chữ', () => {
    const syncText = [{ text: 'a', timestamp: 1500 }]

    expect(lyrics.pickEmbedded([{ text: 'plain' }, { timeStampFormat: 2, syncText }]))
      .toEqual({ synced: true, lines: [{ time: 1.5, text: 'a' }] })
    expect(lyrics.pickEmbedded([{ text: 'plain', timeStampFormat: 1, syncText }])?.synced).toBe(false)
    expect(lyrics.pickEmbedded([])).toBeNull()
  })

  it('đọc đúng UTF-8 có BOM và UTF-16 (cả hai thứ tự byte)', () => {
    const text = 'Lạc Trôi'
    const bom = String.fromCharCode(0xfeff)
    const le = Buffer.from(bom + text, 'utf16le')

    expect(lyrics.decodeText(Buffer.from(bom + text, 'utf8'))).toBe(text)
    expect(lyrics.decodeText(le)).toBe(text)
    expect(lyrics.decodeText(Buffer.from(le).swap16())).toBe(text)
  })

  it('file .lrc cạnh file nhạc được ưu tiên; không có gì → null', async () => {
    const dir = createTempUserData('lyrics')

    await fs.writeFile(join(dir, 'song.lrc'), '[00:01]hello')
    await fs.writeFile(join(dir, 'song.mp3'), 'x')

    expect(await lyrics.getLyrics(join(dir, 'song.mp3')))
      .toEqual({ source: 'lrc', synced: true, lines: [{ time: 1, text: 'hello' }] })

    await fs.writeFile(join(dir, 'other.mp3'), 'x')

    expect(await lyrics.getLyrics(join(dir, 'other.mp3'))).toBeNull()
  })

  it('findLyricLine: dòng cuối đã tới, hiện sớm 0,2 giây', () => {
    const rows = [{ time: 1, text: 'a' }, { time: 5, text: 'b' }, { time: 9, text: 'c' }]

    expect([0, 0.9, 4.7, 4.9, 100].map((time) => findLyricLine(rows, time))).toEqual([-1, 0, 0, 1, 2])
    expect(findLyricLine([], 3)).toBe(-1)
  })
})

// ========================================
// 2. THÔNG BÁO
// ========================================

describe('thông báo đổi bài', () => {
  const status = (title: string | null, isPlaying = true): PlayerStatus => ({
    hasSong: true, isPlaying, hasPrevious: true, hasNext: true, title, artist: 'x', artworkUrl: null, linkPlaying: false
  })
  const away = { enabled: true, focused: false }

  it('chỉ khi bài MỚI đang phát và cửa sổ không được focus', () => {
    const first = decideNotification(null, status('A'), away)

    expect(first.show).toBe(true)
    expect(decideNotification(first.key, status('A'), away).show).toBe(false)
    expect(decideNotification(first.key, status('B'), away).show).toBe(true)
    expect(decideNotification(first.key, status('B'), { enabled: true, focused: true }).show).toBe(false)
    expect(decideNotification(first.key, status('B'), { enabled: false, focused: false }).show).toBe(false)
  })

  it('tạm dừng không tính; bài đã thấy lúc đang nhìn app thì rời đi không báo lại', () => {
    expect(decideNotification('k', status('B', false), away)).toEqual({ key: 'k', show: false })

    const seen = decideNotification(null, status('A'), { enabled: true, focused: true })

    expect(decideNotification(seen.key, status('A'), away).show).toBe(false)
  })
})

// ========================================
// 3. NƠI LƯU DỮ LIỆU
// ========================================

const read = (...path: string[]): Promise<string> => fs.readFile(join(...path), 'utf8')

async function writeData(dir: string, title: string): Promise<void> {
  await fs.mkdir(join(dir, 'artwork'), { recursive: true })
  await fs.writeFile(join(dir, 'library.json'), title)
  await fs.writeFile(join(dir, 'artwork', 'a.png'), 'image')
}

const pointer = async (): Promise<Record<string, unknown>> =>
  JSON.parse(await read(userData.path, 'data-location.json'))

describe('đổi nơi lưu dữ liệu', () => {
  beforeEach(async () => {
    userData.path = createTempUserData('home')
    await writeData(userData.path, 'mine')
    await data.initDataLocation()
  })

  it('chọn thư mục: trống → dùng luôn; có đồ khác → thư mục con; có dữ liệu SAO → "existing"', async () => {
    const empty = createTempUserData('empty')
    const busy = createTempUserData('busy')
    const other = createTempUserData('other')

    await fs.writeFile(join(busy, 'photo.jpg'), 'x')
    await writeData(other, 'theirs')

    expect(await data.planTarget(empty)).toEqual({ kind: 'new', dir: empty })
    expect(await data.planTarget(busy)).toEqual({ kind: 'new', dir: join(busy, data.DATA_SUBFOLDER) })
    expect(await data.planTarget(other)).toEqual({ kind: 'existing', dir: other })
    expect(await data.planTarget(userData.path)).toEqual({ kind: 'same' })
    expect(await data.planTarget(join(userData.path, 'artwork'))).toEqual({ kind: 'inside' })
  })

  it('chuyển: chép ở lần khởi động sau, bản cũ còn nguyên', async () => {
    const target = createTempUserData('target')

    data.requestMove(target, 'copy')

    expect(existsSync(join(target, 'library.json'))).toBe(false)
    expect(await data.initDataLocation()).toEqual({ status: 'ok' })
    expect(data.getDataDir()).toBe(target)
    expect(data.isCustomDataDir()).toBe(true)
    expect(await read(target, 'library.json')).toBe('mine')
    expect(await read(target, 'artwork', 'a.png')).toBe('image')
    expect(await read(userData.path, 'library.json')).toBe('mine')
    expect(await pointer()).toEqual({ path: target })

    // Quay về mặc định: dữ liệu mới nhất đè lên bản cũ, bản cũ nằm trong backup
    await fs.writeFile(join(target, 'library.json'), 'newer')
    data.requestMove(userData.path, 'copy')
    await data.initDataLocation()

    expect(data.getDataDir()).toBe(userData.path)
    expect(await read(userData.path, 'library.json')).toBe('newer')

    const backup = (await fs.readdir(userData.path)).find((name) => name.startsWith('backup-'))!

    expect(await read(userData.path, backup, 'library.json')).toBe('mine')
    expect(await pointer()).toEqual({})
  })

  it('"dùng dữ liệu đó": không chép, không đụng gì ở đích', async () => {
    const other = createTempUserData('theirs')

    await writeData(other, 'theirs')
    data.requestMove(other, 'use')
    await data.initDataLocation()

    expect(data.getDataDir()).toBe(other)
    expect(await read(other, 'library.json')).toBe('theirs')
  })

  it('chép lỗi → giữ nơi cũ, dữ liệu sẵn có ở đích được trả lại', async () => {
    const target = createTempUserData('fail')

    await writeData(target, 'untouched')

    const spy = vi.spyOn(fs, 'cp').mockRejectedValueOnce(new Error('disk full'))

    data.requestMove(target, 'copy')

    expect(await data.initDataLocation()).toEqual({ status: 'ok' })
    expect(data.didMigrationFail()).toBe(true)
    expect(data.getDataDir()).toBe(userData.path)
    expect(await read(target, 'library.json')).toBe('untouched')
    expect(await pointer()).toEqual({})

    spy.mockRestore()
  })

  it('ổ bị rút → "unavailable", KHÔNG tự chuyển về mặc định; cắm lại thì dùng tiếp', async () => {
    const drive = createTempUserData('drive')

    data.requestMove(drive, 'copy')
    await data.initDataLocation()
    await fs.rename(drive, drive + '-unplugged')

    expect(await data.initDataLocation()).toEqual({ status: 'unavailable', path: drive })
    expect(await pointer()).toEqual({ path: drive })

    await fs.rename(drive + '-unplugged', drive)

    expect(await data.initDataLocation()).toEqual({ status: 'ok' })
    expect(data.getDataDir()).toBe(drive)

    data.forgetCustomDataDir()

    expect(data.getDataDir()).toBe(userData.path)
  })
})
