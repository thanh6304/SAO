
import type { ArtworkCandidate } from './artworkMatchingService'

// ========================================
// 1. SHARED CONFIGURATION
// ========================================

// Thông tin nhận diện ứng dụng khi gọi MusicBrainz
const USER_AGENT =
  'SAO-Music-Player/1.0.0 (Desktop Music Player)'

// ========================================
// 2. MUSICBRAINZ RATE LIMIT
// ========================================

// Hàng đợi request MusicBrainz
let musicBrainzQueue: Promise<void> = Promise.resolve()

// Thời điểm gửi request gần nhất
let lastRequestTime = 0

// Giới hạn khoảng cách giữa các request
function withRateLimit<T>(
  task: () => Promise<T>
): Promise<T> {

  const nextRequest = musicBrainzQueue.then(async () => {

    const elapsed = Date.now() - lastRequestTime

    const waitTime = Math.max(
      0,
      1100 - elapsed
    )

    if (waitTime > 0) {
      await new Promise<void>((resolve) =>
        setTimeout(resolve, waitTime)
      )
    }

    lastRequestTime = Date.now()

    return task()
  })

  // Giữ hàng đợi hoạt động kể cả khi request lỗi
  musicBrainzQueue = nextRequest.then(
    () => undefined,
    () => undefined
  )

  return nextRequest
}

// ========================================
// 3. TITLE NORMALIZATION
// ========================================

// Chuẩn hóa tên bài hát
function normalizeTitle(title: string): string {
  return title
    .replace(/\.[^/.]+$/, '')
    .trim()
    .toLowerCase()
}

// Kiểm tra Artist có hợp lệ hay không
function hasKnownArtist(artist: string): boolean {
  return Boolean(
    artist.trim() &&
    artist.trim().toLowerCase() !== 'unknown'
  )
}

// ========================================
// 4. MUSICBRAINZ DATA INTERFACES
// ========================================

interface MBArtistCredit {
  name?: string

  artist?: {
    id?: string
    name?: string
  }

  joinphrase?: string
}

interface MBRecordingItem {
  id: string
  title: string
  score: number
  length?: number

  'artist-credit'?: MBArtistCredit[]
}

interface MBRecordingSearchResponse {
  recordings?: MBRecordingItem[]
  count?: number
  offset?: number
}

interface MBReleaseItem {
  id: string
  title: string
}

interface MBRecordingDetails {
  id?: string
  title?: string
  releases?: MBReleaseItem[]
}

interface MusicBrainzReleaseGroup {
  id: string
  title: string
  score: number
}

interface MusicBrainzResponse {
  'release-groups'?: MusicBrainzReleaseGroup[]
  count?: number
  offset?: number
}

// ========================================
// 5. SEARCH RELEASE GROUP
// ========================================

// Tìm Release Group trên MusicBrainz
async function searchReleaseGroup(
  title: string,
  artist: string
): Promise<string | null> {

  const cleanTitle = normalizeTitle(title)

  // Tạo câu truy vấn
  let query = `releasegroup:"${cleanTitle}"`

  // Chỉ thêm Artist khi biết nghệ sĩ
  if (hasKnownArtist(artist)) {
    query += ` AND artist:"${artist.trim()}"`
  }

  const url = new URL(
    'https://musicbrainz.org/ws/2/release-group'
  )

  url.searchParams.set('query', query)
  url.searchParams.set('fmt', 'json')
  url.searchParams.set('limit', '5')

  return withRateLimit(async () => {

    const response = await fetch(url, {
      headers: {
        'User-Agent': USER_AGENT
      }
    })

    if (!response.ok) {
      throw new Error(
        `MusicBrainz Release Group error: ${response.status}`
      )
    }

    const data = await response.json() as MusicBrainzResponse

    const results = data['release-groups'] ?? []

    console.log(
      'Release Groups found:',
      data.count ?? results.length
    )

    // Chọn kết quả có điểm phù hợp cao nhất
    const bestMatch = results
      .filter((item) => item.score >= 80)
      .sort((a, b) => b.score - a.score)[0]

    return bestMatch?.id ?? null
  })
}

// ========================================
// 6. GET COVER ART
// ========================================

// Lấy ảnh bìa từ Cover Art Archive
async function getCoverArt(
  releaseGroupId: string
): Promise<string | null> {

  const url =
    `https://coverartarchive.org/release-group/${releaseGroupId}/front-500`

  const response = await fetch(url, {
    method: 'HEAD',
    redirect: 'manual'
  })

  // Cover Art Archive trả về 307 khi tìm thấy ảnh
  if (response.status === 307) {
    return response.headers.get('location')
  }

  return null
}

// ========================================
// 7. SEARCH ONLINE ARTWORK
// ========================================

