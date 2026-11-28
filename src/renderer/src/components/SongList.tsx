import { useEffect, useMemo, useRef, useState } from 'react'

import type { LibraryItem } from '../types'
import { displayAlbum } from '../utils/library'
import SongRow, { type ReorderHandlers } from './SongRow'

// ========================================
// SONG LIST
// ========================================

// Cột thứ hai: mặc định Album; trang khác có thể thay (vd. số lần nghe)
export interface SecondaryColumn {
  label: string
  value: (song: LibraryItem) => string
}

const ALBUM_COLUMN: SecondaryColumn = { label: 'Album', value: (song) => displayAlbum(song.album) }

interface SongListProps {
  songs: LibraryItem[]
  currentFilePath: string | null
  isPlaying: boolean
  liked: Set<string>

  // null = ẩn cột thứ hai (vd. đang xem một album thì không cần cột Album)
  secondaryColumn?: SecondaryColumn | null

  // Cột đầu: số thứ tự trong danh sách hoặc số track
  numbering?: 'index' | 'track'

  // Có → cho kéo thả / Alt+↑↓ để sắp xếp (playlist)
  onMove?: (from: number, to: number) => void

  onToggle: (song: LibraryItem) => void
  onToggleLike: (song: LibraryItem) => void
  onOpenMenu: (song: LibraryItem, x: number, y: number) => void
  onChooseArtwork: (song: LibraryItem) => void
  onRetryArtwork: (song: LibraryItem) => void
}

function SongList({
  songs,
  currentFilePath,
  isPlaying,
  liked,
  secondaryColumn = ALBUM_COLUMN,
  numbering = 'index',
  onMove,
  onToggle,
  onToggleLike,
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

  // ----------------------------------------
  // Kéo thả sắp xếp
  // ----------------------------------------

  const [drag, setDrag] = useState<{ from: number; over: number } | null>(null)
  const dragRef = useRef(drag)
  const onMoveRef = useRef(onMove)
  const lengthRef = useRef(songs.length)

  useEffect(() => {
    dragRef.current = drag
    onMoveRef.current = onMove
    lengthRef.current = songs.length
  })

  const canReorder = onMove !== undefined

  // Ổn định qua các lần render → SongRow (memo) không re-render vì handlers đổi
  const reorder = useMemo<ReorderHandlers | undefined>(
    () =>
      canReorder
        ? {
          start: (index) => setDrag({ from: index, over: index }),
          over: (index) => setDrag((current) =>
            current && current.over !== index ? { ...current, over: index } : current
          ),
          drop: (index) => {
            const current = dragRef.current

            if (current && current.from !== index) onMoveRef.current?.(current.from, index)
            setDrag(null)
          },
          end: () => setDrag(null),
          isActive: () => dragRef.current !== null,
          moveBy: (index, delta) => {
            const target = index + delta

            if (target >= 0 && target < lengthRef.current) onMoveRef.current?.(index, target)
          }
        }
        : undefined,
    [canReorder]
  )

  const showSecondary = secondaryColumn !== null

  return (
    <section className={`song-list${showSecondary ? '' : ' song-list--no-album'}`} aria-label="Songs">
      <div className="song-list__header" aria-hidden="true">
        <span className="song-row__index">#</span>
        <span />
        <span>Title</span>
        {showSecondary && <span>{secondaryColumn.label}</span>}
        <span />
        <span className="song-row__duration">Time</span>
        <span />
      </div>

      <ul className="song-list__rows">
        {songs.map((song, index) => {
          const isCurrent = song.filePath === currentFilePath

          const dragState = !drag
            ? null
            : drag.from === index
              ? 'dragging'
              : drag.over === index
                ? 'target'
                : null

          return (
            <SongRow
              // Playlist không có bài trùng → đường dẫn đủ làm key
              key={song.filePath}
              song={song}
              index={index}
              number={numberOf(song, index)}
              secondaryText={showSecondary ? secondaryColumn.value(song) : null}
              isCurrent={isCurrent}
              isPlaying={isCurrent && isPlaying}
              isLiked={liked.has(song.filePath)}
              reorder={reorder}
              dragState={dragState}
              onToggle={onToggle}
              onToggleLike={onToggleLike}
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
