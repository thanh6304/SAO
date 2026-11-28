import { useCallback, useMemo } from 'react'

import ArtworkThumb from '../components/ArtworkThumb'
import PageHeader from '../components/PageHeader'
import SongList from '../components/SongList'
import type { Player } from '../hooks/usePlayer'
import type { LibraryItem } from '../types'
import type { Album } from '../utils/library'
import { displayAlbum, displayArtist, formatTotalDuration, pluralize } from '../utils/library'
import { PlayButtons, type SongHandlers } from './shared'

// ========================================
// ALBUM VIEW — chi tiết một album, bài theo thứ tự đĩa / track
// ========================================

interface AlbumViewProps {
  album: Album | undefined
  player: Player
  handlers: SongHandlers
  onBack: () => void
  onOpenArtist: (artist: string) => void
}

function AlbumView({ album, player, handlers, onBack, onOpenArtist }: AlbumViewProps): React.JSX.Element {
  // Ngữ cảnh phát = cả album, theo thứ tự track
  const context = useMemo(() => album?.songs.map((song) => song.filePath) ?? null, [album])

  const { toggleSong } = player

  const handleToggle = useCallback(
    (song: LibraryItem): void => void toggleSong(song, context),
    [toggleSong, context]
  )

  // Album không còn (bài cuối vừa bị xoá)
  if (!album) {
    return (
      <>
        <PageHeader title="Album not found" onBack={onBack} />
        <div className="empty-state text-muted">This album is no longer in your library.</div>
      </>
    )
  }

  return (
    <>
      <PageHeader
        eyebrow="Album"
        title={displayAlbum(album.title)}
        onBack={onBack}
        artwork={<ArtworkThumb src={album.artworkDataUrl} size={176} />}
        subtitle={
          <>
            <button type="button" className="link-button link-button--strong" onClick={() => onOpenArtist(album.artist)}>
              {displayArtist(album.artist)}
            </button>
            {album.year !== null && ` · ${album.year}`}
            {` · ${pluralize(album.songs.length, 'song')} · ${formatTotalDuration(album.duration)}`}
          </>
        }
      />

      <div className="view-toolbar">
        <PlayButtons songs={album.songs} onPlayAll={player.playAll} />
      </div>

      <SongList
        songs={album.songs}
        currentFilePath={player.currentSong?.filePath ?? null}
        isPlaying={player.isPlaying}
        secondaryColumn={null}
        numbering="track"
        onToggle={handleToggle}
        {...handlers}
      />
    </>
  )
}

export default AlbumView
