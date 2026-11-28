import { useCallback, useState } from 'react'

import type { ToastTone } from '../types'

export interface Toast {
  id: number
  message: string
  tone: ToastTone
}

// Thời gian hiện thông báo trước khi tự ẩn
const TOAST_DURATION_MS = 6000
const MAX_TOASTS = 3

let nextToastId = 1

export function useToasts(): {
  toasts: Toast[]
  notify: (message: string, tone?: ToastTone) => void
  dismiss: (id: number) => void
} {
  const [toasts, setToasts] = useState<Toast[]>([])

  const dismiss = useCallback((id: number): void => {
    setToasts((current) => current.filter((toast) => toast.id !== id))
  }, [])

  const notify = useCallback(
    (message: string, tone: ToastTone = 'error'): void => {
      const id = nextToastId++

      // Tối đa 3 thông báo cùng lúc — nhiều hơn sẽ che mất nội dung
      setToasts((current) => [...current, { id, message, tone }].slice(-MAX_TOASTS))
      window.setTimeout(() => dismiss(id), TOAST_DURATION_MS)
    },
    [dismiss]
  )

  return { toasts, notify, dismiss }
}
