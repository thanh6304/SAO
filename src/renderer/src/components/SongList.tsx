import type { LibraryItem } from '../types'
import SongRow from './SongRow'

// ========================================
// SONG LIST
// ========================================

interface SongListProps {
  songs: LibraryItem[]
  currentFilePath: string | null
  isPlaying: boolean

  // Ẩn cột Album (vd. khi đang xem một album)
  showAlbum?: boolean

  // Cột đầu: số thứ tự trong danh sách hoặc số track
  numbering?: 'index' | 'track'

  onToggle: (song: LibraryItem) => void
  onOpenMenu: (song: LibraryItem, x: number, y: number) => void
  onChooseArtwork: (song: LibraryItem) => void
  onRetryArtwork: (song: LibraryItem) => void
}

function SongList({
  songs,
  currentFilePath,
  isPlaying,
  showAlbum = true,
  numbering = 'index',
  onToggle,
  onOpenMenu,
  onChooseArtwork,
  onRetryArtwork
}: SongListProps): React.JSX.Element {
  // Album nhiều đĩa: đánh số "đĩa-track" (1-1, 1-3, 2-1), nếu không "1, 3, 1" rất khó hiểu
  const multiDisc = numbering === 'track' && songs.some((song) => (song.discNumber ?? 1) > 1)

  const numberOf = (song: LibraryItem, index: number): string => {
    if (numbering === 'index') return String(index + 1)

    const track = song.trackNumber ?? '–'

    return multiDisc ? `${song.discNumber ?? 1}-${track}` : String(track)
  }

  return (
    <section className={`song-list${showAlbum ? '' : ' song-list--no-album'}`} aria-label="Songs">
      <div className="song-list__header" aria-hidden="true">
        <span className="song-row__index">#</span>
        <span />
        <span>Title</span>
        {showAlbum && <span>Album</span>}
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
              number={numberOf(song, index)}
              showAlbum={showAlbum}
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
