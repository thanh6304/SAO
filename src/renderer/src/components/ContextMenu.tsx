import { useEffect, useLayoutEffect, useRef, useState } from 'react'

// ========================================
// CONTEXT MENU
// Mở bằng chuột phải / nút "⋯" / phím Menu. Điều khiển bằng ↑ ↓ Enter Esc.
// ========================================

export interface MenuItem {
  label: string
  onSelect: () => void
  disabled?: boolean
  danger?: boolean

  // Kẻ vạch ngăn cách phía trên mục này
  separatorBefore?: boolean
}

interface ContextMenuProps {
  x: number
  y: number
  items: MenuItem[]
  onClose: () => void
}

// Khoảng cách tối thiểu tới mép cửa sổ
const EDGE_MARGIN = 8

function ContextMenu({ x, y, items, onClose }: ContextMenuProps): React.JSX.Element {
  const menuRef = useRef<HTMLDivElement>(null)
  const [position, setPosition] = useState({ left: x, top: y })

  // Menu tràn ra ngoài cửa sổ → lùi vào trong (đo kích thước thật trước khi vẽ)
  useLayoutEffect(() => {
    const menu = menuRef.current

    if (!menu) return

    const { width, height } = menu.getBoundingClientRect()

    setPosition({
      left: Math.max(EDGE_MARGIN, Math.min(x, window.innerWidth - width - EDGE_MARGIN)),
      top: Math.max(EDGE_MARGIN, Math.min(y, window.innerHeight - height - EDGE_MARGIN))
    })

    menu.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus()
  }, [x, y])

  // Đóng khi click ra ngoài, NGƯỜI DÙNG cuộn (con lăn), đổi kích thước cửa sổ, hoặc mất focus cửa sổ.
  //
  // Không nghe "scroll": trang tự đổi vị trí cuộn cũng bắn scroll — vd. chuột phải bài ngoài
  // nhóm đang chọn → thanh thao tác biến mất → nội dung ngắn lại → vị trí cuộn bị kẹp lại →
  // menu vừa mở đã đóng (đã gặp ở Phase 8). Kéo thanh cuộn thì pointerdown đã đóng menu rồi.
  useEffect(() => {
    const handlePointerDown = (event: PointerEvent): void => {
      if (!menuRef.current?.contains(event.target as Node)) onClose()
    }

    const handleWheel = (event: WheelEvent): void => {
      if (!menuRef.current?.contains(event.target as Node)) onClose()
    }

    window.addEventListener('pointerdown', handlePointerDown, true)
    window.addEventListener('wheel', handleWheel, { capture: true, passive: true })
    window.addEventListener('resize', onClose)
    window.addEventListener('blur', onClose)

    return () => {
      window.removeEventListener('pointerdown', handlePointerDown, true)
      window.removeEventListener('wheel', handleWheel, true)
      window.removeEventListener('resize', onClose)
      window.removeEventListener('blur', onClose)
    }
  }, [onClose])

  const handleKeyDown = (event: React.KeyboardEvent): void => {
    const buttons = Array.from(
      menuRef.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? []
    )
    const index = buttons.indexOf(document.activeElement as HTMLButtonElement)

    if (event.key === 'Escape' || event.key === 'Tab') {
      event.preventDefault()
      onClose()
    } else if (event.key === 'ArrowDown') {
      event.preventDefault()
      buttons[(index + 1) % buttons.length]?.focus()
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      buttons[(index - 1 + buttons.length) % buttons.length]?.focus()
    }
  }

  return (
    <div
      ref={menuRef}
      className="context-menu"
      role="menu"
      style={position}
      onKeyDown={handleKeyDown}
      onContextMenu={(event) => event.preventDefault()}
    >
      {items.map((item) => (
        <div key={item.label}>
          {item.separatorBefore && <div className="context-menu__separator" role="separator" />}

          <button
            type="button"
            role="menuitem"
            className={`context-menu__item${item.danger ? ' is-danger' : ''}`}
            disabled={item.disabled}
            onClick={() => {
              onClose()
              item.onSelect()
            }}
          >
            {item.label}
          </button>
        </div>
      ))}
    </div>
  )
}

export default ContextMenu
