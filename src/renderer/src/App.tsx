import { useCallback, useState } from 'react'

import ArtworkPicker from './components/ArtworkPicker'
import LibraryToolbar from './components/LibraryToolbar'
import PlayerBar from './components/PlayerBar'
import Sidebar from './components/Sidebar'
import SongList from './components/SongList'
import ToastStack from './components/ToastStack'
import { PlusIcon } from './components/icons'
import { useLibrary } from './hooks/useLibrary'
import { usePlayer } from './hooks/usePlayer'
import { useToasts } from './hooks/useToasts'
import type { LibraryItem } from './types'

// ========================================
// APP
// Chỉ ghép layout + nối hook với component. Logic nằm ở hooks/ và services/.
//
// ┌──────────┬──────────────────────────┐
// │ Sidebar  │ LibraryToolbar           │
// │          │ SongList                 │
// ├──────────┴──────────────────────────┤
// │ PlayerBar                           │
// └─────────────────────────────────────┘
// ========================================

function App(): React.JSX.Element {
  const { toasts, notify, dismiss } = useToasts()
  const library = useLibrary(notify)
  const player = usePlayer(library.songs, notify)

  const [pickerFilePath, setPickerFilePath] = useState<string | null>(null)

  const { removeSong, findArtwork, selectArtwork, rejectArtwork } = library
  const { stop, toggleSong } = player
  const currentFilePath = player.currentSong?.filePath ?? null

  // ========================================
  // HANDLERS
  // Tham chiếu ổn định để SongRow (memo) không re-render vô ích
  // ========================================

  const handleToggle = useCallback(
    (song: LibraryItem): void => void toggleSong(song),
    [toggleSong]
  )

  const handleRemove = useCallback(
    (song: LibraryItem): void => {
      // Xoá bài đang phát thì dừng phát trước
      if (song.filePath === currentFilePath) {
        stop()
      }

      if (song.filePath === pickerFilePath) {
        setPickerFilePath(null)
      }

      void removeSong(song.filePath)
    },
    [currentFilePath, pickerFilePath, removeSong, stop]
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

  // ========================================
  // RENDER
  // ========================================

  return (
    <div className="app">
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
            onRemove={handleRemove}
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

      <PlayerBar player={player} />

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
