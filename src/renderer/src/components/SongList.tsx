import type { LibraryItem } from '../types'
import SongRow from './SongRow'

// ========================================
// SONG LIST
// ========================================

interface SongListProps {
  songs: LibraryItem[]
  currentFilePath: string | null
  isPlaying: boolean

  onToggle: (song: LibraryItem) => void
  onOpenMenu: (song: LibraryItem, x: number, y: number) => void
  onChooseArtwork: (song: LibraryItem) => void
  onRetryArtwork: (song: LibraryItem) => void
}

function SongList({
  songs,
  currentFilePath,
  isPlaying,
  onToggle,
  onOpenMenu,
  onChooseArtwork,
  onRetryArtwork
}: SongListProps): React.JSX.Element {
  return (
    <section className="song-list" aria-label="Songs">
      <div className="song-list__header" aria-hidden="true">
        <span className="song-row__index">#</span>
        <span />
        <span>Title</span>
        <span>Album</span>
        <span className="song-row__duration">Time</span>
        <span />
      </div>

      <ul className="song-list__rows">
        {songs.map((song, index) => {
          const isCurrent = song.filePath === currentFilePath

          return (
            <SongRow
              key={song.filePath}
              song={song}
              index={index}
              isCurrent={isCurrent}
              isPlaying={isCurrent && isPlaying}
              onToggle={onToggle}
              onOpenMenu={onOpenMenu}
              onChooseArtwork={onChooseArtwork}
              onRetryArtwork={onRetryArtwork}
            />
          )
        })}
      </ul>
    </section>
  )
}

export default SongList
