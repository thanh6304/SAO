import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { createTempUserData } from './helpers'

const { userData } = vi.hoisted(() => ({ userData: { path: '' } }))

vi.mock('electron', () => ({ app: { getPath: () => userData.path } }))

const playlists = await import('../../src/main/services/playlistService')
const stats = await import('../../src/main/services/statsService')

// ========================================
// Playlist, Yêu thích, lượt nghe — chỉ chứa bài có trong thư viện
// ========================================

const library = new Set(['/m/a.mp3', '/m/b.mp3', '/m/c.mp3', '/m/d.mp3'])
const inLibrary = (filePath: string): boolean => library.has(filePath)

beforeAll(async () => {
  userData.path = createTempUserData('playlists')
  await playlists.initPlaylists(inLibrary)
  await stats.initStats(inLibrary)
})

describe('tên playlist', () => {
  it('gộp khoảng trắng, từ chối rỗng / quá dài / sai kiểu', () => {
    expect(playlists.cleanPlaylistName('  Chill   Vibes  ')).toBe('Chill Vibes')
    expect(playlists.cleanPlaylistName('   ')).toBeNull()
    expect(playlists.cleanPlaylistName('x'.repeat(101))).toBeNull()
    expect(playlists.cleanPlaylistName(42)).toBeNull()
  })
})

describe('playlistService', () => {
  let id = ''

  it('tạo: chỉ giữ bài trong thư viện, bỏ trùng', async () => {
    const created = await playlists.createPlaylist('Mix', ['/m/a.mp3', 'C:/Windows/win.ini', '/m/a.mp3', '/m/b.mp3'], inLibrary)

    id = created.id
    expect(created.songs).toEqual(['/m/a.mp3', '/m/b.mp3'])
    await expect(playlists.createPlaylist('   ', [], inLibrary)).rejects.toThrow()
  })

  it('thêm: đếm bài trùng, bỏ qua đường dẫn ngoài thư viện', async () => {
    const result = await playlists.addSongsToPlaylist(id, ['/m/b.mp3', '/m/c.mp3', '/etc/passwd'], inLibrary)

    expect(result).toMatchObject({ added: 1, duplicates: 1 })
    expect(result.playlist.songs).toEqual(['/m/a.mp3', '/m/b.mp3', '/m/c.mp3'])
  })

  it('sắp xếp / bỏ bài / đổi tên; từ chối vị trí sai và id lạ', async () => {
    expect((await playlists.movePlaylistSong(id, 2, 0)).songs).toEqual(['/m/c.mp3', '/m/a.mp3', '/m/b.mp3'])
    await expect(playlists.movePlaylistSong(id, 0, 9)).rejects.toThrow()
    expect((await playlists.removeSongFromPlaylist(id, '/m/a.mp3')).songs).toEqual(['/m/c.mp3', '/m/b.mp3'])
    expect((await playlists.renamePlaylist(id, 'Road Trip')).name).toBe('Road Trip')
    await expect(playlists.renamePlaylist('not-a-uuid', 'x')).rejects.toThrow()
  })

  it('Yêu thích: thêm theo thứ tự, bỏ thích, không trùng', async () => {
    await playlists.setLiked('/m/d.mp3', true)
    await playlists.setLiked('/m/b.mp3', true)
    await playlists.setLiked('/m/b.mp3', true)

    expect(playlists.getPlaylistsState().liked).toEqual(['/m/d.mp3', '/m/b.mp3'])
    expect(await playlists.setLiked('/m/d.mp3', false)).toEqual(['/m/b.mp3'])
  })

  it('xoá bài khỏi thư viện → dọn khỏi playlist và Yêu thích', async () => {
    await playlists.forgetSongsInPlaylists(['/m/b.mp3'])

    expect(playlists.getPlaylist(id).songs).toEqual(['/m/c.mp3'])
    expect(playlists.getPlaylistsState().liked).toEqual([])
  })

  it('lưu xuống đĩa; mở lại thì bài không còn trong thư viện bị bỏ', async () => {
    library.delete('/m/c.mp3')
    await playlists.initPlaylists(inLibrary)

    expect(playlists.getPlaylist(id)).toMatchObject({ name: 'Road Trip', songs: [] })
  })

  it('xoá playlist', async () => {
    await playlists.deletePlaylist(id)
    expect(playlists.getPlaylistsState().playlists).toEqual([])
  })

  it('playlists.json hỏng → bắt đầu trống, giữ bản sao', async () => {
    await fs.writeFile(join(userData.path, 'playlists.json'), '{ broken')
    await playlists.initPlaylists(inLibrary)

    expect(playlists.getPlaylistsState()).toEqual({ playlists: [], liked: [] })
    expect((await fs.readdir(userData.path)).some((f) => f.startsWith('playlists.json.corrupt-'))).toBe(true)
  })
})

describe('statsService', () => {
  it('ghi lượt nghe: lịch sử mới nhất trước, đếm số lần', async () => {
    await stats.recordPlay('/m/a.mp3')
    await stats.recordPlay('/m/b.mp3')
    const result = await stats.recordPlay('/m/a.mp3')

    expect(result.recent.map((r) => r.filePath)).toEqual(['/m/a.mp3', '/m/b.mp3', '/m/a.mp3'])
    expect(result.playCounts).toEqual({ '/m/a.mp3': 2, '/m/b.mp3': 1 })
  })

  it('xoá bài → dọn khỏi lịch sử và bộ đếm; xoá lịch sử giữ bộ đếm', async () => {
    await stats.forgetSongsInStats(['/m/b.mp3'])
    expect(stats.getStats().playCounts).toEqual({ '/m/a.mp3': 2 })

    const cleared = await stats.clearRecent()

    expect(cleared.recent).toEqual([])
    expect(cleared.playCounts).toEqual({ '/m/a.mp3': 2 })
  })

  it('stats.json bị sửa tay: số lần không hợp lệ bị bỏ; tên "constructor" không gây lỗi', async () => {
    await fs.writeFile(join(userData.path, 'stats.json'), JSON.stringify({
      recent: [{ filePath: '/m/a.mp3', playedAt: 1 }, { filePath: 42 }],
      playCounts: { '/m/a.mp3': 3, '/m/d.mp3': -1, constructor: 2.5 }
    }))
    await stats.initStats(() => true)

    expect(stats.getStats()).toEqual({ recent: [{ filePath: '/m/a.mp3', playedAt: 1 }], playCounts: { '/m/a.mp3': 3 } })
    await expect(stats.forgetSongsInStats(['constructor'])).resolves.toBeUndefined()
  })
})

describe('setLikedMany', () => {
  it('thích nhiều bài một lần, bỏ qua bài đã thích, bỏ thích nhiều bài', async () => {
    await playlists.setLikedMany(['/m/a.mp3'], true)
    expect(await playlists.setLikedMany(['/m/b.mp3', '/m/a.mp3', '/m/d.mp3', '/m/b.mp3'], true))
      .toEqual(['/m/a.mp3', '/m/b.mp3', '/m/d.mp3'])
    expect(await playlists.setLikedMany(['/m/a.mp3', '/m/d.mp3'], false)).toEqual(['/m/b.mp3'])
  })
})
