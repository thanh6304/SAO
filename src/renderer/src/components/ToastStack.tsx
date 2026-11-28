import type { Toast } from '../hooks/useToasts'
import { useT } from '../hooks/useT'
import { CloseIcon } from './icons'

// ========================================
// TOAST STACK
// Thông báo lỗi / thông tin ở góc dưới, tự ẩn sau vài giây
// ========================================

interface ToastStackProps {
  toasts: Toast[]
  onDismiss: (id: number) => void
}

function ToastStack({ toasts, onDismiss }: ToastStackProps): React.JSX.Element {
  const t = useT()

  return (
    <div className="toast-stack" role="status" aria-live="polite">
      {toasts.map((toast) => (
        <div key={toast.id} className={`toast toast--${toast.tone}`}>
          <span>{toast.message}</span>

          <button
            type="button"
            className="icon-button"
            onClick={() => onDismiss(toast.id)}
            aria-label={t.common.dismiss}
          >
            <CloseIcon size={14} />
          </button>
        </div>
      ))}
    </div>
  )
}

export default ToastStack
