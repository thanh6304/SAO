import type { LibraryItem } from '../types'
import { t } from '../services/i18n'
import { isYouTubeSong } from '../../../shared/youtube'

// ========================================
// LIBRARY HELPERS
// Hàm thuần: tìm kiếm, sắp xếp, gom nhóm album / nghệ sĩ.
// ========================================

// Giá trị metadataService dùng khi file không có tag
const UNKNOWN = 'Unknown'

export function isUnknown(value: string | null | undefined): boolean {
  return !value || value === UNKNOWN
}

export function displayArtist(value: string | null | undefined): string {
  return isUnknown(value) ? t().common.unknownArtist : value!
}

export function displayAlbum(value: string | null | undefined): string {
  return isUnknown(value) ? t().common.unknownAlbum : value!
}

// Nghệ sĩ "chính" để gom nhóm: ưu tiên album artist
// ("A feat. B" trong một album của A vẫn thuộc về A)
export function primaryArtist(song: LibraryItem): string {
  return song.albumArtist ?? song.artist
}

// ========================================
// 1. SEARCH
// ========================================

// Chuẩn hoá để tìm kiếm: chữ thường, bỏ dấu (gõ "son tung" ra "Sơn Tùng")
export function normalizeForSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim()
}

// Chuỗi tìm kiếm đã chuẩn hoá của từng bài, tính MỘT lần.
// Khoá là object bài hát: bài bị sửa → object mới → tự tính lại; bài bị xoá → tự giải phóng.
// (Đã đo: không cache thì mỗi phím gõ phải bỏ dấu lại toàn bộ 5.000 bài.)
const searchTextCache = new WeakMap<LibraryItem, string>()

function searchTextOf(song: LibraryItem): string {
  let text = searchTextCache.get(song)

  if (text === undefined) {
    text = normalizeForSearch(
      [song.title, song.artist, song.album, song.albumArtist ?? '', song.genre ?? '', song.fileName].join(' ')
    )
    searchTextCache.set(song, text)
  }

  return text
}

// Mọi từ trong câu tìm kiếm đều phải xuất hiện (ở bất kỳ trường nào)
export function createSongMatcher(query: string): (song: LibraryItem) => boolean {
  const words = normalizeForSearch(query).split(/\s+/).filter(Boolean)

  if (words.length === 0) return () => true

  return (song) => {
    const haystack = searchTextOf(song)

    return words.every((word) => haystack.includes(word))
  }
}

export function matchesText(query: string, ...values: Array<string | null>): boolean {
  const words = normalizeForSearch(query).split(/\s+/).filter(Boolean)
  const haystack = normalizeForSearch(values.filter(Boolean).join(' '))

  return words.every((word) => haystack.includes(word))
}

// Loại bài, để lọc trong màn hình Bài hát
export type SongKind = 'audio' | 'video' | 'youtube'

export const SONG_KINDS: readonly SongKind[] = ['audio', 'video', 'youtube']

export function songKind(song: LibraryItem): SongKind {
  if (isYouTubeSong(song.filePath)) return 'youtube'

  return song.hasVideo ? 'video' : 'audio'
}

// ========================================
// 2. SORT
// ========================================

export type SortKey = 'added' | 'title' | 'artist' | 'album' | 'year' | 'duration'
export type SortDirection = 'asc' | 'desc'

// Nhãn hiển thị: t().sort[key]
export const SORT_KEYS: readonly SortKey[] = ['added', 'title', 'artist', 'album', 'year', 'duration']

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' })

// So sánh chuỗi; "Unknown" luôn xếp cuối dù sắp tăng hay giảm.
// `sign` chỉ áp vào phần so sánh tên — KHÔNG nhân kết quả với sign bên ngoài,
// nếu không "Unknown" sẽ nhảy lên đầu khi sắp giảm dần.
function compareText(a: string, b: string, sign = 1): number {
  const unknownA = isUnknown(a)
  const unknownB = isUnknown(b)

  if (unknownA !== unknownB) return unknownA ? 1 : -1

  return sign * collator.compare(a, b)
}

// Thứ tự trong album: đĩa → số track → tên bài
export function compareTrackOrder(a: LibraryItem, b: LibraryItem): number {
  return (
    (a.discNumber ?? 1) - (b.discNumber ?? 1) ||
    (a.trackNumber ?? Number.MAX_SAFE_INTEGER) - (b.trackNumber ?? Number.MAX_SAFE_INTEGER) ||
    collator.compare(a.title, b.title)
  )
}

