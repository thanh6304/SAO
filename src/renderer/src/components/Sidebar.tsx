import { useState } from 'react'

import type { ImportProgress, Playlist } from '../../../shared/types'
import type { View } from '../types'
import ContextMenu from './ContextMenu'
import {
  AlbumIcon,
  ArtistIcon,
  HeartFilledIcon,
  HistoryIcon,
  PlaylistIcon,
  PlusIcon,
  SongsIcon
} from './icons'

// ========================================
// SIDEBAR
// Điều hướng chính: thư viện + playlist + tiến độ import
// ========================================

interface SidebarProps {
  view: View
  counts: { songs: number; albums: number; artists: number; liked: number }
  playlists: Playlist[]
  importProgress: ImportProgress | null
  onNavigate: (view: View) => void
  onCreatePlaylist: () => void
  onImportPlaylist: () => void
}

const LIBRARY_ITEMS = [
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

interface NavButtonProps {
  active: boolean
  icon: React.ReactNode
  label: string
  count?: number
  onClick: () => void
}

function NavButton({ active, icon, label, count, onClick }: NavButtonProps): React.JSX.Element {
  return (
    <button
      type="button"
      className={`sidebar__item${active ? ' is-active' : ''}`}
      aria-current={active ? 'page' : undefined}
      onClick={onClick}
      title={label}
    >
      {icon}
      <span className="sidebar__label">{label}</span>
      {count !== undefined && <span className="sidebar__count">{count}</span>}
    </button>
  )
}

function Sidebar({
  view,
  counts,
  playlists,
  importProgress,
  onNavigate,
  onCreatePlaylist,
  onImportPlaylist
}: SidebarProps): React.JSX.Element {

  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null)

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
        {LIBRARY_ITEMS.map((item) => {
          const Icon = item.icon

          return (
            <li key={item.name}>
              <NavButton
                active={(item.match as readonly string[]).includes(view.name)}
                icon={<Icon size={18} />}
                label={item.label}
                count={counts[item.name]}
                onClick={() => onNavigate({ name: item.name })}
              />
            </li>
          )
        })}
      </ul>

      <div className="sidebar__section-label sidebar__section-label--with-action">
        Playlists
        <button
          type="button"
          className="icon-button sidebar__add"
          aria-label="New playlist"
          aria-haspopup="menu"
          title="New playlist"
          onClick={(event) => {
            const rect = event.currentTarget.getBoundingClientRect()
            setMenu({ x: rect.left, y: rect.bottom + 4 })
          }}
        >
          <PlusIcon size={16} />
        </button>
      </div>

      <ul className="sidebar__nav sidebar__playlists">
        <li>
          <NavButton
            active={view.name === 'liked'}
            icon={<HeartFilledIcon size={18} className="sidebar__liked-icon" />}
            label="Liked Songs"
            count={counts.liked}
            onClick={() => onNavigate({ name: 'liked' })}
          />
        </li>
        <li>
          <NavButton
            active={view.name === 'recent'}
            icon={<HistoryIcon size={18} />}
            label="Recently played"
            onClick={() => onNavigate({ name: 'recent' })}
          />
        </li>

        {playlists.map((playlist) => (
          <li key={playlist.id}>
            <NavButton
              active={view.name === 'playlist' && view.id === playlist.id}
              icon={<PlaylistIcon size={18} />}
              label={playlist.name}
              count={playlist.songs.length}
              onClick={() => onNavigate({ name: 'playlist', id: playlist.id })}
            />
          </li>
        ))}
      </ul>

      {importProgress && <ImportStatus progress={importProgress} />}

      {menu && (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          onClose={() => setMenu(null)}
          items={[
            { label: 'New playlist…', onSelect: onCreatePlaylist },
            { label: 'Import playlist (.m3u)…', onSelect: onImportPlaylist }
          ]}
        />
      )}
    </nav>
  )
}

export default Sidebar
