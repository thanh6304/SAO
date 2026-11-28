import { useState } from 'react'

import type { ImportProgress, Playlist } from '../../../shared/types'
import { useT } from '../hooks/useT'
import type { View } from '../types'
import ContextMenu from './ContextMenu'
import { SONGS_DRAG_TYPE } from './SongRow'
import {
  AlbumIcon,
  ArtistIcon,
  HeartFilledIcon,
  HistoryIcon,
  PlaylistIcon,
  PlusIcon,
  SettingsIcon,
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

  // Thả bài (kéo từ danh sách) vào Liked Songs hoặc một playlist
  onDropSongs: (target: { kind: 'liked' } | { kind: 'playlist'; id: string }, filePaths: string[]) => void
}

const LIBRARY_ITEMS = [
  { name: 'songs', icon: SongsIcon, match: ['songs'] },
  { name: 'albums', icon: AlbumIcon, match: ['albums', 'album'] },
  { name: 'artists', icon: ArtistIcon, match: ['artists', 'artist'] }
] as const

function ImportStatus({ progress }: { progress: ImportProgress }): React.JSX.Element {
  const t = useT()
  const percent = progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : null

  return (
    <div className="import-status" role="status">
      <div className="import-status__label">
        {progress.phase === 'scanning'
          ? t.nav.scanning(progress.done)
          : t.nav.importing(progress.done, progress.total)}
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

  // Có → nhận bài kéo thả vào
  onDropSongs?: (filePaths: string[]) => void
}

// Đọc danh sách bài từ dữ liệu kéo thả (chỉ chấp nhận mảng chuỗi)
function readDraggedSongs(event: React.DragEvent): string[] {
  try {
    const value: unknown = JSON.parse(event.dataTransfer.getData(SONGS_DRAG_TYPE))

    return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []
  } catch {
    return []
  }
}

function NavButton({ active, icon, label, count, onClick, onDropSongs }: NavButtonProps): React.JSX.Element {
  const [dropping, setDropping] = useState(false)

  const accepts = (event: React.DragEvent): boolean =>
    onDropSongs !== undefined && event.dataTransfer.types.includes(SONGS_DRAG_TYPE)

  return (
    <button
      type="button"
      className={`sidebar__item${active ? ' is-active' : ''}${dropping ? ' is-drop-target' : ''}`}
      aria-current={active ? 'page' : undefined}
      onClick={onClick}
      title={label}
      onDragOver={(event) => {
        if (!accepts(event)) return

        event.preventDefault()
        event.dataTransfer.dropEffect = 'copy'
        setDropping(true)
      }}
      onDragLeave={() => setDropping(false)}
      onDrop={(event) => {
        setDropping(false)

        if (!accepts(event)) return

        event.preventDefault()

        const songs = readDraggedSongs(event)

        if (songs.length > 0) onDropSongs?.(songs)
      }}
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
  onImportPlaylist,
  onDropSongs
}: SidebarProps): React.JSX.Element {

  const t = useT()
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null)

  return (
    <nav className="sidebar" aria-label={t.nav.mainNavigation}>
      <div className="sidebar__brand">
        <span className="sidebar__brand-mark" aria-hidden="true" />
        <div>
          <div className="sidebar__brand-name">SAO</div>
          <div className="sidebar__brand-sub">Music Player</div>
        </div>
      </div>

      <div className="sidebar__section-label">{t.nav.library}</div>

      <ul className="sidebar__nav">
        {LIBRARY_ITEMS.map((item) => {
          const Icon = item.icon

          return (
            <li key={item.name}>
              <NavButton
                active={(item.match as readonly string[]).includes(view.name)}
                icon={<Icon size={18} />}
                label={t.nav[item.name]}
                count={counts[item.name]}
                onClick={() => onNavigate({ name: item.name })}
              />
            </li>
          )
        })}
      </ul>

      <div className="sidebar__section-label sidebar__section-label--with-action">
        {t.nav.playlists}
        <button
          type="button"
          className="icon-button sidebar__add"
          aria-label={t.nav.newPlaylist}
          aria-haspopup="menu"
          title={t.nav.newPlaylist}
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
            label={t.nav.likedSongs}
            count={counts.liked}
            onClick={() => onNavigate({ name: 'liked' })}
            onDropSongs={(paths) => onDropSongs({ kind: 'liked' }, paths)}
          />
        </li>
        <li>
          <NavButton
            active={view.name === 'recent'}
            icon={<HistoryIcon size={18} />}
            label={t.nav.recentlyPlayed}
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
              onDropSongs={(paths) => onDropSongs({ kind: 'playlist', id: playlist.id }, paths)}
            />
          </li>
        ))}
      </ul>

      <ul className="sidebar__nav sidebar__footer">
        <li>
          <NavButton
            active={view.name === 'settings'}
            icon={<SettingsIcon size={18} />}
            label={t.nav.settings}
            onClick={() => onNavigate({ name: 'settings' })}
          />
        </li>
      </ul>

      {importProgress && <ImportStatus progress={importProgress} />}

      {menu && (
        <ContextMenu
          x={menu.x}
          y={menu.y}
          onClose={() => setMenu(null)}
          items={[
            { label: t.nav.newPlaylistMenu, onSelect: onCreatePlaylist },
            { label: t.nav.importPlaylistMenu, onSelect: onImportPlaylist }
          ]}
        />
      )}
    </nav>
  )
}

export default Sidebar
