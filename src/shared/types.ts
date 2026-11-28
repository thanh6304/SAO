
// ========================================
// SHARED TYPES
// Dùng chung cho main, preload và renderer.
// Chỉ chứa type — không import runtime code vào đây.
// ========================================

import type { Language, LanguageSetting } from './i18n'

// ========================================
// 1. SONG METADATA
// ========================================

// Nguồn gốc của ảnh bìa đang hiển thị
// custom = người dùng tự chọn file ảnh trên máy (không bị quét lại / tìm online ghi đè)
export type ArtworkSource = 'embedded' | 'online' | 'custom' | 'none'

// Thông tin bài hát đọc từ file nhạc
export interface SongMetadata {
  filePath: string
  fileName: string
  title: string
  artist: string
  album: string
  duration: number | null
  format: string

  // Tag bổ sung (Phase 5). null = file không có tag này.
  albumArtist: string | null
  trackNumber: number | null
  discNumber: number | null
  year: number | null
  genre: string | null

  // File có hình (MV) → hiện video ở màn hình đang phát
  hasVideo: boolean

  // ReplayGain (dB), null = file không có tag
  trackGain: number | null
  albumGain: number | null

  artworkDataUrl: string | null
  artworkSource: ArtworkSource
}

// ========================================
// 2. ARTWORK LOOKUP
// ========================================

// Mức độ tin cậy khi so khớp bài hát với MusicBrainz
export type ArtworkConfidence = 'high' | 'medium' | 'low'

// Một lựa chọn ảnh bìa đã tải sẵn ảnh, sẵn sàng hiển thị
export interface ArtworkOption {
  id: string
  title: string
  artist: string
  album: string
  duration: number | null

  score: number
  confidence: ArtworkConfidence

  artworkDataUrl: string
}

// Kết quả tìm ảnh bìa trả về cho renderer
// - matched:   chắc chắn, dùng luôn
// - multiple:  nhiều khả năng, người dùng tự chọn
// - not-found: không có kết quả đủ tin cậy
export type ArtworkLookupResult =
  | { status: 'matched'; option: ArtworkOption }
  | { status: 'multiple'; options: ArtworkOption[] }
  | { status: 'not-found' }

// ========================================
// 3. LIBRARY
// ========================================

// Trạng thái ảnh bìa được LƯU LẠI giữa các lần mở app
// - done:      đã có ảnh (nhúng hoặc online)
// - pending:   chưa có ảnh, nên tìm online
// - not-found: đã tìm / người dùng từ chối — không tự tìm lại
export type ArtworkStatus = 'done' | 'pending' | 'not-found'

// Một bài trong thư viện, do main process quản lý.
// Ảnh bìa là URL (sao-artwork://… trỏ vào cache trên đĩa), KHÔNG phải base64 — với vài nghìn bài,
// base64 làm dữ liệu gửi sang giao diện lên tới hàng trăm MB (đã đo: 193 MB / 5.000 bài).
export interface LibrarySong extends Omit<SongMetadata, 'artworkDataUrl'> {
  // sao-artwork://art/<sha1>.<ext>, hoặc data: ngay sau khi người dùng vừa chọn ảnh online
  artworkUrl: string | null

  artworkStatus: ArtworkStatus

  // File còn tồn tại trên ổ đĩa hay không (ổ ngoài bị rút, file bị xoá...)
  available: boolean

  // Thời điểm thêm vào thư viện (epoch ms)
  addedAt: number
}

// Kết quả một lượt import
export interface ImportResult {
  // Bài mới được thêm
  added: LibrarySong[]

  // Bài đã có sẵn trong thư viện, bị bỏ qua
  skipped: number

  // Tên file không đọc được (hỏng, sai định dạng, không còn tồn tại)
  failed: string[]

  // Dừng sớm vì quá nhiều file (giới hạn trong scanService)
  truncated: boolean

  // Đọc được nhưng không phát được, vd. "song.m4a (Apple Lossless (ALAC))"
  unsupported: string[]
}

// ========================================
// 4. PLAYBACK
// ========================================

export type RepeatMode = 'off' | 'all' | 'one'

// Trạng thái phát được lưu để mở lại app vẫn tiếp tục đúng chỗ.
// CHỨA ĐƯỜNG DẪN DO RENDERER GỬI LÊN → main KHÔNG BAO GIỜ dùng nó để cấp quyền phát.
export interface PlaybackSnapshot {
  current: string | null
  position: number

  volume: number
  muted: boolean

  shuffle: boolean
  repeat: RepeatMode

  anchor: string | null
  upNext: string[]
  shuffledOrder: string[] | null

  // Danh sách đang xem lúc bấm phát (album, kết quả tìm kiếm...). null = cả thư viện.
  context: string[] | null
}

// Trạng thái player gửi cho main (nút taskbar, tiêu đề cửa sổ)
export interface PlayerStatus {
  hasSong: boolean
  isPlaying: boolean
  hasPrevious: boolean
  hasNext: boolean
  title: string | null
  artist: string | null

  // Đang phát một link YouTube (trình phát phải được giữ trên màn hình)
  linkPlaying: boolean

  // sao-artwork://... — cho ảnh trên thông báo
  artworkUrl: string | null
}

// Lệnh main gửi cho renderer (bấm nút trên taskbar)
export type PlayerCommand = 'toggle' | 'previous' | 'next'

// Tiến độ import (main → renderer)
export interface ImportProgress {
  // Giai đoạn: quét thư mục tìm file nhạc / đọc metadata
  phase: 'scanning' | 'reading'
  done: number
  total: number
}

// ========================================
// 5. PLAYLISTS & LISTENING STATS
// ========================================

export interface Playlist {
  id: string
  name: string

