import { useEffect, useRef, useState } from 'react'

import { useT } from '../hooks/useT'

// ========================================
// DIALOGS
// Hộp thoại dùng chung: khung modal, nhập tên, xác nhận.
// Không dùng window.prompt / window.confirm: Electron không hỗ trợ prompt,
// và confirm hiện hộp thoại gốc lạc tông với giao diện.
// ========================================

interface ModalProps {
  title: string
  onClose: () => void
  children: React.ReactNode
  width?: number
}

export function Modal({ title, onClose, children, width = 440 }: ModalProps): React.JSX.Element {
  const dialogRef = useRef<HTMLDivElement>(null)
  const onCloseRef = useRef(onClose)

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  // Focus phần tử đầu tiên MỘT LẦN khi mở. Không phụ thuộc onClose: nếu cha re-render với
  // hàm mới, focus sẽ bị kéo về đầu (vd. đang Tab tới nút Delete bị đẩy về Cancel).
  useEffect(() => {
    dialogRef.current?.querySelector<HTMLElement>('input, button:not(:disabled)')?.focus()

    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onCloseRef.current()
    }

    window.addEventListener('keydown', handleKeyDown)

    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        ref={dialogRef}
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="dialog-title"
        style={{ width: `min(${width}px, 100%)` }}
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="dialog-title" className="modal__title">{title}</h2>
        {children}
      </div>
    </div>
  )
}

// ========================================
// NHẬP TÊN (tạo / đổi tên playlist)
// ========================================

interface TextPromptDialogProps {
  title: string
  label: string
  initialValue?: string
  confirmLabel: string
  maxLength?: number
  onConfirm: (value: string) => void
  onClose: () => void
}

export function TextPromptDialog({
  title,
  label,
  initialValue = '',
  confirmLabel,
  maxLength = 100,
  onConfirm,
  onClose
}: TextPromptDialogProps): React.JSX.Element {
  const t = useT()
  const [value, setValue] = useState(initialValue)
  const trimmed = value.trim()

  return (
    <Modal title={title} onClose={onClose}>
      <form
        onSubmit={(event) => {
          event.preventDefault()

          if (!trimmed) return

          onConfirm(trimmed)
          onClose()
        }}
      >
        <label className="field">
          <span className="field__label">{label}</span>
          <input
            className="field__input"
            value={value}
            maxLength={maxLength}
            spellCheck={false}
            onChange={(event) => setValue(event.target.value)}
            onFocus={(event) => event.target.select()}
          />
        </label>

        <div className="modal__actions">
          <button type="button" className="button button--ghost" onClick={onClose}>{t.common.cancel}</button>
          <button type="submit" className="button button--primary" disabled={!trimmed}>{confirmLabel}</button>
        </div>
      </form>
    </Modal>
  )
}

// ========================================
// XÁC NHẬN (xoá playlist)
// ========================================

interface ConfirmDialogProps {
  title: string
  message: React.ReactNode
  confirmLabel: string
  danger?: boolean
  onConfirm: () => void
  onClose: () => void
}

export function ConfirmDialog({
  title,
  message,
  confirmLabel,
  danger = false,
  onConfirm,
  onClose
}: ConfirmDialogProps): React.JSX.Element {
  const t = useT()

  return (
    <Modal title={title} onClose={onClose}>
      <p className="modal__subtitle">{message}</p>

      <div className="modal__actions">
        {/* Nút Huỷ đứng trước → được focus đầu tiên, Enter không vô tình xoá */}
        <button type="button" className="button button--ghost" onClick={onClose}>{t.common.cancel}</button>
        <button
          type="button"
          className={`button ${danger ? 'button--danger' : 'button--primary'}`}
          onClick={() => {
            onConfirm()
            onClose()
          }}
        >
          {confirmLabel}
        </button>
      </div>
    </Modal>
  )
}
