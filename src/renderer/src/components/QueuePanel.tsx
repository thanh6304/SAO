import { useState } from 'react'

import type { Player } from '../hooks/usePlayer'
import { useT } from '../hooks/useT'
import type { LibraryItem } from '../types'
import { formatDuration } from '../utils/format'
import { displayArtist } from '../utils/library'
import ArtworkThumb from './ArtworkThumb'
import { CloseIcon, DragHandleIcon } from './icons'

// ========================================
// 1. QUEUE ITEM
// ========================================

interface QueueItemProps {
  song: LibraryItem
  isCurrent?: boolean
  onPlay?: () => void
  children?: React.ReactNode
}

// Một dòng bài trong panel. `children`: tay kéo / nút xoá (chỉ hàng đợi người dùng có)
function QueueItemContent({ song, isCurrent = false, onPlay, children }: QueueItemProps): React.JSX.Element {
  const t = useT()

  return (
    <>
      <button
        type="button"
        className="queue-item__main"
        onClick={onPlay}
        disabled={!onPlay}
        aria-label={onPlay ? t.queue.playSong(song.title) : song.title}
      >
        <ArtworkThumb src={song.artworkUrl} size={36} />

        <span className="queue-item__text">
          <span className={`queue-item__title${isCurrent ? ' is-current' : ''}`}>{song.title}</span>
          <span className="queue-item__artist">{displayArtist(song.artist)}</span>
        </span>

        <span className="queue-item__duration">{formatDuration(song.duration)}</span>
      </button>

      {children}
    </>
  )
}

// ========================================
// 2. PANEL
// ========================================

interface QueuePanelProps {
  player: Player
  onClose: () => void
}

function QueuePanel({ player, onClose }: QueuePanelProps): React.JSX.Element {
  const t = useT()

  // Đang kéo bài ở vị trí nào trong hàng đợi, và đang rê tới vị trí nào
  const [dragFrom, setDragFrom] = useState<number | null>(null)
  const [dragOver, setDragOver] = useState<number | null>(null)

  const endDrag = (): void => {
    setDragFrom(null)
    setDragOver(null)
  }

  return (
    <aside className="queue-panel" aria-label={t.queue.title}>
      <header className="queue-panel__header">
        <h2 className="queue-panel__title">{t.queue.title}</h2>

        <button type="button" className="icon-button" onClick={onClose} aria-label={t.queue.close} title={t.queue.closeTitle}>
          <CloseIcon size={18} />
        </button>
      </header>

      <div className="queue-panel__body">
        {/* Đang phát */}
        <section>
          <h3 className="queue-panel__section-title">{t.queue.nowPlaying}</h3>

          {player.currentSong ? (
            <div className="queue-item">
              <QueueItemContent song={player.currentSong} isCurrent />
            </div>
          ) : (
            <p className="queue-panel__empty">{t.queue.nothingPlaying}</p>
          )}
        </section>

        {/* Hàng đợi người dùng */}
        <section>
          <div className="queue-panel__section-head">
            <h3 className="queue-panel__section-title">{t.queue.nextInQueue}</h3>

            {player.upNext.length > 0 && (
              <button type="button" className="link-button" onClick={player.queueClear}>
                {t.common.clear}
              </button>
            )}
          </div>

          {player.upNext.length === 0 ? (
            <p className="queue-panel__empty">
              {t.queue.emptyHint}
            </p>
          ) : (
            <ol className="queue-panel__list">
              {player.upNext.map(({ song, index }, position) => (
                <li
                  // Không dùng index làm key: đổi chỗ sẽ dựng lại dòng → mất focus khi Alt+↑/↓.
                  // Một bài có thể có mặt nhiều lần → thêm số lần xuất hiện.
                  key={`${song.filePath}#${player.upNext.slice(0, position).filter((entry) => entry.song.filePath === song.filePath).length}`}
                  className={[
                    'queue-item',
                    'is-draggable',
                    dragFrom === index && 'is-dragging',
                    dragOver === index && dragFrom !== index && 'is-drop-target'
                  ].filter(Boolean).join(' ')}
                  draggable
                  onDragStart={(event) => {
                    event.dataTransfer.effectAllowed = 'move'
                    setDragFrom(index)
                  }}
                  onDragOver={(event) => {
                    if (dragFrom === null) return

                    event.preventDefault()
                    setDragOver(index)
                  }}
                  onDrop={(event) => {
                    event.preventDefault()

                    if (dragFrom !== null) player.queueMove(dragFrom, index)
                    endDrag()
                  }}
                  onDragEnd={endDrag}
                  onKeyDown={(event) => {
                    // Bàn phím: Alt + ↑ / ↓ để sắp xếp lại
                    if (!event.altKey) return

                    if (event.key === 'ArrowUp' && index > 0) {
                      event.preventDefault()
                      player.queueMove(index, index - 1)
                    } else if (event.key === 'ArrowDown' && index < player.upNext.length - 1) {
                      event.preventDefault()
                      player.queueMove(index, index + 1)
                    }
                  }}
                >
                  <span className="queue-item__handle" aria-hidden="true" title={t.queue.dragHint}>
                    <DragHandleIcon size={16} />
                  </span>

                  <QueueItemContent song={song} onPlay={() => player.playFromQueue(index)}>
                    <button
                      type="button"
                      className="icon-button queue-item__remove"
                      onClick={() => player.queueRemove(index)}
                      aria-label={t.queue.removeSong(song.title)}
                      title={t.queue.removeFromQueue}
                    >
                      <CloseIcon size={14} />
                    </button>
                  </QueueItemContent>
                </li>
              ))}
            </ol>
          )}
        </section>

        {/* Tiếp theo từ thư viện */}
        <section>
          <h3 className="queue-panel__section-title">
            {t.queue.nextFromLibrary(player.shuffle)}
          </h3>

          {player.upcoming.length === 0 ? (
            <p className="queue-panel__empty">
              {player.currentSong ? t.queue.endOfLibrary : t.queue.playToStart}
            </p>
          ) : (
            <ol className="queue-panel__list">
              {player.upcoming.map((song) => (
                <li key={song.filePath} className="queue-item">
                  <QueueItemContent song={song} onPlay={() => player.playFromUpcoming(song)} />
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </aside>
  )
}

export default QueuePanel
