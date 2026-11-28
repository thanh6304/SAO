import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import type { SongMetadata } from '../../src/shared/types'
import { en } from '../../src/shared/i18n/en'
import { vi as viMessages } from '../../src/shared/i18n/vi'
import { isLanguageSetting, resolveLanguage } from '../../src/shared/i18n'
import { createTempUserData, PNG_A } from './helpers'

const { userData } = vi.hoisted(() => ({ userData: { path: '' } }))

vi.mock('electron', () => ({ app: { getPath: () => userData.path } }))

const settingsService = await import('../../src/main/services/settingsService')
const lib = await import('../../src/main/services/libraryService')

beforeAll(() => {
  userData.path = createTempUserData('settings')
})

// ========================================
// 1. I18N
// ========================================

// Gọi thử mọi hàm dịch với tham số mẫu → mọi chuỗi phải khác rỗng
function collect(messages: unknown, prefix = ''): Map<string, string> {
  const out = new Map<string, string>()

  for (const [key, value] of Object.entries(messages as Record<string, unknown>)) {
    const path = prefix ? `${prefix}.${key}` : key

    if (typeof value === 'string') out.set(path, value)
    else if (typeof value === 'function') out.set(path, String((value as (...args: unknown[]) => unknown)(2, 3, 4)))
    else for (const [k, v] of collect(value, path)) out.set(k, v)
  }

  return out
}

describe('i18n', () => {
  it('chọn ngôn ngữ: cài đặt cụ thể > ngôn ngữ hệ điều hành đầu tiên được hỗ trợ > English', () => {
    expect(resolveLanguage('vi', ['en-US'])).toBe('vi')
    expect(resolveLanguage('en', ['vi-VN'])).toBe('en')
    expect(resolveLanguage('auto', ['vi-VN', 'en-US'])).toBe('vi')
    expect(resolveLanguage('auto', ['fr-FR', 'vi_VN'])).toBe('vi')
    expect(resolveLanguage('auto', ['fr-FR', 'de'])).toBe('en')
    expect(resolveLanguage('auto', [])).toBe('en')
  })

  it('isLanguageSetting chỉ nhận auto / en / vi', () => {
    expect(['auto', 'en', 'vi'].every(isLanguageSetting)).toBe(true)
    expect([null, 'fr', 1, {}, 'EN'].some(isLanguageSetting)).toBe(false)
  })

  it('tiếng Việt có đủ đúng các khoá của bản tiếng Anh, không chuỗi rỗng', () => {
    const english = collect(en)
    const vietnamese = collect(viMessages)

    expect([...vietnamese.keys()].sort()).toEqual([...english.keys()].sort())

    for (const [key, value] of [...english, ...vietnamese]) {
      expect(value.trim(), key).not.toBe('')
      expect(value, key).not.toContain('undefined')
    }
  })

  it('số nhiều tiếng Anh, tiếng Việt không đổi dạng', () => {
    expect(en.count.songs(1)).toBe('1 song')
    expect(en.count.songs(2)).toBe('2 songs')
    expect(viMessages.count.songs(1)).toBe('1 bài')
    expect(viMessages.count.totalDuration(2, 15)).toBe('2 giờ 15 phút')
  })
})

// ========================================
// 2. SETTINGS SERVICE
// ========================================

describe('settingsService', () => {
  it('chưa có file → mặc định (auto, bật tìm ảnh online)', async () => {
    await settingsService.initSettings()
    expect(settingsService.getSettings()).toEqual({ language: 'auto', onlineArtwork: true, normalization: 'off', crossfadeSeconds: 0, notifications: true, closeToTray: false, miniOnBlur: false })
  })

  it('file bị sửa tay: field sai kiểu → mặc định', () => {
    expect(settingsService.parseSettings({ language: 'fr', onlineArtwork: 'yes' })).toEqual(settingsService.DEFAULT_SETTINGS)
    expect(settingsService.parseSettings(null)).toEqual(settingsService.DEFAULT_SETTINGS)
    expect(settingsService.parseSettings({ language: 'vi', onlineArtwork: false, normalization: 'off', crossfadeSeconds: 0, notifications: true, closeToTray: false, miniOnBlur: false })).toEqual({ language: 'vi', onlineArtwork: false, normalization: 'off', crossfadeSeconds: 0, notifications: true, closeToTray: false, miniOnBlur: false })
  })

  it('patch từ renderer: bỏ field lạ, sai kiểu thì ném lỗi', () => {
    const base = settingsService.DEFAULT_SETTINGS

    expect(settingsService.applySettingsPatch(base, { language: 'vi', evil: '../x' })).toEqual({ language: 'vi', onlineArtwork: true, normalization: 'off', crossfadeSeconds: 0, notifications: true, closeToTray: false, miniOnBlur: false })
    expect(() => settingsService.applySettingsPatch(base, { language: 'fr' })).toThrow()
    expect(() => settingsService.applySettingsPatch(base, { onlineArtwork: 1 })).toThrow()
    expect(() => settingsService.applySettingsPatch(base, null)).toThrow()
    expect(() => settingsService.applySettingsPatch(base, ['vi'])).toThrow()
  })

  it('lưu xuống settings.json và đọc lại được', async () => {
    await settingsService.updateSettings({ language: 'vi', onlineArtwork: false, normalization: 'off', crossfadeSeconds: 0, notifications: true, closeToTray: false, miniOnBlur: false })
    await settingsService.initSettings()

    expect(settingsService.getSettings()).toEqual({ language: 'vi', onlineArtwork: false, normalization: 'off', crossfadeSeconds: 0, notifications: true, closeToTray: false, miniOnBlur: false })

    const raw = JSON.parse(await fs.readFile(join(userData.path, 'settings.json'), 'utf8'))
    expect(raw).toEqual({ language: 'vi', onlineArtwork: false, normalization: 'off', crossfadeSeconds: 0, notifications: true, closeToTray: false, miniOnBlur: false })
  })

  it('patch sai không làm đổi cài đặt đang có', async () => {
    await expect(settingsService.updateSettings({ language: 42 })).rejects.toThrow()
    expect(settingsService.getSettings().language).toBe('vi')
  })
})

