import { useT } from '../hooks/useT'
import { FolderIcon } from './icons'

// Phủ toàn cửa sổ khi đang kéo file / thư mục vào
function DropOverlay(): React.JSX.Element {
  const t = useT()

  return (
    <div className="drop-overlay" aria-hidden="true">
      <div className="drop-overlay__box">
        <FolderIcon size={48} />
        <div className="drop-overlay__title">{t.dropOverlay.title}</div>
        <div className="drop-overlay__hint">{t.dropOverlay.hint}</div>
      </div>
    </div>
  )
}

export default DropOverlay
