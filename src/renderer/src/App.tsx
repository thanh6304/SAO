import { useCallback, useState } from 'react'

import ArtworkPicker from './components/ArtworkPicker'
import ContextMenu, { type MenuItem } from './components/ContextMenu'
import LibraryToolbar from './components/LibraryToolbar'
import PlayerBar from './components/PlayerBar'
import QueuePanel from './components/QueuePanel'
import Sidebar from './components/Sidebar'
import SongList from './components/SongList'
import ToastStack from './components/ToastStack'
import { PlusIcon } from './components/icons'
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts'
import { useLibrary } from './hooks/useLibrary'
import { usePlayer } from './hooks/usePlayer'
import { useSystemMediaControls } from './hooks/useSystemMediaControls'
import { useToasts } from './hooks/useToasts'
import type { LibraryItem } from './types'

// ========================================
// APP
// Chỉ ghép layout + nối hook với component. Logic nằm ở hooks/ và services/.
//
// ┌──────────┬──────────────────────┬────────────┐
// │ Sidebar  │ LibraryToolbar       │ QueuePanel │
// │          │ SongList             │ (bật / tắt)│
// ├──────────┴──────────────────────┴────────────┤
// │ PlayerBar                                    │
// └──────────────────────────────────────────────┘
// ========================================

interface SongMenu {
  song: LibraryItem
  x: number
  y: number
}

function App(): React.JSX.Element {
  const { toasts, notify, dismiss } = useToasts()
  const library = useLibrary(notify)
  const player = usePlayer(library.songs, library.loaded, notify)

  const [pickerFilePath, setPickerFilePath] = useState<string | null>(null)
  const [queueOpen, setQueueOpen] = useState(false)
  const [songMenu, setSongMenu] = useState<SongMenu | null>(null)

  const toggleQueue = useCallback(() => setQueueOpen((open) => !open), [])

  useSystemMediaControls(player)
  useKeyboardShortcuts(player, toggleQueue)

  const { removeSong, findArtwork, selectArtwork, rejectArtwork } = library
  const { toggleSong, forgetSong } = player
  const currentFilePath = player.currentSong?.filePath ?? null

  // ========================================
  // HANDLERS
  // Tham chiếu ổn định để SongRow (memo) không re-render vô ích
  // ========================================

  const handleToggle = useCallback(
    (song: LibraryItem): void => void toggleSong(song),
    [toggleSong]
  )

  const handleOpenMenu = useCallback(
    (song: LibraryItem, x: number, y: number): void => setSongMenu({ song, x, y }),
    []
  )

  const closeMenu = useCallback(() => setSongMenu(null), [])

  const handleRemove = useCallback(
    (song: LibraryItem): void => {
      // Dọn khỏi hàng đợi + dừng nếu đang phát, rồi mới xoá khỏi thư viện
      forgetSong(song.filePath)

      setPickerFilePath((current) => (current === song.filePath ? null : current))

      void removeSong(song.filePath)
    },
    [forgetSong, removeSong]
  )

  const handleChooseArtwork = useCallback(
    (song: LibraryItem): void => setPickerFilePath(song.filePath),
    []
  )

  const handleRetryArtwork = useCallback(
    (song: LibraryItem): void => void findArtwork(song.filePath),
    [findArtwork]
  )

  const closePicker = useCallback(() => setPickerFilePath(null), [])

  const pickerSong = library.songs.find((song) => song.filePath === pickerFilePath)

  const totalDuration = library.songs.reduce(
    (total, song) => total + (song.duration ?? 0),
    0
  )

  // Menu chuột phải của một bài
  const menuItems = (song: LibraryItem): MenuItem[] => [
    {
      label: song.filePath === currentFilePath && player.isPlaying ? 'Pause' : 'Play',
      onSelect: () => void toggleSong(song),
      disabled: !song.available
    },
    {
      label: 'Play next',
      onSelect: () => player.queuePlayNext(song),
      disabled: !song.available
    },
    {
      label: 'Add to queue',
      onSelect: () => player.queueAdd(song),
      disabled: !song.available
    },
    {
      label: 'Remove from library',
      onSelect: () => handleRemove(song),
      danger: true,
      separatorBefore: true
    }
  ]

  // ========================================
  // RENDER
  // ========================================

  return (
    <div className={`app${queueOpen ? ' has-queue' : ''}`}>
      <Sidebar songCount={library.songs.length} />

      <main className="content">
        <LibraryToolbar
          songCount={library.songs.length}
          totalDuration={totalDuration}
          importing={library.importing}
          onImport={() => void library.importMusic()}
        />

        {library.songs.length > 0 ? (
          <SongList
            songs={library.songs}
            currentFilePath={currentFilePath}
            isPlaying={player.isPlaying}
            onToggle={handleToggle}
            onOpenMenu={handleOpenMenu}
            onChooseArtwork={handleChooseArtwork}
            onRetryArtwork={handleRetryArtwork}
          />
        ) : library.loaded ? (
          <div className="empty-state">
            <div className="empty-state__title">Your library is empty</div>
            <p className="text-muted">
              Import music files from your computer. They are played straight from disk —
              nothing is uploaded.
            </p>
            <button
              type="button"
              className="button button--primary"
              onClick={() => void library.importMusic()}
              disabled={library.importing}
            >
              <PlusIcon size={18} />
              Import music
            </button>
          </div>
        ) : (
          <div className="empty-state text-muted">Loading library…</div>
        )}
      </main>

      {queueOpen && <QueuePanel player={player} onClose={toggleQueue} />}

      <PlayerBar player={player} queueOpen={queueOpen} onToggleQueue={toggleQueue} />

      {songMenu && (
        <ContextMenu
          x={songMenu.x}
          y={songMenu.y}
          items={menuItems(songMenu.song)}
          onClose={closeMenu}
        />
      )}

      {pickerSong && pickerSong.artworkOptions.length > 0 && (
        <ArtworkPicker
          songTitle={pickerSong.title}
          songArtist={pickerSong.artist}
          options={pickerSong.artworkOptions}
          onSelect={(option) => {
            selectArtwork(pickerSong.filePath, option)
            closePicker()
          }}
          onReject={() => {
            rejectArtwork(pickerSong.filePath)
            closePicker()
          }}
          onClose={closePicker}
        />
      )}

      <ToastStack toasts={toasts} onDismiss={dismiss} />
    </div>
  )
}

export default App
