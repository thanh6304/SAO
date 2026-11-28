import { FolderIcon } from './icons'

// Phủ toàn cửa sổ khi đang kéo file / thư mục vào
function DropOverlay(): React.JSX.Element {
  return (
    <div className="drop-overlay" aria-hidden="true">
      <div className="drop-overlay__box">
        <FolderIcon size={48} />
        <div className="drop-overlay__title">Drop to import</div>
        <div className="drop-overlay__hint">Music files or whole folders</div>
      </div>
    </div>
  )
}

export default DropOverlay
