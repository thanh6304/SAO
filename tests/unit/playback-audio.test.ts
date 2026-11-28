import { createRequire } from 'node:module'
import { promises as fs } from 'node:fs'
import { join } from 'node:path'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import { crossfadeLevels, effectiveCrossfade, normalizationFactor } from '../../src/renderer/src/services/gain'
import { createTempUserData } from './helpers'

const { userData } = vi.hoisted(() => ({ userData: { path: '' } }))

vi.mock('electron', () => ({ app: { getPath: () => userData.path } }))

const { getSongMetadata } = await import('../../src/main/services/metadataService')
const settings = await import('../../src/main/services/settingsService')
const lib = await import('../../src/main/services/libraryService')

const { wav } = createRequire(import.meta.url)('../e2e/fixtures.cjs') as {
  wav: (seconds: number, frequency: number, tags: object | null) => Buffer
}

beforeAll(() => {
  userData.path = createTempUserData('audio')
})

const dB = (value: number): number => 10 ** (value / 20)

describe('cân bằng âm lượng', () => {
  it('tắt → không đổi; bật → nền -6 dB cộng gain, không bao giờ quá 1', () => {
    const song = { trackGain: -3, albumGain: 2 }

    expect(normalizationFactor('off', song)).toBe(1)
    expect(normalizationFactor('track', song)).toBeCloseTo(dB(-9))
    expect(normalizationFactor('album', song)).toBeCloseTo(dB(-4))
    expect(normalizationFactor('track', { trackGain: 12, albumGain: null })).toBe(1)
  })

  it('thiếu tag của chế độ đang chọn → dùng tag kia; không tag → coi như 0 dB', () => {
    expect(normalizationFactor('album', { trackGain: -3, albumGain: null })).toBeCloseTo(dB(-9))
    expect(normalizationFactor('track', { trackGain: null, albumGain: -1 })).toBeCloseTo(dB(-7))
    expect(normalizationFactor('track', { trackGain: null, albumGain: null })).toBeCloseTo(dB(-6))
    expect(normalizationFactor('track', undefined)).toBeCloseTo(dB(-6))
  })

  it('crossfade công suất không đổi; bài ngắn chỉ chồng tối đa nửa bài', () => {
    for (const progress of [0, 0.25, 0.5, 0.75, 1]) {
      const { incoming, outgoing } = crossfadeLevels(progress)

      expect(incoming ** 2 + outgoing ** 2).toBeCloseTo(1)
    }

    expect(crossfadeLevels(-1).incoming).toBe(0)
    expect(crossfadeLevels(2).outgoing).toBeCloseTo(0)
    expect(effectiveCrossfade(8, 10)).toBe(5)
    expect(effectiveCrossfade(4, 200)).toBe(4)
    expect(effectiveCrossfade(4, NaN)).toBe(0)
  })
})

describe('tag ReplayGain và cài đặt phát', () => {
  it('đọc ReplayGain từ file; không có tag hoặc tag vô lý → null', async () => {
    const file = join(userData.path, 'a.wav')

    await fs.writeFile(file, wav(1, 440, {
      TXXX: { replaygain_track_gain: '-6.50 dB', replaygain_album_gain: '+999 dB' }
    }))

    expect(await getSongMetadata(file)).toMatchObject({ trackGain: -6.5, albumGain: null })

    await fs.writeFile(file, wav(1, 440, null))

    expect(await getSongMetadata(file)).toMatchObject({ trackGain: null, albumGain: null })
  })

  it('bản ghi cũ chưa có ReplayGain → mất dấu vết để được đọc lại một lần', async () => {
    const old = { filePath: 'C:/m/a.mp3', fileName: 'a.mp3', title: 'a', fileSize: 10, fileModifiedAt: 1, addedAt: 1 }
    const base = { ...old, artist: 'x', album: 'y', format: 'MPEG' }
    const current = { ...base, filePath: 'C:/m/b.mp3', trackGain: null, albumGain: null }

    await fs.writeFile(join(userData.path, 'library.json'), JSON.stringify({ version: 1, songs: [base, current] }))
    await lib.initLibrary()

    expect(lib.getStoredStamp('C:/m/a.mp3')).toBeNull()
    expect(lib.getStoredStamp('C:/m/b.mp3')).toEqual({ size: 10, modifiedAt: 1 })
  })

  it('cài đặt: chỉ nhận chế độ và số giây hợp lệ', () => {
    const base = settings.DEFAULT_SETTINGS
    const next = settings.applySettingsPatch(base, { normalization: 'album', crossfadeSeconds: 12 })

    expect(next).toMatchObject({ normalization: 'album', crossfadeSeconds: 12 })

    for (const bad of [{ normalization: 'loud' }, { crossfadeSeconds: 13 }, { crossfadeSeconds: -1 }, { crossfadeSeconds: 1.5 }]) {
      expect(() => settings.applySettingsPatch(base, bad), JSON.stringify(bad)).toThrow()
    }

    expect(settings.parseSettings({ crossfadeSeconds: 99, normalization: 1 })).toEqual(base)
  })
})
