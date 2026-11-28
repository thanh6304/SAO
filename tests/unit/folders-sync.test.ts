import { promises as fs } from 'node:fs'
import { join, resolve } from 'node:path'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import type { LibraryChanges, LibrarySong } from '../../src/shared/types'
import type { LibraryItem } from '../../src/renderer/src/types'
import { matchRenamed, isInside, suggestRelocations } from '../../src/main/services/pathUtils'
import { applyLibraryChanges } from '../../src/renderer/src/services/libraryChanges'
import { initialQueueState, remapPaths } from '../../src/renderer/src/services/queue'
import { createTempUserData } from './helpers'

const { userData } = vi.hoisted(() => ({ userData: { path: '' } }))

vi.mock('electron', () => ({ app: { getPath: () => userData.path } }))

const lib = await import('../../src/main/services/libraryService')
const sync = await import('../../src/main/services/librarySyncService')
const folders = await import('../../src/main/services/foldersService')
const playlists = await import('../../src/main/services/playlistService')
const stats = await import('../../src/main/services/statsService')
const { extractAudioArgs } = await import('../../src/main/services/openFilesService')

// WAV im lặng tối thiểu (8 kHz, 8 bit, mono). `seconds` khác nhau → kích thước khác nhau
function wav(seconds: number): Buffer {
  const data = Buffer.alloc(8000 * seconds, 128)
  const header = Buffer.alloc(44)

  header.write('RIFF', 0)
  header.writeUInt32LE(36 + data.length, 4)
  header.write('WAVEfmt ', 8)
  header.writeUInt32LE(16, 16)
  header.writeUInt16LE(1, 20)
  header.writeUInt16LE(1, 22)
  header.writeUInt32LE(8000, 24)
  header.writeUInt32LE(8000, 28)
  header.writeUInt16LE(1, 32)
  header.writeUInt16LE(8, 34)
  header.write('data', 36)
  header.writeUInt32LE(data.length, 40)

  return Buffer.concat([header, data])
}

let music = ''
const missing = new Set<string>()
const file = (...parts: string[]): string => join(music, ...parts)

const run = (): ReturnType<typeof sync.syncLibrary> => sync.syncLibrary({
  folders: folders.getWatchedFolders(),
  isIgnored: folders.isIgnored,
  missing,
  authorize: async (filePath) => fs.realpath(filePath).catch(() => null)
})

beforeAll(async () => {
  userData.path = createTempUserData('sync')
  music = await fs.realpath(createTempUserData('music'))

  await lib.initLibrary()
  await folders.initFolders()
  await playlists.initPlaylists(lib.hasSong)
  await stats.initStats(lib.hasSong)
})

// ========================================
// 1. HÀM THUẦN
// ========================================

describe('pathUtils', () => {
  const root = resolve('/music')

  it('isInside: chỉ thứ nằm bên trong', () => {
    expect(isInside(root, join(root, 'a', 'b.mp3'))).toBe(true)
    expect(isInside(root, root)).toBe(false)
    expect(isInside(root, resolve('/music2/b.mp3'))).toBe(false)
    expect(isInside(root, join(root, '..', 'b.mp3'))).toBe(false)
    expect(isInside(root, join(root, '..name.mp3'))).toBe(true)
  })

  it('matchRenamed: ghép theo kích thước + thời điểm sửa + đuôi; mơ hồ thì không đoán', () => {
    const stamped = (filePath: string, size: number): { filePath: string; size: number; modifiedAt: number } =>
      ({ filePath, size, modifiedAt: 5 })

    expect(matchRenamed([stamped('a.mp3', 1)], [stamped('b.mp3', 1)])).toEqual([{ from: 'a.mp3', to: 'b.mp3' }])
    expect(matchRenamed([stamped('a.mp3', 1)], [stamped('b.flac', 1)])).toEqual([])
    expect(matchRenamed([stamped('a.mp3', 1)], [stamped('b.mp3', 2)])).toEqual([])
    expect(matchRenamed([stamped('a.mp3', 1)], [stamped('b.mp3', 1), stamped('c.mp3', 1)])).toEqual([])
    expect(matchRenamed([stamped('a.mp3', 1), stamped('d.mp3', 1)], [stamped('b.mp3', 1)])).toEqual([])
  })

  it('suggestRelocations: cả cây thư mục dời theo', () => {
    const old = resolve('/old/Music')
    const next = resolve('/backup')
    const moves = suggestRelocations(
      join(old, 'Rock', 'a.mp3'),
      join(next, 'Rock', 'a.mp3'),
      [join(old, 'Rock', 'b.mp3'), join(old, 'Pop', 'c.mp3'), resolve('/elsewhere/d.mp3')]
    )

    expect(moves.map((move) => move.to)).toEqual([join(next, 'Rock', 'b.mp3'), join(next, 'Pop', 'c.mp3')])
  })

  it('suggestRelocations: file đổi cả tên → file cùng thư mục dời theo thư mục', () => {
    const moves = suggestRelocations(resolve('/a/x.mp3'), resolve('/b/renamed.mp3'), [resolve('/a/y.mp3')])

    expect(moves).toEqual([{ from: resolve('/a/y.mp3'), to: resolve('/b/y.mp3') }])
  })

  it('extractAudioArgs: bỏ chương trình, cờ và đối số không phải file nhạc', () => {
    expect(extractAudioArgs(['app.exe', '--flag', '.', 'song.MP3', '-x.mp3', 'note.txt'], resolve('/m')))
      .toEqual([resolve('/m/song.MP3')])
  })
})

