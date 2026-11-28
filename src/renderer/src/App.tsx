import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import ArtworkPicker from './components/ArtworkPicker'
import ContextMenu, { type MenuItem } from './components/ContextMenu'
import DropOverlay from './components/DropOverlay'
import PlayerBar from './components/PlayerBar'
import QueuePanel from './components/QueuePanel'
import { FOCUS_SEARCH_EVENT } from './components/SearchBox'
import Sidebar from './components/Sidebar'
import ToastStack from './components/ToastStack'
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts'
import { useLibrary } from './hooks/useLibrary'
import { usePersistentState } from './hooks/usePersistentState'
import { usePlayer } from './hooks/usePlayer'
import { useSystemMediaControls } from './hooks/useSystemMediaControls'
import { useToasts } from './hooks/useToasts'
import type { LibraryItem, View } from './types'
import { albumKey, groupAlbums, groupArtists, primaryArtist, type Album, type Artist } from './utils/library'
import AlbumView from './views/AlbumView'
import AlbumsView from './views/AlbumsView'
import ArtistView from './views/ArtistView'
import ArtistsView from './views/ArtistsView'
import SongsView from './views/SongsView'
import type { SongHandlers } from './views/shared'

// ========================================
// APP
// Chỉ ghép layout + nối hook với component. Logic nằm ở hooks/ và services/.
//
// ┌──────────┬──────────────────────┬────────────┐
// │ Sidebar  │ View hiện tại        │ QueuePanel │
// │          │ (Songs / Albums ...) │ (bật / tắt)│
// ├──────────┴──────────────────────┴────────────┤
// │ PlayerBar                                    │
// └──────────────────────────────────────────────┘
// ========================================

interface SongMenu {
  song: LibraryItem
  x: number
  y: number
}

// Chỉ nhớ màn hình gốc giữa các lần mở app (không nhớ album / nghệ sĩ cụ thể)
type TopView = Extract<View, { name: 'songs' | 'albums' | 'artists' }>

function isTopView(value: unknown): value is TopView {
  const name = (value as { name?: unknown } | null)?.name

  return name === 'songs' || name === 'albums' || name === 'artists'
}

