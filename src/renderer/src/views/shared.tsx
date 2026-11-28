import { PlayIcon, ShuffleIcon } from '../components/icons'
import { useT } from '../hooks/useT'
import type { Selection } from '../services/selection'
import type { LibraryItem } from '../types'

// ========================================
// SHARED VIEW PIECES
// ========================================

// Thao tác trên dòng bài — App cung cấp, các view chuyển xuống SongList
export interface SongHandlers {
  liked: Set<string>
  selection: Selection
  onSelectionChange: (selection: Selection, list: readonly string[]) => void
  onToggleLike: (song: LibraryItem) => void
  onOpenMenu: (song: LibraryItem, x: number, y: number) => void
  onChooseArtwork: (song: LibraryItem) => void
  onRetryArtwork: (song: LibraryItem) => void
}

interface PlayButtonsProps {
  songs: LibraryItem[]
  onPlayAll: (songs: LibraryItem[], shuffle?: boolean) => void
}

// Nút "Play" + "Shuffle" của album / nghệ sĩ / danh sách
export function PlayButtons({ songs, onPlayAll }: PlayButtonsProps): React.JSX.Element {
  const t = useT()
  const disabled = !songs.some((song) => song.available)

  return (
    <div className="play-buttons">
      <button type="button" className="button button--primary" onClick={() => onPlayAll(songs)} disabled={disabled}>
        <PlayIcon size={18} />
        {t.common.play}
      </button>

      <button type="button" className="button" onClick={() => onPlayAll(songs, true)} disabled={disabled}>
        <ShuffleIcon size={18} />
        {t.common.shuffle}
      </button>
    </div>
  )
}