// ========================================
// 3. ẢNH BÌA TỰ CHỌN
// ========================================

const PNG_BYTES = Buffer.from(PNG_A.split(',')[1], 'base64')

type Scanned = { metadata: SongMetadata; stamp: { size: number; modifiedAt: number } }

function scanned(n: number, artwork: string | null): Scanned {
  return {
    metadata: {
      filePath: `C:/music/${n}.mp3`,
      fileName: `${n}.mp3`,
      title: `Song ${n}`,
      artist: 'A',
      album: 'Album',
      duration: 100,
      format: 'MPEG',
      albumArtist: null,
      trackNumber: n,
      discNumber: null,
      year: null,
      genre: null, hasVideo: false, trackGain: null, albumGain: null,
      artworkDataUrl: artwork,
      artworkSource: artwork ? 'embedded' : 'none'
    },
    stamp: { size: 1000, modifiedAt: n }
  }
}

describe('ảnh bìa tự chọn', () => {
  it('nhận dạng ảnh theo magic bytes, không theo đuôi file', () => {
    expect(lib.detectImageType(PNG_BYTES)).toBe('image/png')
    expect(lib.detectImageType(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]))).toBe('image/jpeg')
    expect(lib.detectImageType(Buffer.from('GIF89a'))).toBe('image/gif')
    expect(lib.detectImageType(Buffer.from('RIFF0000WEBPVP8 '))).toBe('image/webp')
    expect(lib.detectImageType(Buffer.from('RIFF0000WAVEfmt '))).toBeNull()
    expect(lib.detectImageType(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBeNull()
    expect(lib.detectImageType(Buffer.alloc(0))).toBeNull()
  })

  it('quá 5 MB hoặc không phải ảnh → từ chối', () => {
    const huge = Buffer.concat([PNG_BYTES, Buffer.alloc(5 * 1024 * 1024)])

    expect(lib.parseImageData(huge)).toBeNull()
    expect(lib.parseImageData(Buffer.from('not an image'))).toBeNull()
    expect(lib.parseImageData(PNG_BYTES)).toMatchObject({ mimeType: 'image/png' })
  })

  it('đặt cho nhiều bài: một file ảnh, nguồn custom; bài ngoài thư viện bị bỏ qua', async () => {
    await lib.initLibrary()
    await lib.addSongs([scanned(1, null), scanned(2, null)])

    const result = await lib.setCustomArtwork(['C:/music/1.mp3', 'C:/music/2.mp3', 'C:/evil.mp3'], PNG_BYTES)

    expect(result?.filePaths).toEqual(['C:/music/1.mp3', 'C:/music/2.mp3'])
    expect(result?.artworkUrl).toMatch(/^sao-artwork:\/\/art\/[0-9a-f]{40}\.png$/)
    expect(await fs.readdir(join(userData.path, 'artwork'))).toHaveLength(1)

    expect(await lib.setCustomArtwork(['C:/evil.mp3'], PNG_BYTES)).toBeNull()
    expect(await lib.setCustomArtwork(['C:/music/1.mp3'], Buffer.from('junk'))).toBeNull()
  })

  it('khởi động lại vẫn là custom; quét lại file có ảnh nhúng KHÔNG ghi đè ảnh tự chọn', async () => {
    await lib.initLibrary()

    const before = await lib.getLibrarySongs(() => true)
    expect(before.map((song) => song.artworkSource)).toEqual(['custom', 'custom'])

    const { PNG_B } = await import('./helpers')
    await lib.updateScannedSongs([scanned(1, PNG_B)])

    const after = await lib.getLibrarySongs(() => true)
    expect(after[0]).toMatchObject({ artworkSource: 'custom', artworkUrl: before[0].artworkUrl })
  })
})
