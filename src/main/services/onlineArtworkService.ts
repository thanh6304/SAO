
import {
  isSameText,
  type ArtworkCandidate
} from './artworkMatchingService'

// ========================================
// 1. SHARED CONFIGURATION
// ========================================

// Thông tin nhận diện ứng dụng khi gọi MusicBrainz
const USER_AGENT =
  'SAO-Music-Player/1.0.0 (Desktop Music Player)'

// Khoảng cách tối thiểu giữa hai request MusicBrainz (giới hạn 1 request/giây)
const MUSICBRAINZ_INTERVAL_MS = 1100

// Số lần thử lại khi MusicBrainz trả về 503 (quá tải / vượt rate limit)
const MUSICBRAINZ_MAX_RETRIES = 3

// Timeout cho mỗi request
const REQUEST_TIMEOUT_MS = 10_000
const IMAGE_TIMEOUT_MS = 15_000

// Ảnh bìa lớn hơn mức này sẽ bị bỏ qua
const MAX_IMAGE_BYTES = 5 * 1024 * 1024

// Chỉ chấp nhận định dạng ảnh raster thông dụng
const ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif'
])

// Kích thước ảnh lấy từ Cover Art Archive
const COVER_SIZE = 'front-500'

function delay(ms: number): Promise<void> {
  return new Promise<void>((resolve) =>
    setTimeout(resolve, ms)
  )
}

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
      MUSICBRAINZ_INTERVAL_MS - elapsed
    )

    if (waitTime > 0) {
      await delay(waitTime)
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

// Gửi request MusicBrainz, tự thử lại khi bị 503
// Việc thử lại diễn ra bên trong hàng đợi, nên các request khác cũng phải chờ
async function musicBrainzFetch(
  url: URL
): Promise<Response> {

  return withRateLimit(async () => {

    for (let attempt = 0; ; attempt++) {

      const response = await fetch(url, {
        headers: {
          'User-Agent': USER_AGENT
        },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
      })

      lastRequestTime = Date.now()

      if (
        response.status !== 503 ||
        attempt >= MUSICBRAINZ_MAX_RETRIES
      ) {
        return response
      }

      // MusicBrainz gửi kèm Retry-After (giây)
      const retryAfter = Number(
        response.headers.get('retry-after')
      )

      const waitTime = Number.isFinite(retryAfter) && retryAfter > 0
        ? retryAfter * 1000
        : 2000

      console.warn(
        `MusicBrainz 503, retrying in ${waitTime}ms (attempt ${attempt + 1})`
      )

      await delay(Math.min(waitTime, 10_000))
    }
  })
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

// Escape ký tự đặc biệt bên trong cụm "..." của Lucene query
// Nếu không, tên bài có dấu " sẽ làm hỏng câu truy vấn
function escapePhrase(value: string): string {
  return value.replace(/[\\"]/g, '\\$&')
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

interface MBReleaseGroup {
  id: string
  'primary-type'?: string
  'secondary-types'?: string[]
}

interface MBReleaseItem {
  id: string
  title: string
  status?: string

  'release-group'?: MBReleaseGroup
}

interface MBRecordingItem {
  id: string
  title: string
  score: number
  length?: number

  'artist-credit'?: MBArtistCredit[]

  // Kết quả search đã kèm sẵn danh sách release,
  // nên không cần gọi thêm API lookup cho từng recording
  releases?: MBReleaseItem[]
}

interface MBRecordingSearchResponse {
  recordings?: MBRecordingItem[]
  count?: number
  offset?: number
}

// ========================================
// 5. SEARCH RECORDING CANDIDATES
// ========================================

// Dữ liệu dùng để tìm Recording
interface RecordingSearchInput {
  title: string
  artist: string
  album: string
  duration: number | null
}

// Độ lệch thời lượng (giây) vẫn được cộng điểm khi tìm kiếm
const DURATION_BOOST_WINDOW = 5

// Tạo câu truy vấn Lucene
// - "+field:..."  bắt buộc phải khớp (lọc)
// - "field:..."   không bắt buộc, khớp thì được cộng điểm (boost)
// Bài nổi tiếng có hàng trăm recording cùng điểm 100 (bản live, remaster...),
// boost theo album + thời lượng giúp bản đúng lên đầu thay vì lấy ngẫu nhiên
function buildRecordingQuery(
  input: RecordingSearchInput
): string {

  const clauses = [
    `+recording:"${escapePhrase(normalizeTitle(input.title))}"`
  ]

  // Chỉ lọc theo Artist khi biết nghệ sĩ
  if (hasKnownArtist(input.artist)) {
    clauses.push(`+artist:"${escapePhrase(input.artist.trim())}"`)
  }

  if (hasKnownArtist(input.album)) {
    clauses.push(`release:"${escapePhrase(input.album.trim())}"`)
  }

  if (input.duration !== null && input.duration > 0) {
    const min = Math.max(0, Math.round((input.duration - DURATION_BOOST_WINDOW) * 1000))
    const max = Math.round((input.duration + DURATION_BOOST_WINDOW) * 1000)

    clauses.push(`dur:[${min} TO ${max}]`)
  }

  return clauses.join(' ')
}

// Tìm nhiều Recording trên MusicBrainz
async function searchRecordingCandidates(
  input: RecordingSearchInput,
  limit: number
): Promise<MBRecordingItem[]> {

  const url = new URL(
    'https://musicbrainz.org/ws/2/recording'
  )

  const query = buildRecordingQuery(input)

  url.searchParams.set('query', query)
  url.searchParams.set('fmt', 'json')
  url.searchParams.set('limit', String(limit))

  console.log('MusicBrainz query:', query)

  const response = await musicBrainzFetch(url)

  if (!response.ok) {
    throw new Error(
      `MusicBrainz Recording error: ${response.status}`
    )
  }

  const data =
    await response.json() as MBRecordingSearchResponse

  const recordings = data.recordings ?? []

  console.log(
    'MusicBrainz returned:',
    recordings.length,
    'of',
    data.count ?? recordings.length
  )

  return recordings
}

// ========================================
// 6. PICK BEST RELEASE
// ========================================

// Loại release-group nên ưu tiên lấy ảnh bìa
const PREFERRED_PRIMARY_TYPES = new Set([
  'Album',
  'Single',
  'EP'
])

// Một recording có thể nằm trong nhiều release (album gốc, compilation, live...)
// Ưu tiên: trùng tên album trong tag → Official → Album/Single/EP → không phải compilation/live
function pickRelease(
  releases: MBReleaseItem[],
  preferredAlbum: string
): MBReleaseItem | undefined {

  // File đã có tag album thì lấy đúng release đó
  const sameAlbum = releases.find((release) =>
    isSameText(release.title, preferredAlbum)
  )

  if (sameAlbum) {
    return sameAlbum
  }

  const official = releases.filter(
    (release) => release.status === 'Official'
  )

  const pool = official.length > 0
    ? official
    : releases

  const isOriginalRelease = (release: MBReleaseItem): boolean => {
    const group = release['release-group']

    return (
      PREFERRED_PRIMARY_TYPES.has(group?.['primary-type'] ?? '') &&
      (group?.['secondary-types']?.length ?? 0) === 0
    )
  }

  return pool.find(isOriginalRelease) ?? pool[0]
}

// Ghép tên nghệ sĩ theo đúng cách MusicBrainz hiển thị
// Ví dụ: "A feat. B" — giống cách Picard ghi tag vào file
function formatArtistCredit(
  credits: MBArtistCredit[] | undefined
): string {

  if (!credits || credits.length === 0) {
    return 'Unknown'
  }

  const artist = credits
    .map((credit) =>
      (credit.name ?? credit.artist?.name ?? '') +
      (credit.joinphrase ?? '')
    )
    .join('')
    .trim()

  return artist || 'Unknown'
}

// ========================================
// 7. FIND ARTWORK CANDIDATES
// ========================================

// Hàm chính: Tìm các ứng viên Artwork
// KHÔNG cắt bớt theo điểm MusicBrainz: điểm Lucene hay hoà nhau ở 100,
// và xếp "Yesterday Yesterday" cao hơn "Yesterday". Để artworkMatchingService xếp hạng.
export async function findArtworkCandidates(
  input: RecordingSearchInput
): Promise<ArtworkCandidate[]> {

  if (!input.title.trim()) {
    return []
  }

  // 1. Không biết nghệ sĩ thì kết quả loãng hơn nhiều → lấy rộng hơn
  const limit = hasKnownArtist(input.artist)
    ? 25
    : 50

  const recordings = await searchRecordingCandidates(
    input,
    limit
  )

  // 2. Chuyển thành ứng viên Artwork
  return recordings.map((recording) => {

    const release = pickRelease(
      recording.releases ?? [],
      input.album
    )

    return {
      id: recording.id,

      title: recording.title,

      artist: formatArtistCredit(
        recording['artist-credit']
      ),

      album: release?.title ?? 'Unknown',

      // MusicBrainz dùng milliseconds
      // Chuyển sang seconds
      duration: recording.length
        ? recording.length / 1000
        : null,

      releaseId: release?.id ?? null,

      releaseGroupId: release?.['release-group']?.id ?? null
    }
  })
}

// ========================================
// 8. DOWNLOAD IMAGE
// ========================================

// Tải ảnh ở main process và chuyển thành Data URL
// Renderer bị CSP chặn ảnh https, nên KHÔNG trả URL gốc về renderer
async function fetchImageAsDataUrl(
  url: string
): Promise<string | null> {

  try {

    const response = await fetch(url, {
      headers: {
        'User-Agent': USER_AGENT
      },
      signal: AbortSignal.timeout(IMAGE_TIMEOUT_MS)
    })

    // 404 nghĩa là release không có ảnh — không phải lỗi
    if (!response.ok) {
      return null
    }

    const contentType = (response.headers.get('content-type') ?? '')
      .split(';')[0]
      .trim()
      .toLowerCase()

    if (!ALLOWED_IMAGE_TYPES.has(contentType)) {
      return null
    }

    const declaredSize = Number(
      response.headers.get('content-length')
    )

    if (declaredSize > MAX_IMAGE_BYTES) {
      return null
    }

    const buffer = Buffer.from(
      await response.arrayBuffer()
    )

    if (
      buffer.byteLength === 0 ||
      buffer.byteLength > MAX_IMAGE_BYTES
    ) {
      return null
    }

    return `data:${contentType};base64,${buffer.toString('base64')}`

  } catch (error) {

    console.error(
      'Artwork download failed:',
      url,
      error
    )

    return null
  }
}

// ========================================
// 9. GET COVER ART
// ========================================

// Lấy ảnh bìa từ Cover Art Archive
// Thử ảnh của release trước, không có thì lấy ảnh đại diện của release-group
export async function fetchCoverArt(
  candidate: Pick<ArtworkCandidate, 'releaseId' | 'releaseGroupId'>
): Promise<string | null> {

  if (candidate.releaseId) {

    const releaseArtwork = await fetchImageAsDataUrl(
      `https://coverartarchive.org/release/${candidate.releaseId}/${COVER_SIZE}`
    )

    if (releaseArtwork) {
      return releaseArtwork
    }
  }

  if (candidate.releaseGroupId) {

    return await fetchImageAsDataUrl(
      `https://coverartarchive.org/release-group/${candidate.releaseGroupId}/${COVER_SIZE}`
    )
  }

  return null
}
