import { MusicNoteIcon } from './icons'

// ========================================
// ARTWORK THUMB
// Ảnh bìa hoặc placeholder ♪
// - size: kích thước cố định (danh sách bài, player bar)
// - fluid: co giãn theo khung chứa, luôn vuông (lưới album)
// ========================================

interface ArtworkThumbProps {
  src: string | null
  size?: number
  fluid?: boolean
  searching?: boolean
}

function ArtworkThumb({ src, size = 44, fluid = false, searching = false }: ArtworkThumbProps): React.JSX.Element {
  const style = fluid ? undefined : { width: size, height: size }
  const fluidClass = fluid ? ' artwork-thumb--fluid' : ''

  if (src) {
    return <img className={`artwork-thumb${fluidClass}`} src={src} alt="" style={style} />
  }

  return (
    <div
      className={`artwork-thumb artwork-thumb--empty${fluidClass}${searching ? ' is-searching' : ''}`}
      style={style}
      aria-hidden="true"
    >
      <MusicNoteIcon size={fluid ? 48 : Math.round(size * 0.45)} />
    </div>
  )
}

export default ArtworkThumb