  // Đường dẫn bài, theo thứ tự trong playlist. Chỉ gồm bài CÓ TRONG THƯ VIỆN (main kiểm tra).
  songs: string[]

  createdAt: number
  updatedAt: number
}

export interface PlaylistsState {
  playlists: Playlist[]

  // Bài yêu thích, theo thứ tự bấm thích (cũ → mới)
  liked: string[]
}

export interface PlayRecord {
  filePath: string
  playedAt: number
}

export interface ListeningStats {
  // Lần nghe gần đây, mới → cũ (giới hạn số lượng)
  recent: PlayRecord[]

  // Số lần nghe mỗi bài
  playCounts: Record<string, number>
}

// Kết quả thêm bài vào playlist
export interface AddToPlaylistResult {
  playlist: Playlist
  added: number

  // Bài đã có sẵn trong playlist, không thêm trùng
  duplicates: number
}

// Kết quả import playlist M3U
export interface M3uImportResult {
  playlist: Playlist | null
  import: ImportResult

  // Dòng trong file .m3u trỏ tới file không tồn tại / không phải nhạc
  missing: number
}

// ========================================
// SETTINGS (Phase 9)
// ========================================

// Cân bằng âm lượng theo tag ReplayGain
export type NormalizationMode = 'off' | 'track' | 'album'

export interface AppSettings {
  // 'auto' = theo ngôn ngữ hệ điều hành
  language: LanguageSetting
  onlineArtwork: boolean
  normalization: NormalizationMode

  // Số giây chồng hai bài khi tự chuyển bài (0 = tắt)
  crossfadeSeconds: number

  // Thông báo Windows khi đổi bài (chỉ khi cửa sổ không được focus)
  notifications: boolean

  // Đóng cửa sổ thì thu xuống khay hệ thống, nhạc chạy tiếp
  closeToTray: boolean

  // Tuỳ chọn (mặc định TẮT): đang phát link YouTube mà chuyển sang app khác → tự thu thành cửa sổ mini
  miniOnBlur: boolean
}

// settings:get — cài đặt + thông tin hệ thống mà trang Cài đặt cần
export interface SettingsInfo {
  settings: AppSettings

  // Ngôn ngữ 'auto' sẽ ra (theo hệ điều hành)
  systemLanguage: Language

  // SAO_DISABLE_ONLINE_ARTWORK=1 → tắt cứng, bật trong Cài đặt cũng không có tác dụng
  onlineArtworkForcedOff: boolean

  dataPath: string

  // Người dùng đã chuyển dữ liệu khỏi vị trí mặc định
  customDataPath: boolean

  // Lần khởi động này không chuyển được dữ liệu (vẫn dùng chỗ cũ)
  dataMoveFailed: boolean
  version: string
}

// library:choose-artwork
export type CustomArtworkResult =
  | { status: 'cancelled' }
  | { status: 'invalid' }
  | { status: 'done'; artworkUrl: string; filePaths: string[] }

// ========================================
// WATCHED FOLDERS / OPENED FILES (Phase 10)
// ========================================

// Thay đổi thư viện do main phát hiện (thư mục theo dõi, tìm lại file)
export interface LibraryChanges {
  added: LibrarySong[]
  updated: LibrarySong[]

  // Bài đổi đường dẫn: `from` → bài với đường dẫn mới
  relocated: Array<{ from: string; song: LibrarySong }>

  // Chỉ những bài VỪA đổi trạng thái
  missing: string[]
  restored: string[]
}

export type LocateResult =
  | { status: 'cancelled' }
  | { status: 'invalid' }
  | { status: 'done'; changes: LibraryChanges }

export interface WatchedFolder {
  path: string
  available: boolean
}

// File được mở bằng app (double-click / "Open with")
export interface OpenedFiles {
  result: ImportResult

  // Đường dẫn trong thư viện của các file được mở, theo đúng thứ tự
  paths: string[]
}

// ========================================
// LYRICS + DATA LOCATION (Phase 12)
// ========================================

export interface LyricsLine {
  // Giây; null = lời không đồng bộ
  time: number | null
  text: string
}

export interface Lyrics {
  source: 'lrc' | 'embedded'
  synced: boolean
  lines: LyricsLine[]
}

export type DataMoveResult =
  | { status: 'cancelled' }
  | { status: 'same' }
  | { status: 'invalid' }
  | { status: 'restarting' }

// ========================================
// YOUTUBE LINKS (Phase 14)
// ========================================

export type AddLinkResult =
  | { status: 'added' | 'exists' | 'restricted'; song: LibrarySong }
  | { status: 'invalid' | 'not-found' | 'offline' }

// Thông tin người dùng tự sửa; field không có = giữ nguyên
export interface SongEdit {
  title?: string
  artist?: string
  album?: string
}

// ========================================
// ONLINE SYNC (Phase 15)
// ========================================

// Cấu hình hiện cho giao diện — KHÔNG BAO GIỜ chứa khoá bí mật
export interface SyncConfigView {
  configured: boolean
  endpoint: string
  bucket: string
  keyId: string
  folder: string
}

export interface SyncProgress {
  phase: 'checking' | 'uploading' | 'downloading'
  done: number
  total: number
  name: string

  // Tiến độ của file đang chuyển
  bytes?: number
  size?: number
}

export interface SyncReport {
  uploaded: number
  downloaded: number
  failed: string[]

  // Tổng trên kho sau khi đồng bộ
  remoteSongs: number
  remoteBytes: number
}

export type SyncConnectResult = 'ok' | 'invalid' | 'denied' | 'no-bucket' | 'offline' | 'error'

export type SyncRunResult =
  | { status: 'done'; report: SyncReport; added: LibrarySong[] }
  | { status: 'cancelled' | 'busy' | 'not-configured' | 'denied' | 'offline' | 'error' }
