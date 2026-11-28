import { describe, expect, it } from 'vitest'

import type { LibraryItem } from '../../src/renderer/src/types'
import * as L from '../../src/renderer/src/utils/library'

// ========================================
// Tìm kiếm / sắp xếp / gom album, nghệ sĩ
// ========================================

let counter = 0

function song(fields: Partial<LibraryItem>): LibraryItem {
  return {
    filePath: `p${counter++}`,
    fileName: 'f.mp3',
    title: 't',
    artist: 'Unknown',
    album: 'Unknown',
    duration: 100,
    format: 'MPEG',
    albumArtist: null,
    trackNumber: null,
    discNumber: null,
    year: null,
    genre: null, hasVideo: false, trackGain: null, albumGain: null,
    artworkUrl: null,
    artworkSource: 'none',
    artworkStatus: 'pending',
    available: true,
    addedAt: 0,
    artworkLookup: 'pending',
    artworkOptions: [],
    ...fields
  }
}

const titles = (songs: LibraryItem[]): string[] => songs.map((item) => item.title)

describe('tìm kiếm không dấu', () => {
  const viet = song({ title: 'Lạc Trôi', artist: 'Sơn Tùng M-TP', album: 'Đi Đâu' })

  it.each([
    ['son tung', 'nghệ sĩ'],
    ['lac troi', 'tên bài'],
    ['di dau', 'album có chữ đ'],
    ['tung troi', 'nhiều từ ở nhiều trường']
  ])('"%s" khớp (%s)', (query) => {
    expect(L.createSongMatcher(query)(viet)).toBe(true)
  })

  it('thiếu một từ → không khớp; chuỗi rỗng → khớp tất cả', () => {
    expect(L.createSongMatcher('son tung bts')(viet)).toBe(false)
    expect(L.createSongMatcher('   ')(viet)).toBe(true)
  })
})

describe('sắp xếp', () => {
  const a = song({ title: 'B', album: 'X', trackNumber: 2, year: 2020, duration: 200 })
  const b = song({ title: 'a', album: 'X', trackNumber: 1, year: 2020, duration: 100 })
  const c = song({ title: 'C', album: 'Unknown', year: null, duration: 300 })
  const d = song({ title: 'Song 10', album: 'Y', year: 2018 })
  const e = song({ title: 'Song 9', album: 'Y', year: 2018 })

  it('title: không phân biệt hoa thường, so số tự nhiên', () => {
    expect(titles(L.sortSongs([a, b, c], 'title', 'asc'))).toEqual(['a', 'B', 'C'])
    expect(titles(L.sortSongs([d, e], 'title', 'asc'))).toEqual(['Song 9', 'Song 10'])
  })

  it('album: theo track trong album; "Unknown" luôn cuối kể cả khi giảm dần', () => {
    expect(titles(L.sortSongs([c, a, b], 'album', 'asc'))).toEqual(['a', 'B', 'C'])
    expect(titles(L.sortSongs([c, a, b], 'album', 'desc')).at(-1)).toBe('C')
  })

  it('artist giảm dần: Unknown vẫn cuối', () => {
    const alpha = song({ title: 'K', artist: 'Alpha' })
    const zeta = song({ title: 'Z', artist: 'Zeta' })
    const unknown = song({ title: 'U' })

    expect(titles(L.sortSongs([unknown, alpha, zeta], 'artist', 'desc'))).toEqual(['Z', 'K', 'U'])
  })

  it('year / duration / date added', () => {
    expect(titles(L.sortSongs([c, d, a], 'year', 'desc'))).toEqual(['B', 'Song 10', 'C'])
    expect(titles(L.sortSongs([a, b, c], 'duration', 'desc'))).toEqual(['C', 'B', 'a'])
    expect(titles(L.sortSongs([a, b, c], 'added', 'desc'))).toEqual(['C', 'a', 'B'])
  })
})

describe('album / nghệ sĩ', () => {
  const t1 = song({ title: 'Intro', album: 'Hope', artist: 'A feat. B', albumArtist: 'A', trackNumber: 1, discNumber: 1, year: 2021 })
  const t2 = song({ title: 'Outro', album: 'Hope', artist: 'A', trackNumber: 3, discNumber: 1, year: 2021, artworkUrl: 'data:x' })
  const t3 = song({ title: 'Disc2', album: 'Hope', artist: 'A', trackNumber: 1, discNumber: 2, year: 2021 })
  const t4 = song({ title: 'Other', album: 'Hope', artist: 'Z', year: 2019 })
  const unknown = song({ title: 'C' })

  it('cùng tên album, khác nghệ sĩ → 2 album; bài theo đĩa rồi track', () => {
    const albums = L.groupAlbums([t3, t2, t1, t4])
    const hope = albums.find((album) => album.artist === 'A')!

    expect(albums).toHaveLength(2)
    expect(titles(hope.songs)).toEqual(['Intro', 'Outro', 'Disc2'])
    expect(hope.artworkUrl).toBe('data:x')
    expect(hope.year).toBe(2021)
  })

  it('"A feat. B" có album artist A → thuộc về A; Unknown cuối', () => {
    const artists = L.groupArtists([t1, t2, t3, t4, unknown])

    expect(L.primaryArtist(t1)).toBe('A')
    expect(artists.map((artist) => artist.name)).toEqual(['A', 'Z', 'Unknown'])
    expect(artists[0].songs).toHaveLength(3)
    expect(artists[0].albums).toHaveLength(1)
  })

  it('hiển thị', () => {
    expect(L.displayArtist('Unknown')).toBe('Unknown artist')
    expect(L.displayAlbum(null)).toBe('Unknown album')
    expect(L.formatTotalDuration(8100)).toBe('2 hr 15 min')
    expect(L.formatTotalDuration(3600)).toBe('1 hr')
  })
})
