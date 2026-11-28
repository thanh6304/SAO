import { memo } from 'react'

import type { LibraryItem } from '../types'
import { formatDuration } from '../utils/format'
import { displayArtist } from '../utils/library'
import ArtworkThumb from './ArtworkThumb'
import { HeartFilledIcon, HeartIcon, MoreIcon, PlayIcon, WarningIcon } from './icons'

// ========================================
// SONG ROW
// memo: khi đổi bài, chỉ dòng cũ và dòng mới re-render
// ========================================

// Kéo thả để sắp xếp (playlist). Object phải ỔN ĐỊNH (useMemo) để memo có tác dụng.
export interface ReorderHandlers {
  start: (index: number) => void
  over: (index: number) => void
  drop: (index: number) => void
  end: () => void
  isActive: () => boolean

  // Bàn phím: Alt + ↑ / ↓
  moveBy: (index: number, delta: -1 | 1) => void
}

interface SongRowProps {
  song: LibraryItem
  index: number

  // Số hiển thị ở cột đầu: số thứ tự trong danh sách, hoặc số track trong album
  number: string

  // Cột thứ hai (album, số lần nghe...). null = ẩn cột.
  secondaryText: string | null

  isCurrent: boolean
  isPlaying: boolean
  isLiked: boolean

  reorder?: ReorderHandlers
  dragState?: 'dragging' | 'target' | null

  onToggle: (song: LibraryItem) => void
  onToggleLike: (song: LibraryItem) => void
  onOpenMenu: (song: LibraryItem, x: number, y: number) => void
  onChooseArtwork: (song: LibraryItem) => void
  onRetryArtwork: (song: LibraryItem) => void
}

// Ngăn click / phím trên nút con kích hoạt cả dòng
function stop(event: React.SyntheticEvent): void {
  event.stopPropagation()
}

function SongRow({
  song,
  index,
  number,
  secondaryText,
  isCurrent,
  isPlaying,
  isLiked,
  reorder,
  dragState = null,
  onToggle,
  onToggleLike,
  onOpenMenu,
  onChooseArtwork,
  onRetryArtwork
}: SongRowProps): React.JSX.Element {

  const className = [
    'song-row',
    isCurrent && 'is-current',
    isCurrent && isPlaying && 'is-playing',
    !song.available && 'is-missing',
    isLiked && 'is-liked',
    dragState === 'dragging' && 'is-dragging',
    dragState === 'target' && 'is-drop-target'
  ].filter(Boolean).join(' ')

  const label = !song.available
    ? `${song.title} — file missing`
    : isCurrent && isPlaying
      ? `Pause ${song.title}`
      : `Play ${song.title}`

  return (
    <li
      className={className}
      role="button"
      tabIndex={0}
      aria-label={label}
      aria-disabled={!song.available}
      draggable={reorder !== undefined}
      onDragStart={reorder && ((event) => {
        event.dataTransfer.effectAllowed = 'move'
        reorder.start(index)
      })}
      onDragOver={reorder && ((event) => {
        if (!reorder.isActive()) return

        event.preventDefault()
        reorder.over(index)
      })}
      onDrop={reorder && ((event) => {
        event.preventDefault()
        reorder.drop(index)
      })}
      onDragEnd={reorder?.end}
      onClick={() => onToggle(song)}
      onContextMenu={(event) => {
        event.preventDefault()

        // Phím Menu / Shift+F10 không có toạ độ chuột → mở ngay dưới dòng
        if (event.clientX === 0 && event.clientY === 0) {
          const rect = event.currentTarget.getBoundingClientRect()
          onOpenMenu(song, rect.left + 48, rect.bottom)
        } else {
          onOpenMenu(song, event.clientX, event.clientY)
        }
      }}
      onKeyDown={(event) => {
        if (reorder && event.altKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
          event.preventDefault()
          reorder.moveBy(index, event.key === 'ArrowUp' ? -1 : 1)
          return
        }

        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          onToggle(song)
        }
      }}
    >
      {/* Số thứ tự / trạng thái phát */}
      <span className="song-row__index">
        {isCurrent && isPlaying ? (
          <span className="playing-bars" aria-hidden="true">
            <span /><span /><span />
          </span>
        ) : (
          <>
            <span className="song-row__number">{number}</span>
            {song.available && <PlayIcon size={16} className="song-row__play" />}
          </>
        )}
      </span>

      <ArtworkThumb
        src={song.artworkDataUrl}
        size={44}
        searching={song.artworkLookup === 'searching'}
      />

      {/* Title + artist + hành động ảnh bìa */}
      <span className="song-row__main">
        <span className="song-row__title">{song.title}</span>

        <span className="song-row__sub">
          {song.available ? (
            displayArtist(song.artist)
          ) : (
            <span className="text-danger">
              <WarningIcon size={13} /> File not found
            </span>
          )}

          {song.artworkLookup === 'needs-choice' && (
            <button
              type="button"
              className="chip chip--warning"
              onClick={(event) => {
                stop(event)
                onChooseArtwork(song)
              }}
              onKeyDown={stop}
            >
              Choose artwork ({song.artworkOptions.length})
            </button>
          )}

          {song.artworkLookup === 'failed' && (
            <button
              type="button"
              className="chip chip--danger"
              onClick={(event) => {
                stop(event)
                onRetryArtwork(song)
              }}
              onKeyDown={stop}
            >
              Retry artwork
            </button>
          )}
        </span>
      </span>

      {secondaryText !== null && <span className="song-row__album">{secondaryText}</span>}

      <button
        type="button"
        className={`icon-button song-row__like${isLiked ? ' is-active' : ''}`}
        aria-label={isLiked ? `Remove ${song.title} from Liked Songs` : `Add ${song.title} to Liked Songs`}
        aria-pressed={isLiked}
        title={isLiked ? 'Remove from Liked Songs' : 'Add to Liked Songs'}
        onClick={(event) => {
          stop(event)
          onToggleLike(song)
        }}
        onKeyDown={stop}
      >
        {isLiked ? <HeartFilledIcon size={16} /> : <HeartIcon size={16} />}
      </button>

      <span className="song-row__duration">{formatDuration(song.duration)}</span>

      <button
        type="button"
        className="icon-button song-row__more"
        aria-label={`More options for ${song.title}`}
        aria-haspopup="menu"
        title="More options"
        onClick={(event) => {
          stop(event)
          const rect = event.currentTarget.getBoundingClientRect()
          onOpenMenu(song, rect.left, rect.bottom + 4)
        }}
        onKeyDown={stop}
      >
        <MoreIcon size={18} />
      </button>
    </li>
  )
}

export default memo(SongRow)
