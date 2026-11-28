import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'

import type { ArtworkCandidate } from '../../src/main/services/artworkMatchingService'
import type { SongMetadata } from '../../src/shared/types'
import { createTempUserData } from './helpers'

vi.mock('electron', () => ({ app: { getPath: () => '' } }))

const { scoreArtworkCandidate, selectArtworkMatch } = await import('../../src/main/services/artworkMatchingService')
const { findAudioFiles, mapWithConcurrency } = await import('../../src/main/services/scanService')
const { parsePlaybackSnapshot } = await import('../../src/main/services/playbackStateService')

// ========================================
// Chấm điểm ảnh bìa
// ========================================

const song: SongMetadata = {
  filePath: '', fileName: '', format: '', artworkDataUrl: null, artworkSource: 'none',
  albumArtist: null, trackNumber: null, discNumber: null, year: null, genre: null, hasVideo: false,
  trackGain: null, albumGain: null,
  title: 'Bohemian Rhapsody', artist: 'Queen', album: 'A Night at the Opera', duration: 355
}

const candidate = (fields: Record<string, unknown>): ArtworkCandidate => ({
  id: String(Math.random()), title: 'Bohemian Rhapsody', artist: 'Queen', album: 'A Night at the Opera',
  duration: 356, releaseId: 'r1', releaseGroupId: 'g1', ...fields
}) as ArtworkCandidate

describe('artworkMatchingService', () => {
  it('khớp đủ 4 trường → 100%, high', () => {
    expect(scoreArtworkCandidate(song, candidate({}))).toMatchObject({ score: 100, confidence: 'high' })
  })

  it('title không khớp → luôn low', () => {
    expect(scoreArtworkCandidate(song, candidate({ title: 'Another One Bites the Dust' })).confidence).toBe('low')
  })

  it('chuẩn hoá: hoa thường, dấu câu, đuôi file', () => {
    expect(scoreArtworkCandidate({ ...song, title: 'bohemian rhapsody.mp3' }, candidate({})).score).toBe(100)
  })

  it('hoà điểm trong CÙNG release-group không phải là mơ hồ → matched', () => {
    const result = selectArtworkMatch(song, [candidate({ releaseGroupId: 'g1' }), candidate({ releaseGroupId: 'g1', releaseId: 'r2' })])

    expect(result.status).toBe('matched')
  })

  it('hoà điểm ở release-group KHÁC nhau → multiple', () => {
    const result = selectArtworkMatch(song, [candidate({ releaseGroupId: 'g1' }), candidate({ releaseGroupId: 'g2' })])

    expect(result.status).toBe('multiple')
  })

  it('không có ứng viên → not-found', () => {
    expect(selectArtworkMatch(song, []).status).toBe('not-found')
  })
})

// ========================================
// Quét thư mục
// ========================================

describe('scanService', () => {
  it('tìm file nhạc lồng nhiều cấp, bỏ file không phải nhạc, báo đường dẫn sai', async () => {
    const root = createTempUserData('scan')

    mkdirSync(join(root, 'a', 'b', 'c'), { recursive: true })
    writeFileSync(join(root, 'one.mp3'), '')
    writeFileSync(join(root, 'a', 'two.FLAC'), '')
    writeFileSync(join(root, 'a', 'b', 'c', 'three.m4a'), '')
    writeFileSync(join(root, 'a', 'cover.jpg'), '')
    writeFileSync(join(root, 'notes.txt'), '')

    const result = await findAudioFiles([root, join(root, 'missing-folder'), join(root, 'notes.txt')])

    expect(result.files.map((f) => f.slice(root.length + 1).split(/[/\\]/).join('/')).sort())
      .toEqual(['a/b/c/three.m4a', 'a/two.FLAC', 'one.mp3'])
    expect(result.rejected).toHaveLength(2)
    expect(result.truncated).toBe(false)
  })

  it('mapWithConcurrency: giữ thứ tự, gom lỗi từng phần tử, không vượt giới hạn song song', async () => {
    let running = 0
    let peak = 0

    const results = await mapWithConcurrency([1, 2, 3, 4, 5, 6], async (n) => {
      running++
      peak = Math.max(peak, running)
      await new Promise((resolve) => setTimeout(resolve, 5 * (7 - n)))
      running--
      if (n === 4) throw new Error('boom')
      return n * 10
    }, undefined, 2)

    expect(peak).toBeLessThanOrEqual(2)
    expect(results.map((r) => (r.status === 'fulfilled' ? r.value : 'error'))).toEqual([10, 20, 30, 'error', 50, 60])
  })
})

// ========================================
// Trạng thái phát (dữ liệu từ renderer → main)
// ========================================

describe('parsePlaybackSnapshot', () => {
  const valid = {
    current: '/m/a.mp3', position: 61, volume: 0.85, muted: false, shuffle: true, repeat: 'all',
    anchor: '/m/a.mp3', upNext: ['/m/b.mp3'], shuffledOrder: null, context: ['/m/a.mp3', '/m/b.mp3']
  }

  it('dữ liệu hợp lệ giữ nguyên', () => {
    expect(parsePlaybackSnapshot(valid)).toEqual(valid)
  })

  it('giá trị ngoài phạm vi bị kẹp / về mặc định', () => {
    expect(parsePlaybackSnapshot({ ...valid, volume: 7, position: -5, repeat: 'forever', muted: 'yes' }))
      .toMatchObject({ volume: 1, position: 0, repeat: 'off', muted: false })
  })

  it('file cũ thiếu context → null (cả thư viện)', () => {
    const old: Partial<typeof valid> = { ...valid }

    delete old.context

    expect(parsePlaybackSnapshot(old)?.context).toBeNull()
  })

  it('hàng đợi sai kiểu / quá lớn → từ chối', () => {
    expect(parsePlaybackSnapshot({ ...valid, upNext: 'nope' })).toBeNull()
    expect(parsePlaybackSnapshot({ ...valid, upNext: new Array(20_001).fill('/x.mp3') })).toBeNull()
    expect(parsePlaybackSnapshot(null)).toBeNull()
  })
})

// ========================================
// Codec Chromium không phát được (ALAC trong .m4a...)
// ========================================

describe('unsupportedCodecName', async () => {
  const { unsupportedCodecName } = await import('../../src/main/services/metadataService')

  it.each([
    ['ALAC', 'Apple Lossless (ALAC)'],
    ['Apple Lossless Audio Codec', 'Apple Lossless (ALAC)'],
    ['AC-3', 'Dolby Digital (AC-3)'],
    ['E-AC-3', 'Dolby Digital Plus (E-AC-3)'],
    ['DTS', 'DTS']
  ])('%s → không phát được (%s)', (codec, name) => {
    expect(unsupportedCodecName(codec)).toBe(name)
  })

  it.each(['MPEG 1 Layer 3', 'MPEG-4/AAC', 'FLAC', 'Vorbis I', 'Opus', 'PCM', undefined])('%s → phát được', (codec) => {
    expect(unsupportedCodecName(codec)).toBeNull()
  })
})
