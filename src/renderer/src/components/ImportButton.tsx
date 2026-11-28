import { useState } from 'react'

import ContextMenu from './ContextMenu'
import { ChevronDownIcon, PlusIcon } from './icons'

// ========================================
// IMPORT BUTTON
// Nút chính "Import" + menu chọn: file hoặc thư mục
// ========================================

interface ImportButtonProps {
  importing: boolean
  onImportFiles: () => void
  onImportFolder: () => void
}

function ImportButton({ importing, onImportFiles, onImportFolder }: ImportButtonProps): React.JSX.Element {
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null)

  return (
    <>
      <button
        type="button"
        className="button button--primary"
        disabled={importing}
        aria-haspopup="menu"
        onClick={(event) => {
          const rect = event.currentTarget.getBoundingClientRect()
          setMenu({ x: rect.left, y: rect.bottom + 6 })
        }}
      >
        <PlusIcon size={18} />
        {importing ? 'Importing…' : 'Import'}
        <ChevronDownIcon size={16} />
      </button>

      {menu && (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          onClose={() => setMenu(null)}
          items={[
            { label: 'Import files…', onSelect: onImportFiles },
            { label: 'Import folder…', onSelect: onImportFolder }
          ]}
        />
      )}
    </>
  )
}

export default ImportButton