// Sắp xếp bài. Khi bằng nhau, giữ thứ tự hợp lý (album → track) để kết quả ổn định.
export function sortSongs(songs: LibraryItem[], key: SortKey, direction: SortDirection): LibraryItem[] {
  // 'added' theo thứ tự thư viện (đã là thứ tự thêm vào)
  if (key === 'added') {
    return direction === 'asc' ? songs : [...songs].reverse()
  }

  const sign = direction === 'asc' ? 1 : -1

  const primary = (a: LibraryItem, b: LibraryItem): number => {
    switch (key) {
      case 'title':
        return compareText(a.title, b.title, sign)

      case 'artist':
        return compareText(primaryArtist(a), primaryArtist(b), sign) ||
          compareText(a.album, b.album) ||
          compareTrackOrder(a, b)

      case 'album':
        return compareText(a.album, b.album, sign) || compareTrackOrder(a, b)

      case 'year':
        // Không có năm → xếp cuối
        if ((a.year === null) !== (b.year === null)) return a.year === null ? 1 : -1

        return sign * ((a.year ?? 0) - (b.year ?? 0)) || compareText(a.album, b.album) || compareTrackOrder(a, b)

      case 'duration':
        return sign * ((a.duration ?? 0) - (b.duration ?? 0))
    }
  }

  return [...songs].sort(primary)
}

// ========================================
// 3. ALBUMS
// ========================================

export interface Album {
  key: string
  title: string
  artist: string
  year: number | null
  artworkUrl: string | null
  songs: LibraryItem[]
  duration: number
}

export function albumKey(song: LibraryItem): string {
  return `${primaryArtist(song).toLowerCase()}\u0000${song.album.toLowerCase()}`
}

// Gom bài thành album (album + album artist). Bài trong album theo thứ tự track.
export function groupAlbums(songs: LibraryItem[]): Album[] {
  const albums = new Map<string, Album>()

  for (const song of songs) {
    const key = albumKey(song)
    let album = albums.get(key)

    if (!album) {
      album = {
        key,
        title: song.album,
        artist: primaryArtist(song),
        year: null,
        artworkUrl: null,
        songs: [],
        duration: 0
      }
      albums.set(key, album)
    }

    album.songs.push(song)
    album.duration += song.duration ?? 0
    album.artworkUrl ??= song.artworkUrl

    if (song.year !== null && (album.year === null || song.year < album.year)) {
      album.year = song.year
    }
  }

  return [...albums.values()]
    .map((album) => ({ ...album, songs: [...album.songs].sort(compareTrackOrder) }))
    .sort((a, b) => compareText(a.title, b.title) || compareText(a.artist, b.artist))
}

// ========================================
// 4. ARTISTS
// ========================================

export interface Artist {
  name: string
  songs: LibraryItem[]
  albums: Album[]
  artworkUrl: string | null
}

export function groupArtists(songs: LibraryItem[]): Artist[] {
  const byArtist = new Map<string, LibraryItem[]>()

  for (const song of songs) {
    const name = primaryArtist(song)
    const key = name.toLowerCase()

    byArtist.set(key, [...(byArtist.get(key) ?? []), song])
  }

  return [...byArtist.values()]
    .map((artistSongs) => {
      // Album mới nhất trước; trong cùng năm theo tên
      const albums = groupAlbums(artistSongs).sort(
        (a, b) => (b.year ?? 0) - (a.year ?? 0) || compareText(a.title, b.title)
      )

      return {
        name: primaryArtist(artistSongs[0]),
        albums,
        songs: albums.flatMap((album) => album.songs),
        artworkUrl: albums.find((album) => album.artworkUrl)?.artworkUrl ?? null
      }
    })
    .sort((a, b) => compareText(a.name, b.name))
}

export function totalDuration(songs: LibraryItem[]): number {
  return songs.reduce((total, song) => total + (song.duration ?? 0), 0)
}

// "2 hr 15 min" / "42 min"
export function formatTotalDuration(seconds: number): string {
  const totalMinutes = Math.round(seconds / 60)
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60

  return t().count.totalDuration(hours, minutes)
}
