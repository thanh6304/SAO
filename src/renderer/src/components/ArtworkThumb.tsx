import { MusicNoteIcon } from './icons'

// ========================================
// ARTWORK THUMB
// Ảnh bìa hoặc placeholder ♪, dùng ở danh sách bài và player bar
// ========================================

interface ArtworkThumbProps {
  src: string | null
  size: number
  searching?: boolean
}

function ArtworkThumb({ src, size, searching = false }: ArtworkThumbProps): React.JSX.Element {
  const style = { width: size, height: size }

  if (src) {
    return <img className="artwork-thumb" src={src} alt="" style={style} />
  }

  return (
    <div
      className={`artwork-thumb artwork-thumb--empty${searching ? ' is-searching' : ''}`}
      style={style}
      aria-hidden="true"
    >
      <MusicNoteIcon size={Math.round(size * 0.45)} />
    </div>
  )
}

export default ArtworkThumb
