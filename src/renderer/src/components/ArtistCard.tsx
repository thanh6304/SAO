import type { Artist } from '../utils/library'
import { useT } from '../hooks/useT'
import { displayArtist } from '../utils/library'
import { ArtistIcon } from './icons'

// ========================================
// ARTIST CARD — ảnh tròn (lấy ảnh bìa một album của nghệ sĩ)
// ========================================

interface ArtistCardProps {
  artist: Artist
  onOpen: (artist: Artist) => void
}

function ArtistCard({ artist, onOpen }: ArtistCardProps): React.JSX.Element {
  const t = useT()

  return (
    <button
      type="button"
      className="artist-card"
      onClick={() => onOpen(artist)}
      aria-label={t.artists.open(displayArtist(artist.name))}
    >
      <span className="artist-card__art">
        {artist.artworkUrl ? (
          <img src={artist.artworkUrl} alt="" />
        ) : (
          <ArtistIcon size={56} />
        )}
      </span>

      <span className="artist-card__name">{displayArtist(artist.name)}</span>

      <span className="artist-card__meta">
        {t.count.albums(artist.albums.length)} · {t.count.songs(artist.songs.length)}
      </span>
    </button>
  )
}

export default ArtistCard
