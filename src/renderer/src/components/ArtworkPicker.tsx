import { useEffect, useRef } from 'react'

import type { ArtworkOption } from '../../../shared/types'
import { useT } from '../hooks/useT'
import { formatDuration } from '../utils/format'

// ========================================
// 1. PROPS
// ========================================

interface ArtworkPickerProps {
  songTitle: string
  songArtist: string
  options: ArtworkOption[]

  // Người dùng chọn một ảnh
  onSelect: (option: ArtworkOption) => void

  // Người dùng xác nhận không ảnh nào đúng
  onReject: () => void

  // Đóng tạm thời, có thể mở lại sau
  onClose: () => void
}

// ========================================
// 2. CONFIDENCE BADGE
// ========================================


// ========================================
// 3. COMPONENT
// ========================================

function ArtworkPicker({
  songTitle,
  songArtist,
  options,
  onSelect,
  onReject,
  onClose
}: ArtworkPickerProps): React.JSX.Element {

  const t = useT()
  const dialogRef = useRef<HTMLDivElement>(null)

  // Đưa focus vào dialog và đóng bằng phím Esc
  useEffect(() => {
    dialogRef.current?.focus()

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        onClose()
      }
    }

    window.addEventListener('keydown', handleKeyDown)

    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onClose])

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        ref={dialogRef}
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="artwork-picker-title"
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="artwork-picker-title" className="modal__title">
          {t.artwork.chooseTitle}
        </h2>

        <p className="modal__subtitle">
          {t.artwork.chooseSubtitle(songTitle, songArtist)}
        </p>

        {/* Danh sách lựa chọn */}
        <div className="artwork-grid">
          {options.map((option) => (
            <button
              key={option.id}
              type="button"
              className="artwork-option"
              onClick={() => onSelect(option)}
              aria-label={t.artwork.useFrom(option.album, option.artist)}
            >
              <img className="artwork-option__image" src={option.artworkDataUrl} alt="" />

              <strong className="artwork-option__album">{option.album}</strong>

              <small className="text-muted">
                {option.artist} · {formatDuration(option.duration)}
              </small>

              <small className={`confidence confidence--${option.confidence}`}>
                {t.artwork[option.confidence]} · {option.score}%
              </small>
            </button>
          ))}
        </div>

        {/* Hành động */}
        <div className="modal__actions">
          <button type="button" className="button button--ghost" onClick={onReject}>
            {t.artwork.noneOfThese}
          </button>

          <button type="button" className="button" onClick={onClose}>
            {t.artwork.decideLater}
          </button>
        </div>
      </div>
    </div>
  )
}

export default ArtworkPicker
