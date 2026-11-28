import { useState } from 'react'

import { useT } from '../hooks/useT'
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
  onAddLink: () => void
}

function ImportButton(
  { importing, onImportFiles, onImportFolder, onAddLink }: ImportButtonProps
): React.JSX.Element {
  const t = useT()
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
        {importing ? t.importButton.importing : t.importButton.import}
        <ChevronDownIcon size={16} />
      </button>

      {menu && (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          onClose={() => setMenu(null)}
          items={[
            { label: t.importButton.files, onSelect: onImportFiles },
            { label: t.importButton.folder, onSelect: onImportFolder },
            { label: t.importButton.link, onSelect: onAddLink }
          ]}
        />
      )}
    </>
  )
}

export default ImportButton
