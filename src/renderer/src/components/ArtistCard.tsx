import type { Artist } from '../utils/library'
import { displayArtist, pluralize } from '../utils/library'
import { ArtistIcon } from './icons'

// ========================================
// ARTIST CARD — ảnh tròn (lấy ảnh bìa một album của nghệ sĩ)
// ========================================

interface ArtistCardProps {
  artist: Artist
  onOpen: (artist: Artist) => void
}

function ArtistCard({ artist, onOpen }: ArtistCardProps): React.JSX.Element {
  return (
    <button
      type="button"
      className="artist-card"
      onClick={() => onOpen(artist)}
      aria-label={`Open artist ${displayArtist(artist.name)}`}
    >
      <span className="artist-card__art">
        {artist.artworkDataUrl ? (
          <img src={artist.artworkDataUrl} alt="" />
        ) : (
          <ArtistIcon size={56} />
        )}
      </span>

      <span className="artist-card__name">{displayArtist(artist.name)}</span>

      <span className="artist-card__meta">
        {pluralize(artist.albums.length, 'album')} · {pluralize(artist.songs.length, 'song')}
      </span>
    </button>
  )
}

export default ArtistCard
