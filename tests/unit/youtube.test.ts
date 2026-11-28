import { describe, expect, it, vi } from 'vitest'

import { isYouTubeSong, parseYouTubeLink, youtubeIdOf, youtubeSongPath } from '../../src/shared/youtube'
import { createTempUserData } from './helpers'

const { userData } = vi.hoisted(() => ({ userData: { path: '' } }))

vi.mock('electron', () => ({ app: { getPath: () => userData.path } }))

const { lookupVideo } = await import('../../src/main/services/youtubeService')
const lib = await import('../../src/main/services/libraryService')

const ID = 'jNQXAC9IVRw'

describe('link YouTube', () => {
  it('nhận các dạng link video của YouTube', () => {
    for (const link of [
      `https://www.youtube.com/watch?v=${ID}`,
      `http://youtube.com/watch?list=abc&v=${ID}&t=3`,
      `  youtu.be/${ID}?si=x  `,
      `https://m.youtube.com/shorts/${ID}`,
      `https://music.youtube.com/watch?v=${ID}`,
      `https://www.youtube.com/live/${ID}`,
      `https://www.youtube.com/embed/${ID}`
    ]) {
      expect(parseYouTubeLink(link), link).toBe(ID)
    }
  })

  it('từ chối trang khác, host giả mạo, link không phải video', () => {
    for (const link of [
      'https://www.facebook.com/reel/2245610115908495',
      `https://youtube.com.evil.example/watch?v=${ID}`,
      `https://evil.example/?u=youtube.com/watch?v=${ID}`,
      'https://www.youtube.com/@channel',
      'https://www.youtube.com/watch?v=short',
      `javascript:alert('${ID}')`,
      `file://youtu.be/${ID}`,
      'không phải link',
      ''
    ]) {
      expect(parseYouTubeLink(link), link).toBeNull()
    }
  })

  it('khoá bài "youtube:<id>"; đường dẫn file không bị nhầm', () => {
    expect(youtubeIdOf(youtubeSongPath(ID))).toBe(ID)
    expect(isYouTubeSong('C:/music/youtube.mp3')).toBe(false)
    expect(isYouTubeSong('youtube:../../etc')).toBe(false)
  })

  it('oEmbed: lấy tên + kênh; ảnh chỉ tải từ ytimg.com; mã lỗi → trạng thái', async () => {
    const asked: string[] = []
    const reply = (status: number, body: unknown = {}): void => {
      vi.stubGlobal('fetch', async (input: unknown) => {
        asked.push(String(input))
        return new Response(JSON.stringify(body), { status })
      })
    }

    reply(200, { title: ' Song ', author_name: 'Channel', thumbnail_url: 'https://evil.example/a.jpg' })
    expect(await lookupVideo(ID)).toEqual({ status: 'ok', info: { title: 'Song', author: 'Channel', thumbnail: null } })
    expect(asked).toHaveLength(1)

    for (const [status, expected] of [[401, 'restricted'], [404, 'not-found'], [500, 'offline']] as const) {
      reply(status)
      expect((await lookupVideo(ID)).status).toBe(expected)
    }

    vi.stubGlobal('fetch', async () => {
      throw new Error('no network')
    })
    expect((await lookupVideo(ID)).status).toBe('offline')

    vi.unstubAllGlobals()
  })

  it('bài link trong thư viện: lưu một lần, đổi tên, thời lượng; bài file không đổi tên được', async () => {
    userData.path = createTempUserData('links')
    await lib.initLibrary()

    const info = { title: 'A', author: null, thumbnail: null }

    await lib.addLinkSong(ID, info)
    await lib.addLinkSong(ID, { ...info, title: 'other' })
    expect(lib.getStoredFilePaths()).toEqual([youtubeSongPath(ID)])

    await lib.renameLinkSong(youtubeSongPath(ID), 'B', 'C')
    await lib.setLinkDuration(youtubeSongPath(ID), 42)
    await lib.initLibrary()

    expect((await lib.getLibrarySongs(() => true))[0]).toMatchObject({
      title: 'B', artist: 'C', duration: 42, format: 'YouTube', hasVideo: true, artworkStatus: 'not-found'
    })
    expect(await lib.renameLinkSong('C:/music/a.mp3', 'x', 'y')).toBeNull()
  })
})
