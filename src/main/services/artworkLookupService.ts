
import type {
  ArtworkLookupResult,
  ArtworkOption,
  SongMetadata
} from '../../shared/types'

import {
  isSameReleaseGroup,
  selectArtworkMatch,
  type ArtworkMatchResult
} from './artworkMatchingService'

import {
  fetchCoverArt,
  findArtworkCandidates
} from './onlineArtworkService'

// ========================================
// 1. CONFIGURATION
// ========================================

// Số lựa chọn tối đa hiển thị cho người dùng
const MAX_OPTIONS = 5

// ========================================
// 2. HELPERS
// ========================================

// Ghép kết quả chấm điểm với ảnh đã tải
function toArtworkOption(
  match: ArtworkMatchResult,
  artworkDataUrl: string
): ArtworkOption {

  const { candidate } = match

  return {
    id: candidate.id,
    title: candidate.title,
    artist: candidate.artist,
    album: candidate.album,
    duration: candidate.duration,

    score: match.score,
    confidence: match.confidence,

    artworkDataUrl
  }
}

// Tải ảnh cho nhiều ứng viên cùng lúc
// Nhiều recording thường trỏ chung một release, nên gom lại để không tải trùng
async function loadOptions(
  matches: ArtworkMatchResult[]
): Promise<ArtworkOption[]> {

  const downloads = new Map<string, Promise<string | null>>()

  const results = await Promise.all(
    matches.map(async (match) => {

      const { releaseId, releaseGroupId } = match.candidate
      const key = `${releaseId ?? ''}|${releaseGroupId ?? ''}`

      if (!downloads.has(key)) {
        downloads.set(key, fetchCoverArt(match.candidate))
      }

      const artworkDataUrl = await downloads.get(key)!

      return artworkDataUrl
        ? toArtworkOption(match, artworkDataUrl)
        : null
    })
  )

  // Lựa chọn không có ảnh thì vô nghĩa với người dùng
  return results.filter(
    (option): option is ArtworkOption => option !== null
  )
}

// ========================================
// 3. LOOKUP ARTWORK
// ========================================

// Luồng chính: MusicBrainz → chấm điểm → tải ảnh
export async function lookupArtwork(
  song: SongMetadata
): Promise<ArtworkLookupResult> {

  // 1. Không có tên bài thì không có gì để tìm
  if (!song.title.trim()) {
    return { status: 'not-found' }
  }

  // 2. Tìm ứng viên trên MusicBrainz
  const candidates = await findArtworkCandidates({
    title: song.title,
    artist: song.artist,
    album: song.album,
    duration: song.duration
  })

  // 3. Chấm điểm và quyết định
  const response = selectArtworkMatch(song, candidates)

  // Ứng viên đã thử tải ảnh nhưng không có
  let missingArtworkId: string | null = null

  // 4. Đủ chắc chắn: chỉ tải ảnh của kết quả tốt nhất
  if (response.status === 'matched' && response.selected) {

    const artworkDataUrl = await fetchCoverArt(
      response.selected.candidate
    )

    if (artworkDataUrl) {
      return {
        status: 'matched',
        option: toArtworkOption(response.selected, artworkDataUrl)
      }
    }

    // Kết quả tốt nhất không có ảnh → chuyển sang để người dùng chọn
    missingArtworkId = response.selected.candidate.id
  }

  // 5. Không chắc chắn: bỏ ứng viên độ tin cậy thấp
  // (artworkMatchingService gán 'low' khi Title không khớp)
  const plausible = response.candidates
    .filter((match) =>
      match.confidence !== 'low' &&
      match.candidate.id !== missingArtworkId
    )
    // Mỗi release-group chỉ giữ ứng viên điểm cao nhất (cùng ảnh bìa)
    .filter((match, index, matches) =>
      matches.findIndex((other) =>
        isSameReleaseGroup(other.candidate, match.candidate)
      ) === index ||
      match.candidate.releaseGroupId === null
    )
    .slice(0, MAX_OPTIONS)

  if (plausible.length === 0) {
    return { status: 'not-found' }
  }

  // 6. Tải ảnh cho các ứng viên còn lại
  const options = await loadOptions(plausible)

  if (options.length === 0) {
    return { status: 'not-found' }
  }

  return {
    status: 'multiple',
    options
  }
}
