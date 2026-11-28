import type { ImportProgress } from '../../../shared/types'
import type { View } from '../types'
import { AlbumIcon, ArtistIcon, SongsIcon } from './icons'

// ========================================
// SIDEBAR
// Điều hướng chính + tiến độ import. Playlist (Phase 6) sẽ thêm vào đây.
// ========================================

interface SidebarProps {
  view: View
  counts: { songs: number; albums: number; artists: number }
  importProgress: ImportProgress | null
  onNavigate: (view: View) => void
}

const NAV_ITEMS = [
  { name: 'songs', label: 'Songs', icon: SongsIcon, match: ['songs'] },
  { name: 'albums', label: 'Albums', icon: AlbumIcon, match: ['albums', 'album'] },
  { name: 'artists', label: 'Artists', icon: ArtistIcon, match: ['artists', 'artist'] }
] as const

function ImportStatus({ progress }: { progress: ImportProgress }): React.JSX.Element {
  const percent = progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : null

  return (
    <div className="import-status" role="status">
      <div className="import-status__label">
        {progress.phase === 'scanning'
          ? `Scanning… ${progress.done} files found`
          : `Importing ${progress.done} / ${progress.total}`}
      </div>

      <div className={`import-status__bar${percent === null ? ' is-indeterminate' : ''}`}>
        <span style={percent === null ? undefined : { width: `${percent}%` }} />
      </div>
    </div>
  )
}

function Sidebar({ view, counts, importProgress, onNavigate }: SidebarProps): React.JSX.Element {
  return (
    <nav className="sidebar" aria-label="Main navigation">
      <div className="sidebar__brand">
        <span className="sidebar__brand-mark" aria-hidden="true" />
        <div>
          <div className="sidebar__brand-name">SAO</div>
          <div className="sidebar__brand-sub">Music Player</div>
        </div>
      </div>

      <div className="sidebar__section-label">Library</div>

      <ul className="sidebar__nav">
        {NAV_ITEMS.map((item) => {
          const active = (item.match as readonly string[]).includes(view.name)
          const Icon = item.icon

          return (
            <li key={item.name}>
              <button
                type="button"
                className={`sidebar__item${active ? ' is-active' : ''}`}
                aria-current={active ? 'page' : undefined}
                onClick={() => onNavigate({ name: item.name })}
              >
                <Icon size={18} />
                <span>{item.label}</span>
                <span className="sidebar__count">{counts[item.name]}</span>
              </button>
            </li>
          )
        })}
      </ul>

      {importProgress && <ImportStatus progress={importProgress} />}
    </nav>
  )
}

export default Sidebar
