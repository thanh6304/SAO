import type { Album } from '../utils/library'
import { displayAlbum, displayArtist } from '../utils/library'
import ArtworkThumb from './ArtworkThumb'
import { PlayIcon } from './icons'

// ========================================
// ALBUM CARD
// Bấm card → mở album. Nút play nổi lên khi hover → phát cả album.
// ========================================

interface AlbumCardProps {
  album: Album
  showArtist?: boolean
  onOpen: (album: Album) => void
  onPlay: (album: Album) => void
}

function AlbumCard({ album, showArtist = true, onOpen, onPlay }: AlbumCardProps): React.JSX.Element {
  return (
    <div className="album-card">
      <button
        type="button"
        className="album-card__open"
        onClick={() => onOpen(album)}
        aria-label={`Open album ${displayAlbum(album.title)}`}
      >
        <span className="album-card__art">
          <ArtworkThumb src={album.artworkDataUrl} fluid />
        </span>

        <span className="album-card__title">{displayAlbum(album.title)}</span>

        <span className="album-card__meta">
          {showArtist ? displayArtist(album.artist) : `${album.songs.length} songs`}
          {album.year !== null && ` · ${album.year}`}
        </span>
      </button>

      <button
        type="button"
        className="album-card__play"
        onClick={() => onPlay(album)}
        aria-label={`Play album ${displayAlbum(album.title)}`}
        title="Play"
      >
        <PlayIcon size={20} />
      </button>
    </div>
  )
}

export default AlbumCard