// Hàm tìm Artwork theo Title và Artist
export async function searchOnlineArtwork(
  title: string,
  artist: string
): Promise<string | null> {

  try {

    if (!title.trim()) {
      return null
    }

    // Tìm Release Group
    const releaseGroupId = await searchReleaseGroup(
      title,
      artist
    )

    if (!releaseGroupId) {
      console.log('No matching Release Group found')
      return null
    }

    // Lấy ảnh bìa
    const artworkUrl = await getCoverArt(releaseGroupId)

    if (!artworkUrl) {
      console.log('No Cover Art found')
    }

    return artworkUrl

  } catch (error) {

    console.error(
      'Online artwork search failed:',
      error
    )

    return null
  }
}

// ========================================
// 8. SEARCH RECORDING CANDIDATES
// ========================================

// Tìm nhiều Recording trên MusicBrainz
async function searchRecordingCandidates(
  title: string,
  artist: string,
  limit = 10
): Promise<MBRecordingItem[]> {

  return withRateLimit(async () => {

    const url = new URL(
      'https://musicbrainz.org/ws/2/recording'
    )

    // Chuẩn hóa tên bài hát
    const cleanTitle = normalizeTitle(title)

    // Tạo câu truy vấn
    let query = `recording:"${cleanTitle}"`

    // Chỉ thêm Artist khi biết nghệ sĩ
    if (hasKnownArtist(artist)) {
      query += ` AND artist:"${artist.trim()}"`
    }

    url.searchParams.set('query', query)
    url.searchParams.set('fmt', 'json')
    url.searchParams.set('limit', String(limit))

    console.log('MusicBrainz query:', query)

    const response = await fetch(url, {
      headers: {
        'User-Agent': USER_AGENT
      }
    })

    if (!response.ok) {
      throw new Error(
        `MusicBrainz Recording error: ${response.status}`
      )
    }

    const data =
      await response.json() as MBRecordingSearchResponse

    const recordings = data.recordings ?? []

    console.log(
      'MusicBrainz total:',
      data.count ?? recordings.length
    )

    console.log(
      'MusicBrainz returned:',
      recordings.length
    )

    return recordings
  })
}

// ========================================
// 9. GET RECORDING DETAILS
// ========================================

// Lấy thông tin chi tiết của một Recording
async function getRecordingDetails(
  recordingId: string
): Promise<MBRecordingDetails> {

  return withRateLimit(async () => {

    const url = new URL(
      `https://musicbrainz.org/ws/2/recording/${recordingId}`
    )

    url.searchParams.set(
      'inc',
      'releases+artist-credits'
    )

    url.searchParams.set('fmt', 'json')

    const response = await fetch(url, {
      headers: {
        'User-Agent': USER_AGENT
      }
    })

    if (!response.ok) {
      throw new Error(
        `Recording lookup error: ${response.status}`
      )
    }

    return await response.json() as MBRecordingDetails
  })
}

// ========================================
// 10. FIND ARTWORK CANDIDATES
// ========================================

// Hàm chính: Tìm các ứng viên Artwork
export async function findArtworkCandidates(
  title: string,
  artist: string
): Promise<ArtworkCandidate[]> {

  if (!title.trim()) {
    return []
  }

  console.log('========== MUSICBRAINZ SEARCH ==========')
  console.log('Title:', title)
  console.log('Artist:', artist)

  // 1. Tìm tối đa 10 Recording
  const recordings = await searchRecordingCandidates(
    title,
    artist,
    10
  )

  console.log(
    'Recording candidates:',
    recordings.length
  )

  // 2. Sắp xếp theo điểm MusicBrainz
  // Chỉ lấy tối đa 5 kết quả tốt nhất
  const topRecordings = recordings
    .sort((a, b) => b.score - a.score)
    .slice(0, 5)

  const candidates: ArtworkCandidate[] = []

  // 3. Lấy thông tin từng Recording
  for (const recording of topRecordings) {

    try {

      const details = await getRecordingDetails(
        recording.id
      )

      // Lấy bản phát hành đầu tiên
      const release = details.releases?.[0]

      // Ghép tên nghệ sĩ
      const recordingArtist =
        recording['artist-credit']
          ?.map((credit) =>
            credit.name ?? credit.artist?.name ?? ''
          )
          .filter(Boolean)
          .join(', ') ?? 'Unknown'

      // 4. Tạo ứng viên Artwork
      candidates.push({

        id: recording.id,

        title: recording.title,

        artist: recordingArtist,

        album: release?.title ?? 'Unknown',

        // MusicBrainz dùng milliseconds
        // Chuyển sang seconds
        duration: recording.length
          ? recording.length / 1000
          : null,

        releaseId: release?.id ?? null,

        // Sẽ lấy Artwork ở bước tiếp theo
        artworkUrl: null
      })

    } catch (error) {

      console.error(
        `Cannot load recording ${recording.id}:`,
        error
      )
    }
  }

  console.log(
    'Final artwork candidates:',
    candidates.length
  )

  console.log('========================================')

  return candidates
}
