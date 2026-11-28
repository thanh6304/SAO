import {
  CloseIcon,
  HeartFilledIcon,
  HeartIcon,
  PlayIcon,
  PlaylistIcon,
  PlusIcon,
  QueueIcon,
  TrashIcon
} from './icons'

// ========================================
// SELECTION BAR
// Hiện ở cuối vùng nội dung khi đang chọn nhiều bài. Esc hoặc nút ✕ để bỏ chọn.
// ========================================

interface SelectionBarProps {
  count: number

  // Mọi bài đang chọn đều đã thích → nút thành "Unlike"
  allLiked: boolean

  // Đang xem một playlist → có thêm "Remove from playlist"
  inPlaylist: boolean

  onPlay: () => void
  onPlayNext: () => void
  onAddToQueue: () => void
  onAddToPlaylist: () => void
  onToggleLike: () => void
  onRemoveFromPlaylist: () => void
  onRemoveFromLibrary: () => void
  onClear: () => void
}

function SelectionBar({
  count,
  allLiked,
  inPlaylist,
  onPlay,
  onPlayNext,
  onAddToQueue,
  onAddToPlaylist,
  onToggleLike,
  onRemoveFromPlaylist,
  onRemoveFromLibrary,
  onClear
}: SelectionBarProps): React.JSX.Element {
  return (
    <div className="selection-bar" role="toolbar" aria-label={`${count} songs selected`}>
      <span className="selection-bar__count">
        {count} selected
      </span>

      <div className="selection-bar__actions">
        <button type="button" className="button button--primary" onClick={onPlay}>
          <PlayIcon size={16} />
          Play
        </button>
        <button type="button" className="button" onClick={onPlayNext} title="Play next">
          <QueueIcon size={16} />
          Play next
        </button>
        <button type="button" className="button" onClick={onAddToQueue} title="Add to queue">
          <PlusIcon size={16} />
          Queue
        </button>
        <button type="button" className="button" onClick={onAddToPlaylist}>
          <PlaylistIcon size={16} />
          Add to playlist
        </button>
        <button type="button" className="button" onClick={onToggleLike} aria-pressed={allLiked}>
          {allLiked ? <HeartFilledIcon size={16} /> : <HeartIcon size={16} />}
          {allLiked ? 'Unlike' : 'Like'}
        </button>

        {inPlaylist && (
          <button type="button" className="button button--ghost" onClick={onRemoveFromPlaylist}>
            Remove from playlist
          </button>
        )}

        <button
          type="button"
          className="icon-button icon-button--danger"
          onClick={onRemoveFromLibrary}
          aria-label="Remove selected songs from library"
          title="Remove from library"
        >
          <TrashIcon size={18} />
        </button>
      </div>

      <button
        type="button"
        className="icon-button"
        onClick={onClear}
        aria-label="Clear selection"
        title="Clear selection (Esc)"
      >
        <CloseIcon size={18} />
      </button>
    </div>
  )
}

export default SelectionBar
