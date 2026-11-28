import type { ArtworkOption, LibrarySong } from '../../shared/types'

// ========================================
// RENDERER-ONLY TYPES
// ========================================

// Trạng thái tìm ảnh bìa online của một bài (chỉ tồn tại trong phiên chạy)
export type ArtworkLookupStatus =
  | 'done'          // đã có ảnh (nhúng hoặc online)
  | 'pending'       // chưa có ảnh, chưa tìm
  | 'searching'     // đang tìm
  | 'needs-choice'  // nhiều kết quả, chờ người dùng chọn
  | 'not-found'     // không tìm thấy / người dùng từ chối
  | 'failed'        // lỗi mạng hoặc MusicBrainz, có thể thử lại

// Bài từ thư viện (main) + trạng thái giao diện
export interface LibraryItem extends LibrarySong {
  artworkLookup: ArtworkLookupStatus
  artworkOptions: ArtworkOption[]
}

// Thông báo ngắn hiện ở góc màn hình
export type ToastTone = 'error' | 'info'

export type Notify = (message: string, tone?: ToastTone) => void

// Màn hình đang xem
export type View =
  | { name: 'songs' }
  | { name: 'albums' }
  | { name: 'album'; key: string }
  | { name: 'artists' }
  | { name: 'artist'; artist: string }
  | { name: 'liked' }
  | { name: 'recent' }
  | { name: 'playlist'; id: string }
  | { name: 'settings' }