describe('renderer helpers', () => {
  it('remapPaths đổi mọi chỗ trong hàng đợi', () => {
    const state = { ...initialQueueState, current: 'a', anchor: 'a', upNext: ['b', 'a'], context: ['a', 'b'] }
    const next = remapPaths(state, new Map([['a', 'z']]))

    expect(next).toMatchObject({ current: 'z', anchor: 'z', upNext: ['b', 'z'], context: ['z', 'b'] })
    expect(next.shuffledOrder).toBeNull()
  })

  const item = (filePath: string, available = true): LibraryItem =>
    ({ filePath, available, artworkUrl: null, artworkLookup: 'not-found', artworkOptions: [] }) as unknown as LibraryItem

  const toItem = (song: LibrarySong): LibraryItem => item(song.filePath, song.available)
  const none: LibraryChanges = { added: [], updated: [], relocated: [], missing: [], restored: [] }

  it('applyLibraryChanges: không đổi gì → giữ nguyên mảng; mất / có lại; đổi đường dẫn; gộp', () => {
    const songs = [item('a'), item('b')]

    expect(applyLibraryChanges(songs, none, toItem)).toBe(songs)

    const gone = applyLibraryChanges(songs, { ...none, missing: ['b'] }, toItem)
    expect(gone.map((song) => song.available)).toEqual([true, false])
    expect(gone[0]).toBe(songs[0])

    const moved = applyLibraryChanges(songs, { ...none, relocated: [{ from: 'a', song: item('c') }] }, toItem)
    expect(moved.map((song) => song.filePath)).toEqual(['c', 'b'])

    const merged = applyLibraryChanges(songs, { ...none, relocated: [{ from: 'a', song: item('b') }] }, toItem)
    expect(merged.map((song) => song.filePath)).toEqual(['b'])

    const added = applyLibraryChanges(songs, { ...none, added: [item('a'), item('d')] }, toItem)
    expect(added.map((song) => song.filePath)).toEqual(['a', 'b', 'd'])
  })
})

// ========================================
// 2. ĐỒNG BỘ TRÊN FILE THẬT (các test chạy nối tiếp)
// ========================================

describe('thư mục theo dõi', () => {
  it('thư mục con bị gộp vào thư mục cha', async () => {
    await fs.mkdir(file('sub'))
    await folders.addWatchedFolders([file('sub')])
    await folders.addWatchedFolders([music])
    await folders.addWatchedFolders([file('sub')])

    expect(folders.getWatchedFolders()).toEqual([music])
    await expect(folders.removeWatchedFolder(file('sub'))).rejects.toThrow()
  })

  it('file mới được thêm; file hỏng bị bỏ qua', async () => {
    await fs.writeFile(file('one.wav'), wav(1))
    await fs.writeFile(file('sub', 'two.wav'), wav(2))
    await fs.writeFile(file('broken.mp3'), 'nope')

    const outcome = await run()

    expect(outcome.added.map((song) => song.title).sort()).toEqual(['one', 'two'])
    expect(outcome.missing).toEqual([])
    expect((await run()).added).toEqual([])
  })

  it('đổi tên → đổi đường dẫn, playlist + lượt nghe đi theo được', async () => {
    await playlists.setLiked(file('one.wav'), true)
    await stats.recordPlay(file('one.wav'))
    await fs.rename(file('one.wav'), file('sub', 'renamed.wav'))

    const outcome = await run()

    expect(outcome.moves).toEqual([{ from: file('one.wav'), to: file('sub', 'renamed.wav') }])
    expect(outcome.added).toEqual([])
    expect(outcome.missing).toEqual([])
    expect(outcome.updated.map((song) => song.title)).toEqual(['renamed'])

    const map = new Map(outcome.moves.map((move) => [move.from, move.to]))

    await playlists.remapSongsInPlaylists(map)
    await stats.remapSongsInStats(map)

    expect(playlists.getPlaylistsState().liked).toEqual([file('sub', 'renamed.wav')])
    expect(stats.getStats().playCounts).toEqual({ [file('sub', 'renamed.wav')]: 1 })
  })

  it('xoá file → đánh dấu mất, KHÔNG xoá khỏi thư viện; chép lại → có lại', async () => {
    await fs.rename(file('sub', 'two.wav'), join(userData.path, 'parked.wav'))

    const gone = await run()

    expect(gone.missing).toEqual([file('sub', 'two.wav')])
    expect(lib.hasSong(file('sub', 'two.wav'))).toBe(true)
    expect((await run()).missing).toEqual([])

    await fs.rename(join(userData.path, 'parked.wav'), file('sub', 'two.wav'))

    expect((await run()).restored).toEqual([file('sub', 'two.wav')])
    expect(missing.size).toBe(0)
  })

  it('bài người dùng xoá khỏi thư viện không tự quay lại; ngừng theo dõi thì quên', async () => {
    const removed = await lib.removeSongs([file('sub', 'two.wav')])

    await folders.ignorePaths(removed)

    expect((await run()).added).toEqual([])

    await folders.unignorePaths(removed)

    expect((await run()).added).toHaveLength(1)

    await folders.ignorePaths(removed)
    await folders.removeWatchedFolder(music)

    expect(folders.isIgnored(file('sub', 'two.wav'))).toBe(false)
  })

  it('findSongPath: Windows không phân biệt hoa / thường', () => {
    const stored = file('sub', 'two.wav')

    expect(lib.findSongPath(stored)).toBe(stored)

    if (process.platform === 'win32') {
      expect(lib.findSongPath(stored.toUpperCase())).toBe(stored)
    }
  })
})
