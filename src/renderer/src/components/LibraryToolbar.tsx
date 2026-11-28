import { PlusIcon } from './icons'

// ========================================
// LIBRARY TOOLBAR
// Tiêu đề view + thống kê + nút Import
// ========================================

interface LibraryToolbarProps {
  songCount: number
  totalDuration: number
  importing: boolean
  onImport: () => void
}

// Tổng thời lượng dạng "2 hr 15 min" / "42 min"
function formatTotalDuration(seconds: number): string {
  const totalMinutes = Math.round(seconds / 60)
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60

  if (hours === 0) return `${minutes} min`

  return minutes === 0 ? `${hours} hr` : `${hours} hr ${minutes} min`
}

function LibraryToolbar({
  songCount,
  totalDuration,
  importing,
  onImport
}: LibraryToolbarProps): React.JSX.Element {
  return (
    <header className="toolbar">
      <div>
        <h1 className="toolbar__title">Songs</h1>
        <p className="toolbar__meta">
          {songCount === 1 ? '1 song' : `${songCount} songs`}
          {songCount > 0 && ` · ${formatTotalDuration(totalDuration)}`}
        </p>
      </div>

      <button
        type="button"
        className="button button--primary"
        onClick={onImport}
        disabled={importing}
      >
        <PlusIcon size={18} />
        {importing ? 'Importing…' : 'Import music'}
      </button>
    </header>
  )
}

export default LibraryToolbar
