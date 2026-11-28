import { SongsIcon } from './icons'

// ========================================
// SIDEBAR
// Điều hướng chính. Album / Artist (Phase 5) và Playlist (Phase 6) sẽ thêm vào đây.
// ========================================

interface SidebarProps {
  songCount: number
}

function Sidebar({ songCount }: SidebarProps): React.JSX.Element {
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
        <li>
          <button type="button" className="sidebar__item is-active" aria-current="page">
            <SongsIcon size={18} />
            <span>Songs</span>
            <span className="sidebar__count">{songCount}</span>
          </button>
        </li>
      </ul>
    </nav>
  )
}

export default Sidebar
