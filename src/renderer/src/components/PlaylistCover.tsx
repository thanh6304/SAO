import type { LibraryItem } from '../types'
import { PlaylistIcon } from './icons'

// ========================================
// PLAYLIST COVER
// ≥ 4 ảnh bìa khác nhau → ghép lưới 2×2; ít hơn → ảnh đầu tiên; không có → icon
// ========================================

interface PlaylistCoverProps {
  songs: LibraryItem[]
  size: number
  icon?: React.ReactNode
  className?: string
}

function PlaylistCover({ songs, size, icon, className = '' }: PlaylistCoverProps): React.JSX.Element {
  const artworks = [...new Set(songs.map((song) => song.artworkDataUrl).filter((src): src is string => !!src))]

  return (
    <span className={`playlist-cover ${className}`} style={{ width: size, height: size }} aria-hidden="true">
      {artworks.length >= 4 ? (
        <span className="playlist-cover__grid">
          {artworks.slice(0, 4).map((src) => <img key={src.slice(-32)} src={src} alt="" />)}
        </span>
      ) : artworks.length > 0 ? (
        <img src={artworks[0]} alt="" />
      ) : (
        icon ?? <PlaylistIcon size={Math.round(size * 0.4)} />
      )}
    </span>
  )
}

export default PlaylistCover
