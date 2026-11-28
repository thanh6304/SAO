import { useT } from '../hooks/useT'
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
  const t = useT()

  return (
    <div className="album-card">
      <button
        type="button"
        className="album-card__open"
        onClick={() => onOpen(album)}
        aria-label={t.albums.open(displayAlbum(album.title))}
      >
        <span className="album-card__art">
          <ArtworkThumb src={album.artworkUrl} fluid />
        </span>

        <span className="album-card__title">{displayAlbum(album.title)}</span>

        <span className="album-card__meta">
          {showArtist ? displayArtist(album.artist) : t.count.songs(album.songs.length)}
          {album.year !== null && ` · ${album.year}`}
        </span>
      </button>

      <button
        type="button"
        className="album-card__play"
        onClick={() => onPlay(album)}
        aria-label={t.albums.play(displayAlbum(album.title))}
        title={t.common.play}
      >
        <PlayIcon size={20} />
      </button>
    </div>
  )
}

export default AlbumCard