function App(): React.JSX.Element {
  const { toasts, notify, dismiss } = useToasts()
  const library = useLibrary(notify)
  const player = usePlayer(library.songs, library.loaded, notify)

  const [pickerFilePath, setPickerFilePath] = useState<string | null>(null)
  const [queueOpen, setQueueOpen] = useState(false)
  const [songMenu, setSongMenu] = useState<SongMenu | null>(null)
  const [dragging, setDragging] = useState(false)

  // ========================================
  // 1. NAVIGATION
  // ========================================

  const [topView, setTopView] = usePersistentState<TopView>('view', { name: 'songs' }, isTopView)

  // Lịch sử trong phiên: [màn hình gốc, ...các trang chi tiết đã mở]
  const [history, setHistory] = useState<View[]>([topView])
  const view = history[history.length - 1]

  const navigateTop = useCallback(
    (next: View): void => {
      if (isTopView(next)) setTopView(next)
      setHistory([next])
    },
    [setTopView]
  )

  const openView = useCallback((next: View): void => {
    setHistory((current) => [...current, next])
  }, [])

  const goBack = useCallback((): void => {
    setHistory((current) => (current.length > 1 ? current.slice(0, -1) : current))
  }, [])

  // Alt + ← và nút Back trên chuột
  useEffect(() => {
    const handleKey = (event: KeyboardEvent): void => {
      if (event.altKey && event.key === 'ArrowLeft') {
        event.preventDefault()
        goBack()
      }
    }

    const handleMouse = (event: MouseEvent): void => {
      if (event.button === 3) {
        event.preventDefault()
        goBack()
      }
    }

    window.addEventListener('keydown', handleKey)
    window.addEventListener('mouseup', handleMouse)

    return () => {
      window.removeEventListener('keydown', handleKey)
      window.removeEventListener('mouseup', handleMouse)
    }
  }, [goBack])

  const albums = useMemo(() => groupAlbums(library.songs), [library.songs])
  const artists = useMemo(() => groupArtists(library.songs), [library.songs])

  const openAlbum = useCallback((album: Album) => openView({ name: 'album', key: album.key }), [openView])
  const openArtist = useCallback((artist: Artist) => openView({ name: 'artist', artist: artist.name }), [openView])
  const openArtistByName = useCallback((name: string) => openView({ name: 'artist', artist: name }), [openView])

  // ========================================
  // 2. KEYBOARD, MEDIA KEYS
  // ========================================

  const toggleQueue = useCallback(() => setQueueOpen((open) => !open), [])

  // Ctrl+F: trang chi tiết không có ô tìm kiếm → về Songs rồi focus
  const focusSearch = useCallback((): void => {
    const hasSearch = history[history.length - 1].name !== 'album' && history[history.length - 1].name !== 'artist'

    if (!hasSearch) navigateTop({ name: 'songs' })

    requestAnimationFrame(() => window.dispatchEvent(new Event(FOCUS_SEARCH_EVENT)))
  }, [history, navigateTop])

  useSystemMediaControls(player)
  useKeyboardShortcuts(player, { toggleQueue, focusSearch })

  // ========================================
  // 3. DRAG & DROP IMPORT
  // ========================================

  const { importDropped } = library
  const dragDepth = useRef(0)

  useEffect(() => {
    // Chỉ phản ứng khi kéo FILE từ ngoài vào (không phải kéo bài trong panel hàng đợi)
    const hasFiles = (event: DragEvent): boolean =>
      event.dataTransfer?.types.includes('Files') === true

    const handleEnter = (event: DragEvent): void => {
      if (!hasFiles(event)) return

      dragDepth.current++
      setDragging(true)
    }

    const handleLeave = (event: DragEvent): void => {
      if (!hasFiles(event)) return

      dragDepth.current = Math.max(0, dragDepth.current - 1)
      if (dragDepth.current === 0) setDragging(false)
    }

    const handleOver = (event: DragEvent): void => {
      if (!hasFiles(event)) return

      // Bắt buộc: không preventDefault thì Chromium mở file thay vì cho thả
      event.preventDefault()
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy'
    }

    const handleDrop = (event: DragEvent): void => {
      if (!hasFiles(event)) return

      event.preventDefault()
      dragDepth.current = 0
      setDragging(false)

      const files = Array.from(event.dataTransfer?.files ?? [])

      if (files.length > 0) void importDropped(files)
    }

    window.addEventListener('dragenter', handleEnter)
    window.addEventListener('dragleave', handleLeave)
    window.addEventListener('dragover', handleOver)
    window.addEventListener('drop', handleDrop)

    return () => {
      window.removeEventListener('dragenter', handleEnter)
      window.removeEventListener('dragleave', handleLeave)
      window.removeEventListener('dragover', handleOver)
      window.removeEventListener('drop', handleDrop)
    }
  }, [importDropped])

  // ========================================
  // 4. SONG HANDLERS
  // Tham chiếu ổn định để SongRow (memo) không re-render vô ích
  // ========================================

  const { removeSong, findArtwork, selectArtwork, rejectArtwork } = library
  const { toggleSong, forgetSong } = player
  const currentFilePath = player.currentSong?.filePath ?? null

  const handleRemove = useCallback(
    (song: LibraryItem): void => {
      // Dọn khỏi hàng đợi + dừng nếu đang phát, rồi mới xoá khỏi thư viện
      forgetSong(song.filePath)

      setPickerFilePath((current) => (current === song.filePath ? null : current))

      void removeSong(song.filePath)
    },
    [forgetSong, removeSong]
  )

  const songHandlers: SongHandlers = useMemo(
    () => ({
      onOpenMenu: (song, x, y) => setSongMenu({ song, x, y }),
      onChooseArtwork: (song) => setPickerFilePath(song.filePath),
      onRetryArtwork: (song) => void findArtwork(song.filePath)
    }),
    [findArtwork]
  )

  const closeMenu = useCallback(() => setSongMenu(null), [])
  const closePicker = useCallback(() => setPickerFilePath(null), [])

  const pickerSong = library.songs.find((song) => song.filePath === pickerFilePath)

  // Menu chuột phải của một bài
  const menuItems = (song: LibraryItem): MenuItem[] => [
    {
      label: song.filePath === currentFilePath && player.isPlaying ? 'Pause' : 'Play',
      onSelect: () => void toggleSong(song),
      disabled: !song.available
    },
    { label: 'Play next', onSelect: () => player.queuePlayNext(song), disabled: !song.available },
    { label: 'Add to queue', onSelect: () => player.queueAdd(song), disabled: !song.available },
    {
      label: 'Go to album',
      onSelect: () => openView({ name: 'album', key: albumKey(song) }),
      separatorBefore: true
    },
    { label: 'Go to artist', onSelect: () => openArtistByName(primaryArtist(song)) },
    {
      label: 'Remove from library',
      onSelect: () => handleRemove(song),
      danger: true,
      separatorBefore: true
    }
  ]

  // ========================================
  // 5. RENDER
  // ========================================

  const renderView = (): React.JSX.Element => {
    switch (view.name) {
      case 'albums':
        return (
          <AlbumsView albums={albums} onOpenAlbum={openAlbum} onPlayAlbum={(album) => player.playAll(album.songs)} />
        )

      case 'album':
        return (
          <AlbumView
            album={albums.find((album) => album.key === view.key)}
            player={player}
            handlers={songHandlers}
            onBack={goBack}
            onOpenArtist={openArtistByName}
          />
        )

      case 'artists':
        return <ArtistsView artists={artists} onOpenArtist={openArtist} />

      case 'artist':
        return (
          <ArtistView
            artist={artists.find((artist) => artist.name.toLowerCase() === view.artist.toLowerCase())}
            player={player}
            handlers={songHandlers}
            onBack={goBack}
            onOpenAlbum={openAlbum}
          />
        )

      default:
        return (
          <SongsView
            songs={library.songs}
            loaded={library.loaded}
            importing={library.importing}
            player={player}
            handlers={songHandlers}
            onImportFiles={() => void library.importFiles()}
            onImportFolder={() => void library.importFolder()}
          />
        )
    }
  }

  return (
    <div className={`app${queueOpen ? ' has-queue' : ''}`}>
      <Sidebar
        view={view}
        counts={{ songs: library.songs.length, albums: albums.length, artists: artists.length }}
        importProgress={library.importProgress}
        onNavigate={navigateTop}
      />

      {/* key: đổi màn hình → cuộn về đầu, ô tìm kiếm trống */}
      <main className="content" key={history.length + view.name}>
        {renderView()}
      </main>

      {queueOpen && <QueuePanel player={player} onClose={toggleQueue} />}

      <PlayerBar player={player} queueOpen={queueOpen} onToggleQueue={toggleQueue} />

      {songMenu && (
        <ContextMenu x={songMenu.x} y={songMenu.y} items={menuItems(songMenu.song)} onClose={closeMenu} />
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

      {dragging && <DropOverlay />}

      <ToastStack toasts={toasts} onDismiss={dismiss} />
    </div>
  )
}

export default App
