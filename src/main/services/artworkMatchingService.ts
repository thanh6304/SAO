
import type { ArtworkConfidence, SongMetadata } from '../../shared/types'

// ========================================
// 1. DATA STRUCTURES
// ========================================

// Thông tin một kết quả từ MusicBrainz
export interface ArtworkCandidate {
  id: string
  title: string
  artist: string
  album: string
  duration: number | null
  releaseId: string | null
  releaseGroupId: string | null
}

// Kết quả sau khi chấm điểm
export interface ArtworkMatchResult {
  candidate: ArtworkCandidate
  score: number
  confidence: ArtworkConfidence
}

// Trạng thái kết quả tìm kiếm
export interface ArtworkMatchResponse {
  status: 'matched' | 'multiple' | 'not-found'
  selected: ArtworkMatchResult | null
  candidates: ArtworkMatchResult[]
}


// ========================================
// 2. TEXT NORMALIZATION
// ========================================

// Chuẩn hóa văn bản trước khi so sánh
function normalizeText(value: string): string {
  return value
    .normalize('NFKC')
    .replace(/\.[^/.]+$/, '')
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, '')
}

// Kiểm tra dữ liệu có thực sự tồn tại không
function isKnownValue(value: string | null | undefined): boolean {
  if (!value) return false

  const normalized = value.trim().toLowerCase()

  return (
    normalized !== '' &&
    normalized !== 'unknown' &&
    normalized !== 'undefined' &&
    normalized !== 'null'
  )
}

// Kiểm tra hai chuỗi có giống nhau không
export function isSameText(
  first: string,
  second: string
): boolean {

  if (!isKnownValue(first) || !isKnownValue(second)) {
    return false
  }

  return normalizeText(first) === normalizeText(second)
}


// ========================================
// 3. DURATION MATCHING
// ========================================

// So sánh thời lượng hai bài hát
function scoreDuration(
  songDuration: number,
  candidateDuration: number
): number {

  if (
    !Number.isFinite(songDuration) ||
    !Number.isFinite(candidateDuration) ||
    songDuration <= 0 ||
    candidateDuration <= 0
  ) {
    return 0
  }

  const difference = Math.abs(
    songDuration - candidateDuration
  )

  if (difference <= 2) return 10
  if (difference <= 5) return 7
  if (difference <= 10) return 4

  return 0
}


// ========================================
// 4. CANDIDATE SCORING
// ========================================

export function scoreArtworkCandidate(
  song: SongMetadata,
  candidate: ArtworkCandidate
): ArtworkMatchResult {

  let points = 0
  let availablePoints = 0
  let matchedFields = 0

  // --------------------------------------
  // TITLE: 40 POINTS
  // --------------------------------------

  availablePoints += 40

  const titleMatched = isSameText(
    song.title,
    candidate.title
  )

  if (titleMatched) {
    points += 40
    matchedFields++
  }

  // --------------------------------------
  // ARTIST: 30 POINTS
  // --------------------------------------

  const hasArtist = isKnownValue(song.artist)

  if (hasArtist) {
    availablePoints += 30

    if (isSameText(song.artist, candidate.artist)) {
      points += 30
      matchedFields++
    }
  }

  // --------------------------------------
  // ALBUM: 20 POINTS
  // --------------------------------------

  const hasAlbum = isKnownValue(song.album)

  if (hasAlbum) {
    availablePoints += 20

    if (isSameText(song.album, candidate.album)) {
      points += 20
      matchedFields++
    }
  }

  // --------------------------------------
  // DURATION: 10 POINTS
  // --------------------------------------

  const hasDuration =
    song.duration !== null &&
    candidate.duration !== null &&
    Number.isFinite(song.duration) &&
    Number.isFinite(candidate.duration) &&
    song.duration > 0 &&
    candidate.duration > 0

  if (hasDuration) {
    availablePoints += 10

    const durationPoints = scoreDuration(
      song.duration!,
      candidate.duration!
    )

    points += durationPoints

    if (durationPoints > 0) {
      matchedFields++
    }
  }

  // --------------------------------------
  // CALCULATE FINAL SCORE
  // --------------------------------------

  const score = availablePoints > 0
    ? Math.round((points / availablePoints) * 100)
    : 0

  // --------------------------------------
  // DETERMINE CONFIDENCE
  // --------------------------------------

  let confidence: ArtworkMatchResult['confidence']

  // Title bắt buộc phải khớp
  if (!titleMatched) {
    confidence = 'low'
  }

  // High: điểm cao và ít nhất hai trường khớp
  else if (score >= 85 && matchedFields >= 2) {
    confidence = 'high'
  }

  // Medium: có khả năng đúng nhưng chưa đủ chắc chắn
  else if (score >= 60) {
    confidence = 'medium'
  }

  // Low: độ tương đồng thấp
  else {
    confidence = 'low'
  }

  return {
    candidate,
    score,
    confidence
  }
}


// ========================================
// 5. SELECT BEST MATCH
// ========================================

// Hai ứng viên có dùng chung ảnh bìa (cùng release-group) không
export function isSameReleaseGroup(
  first: ArtworkCandidate,
  second: ArtworkCandidate
): boolean {

  return (
    first.releaseGroupId !== null &&
    first.releaseGroupId === second.releaseGroupId
  )
}

export function selectArtworkMatch(
  song: SongMetadata,
  candidates: ArtworkCandidate[]
): ArtworkMatchResponse {

  // Không có ứng viên
  if (candidates.length === 0) {
    return {
      status: 'not-found',
      selected: null,
      candidates: []
    }
  }

  // Chấm điểm và sắp xếp từ cao xuống thấp
  const rankedCandidates = candidates
    .map((candidate) =>
      scoreArtworkCandidate(song, candidate)
    )
    .sort((a, b) => b.score - a.score)

  const best = rankedCandidates[0]

  // Đối thủ thực sự = ứng viên tốt nhất thuộc release-group KHÁC
  // Nhiều recording cùng một album (bản gốc, remaster...) có ảnh bìa giống nhau,
  // hoà điểm giữa chúng không phải là sự mơ hồ
  const second = rankedCandidates
    .slice(1)
    .find((match) =>
      !isSameReleaseGroup(best.candidate, match.candidate)
    )

  // Kiểm tra người chiến thắng có thực sự rõ ràng không
  const hasClearWinner =
    best.confidence === 'high' &&
    (!second || best.score - second.score >= 10)

  // Tự động chọn nếu đủ độ tin cậy
  if (hasClearWinner) {
    return {
      status: 'matched',
      selected: best,
      candidates: rankedCandidates
    }
  }

  // Nếu không chắc chắn, yêu cầu người dùng chọn
  return {
    status: 'multiple',
    selected: null,
    candidates: rankedCandidates
  }
}
