import { useT } from '../hooks/useT'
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
  const t = useT()

  return (
    <div className="selection-bar" role="toolbar" aria-label={t.selection.toolbar(count)}>
      <span className="selection-bar__count">
        {t.selection.selected(count)}
      </span>

      <div className="selection-bar__actions">
        <button type="button" className="button button--primary" onClick={onPlay}>
          <PlayIcon size={16} />
          {t.selection.play}
        </button>
        <button type="button" className="button" onClick={onPlayNext} title={t.menu.playNext}>
          <QueueIcon size={16} />
          {t.selection.playNext}
        </button>
        <button type="button" className="button" onClick={onAddToQueue} title={t.menu.addToQueue}>
          <PlusIcon size={16} />
          {t.selection.queue}
        </button>
        <button type="button" className="button" onClick={onAddToPlaylist}>
          <PlaylistIcon size={16} />
          {t.selection.addToPlaylist}
        </button>
        <button type="button" className="button" onClick={onToggleLike} aria-pressed={allLiked}>
          {allLiked ? <HeartFilledIcon size={16} /> : <HeartIcon size={16} />}
          {allLiked ? t.selection.unlike : t.selection.like}
        </button>

        {inPlaylist && (
          <button type="button" className="button button--ghost" onClick={onRemoveFromPlaylist}>
            {t.selection.removeFromPlaylist}
          </button>
        )}

        <button
          type="button"
          className="icon-button icon-button--danger"
          onClick={onRemoveFromLibrary}
          aria-label={t.selection.removeSelected}
          title={t.selection.removeFromLibrary}
        >
          <TrashIcon size={18} />
        </button>
      </div>

      <button
        type="button"
        className="icon-button"
        onClick={onClear}
        aria-label={t.selection.clear}
        title={t.selection.clearTitle}
      >
        <CloseIcon size={18} />
      </button>
    </div>
  )
}

export default SelectionBar
