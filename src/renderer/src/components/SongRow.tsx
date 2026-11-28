import { memo } from 'react'

import { useT } from '../hooks/useT'
import type { SelectMode } from '../services/selection'
import { isYouTubeSong } from '../../../shared/youtube'
import type { LibraryItem } from '../types'
import { formatDuration } from '../utils/format'
import { displayArtist } from '../utils/library'
import ArtworkThumb from './ArtworkThumb'
import { HeartFilledIcon, HeartIcon, MoreIcon, PlayIcon, WarningIcon } from './icons'

// ========================================
// SONG ROW
// memo: khi đổi bài, chỉ dòng cũ và dòng mới re-render
// ========================================

// Kiểu dữ liệu khi kéo bài (thả vào playlist ở thanh bên trái): JSON mảng đường dẫn
export const SONGS_DRAG_TYPE = 'application/x-sao-songs'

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
  isSelected: boolean

  reorder?: ReorderHandlers
  dragState?: 'dragging' | 'target' | null

  onToggle: (song: LibraryItem) => void

  // Ctrl / Shift + click → chọn (không phát)
  onSelect: (song: LibraryItem, mode: SelectMode) => void

  // Các bài sẽ được kéo đi khi kéo dòng này (cả nhóm đang chọn, hoặc riêng bài này)
  getDragPaths: (song: LibraryItem) => string[]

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
  isSelected,
  reorder,
  dragState = null,
  onToggle,
  onSelect,
  getDragPaths,
  onToggleLike,
  onOpenMenu,
  onChooseArtwork,
  onRetryArtwork
}: SongRowProps): React.JSX.Element {
  const t = useT()

  const className = [
    'song-row',
    isCurrent && 'is-current',
    isCurrent && isPlaying && 'is-playing',
    !song.available && 'is-missing',
    isLiked && 'is-liked',
    isSelected && 'is-selected',
    dragState === 'dragging' && 'is-dragging',
    dragState === 'target' && 'is-drop-target'
  ].filter(Boolean).join(' ')

  const label = !song.available
    ? t.songList.missingSong(song.title)
    : isCurrent && isPlaying
      ? t.songList.pauseSong(song.title)
      : t.songList.playSong(song.title)

  return (
    <li
      className={className}
      role="button"
      tabIndex={0}
      aria-label={label}
      aria-disabled={!song.available}
      aria-selected={isSelected}
      // Luôn kéo được: thả vào playlist ở thanh bên trái. Trong trang playlist còn để sắp xếp.
      draggable
      onDragStart={(event) => {
        event.dataTransfer.setData(SONGS_DRAG_TYPE, JSON.stringify(getDragPaths(song)))
        event.dataTransfer.effectAllowed = reorder ? 'copyMove' : 'copy'
        reorder?.start(index)
      }}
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
      onClick={(event) => {
        // Ctrl (Cmd trên Mac) + click: chọn / bỏ chọn. Shift + click: chọn dải. Click thường: phát.
        const toggle = event.ctrlKey || event.metaKey

        if (event.shiftKey) {
          onSelect(song, toggle ? 'range-add' : 'range')
        } else if (toggle) {
          onSelect(song, 'toggle')
        } else {
          onToggle(song)
        }
      }}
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
        src={song.artworkUrl}
        size={44}
        searching={song.artworkLookup === 'searching'}
      />

      {/* Title + artist + hành động ảnh bìa */}
      <span className="song-row__main">
        <span className="song-row__title">{song.title}</span>

        <span className="song-row__sub">
          {isYouTubeSong(song.filePath) ? (
            <span className="video-badge video-badge--link" title={t.youtube.badge}>YT</span>
          ) : (
            song.hasVideo && <span className="video-badge" title={t.songList.video}>MV</span>
          )}

          {song.available ? (
            displayArtist(song.artist)
          ) : (
            <span className="text-danger">
              <WarningIcon size={13} /> {isYouTubeSong(song.filePath) ? t.youtube.offlineRow : t.songList.fileNotFound}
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
              {t.songList.chooseArtwork(song.artworkOptions.length)}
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
              {t.songList.retryArtwork}
            </button>
          )}
        </span>
      </span>

      {secondaryText !== null && <span className="song-row__album">{secondaryText}</span>}

      <button
        type="button"
        className={`icon-button song-row__like${isLiked ? ' is-active' : ''}`}
        aria-label={isLiked ? t.songList.unlikeSong(song.title) : t.songList.likeSong(song.title)}
        aria-pressed={isLiked}
        title={isLiked ? t.player.unlike : t.player.like}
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
        aria-label={t.songList.moreOptionsFor(song.title)}
        aria-haspopup="menu"
        title={t.songList.moreOptions}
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
