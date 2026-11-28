import { memo } from 'react'

import type { LibraryItem } from '../types'
import { formatDuration } from '../utils/format'
import ArtworkThumb from './ArtworkThumb'
import { CloseIcon, PlayIcon, WarningIcon } from './icons'

// ========================================
// SONG ROW
// memo: khi đổi bài, chỉ dòng cũ và dòng mới re-render
// ========================================

interface SongRowProps {
  song: LibraryItem
  index: number
  isCurrent: boolean
  isPlaying: boolean

  onToggle: (song: LibraryItem) => void
  onRemove: (song: LibraryItem) => void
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
  isCurrent,
  isPlaying,
  onToggle,
  onRemove,
  onChooseArtwork,
  onRetryArtwork
}: SongRowProps): React.JSX.Element {

  const className = [
    'song-row',
    isCurrent && 'is-current',
    isCurrent && isPlaying && 'is-playing',
    !song.available && 'is-missing'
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
      onClick={() => onToggle(song)}
      onKeyDown={(event) => {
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
            <span className="song-row__number">{index + 1}</span>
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
            song.artist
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

      <span className="song-row__album">{song.album}</span>

      <span className="song-row__duration">{formatDuration(song.duration)}</span>

      <button
        type="button"
        className="icon-button song-row__remove"
        aria-label={`Remove ${song.title} from library`}
        title="Remove from library (the file stays on disk)"
        onClick={(event) => {
          stop(event)
          onRemove(song)
        }}
        onKeyDown={stop}
      >
        <CloseIcon size={16} />
      </button>
    </li>
  )
}

export default memo(SongRow)
