import { describe, expect, it, vi } from 'vitest'

import type { SongMetadata } from '../../src/shared/types'
import type { LibraryItem } from '../../src/renderer/src/types'
import { songKind } from '../../src/renderer/src/utils/library'
import { createTempUserData } from './helpers'

const { userData } = vi.hoisted(() => ({ userData: { path: '' } }))

vi.mock('electron', () => ({ app: { getPath: () => userData.path }, screen: {} }))

const lib = await import('../../src/main/services/libraryService')
const { isOnScreen, parseWindowState } = await import('../../src/main/services/windowStateService')

const metadata = (title: string): SongMetadata => ({
  filePath: 'C:/m/1.mp4', fileName: '1.mp4', title, artist: 'Tag Artist', album: 'Tag Album', duration: 10,
  format: 'MP4', albumArtist: 'Tag Album Artist', trackNumber: 1, discNumber: null, year: null, genre: null,
  hasVideo: true, trackGain: null, albumGain: null, artworkDataUrl: null, artworkSource: 'none'
})

describe('sửa thông tin bài', () => {
  it('sửa một phần; đọc lại tag KHÔNG ghi đè phần người dùng đã sửa; nhớ sau khi mở lại', async () => {
    userData.path = createTempUserData('edit')
    await lib.initLibrary()
    await lib.addSongs([{ metadata: metadata('1508005267073480'), stamp: { size: 1, modifiedAt: 1 } }])

    await lib.editSongs(['C:/m/1.mp4'], { title: 'Tên đẹp', artist: 'Ca sĩ' })
    await lib.updateScannedSongs([{ metadata: metadata('tag mới'), stamp: { size: 2, modifiedAt: 2 } }])
    await lib.initLibrary()

    const [song] = await lib.getLibrarySongs(() => true)

    expect(song).toMatchObject({ title: 'Tên đẹp', artist: 'Ca sĩ', album: 'Tag Album', albumArtist: null })
  })

  it('xoá nghệ sĩ / album → "Unknown"; bài chưa sửa thì đọc lại tag bình thường', async () => {
    await lib.editSongs(['C:/m/1.mp4'], { artist: '', album: '', title: '' })

    expect((await lib.getLibrarySongs(() => true))[0]).toMatchObject({ title: 'Tên đẹp', artist: 'Unknown', album: 'Unknown' })
    expect(await lib.editSongs(['C:/m/none.mp3'], { title: 'x' })).toEqual([])
  })
})

describe('lọc theo loại', () => {
  it('link / video / nhạc', () => {
    const song = (filePath: string, hasVideo: boolean): LibraryItem => ({ filePath, hasVideo }) as LibraryItem

    expect(songKind(song('youtube:jNQXAC9IVRw', true))).toBe('youtube')
    expect(songKind(song('C:/a.mp4', true))).toBe('video')
    expect(songKind(song('C:/a.mp3', false))).toBe('audio')
  })
})

describe('vị trí cửa sổ', () => {
  const screens = [{ x: 0, y: 0, width: 1920, height: 1040 }]

  it('còn nhìn thấy đủ để kéo lại thì dùng; ở màn hình đã rút hoặc tiêu đề ngoài màn hình thì bỏ', () => {
    expect(isOnScreen({ x: 100, y: 100, width: 800, height: 600 }, screens)).toBe(true)
    expect(isOnScreen({ x: 1850, y: 100, width: 800, height: 600 }, screens)).toBe(false)
    expect(isOnScreen({ x: 2500, y: 100, width: 800, height: 600 }, screens)).toBe(false)
    expect(isOnScreen({ x: 100, y: -300, width: 800, height: 600 }, screens)).toBe(false)
  })

  it('file hỏng → bỏ phần sai', () => {
    expect(parseWindowState(null)).toEqual({})
    expect(parseWindowState({ main: { x: 1, y: 2, width: 0, height: 5 }, mini: { x: 'a' } })).toEqual({})
    expect(parseWindowState({ main: { x: 1, y: 2, width: 3, height: 4, maximized: 'yes' } }))
      .toEqual({ main: { x: 1, y: 2, width: 3, height: 4, maximized: false } })
  })
})
