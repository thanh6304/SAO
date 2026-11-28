import { useEffect, useRef } from 'react'

import type { ArtworkConfidence, ArtworkOption } from '../../../shared/types'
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

const confidenceStyles: Record<ArtworkConfidence, { label: string; color: string }> = {
  high: { label: 'High match', color: '#4ade80' },
  medium: { label: 'Possible match', color: '#facc15' },
  low: { label: 'Weak match', color: '#ff8b8b' }
}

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
    <div
      onClick={onClose}
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(2, 8, 16, 0.78)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px',
        zIndex: 10
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="artwork-picker-title"
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
        style={{
          width: 'min(760px, 100%)',
          maxHeight: '100%',
          overflowY: 'auto',
          background: '#0c1d30',
          border: '1px solid #247db0',
          borderRadius: '12px',
          padding: '24px',
          outline: 'none',
          boxShadow: '0 0 32px rgba(85, 207, 255, 0.18)'
        }}
      >
        <h2
          id="artwork-picker-title"
          style={{ margin: '0 0 4px', color: '#55cfff', letterSpacing: '1px' }}
        >
          Choose album artwork
        </h2>

        <p style={{ margin: '0 0 20px', color: '#8caac5' }}>
          {songTitle} — {songArtist}. Several releases look similar; pick the right one.
        </p>

        {/* Danh sách lựa chọn */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(150px, 1fr))',
            gap: '14px'
          }}
        >
          {options.map((option) => {
            const confidence = confidenceStyles[option.confidence]

            return (
              <button
                key={option.id}
                type="button"
                onClick={() => onSelect(option)}
                aria-label={`Use artwork from ${option.album} by ${option.artist}`}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                  textAlign: 'left',
                  background: '#10243a',
                  color: '#e5f3ff',
                  border: '1px solid #247db0',
                  borderRadius: '10px',
                  padding: '10px',
                  cursor: 'pointer',
                  font: 'inherit'
                }}
              >
                <img
                  src={option.artworkDataUrl}
                  alt=""
                  style={{
                    width: '100%',
                    aspectRatio: '1 / 1',
                    objectFit: 'cover',
                    borderRadius: '6px'
                  }}
                />

                <strong style={{ fontSize: '14px' }}>{option.album}</strong>

                <small style={{ color: '#8caac5' }}>
                  {option.artist} · {formatDuration(option.duration)}
                </small>

                <small style={{ color: confidence.color }}>
                  {confidence.label} · {option.score}%
                </small>
              </button>
            )
          })}
        </div>

        {/* Hành động */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'flex-end',
            gap: '10px',
            marginTop: '20px'
          }}
        >
          <button
            type="button"
            onClick={onReject}
            style={{
              background: 'transparent',
              color: '#8caac5',
              border: '1px solid #3a5875',
              borderRadius: '6px',
              padding: '8px 16px',
              cursor: 'pointer'
            }}
          >
            None of these
          </button>

          <button
            type="button"
            onClick={onClose}
            style={{
              background: '#193c62',
              color: '#e5f3ff',
              border: '1px solid #247db0',
              borderRadius: '6px',
              padding: '8px 16px',
              cursor: 'pointer'
            }}
          >
            Decide later
          </button>
        </div>
      </div>
    </div>
  )
}

export default ArtworkPicker
