import { useT } from '../hooks/useT'
import { BackIcon } from './icons'

// ========================================
// PAGE HEADER
// Tiêu đề màn hình + mô tả + nút hành động bên phải.
// Có `artwork` → dạng "hero" (trang album / nghệ sĩ).
// ========================================

interface PageHeaderProps {
  title: string
  subtitle?: React.ReactNode
  eyebrow?: string
  artwork?: React.ReactNode
  onBack?: () => void
  children?: React.ReactNode
}

function PageHeader({ title, subtitle, eyebrow, artwork, onBack, children }: PageHeaderProps): React.JSX.Element {
  const t = useT()

  return (
    <header className={`page-header${artwork ? ' page-header--hero' : ''}`}>
      {onBack && (
        <button type="button" className="icon-button page-header__back" onClick={onBack} aria-label={t.common.back} title={t.common.backShortcut}>
          <BackIcon />
        </button>
      )}

      {artwork}

      <div className="page-header__text">
        {eyebrow && <div className="page-header__eyebrow">{eyebrow}</div>}
        <h1 className="page-header__title">{title}</h1>
        {subtitle && <p className="page-header__subtitle">{subtitle}</p>}
      </div>

      {children && <div className="page-header__actions">{children}</div>}
    </header>
  )
}

export default PageHeader
