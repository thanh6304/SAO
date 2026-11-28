import { useCallback, useMemo } from 'react'

import AlbumCard from '../components/AlbumCard'
import PageHeader from '../components/PageHeader'
import SongList from '../components/SongList'
import { ArtistIcon } from '../components/icons'
import type { Player } from '../hooks/usePlayer'
import type { LibraryItem } from '../types'
import type { Album, Artist } from '../utils/library'
import { useT } from '../hooks/useT'
import { displayArtist, formatTotalDuration, totalDuration } from '../utils/library'
import { PlayButtons, type SongHandlers } from './shared'

// ========================================
// ARTIST VIEW — album của nghệ sĩ + toàn bộ bài
// ========================================

interface ArtistViewProps {
  artist: Artist | undefined
  player: Player
  handlers: SongHandlers
  onBack: () => void
  onOpenAlbum: (album: Album) => void
}

function ArtistView({ artist, player, handlers, onBack, onOpenAlbum }: ArtistViewProps): React.JSX.Element {
  const t = useT()

  // Ngữ cảnh phát = mọi bài của nghệ sĩ (theo album, rồi track)
  const context = useMemo(() => artist?.songs.map((song) => song.filePath) ?? null, [artist])

  const { toggleSong, playAll } = player

  const handleToggle = useCallback(
    (song: LibraryItem): void => void toggleSong(song, context),
    [toggleSong, context]
  )

  const playAlbum = useCallback((album: Album) => playAll(album.songs), [playAll])

  if (!artist) {
    return (
      <>
        <PageHeader title={t.artists.notFound} onBack={onBack} />
        <div className="empty-state text-muted">{t.artists.notFoundHint}</div>
      </>
    )
  }

  return (
    <>
      <PageHeader
        eyebrow={t.artists.eyebrow}
        title={displayArtist(artist.name)}
        onBack={onBack}
        artwork={
          <span className="artist-hero-art">
            {artist.artworkUrl ? <img src={artist.artworkUrl} alt="" /> : <ArtistIcon size={72} />}
          </span>
        }
        subtitle={`${t.count.albums(artist.albums.length)} · ${t.count.songs(artist.songs.length)} · ${formatTotalDuration(totalDuration(artist.songs))}`}
      />

      <div className="view-toolbar">
        <PlayButtons songs={artist.songs} onPlayAll={player.playAll} />
      </div>

      <h2 className="section-title">{t.artists.albumsSection}</h2>

      <div className="card-grid card-grid--compact">
        {artist.albums.map((album) => (
          <AlbumCard key={album.key} album={album} showArtist={false} onOpen={onOpenAlbum} onPlay={playAlbum} />
        ))}
      </div>

      <h2 className="section-title">{t.artists.songsSection}</h2>

      <SongList
        songs={artist.songs}
        currentFilePath={player.currentSong?.filePath ?? null}
        isPlaying={player.isPlaying}
        onToggle={handleToggle}
        {...handlers}
      />
    </>
  )
}

export default ArtistView
