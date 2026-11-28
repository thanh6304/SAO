import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import type { SongMetadata } from '../../src/shared/types'
import { createTempUserData, PNG_A, PNG_B } from './helpers'

const { userData } = vi.hoisted(() => ({ userData: { path: '' } }))

vi.mock('electron', () => ({ app: { getPath: () => userData.path } }))

const lib = await import('../../src/main/services/libraryService')

// ========================================
// Thư viện: lưu / đọc lại / ảnh bìa / dữ liệu hỏng
// Các test chạy NỐI TIẾP trên cùng một thư viện (module giữ state).
// ========================================

const stamp = { size: 1000, modifiedAt: 1 }

function scanned(n: number, artwork: string | null): { metadata: SongMetadata; stamp: typeof stamp } {
  return {
    metadata: {
      filePath: `C:/music/${n}.mp3`,
      fileName: `${n}.mp3`,
      title: `Song ${n}`,
      artist: 'A',
      album: 'Album',
      duration: 100 + n,
      format: 'MPEG',
      albumArtist: null,
      trackNumber: n,
      discNumber: null,
      year: 2020,
      genre: 'Pop', hasVideo: false, trackGain: null, albumGain: null,
      artworkDataUrl: artwork,
      artworkSource: artwork ? 'embedded' : 'none'
    },
    stamp
  }
}

const artworkFiles = async (): Promise<number> =>
  (await fs.readdir(join(userData.path, 'artwork')).catch(() => [])).length

beforeAll(() => {
  userData.path = createTempUserData('library')
})

describe('libraryService', () => {
  it('lần chạy đầu: thư viện trống', async () => {
    await lib.initLibrary()
    expect(lib.getStoredFilePaths()).toEqual([])
  })

  it('thêm bài; ảnh trùng chỉ lưu 1 file; JSON không chứa base64; không thêm trùng', async () => {
    const added = await lib.addSongs([scanned(1, PNG_A), scanned(2, PNG_A), scanned(3, null)])

    expect(added).toHaveLength(3)
    expect(await artworkFiles()).toBe(1)
    expect(await lib.addSongs([scanned(1, PNG_A)])).toHaveLength(0)
    expect(await fs.readFile(join(userData.path, 'library.json'), 'utf8')).not.toContain('base64')
  })

  it('khởi động lại → đọc lại đủ, kể cả tag mới và dấu vết file', async () => {
    await lib.initLibrary()
    const songs = await lib.getLibrarySongs((p) => p !== 'C:/music/2.mp3')

    expect(songs).toHaveLength(3)
    // Ảnh gửi dạng URL tới cache, không phải base64
    expect(songs[0].artworkUrl).toMatch(/^sao-artwork:[/][/]art[/][0-9a-f]{40}[.]png$/)
    expect(songs[1].artworkUrl).toBe(songs[0].artworkUrl)
    expect(songs[0]).toMatchObject({ trackNumber: 1, year: 2020, genre: 'Pop', artworkStatus: 'done' })
    expect(songs[2]).toMatchObject({ artworkStatus: 'pending', artworkUrl: null })
    expect(songs[1].available).toBe(false)
    expect(lib.getStoredStamp('C:/music/1.mp3')).toEqual(stamp)
  })

  it('gán ảnh online; từ chối data URL không phải ảnh / bài không có trong thư viện', async () => {
    expect(await lib.setSongArtwork('C:/music/3.mp3', PNG_B, 'online')).toBe(true)
    expect(await lib.setSongArtwork('C:/music/3.mp3', 'data:text/html;base64,PHNjcmlwdD4=', 'online')).toBe(false)
    expect(await lib.setSongArtwork('C:/nope.mp3', PNG_B, 'online')).toBe(false)
    expect(await artworkFiles()).toBe(2)
  })

  it('not-found được nhớ sau khi khởi động lại', async () => {
    await lib.addSongs([scanned(4, null)])
    await lib.markArtworkNotFound('C:/music/4.mp3')
    await lib.initLibrary()

    const songs = await lib.getLibrarySongs(() => true)

    expect(songs.find((s) => s.fileName === '3.mp3')?.artworkSource).toBe('online')
    expect(songs.find((s) => s.fileName === '4.mp3')?.artworkStatus).toBe('not-found')
  })

  it('đọc lại file bị sửa: ảnh nhúng bị gỡ → bỏ ảnh; ảnh online giữ nguyên', async () => {
    const edited = scanned(1, null)
    edited.metadata.title = 'Song 1 (edited)'

    const online = scanned(3, null)

    await lib.updateScannedSongs([edited, online])

    const songs = await lib.getLibrarySongs(() => true)

    expect(songs.find((s) => s.fileName === '1.mp3')).toMatchObject({ title: 'Song 1 (edited)', artworkStatus: 'pending' })
    expect(songs.find((s) => s.fileName === '3.mp3')?.artworkSource).toBe('online')
  })

  it('protocol sao-artwork: chỉ phục vụ file trong cache, đúng dạng <sha1>.<ext>', async () => {
    const songs = await lib.getLibrarySongs(() => true)
    const url = songs.find((s) => s.fileName === '3.mp3')!.artworkUrl!
    const target = lib.resolveArtworkRequest(url)

    expect(target?.mimeType).toBe('image/png')
    expect(target?.filePath.startsWith(join(userData.path, 'artwork'))).toBe(true)

    const sha = 'a'.repeat(40)

    for (const evil of [
      'sao-artwork://art/..%2F..%2Flibrary.json',
      'sao-artwork://art/../library.json',
      'sao-artwork://other/' + sha + '.png',
      'sao-artwork://art/' + sha + '.exe',
      'sao-artwork://art/sub/' + sha + '.png',
      'not a url'
    ]) {
      expect(lib.resolveArtworkRequest(evil), evil).toBeNull()
    }
  })

  it('xoá bài → dọn ảnh không còn ai dùng', async () => {
    await lib.removeSongs(['C:/music/2.mp3'])
    expect(await artworkFiles()).toBe(1) // còn ảnh online của bài 3
    await lib.removeSongs(['C:/music/3.mp3'])
    expect(await artworkFiles()).toBe(0)
  })

  it('library.json bị sửa tay: artworkFile trỏ ra ngoài cache bị bỏ, bản ghi rác bị loại', async () => {
    const evil = {
      version: 1,
      songs: [
        { ...scanned(9, null).metadata, artworkFile: '../../../../Windows/win.ini', artworkSource: 'online', artworkStatus: 'done', addedAt: 1 },
        { foo: 'not a song' }
      ]
    }

    await fs.writeFile(join(userData.path, 'library.json'), JSON.stringify(evil))
    await lib.initLibrary()

    const songs = await lib.getLibrarySongs(() => true)

    expect(songs).toHaveLength(1)
    expect(songs[0]).toMatchObject({ artworkUrl: null, artworkStatus: 'pending' })
  })

  it('library.json hỏng → bắt đầu trống, giữ bản sao file hỏng', async () => {
    await fs.writeFile(join(userData.path, 'library.json'), '{ not json')
    await lib.initLibrary()

    expect(lib.getStoredFilePaths()).toEqual([])
    expect((await fs.readdir(userData.path)).some((f) => f.startsWith('library.json.corrupt-'))).toBe(true)
  })
})
