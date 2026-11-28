import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import AddToPlaylistDialog from './components/AddToPlaylistDialog'
import ArtworkPicker from './components/ArtworkPicker'
import ContextMenu, { type MenuItem } from './components/ContextMenu'
import { ConfirmDialog, TextPromptDialog } from './components/Dialog'
import DropOverlay from './components/DropOverlay'
import MiniControls from './components/MiniControls'
import NowPlaying from './components/NowPlaying'
import EditSongsDialog from './components/EditSongsDialog'
import PlayerBar from './components/PlayerBar'
import QueuePanel from './components/QueuePanel'
import SelectionBar from './components/SelectionBar'
import { FOCUS_SEARCH_EVENT } from './components/SearchBox'
import Sidebar from './components/Sidebar'
import ToastStack from './components/ToastStack'
import { useCollections } from './hooks/useCollections'
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts'
import { useLibrary } from './hooks/useLibrary'
import { useOpenedFiles } from './hooks/useOpenedFiles'
import { usePersistentState } from './hooks/usePersistentState'
import { usePlayer } from './hooks/usePlayer'
import { useSettings } from './hooks/useSettings'
import { useSystemMediaControls } from './hooks/useSystemMediaControls'
import { useLanguage, useT } from './hooks/useT'
import { useToasts } from './hooks/useToasts'
import type { Playlist, SettingsInfo } from '../../shared/types'
import { audioService } from './services/audioService'
import { isYouTubeSong } from '../../shared/youtube'
import { emptySelection, orderedSelection, pruneSelection, type Selection } from './services/selection'
import type { LibraryItem, View } from './types'
import { albumKey, groupAlbums, groupArtists, primaryArtist, type Album, type Artist } from './utils/library'
import AlbumView from './views/AlbumView'
import AlbumsView from './views/AlbumsView'
import ArtistView from './views/ArtistView'
import ArtistsView from './views/ArtistsView'
import LikedView from './views/LikedView'
import PlaylistView from './views/PlaylistView'
import RecentView from './views/RecentView'
import SettingsView from './views/SettingsView'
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

// Hộp thoại đang mở
type DialogState =
  | { kind: 'create'; songs: string[] }
  | { kind: 'rename'; playlist: Playlist }
  | { kind: 'delete'; playlist: Playlist }
  | { kind: 'add'; songs: string[] }
  | { kind: 'remove'; songs: string[] }
  | { kind: 'add-link' }
  | { kind: 'edit'; songs: LibraryItem[] }

// Chỉ nhớ màn hình gốc giữa các lần mở app (không nhớ album / nghệ sĩ cụ thể)
type TopView = Extract<View, { name: 'songs' | 'albums' | 'artists' }>

function isTopView(value: unknown): value is TopView {
  const name = (value as { name?: unknown } | null)?.name

  return name === 'songs' || name === 'albums' || name === 'artists'
}

interface AppProps {
  // Đọc trước lần vẽ đầu (main.tsx) → đúng ngôn ngữ ngay từ khung hình đầu tiên
  initialSettings: SettingsInfo
}

function App({ initialSettings }: AppProps): React.JSX.Element {
  const t = useT()
  const language = useLanguage()
  const { toasts, notify, dismiss } = useToasts()
  const settings = useSettings(initialSettings, notify)
  const library = useLibrary(
    notify,
    settings.info.settings.onlineArtwork && !settings.info.onlineArtworkForcedOff
  )
  const collections = useCollections(notify)
  const player = usePlayer(
    library.songs,
    library.loaded,
    notify,
    collections.recordPlay,
    settings.info.settings
  )

  const [pickerFilePath, setPickerFilePath] = useState<string | null>(null)
  const [queueOpen, setQueueOpen] = useState(false)
  const [nowPlayingOpen, setNowPlayingOpen] = useState(false)
  const toggleNowPlaying = useCallback(() => setNowPlayingOpen((open) => !open), [])
  const [mini, setMini] = useState(false)

  // Đóng màn hình đang phát thì cũng rời chế độ mini
  const closeNowPlaying = useCallback(() => {
    setNowPlayingOpen(false)
    window.api.player.setMini(false)
  }, [])

  useEffect(() => window.api.player.onMiniChanged(setMini), [])
  const [songMenu, setSongMenu] = useState<SongMenu | null>(null)
  const [dragging, setDragging] = useState(false)
  const [dialog, setDialog] = useState<DialogState | null>(null)

  // Chọn nhiều bài. `list` = thứ tự hiển thị lúc chọn (thao tác theo đúng thứ tự người dùng thấy)
  const [selectionState, setSelectionState] = useState<{ selection: Selection; list: readonly string[] }>({
    selection: emptySelection,
    list: []
  })

  const clearSelection = useCallback(() => setSelectionState({ selection: emptySelection, list: [] }), [])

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
      clearSelection()
    },
    [setTopView, clearSelection]
  )

  const openView = useCallback((next: View): void => {
    setHistory((current) => [...current, next])
    clearSelection()
  }, [clearSelection])

  const goBack = useCallback((): void => {
    setHistory((current) => (current.length > 1 ? current.slice(0, -1) : current))
    clearSelection()
  }, [clearSelection])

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
  const songsByPath = useMemo(() => new Map(library.songs.map((song) => [song.filePath, song])), [library.songs])

  // Bài đã bị xoá khỏi thư viện thì tự rời khỏi selection (tính khi render, không cần effect)
  const selection = useMemo(
    () => pruneSelection(selectionState.selection, (filePath) => songsByPath.has(filePath)),
    [selectionState.selection, songsByPath]
  )

  // Các bài đang chọn, theo thứ tự hiển thị
  const selectedSongs = useMemo(
    () => orderedSelection(selection, selectionState.list)
      .map((filePath) => songsByPath.get(filePath))
      .filter((song): song is LibraryItem => song !== undefined),
    [selection, selectionState.list, songsByPath]
  )
  const artists = useMemo(() => groupArtists(library.songs), [library.songs])

  const openAlbum = useCallback((album: Album) => openView({ name: 'album', key: album.key }), [openView])
  const openArtist = useCallback((artist: Artist) => openView({ name: 'artist', artist: artist.name }), [openView])
  const openArtistByName = useCallback((name: string) => openView({ name: 'artist', artist: name }), [openView])

  // ========================================
  // 2. KEYBOARD, MEDIA KEYS
  // ========================================

  const toggleQueue = useCallback(() => setQueueOpen((open) => !open), [])

  // Ctrl+F: chỉ Songs / Albums / Artists có ô tìm kiếm → trang khác thì về Songs rồi focus
  const focusSearch = useCallback((): void => {
    const hasSearch = isTopView(history[history.length - 1])

    if (!hasSearch) navigateTop({ name: 'songs' })

    requestAnimationFrame(() => window.dispatchEvent(new Event(FOCUS_SEARCH_EVENT)))
  }, [history, navigateTop])

  const { toggleLiked } = collections
  const currentPath = player.currentSong?.filePath ?? null

  const toggleLikeCurrent = useCallback((): void => {
    if (currentPath) void toggleLiked(currentPath)
  }, [currentPath, toggleLiked])

  useOpenedFiles(library, player)

  // Bấm phát một MV → mở màn hình đang phát để thấy hình
  const { onVideoStarted } = player

  useEffect(() => onVideoStarted(() => setNowPlayingOpen(true)), [onVideoStarted])

  // Bài từ link chỉ phát được khi trình phát đang hiện (kể cả khi tự chuyển bài)
  useEffect(() => audioService.onNeedsView(() => setNowPlayingOpen(true)), [])

  // Bài đổi đường dẫn (file bị dời / đổi tên) → hàng đợi, playlist, lượt nghe đổi theo
  const { onRelocated } = library
  const { remapSongs } = player
  const { reload: reloadCollections } = collections

  useEffect(
    () =>
      onRelocated((moves) => {
        remapSongs(moves)
        reloadCollections()
      }),
    [onRelocated, remapSongs, reloadCollections]
  )

  useSystemMediaControls(player)
  useKeyboardShortcuts(player, { toggleQueue, focusSearch, toggleLikeCurrent, toggleNowPlaying })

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

  const { removeSongs, findArtwork, selectArtwork, rejectArtwork } = library
  const { forgetSongs, setLikedMany } = collections
  const { toggleSong, forgetSongs: forgetInPlayer } = player
  const currentFilePath = player.currentSong?.filePath ?? null

  const removeFromLibrary = useCallback(
    (filePaths: string[]): void => {
      // Dọn khỏi hàng đợi + dừng nếu đang phát, rồi mới xoá khỏi thư viện
      forgetInPlayer(filePaths)

      setPickerFilePath((current) => (current && filePaths.includes(current) ? null : current))

      void removeSongs(filePaths).then((removed) => {
        // Main đã bỏ bài khỏi playlist / Yêu thích / lịch sử → cập nhật bản sao
        if (removed.length > 0) forgetSongs(removed)
      })
    },
    [forgetInPlayer, removeSongs, forgetSongs]
  )

  const handleRemove = useCallback((song: LibraryItem): void => removeFromLibrary([song.filePath]), [removeFromLibrary])

  const songHandlers: SongHandlers = useMemo(
    () => ({
      liked: collections.liked,
      selection,
      onSelectionChange: (next, list) => setSelectionState({ selection: next, list }),
      onToggleLike: (song) => void toggleLiked(song.filePath),
      onOpenMenu: (song, x, y) => {
        // Chuột phải vào bài KHÔNG nằm trong nhóm đang chọn → chỉ thao tác trên bài đó
        if (!selection.paths.has(song.filePath)) clearSelection()
        setSongMenu({ song, x, y })
      },
      onChooseArtwork: (song) => setPickerFilePath(song.filePath),
      onRetryArtwork: (song) => void findArtwork(song.filePath)
    }),
    [findArtwork, collections.liked, toggleLiked, selection, clearSelection]
  )

  const closeMenu = useCallback(() => setSongMenu(null), [])
  const closePicker = useCallback(() => setPickerFilePath(null), [])

  const pickerSong = library.songs.find((song) => song.filePath === pickerFilePath)

  // ========================================
  // PLAYLIST ACTIONS
  // ========================================

  const closeDialog = useCallback(() => setDialog(null), [])

  const importPlaylist = async (): Promise<void> => {
    const result = await collections.importPlaylist()

    if (!result) return

    // M3U có thể kéo theo bài chưa có trong thư viện
    library.addImported(result.import.added)

    if (result.playlist) navigateTop({ name: 'playlist', id: result.playlist.id })
  }

  const createPlaylist = async (name: string, songs: string[]): Promise<void> => {
    const playlist = await collections.createPlaylist(name, songs)

    if (!playlist) return

    // Tạo từ sidebar (playlist trống) → mở luôn; tạo kèm bài từ menu → chỉ báo
    if (songs.length === 0) {
      navigateTop({ name: 'playlist', id: playlist.id })
    } else {
      notify(t.toast.playlistCreated(playlist.name, playlist.songs.length), 'info')
    }
  }

  const deletePlaylist = async (playlist: Playlist): Promise<void> => {
    const deleted = await collections.deletePlaylist(playlist.id)

    // Đang xem playlist vừa xoá → về Songs
    if (deleted && view.name === 'playlist' && view.id === playlist.id) {
      navigateTop({ name: 'songs' })
    }
  }

  // ========================================
  // SELECTION ACTIONS
  // ========================================

  const selectedPaths = selectedSongs.map((song) => song.filePath)
  const allSelectedLiked =
    selectedSongs.length > 0 && selectedSongs.every((song) => collections.liked.has(song.filePath))

  const toggleLikeSelected = (): void => {
    if (allSelectedLiked) void setLikedMany(selectedPaths, false)
    else void setLikedMany(selectedPaths.filter((filePath) => !collections.liked.has(filePath)), true)
  }

  // Xoá nhiều bài: hỏi lại trước (khó hoàn tác — mất playlist, lượt nghe của các bài đó)
  const confirmRemoveSelected = (): void => {
    if (selectedPaths.length === 1) {
      removeFromLibrary(selectedPaths)
      clearSelection()
    } else {
      setDialog({ kind: 'remove', songs: selectedPaths })
    }
  }

  const removeSelectedFromPlaylist = (): void => {
    if (view.name !== 'playlist') return

    void collections.removeFromPlaylist(view.id, selectedPaths)
    clearSelection()
  }

  // Thả bài vào Liked Songs / playlist ở thanh bên trái
  const handleDropSongs = (target: { kind: 'liked' } | { kind: 'playlist'; id: string }, filePaths: string[]): void => {
    const songs = filePaths.filter((filePath) => songsByPath.has(filePath))

    if (target.kind === 'liked') void setLikedMany(songs, true)
    else void collections.addToPlaylist(target.id, songs)
  }

  // Menu chuột phải cho cả nhóm đang chọn
  const selectionMenuItems = (): MenuItem[] => [
    { label: t.menu.playSongs(selectedSongs.length), onSelect: () => player.playAll(selectedSongs) },
    { label: t.menu.playNext, onSelect: () => player.queuePlayNext(selectedSongs) },
    { label: t.menu.addToQueue, onSelect: () => player.queueAdd(selectedSongs) },
    {
      label: allSelectedLiked ? t.menu.removeFromLiked : t.menu.addToLiked,
      onSelect: toggleLikeSelected,
      separatorBefore: true
    },
    { label: t.menu.addToPlaylist, onSelect: () => setDialog({ kind: 'add', songs: selectedPaths }) },
    ...(view.name === 'playlist' ? [{ label: t.menu.removeFromThisPlaylist, onSelect: removeSelectedFromPlaylist }] : []),
    { label: t.edit.menuMany(selectedSongs.length), onSelect: () => setDialog({ kind: 'edit', songs: selectedSongs }) },
    {
      label: t.menu.changeArtworkMany(selectedSongs.length),
      onSelect: () => void library.chooseCustomArtwork(selectedPaths),
      separatorBefore: true
    },
    {
      label: t.menu.removeSongsFromLibrary(selectedSongs.length),
      onSelect: confirmRemoveSelected,
      danger: true,
      separatorBefore: true
    }
  ]

  // Menu chuột phải của một bài
  const menuItems = (song: LibraryItem): MenuItem[] => selection.paths.size > 1 && selection.paths.has(song.filePath)
    ? selectionMenuItems()
    : [
      {
        label: song.filePath === currentFilePath && player.isPlaying ? t.common.pause : t.common.play,
        onSelect: () => void toggleSong(song),
        disabled: !song.available
      },
      { label: t.menu.playNext, onSelect: () => player.queuePlayNext(song), disabled: !song.available },
      { label: t.menu.addToQueue, onSelect: () => player.queueAdd(song), disabled: !song.available },
      {
        label: collections.liked.has(song.filePath) ? t.menu.removeFromLiked : t.menu.addToLiked,
        onSelect: () => void toggleLiked(song.filePath),
        separatorBefore: true
      },
      { label: t.menu.addToPlaylist, onSelect: () => setDialog({ kind: 'add', songs: [song.filePath] }) },
      ...(view.name === 'playlist'
        ? [{
          label: t.menu.removeFromThisPlaylist,
          onSelect: () => void collections.removeFromPlaylist(view.id, song.filePath)
        }]
        : []),
      { label: t.edit.menu, onSelect: () => setDialog({ kind: 'edit', songs: [song] }) },
      { label: t.menu.changeArtwork, onSelect: () => void library.chooseCustomArtwork([song.filePath]) },
      ...(isYouTubeSong(song.filePath)
        ? [
          { label: t.youtube.openOnYouTube, onSelect: () => void window.api.links.openExternal(song.filePath) }
        ]
        : []),
      ...(song.available || isYouTubeSong(song.filePath)
        ? []
        : [{ label: t.menu.locateFile, onSelect: () => void library.locateSong(song.filePath) }]),
      {
        label: t.menu.goToAlbum,
        onSelect: () => openView({ name: 'album', key: albumKey(song) }),
        separatorBefore: true
      },
      { label: t.menu.goToArtist, onSelect: () => openArtistByName(primaryArtist(song)) },
      {
        label: t.menu.removeFromLibrary,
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

      case 'liked':
        return (
          <LikedView
            likedOrder={collections.likedOrder}
            songsByPath={songsByPath}
            player={player}
            handlers={songHandlers}
          />
        )

      case 'recent':
        return (
          <RecentView
            stats={collections.stats}
            songsByPath={songsByPath}
            player={player}
            handlers={songHandlers}
            onClearHistory={() => void collections.clearRecent()}
          />
        )

      case 'playlist':
        return (
          <PlaylistView
            playlist={collections.playlists.find((playlist) => playlist.id === view.id)}
            songsByPath={songsByPath}
            player={player}
            handlers={songHandlers}
            onBack={goBack}
            onRename={(playlist) => setDialog({ kind: 'rename', playlist })}
            onDelete={(playlist) => setDialog({ kind: 'delete', playlist })}
            onExport={(playlist) => void collections.exportPlaylist(playlist.id)}
            onMove={(playlist, from, to) => void collections.movePlaylistSong(playlist.id, from, to)}
          />
        )

      case 'settings':
        return (
          <SettingsView
            settings={settings}
            songCount={library.songs.length}
            onAddFolder={library.addWatchedFolder}
            onRescan={library.syncFolders}
            onDownloaded={library.addImported}
            notify={notify}
          />
        )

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
            onAddLink={() => setDialog({ kind: 'add-link' })}
          />
        )
    }
  }

  return (
    <div className={`app${mini ? ' is-mini' : ''}${nowPlayingOpen && player.currentSong && isYouTubeSong(player.currentSong.filePath) ? ' has-youtube' : ''}${queueOpen ? ' has-queue' : ''}${selectedSongs.length > 0 ? ' has-selection' : ''}`}>
      <Sidebar
        view={view}
        counts={{
          songs: library.songs.length,
          albums: albums.length,
          artists: artists.length,
          liked: collections.likedOrder.length
        }}
        playlists={collections.playlists}
        importProgress={library.importProgress}
        onNavigate={navigateTop}
        onCreatePlaylist={() => setDialog({ kind: 'create', songs: [] })}
        onImportPlaylist={() => void importPlaylist()}
        onDropSongs={handleDropSongs}
      />

      {/* key: đổi màn hình → cuộn về đầu, ô tìm kiếm trống. Đổi ngôn ngữ cũng dựng lại:
          vài giá trị tính sẵn trong useMemo (cột "Đã nghe", nhóm "Unknown album"...) đọc chuỗi lúc tính. */}
      <main className="content" key={`${history.length}:${view.name}:${language}`}>
        {renderView()}

        {selectedSongs.length > 0 && (
          <SelectionBar
            count={selectedSongs.length}
            allLiked={allSelectedLiked}
            inPlaylist={view.name === 'playlist'}
            onPlay={() => player.playAll(selectedSongs)}
            onPlayNext={() => player.queuePlayNext(selectedSongs)}
            onAddToQueue={() => player.queueAdd(selectedSongs)}
            onAddToPlaylist={() => setDialog({ kind: 'add', songs: selectedPaths })}
            onToggleLike={toggleLikeSelected}
            onRemoveFromPlaylist={removeSelectedFromPlaylist}
            onRemoveFromLibrary={confirmRemoveSelected}
            onClear={clearSelection}
          />
        )}
      </main>

      {queueOpen && <QueuePanel player={player} onClose={toggleQueue} />}

      {nowPlayingOpen && (
        <NowPlaying
          song={player.currentSong}
          onClose={closeNowPlaying}
          mini={mini}
          controls={<MiniControls player={player} />}
        />
      )}

      <PlayerBar
        player={player}
        queueOpen={queueOpen}
        isLiked={currentPath !== null && collections.liked.has(currentPath)}
        onToggleLike={toggleLikeCurrent}
        onToggleQueue={toggleQueue}
        onToggleNowPlaying={toggleNowPlaying}
      />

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

      {dialog?.kind === 'add-link' && (
        <TextPromptDialog
          title={t.youtube.addTitle}
          label={t.youtube.linkLabel}
          confirmLabel={t.youtube.save}
          maxLength={2000}
          onConfirm={(link) => void library.addLink(link)}
          onClose={closeDialog}
        />
      )}

      {dialog?.kind === 'edit' && (
        <EditSongsDialog
          songs={dialog.songs}
          onSave={(changes) => library.editSongs(dialog.songs.map((song) => song.filePath), changes)}
          onClose={closeDialog}
        />
      )}

      {dialog?.kind === 'create' && (
        <TextPromptDialog
          title={t.dialogs.newPlaylist}
          label={t.common.name}
          initialValue={t.playlist.defaultName(collections.playlists.length + 1)}
          confirmLabel={t.common.create}
          onConfirm={(name) => void createPlaylist(name, dialog.songs)}
          onClose={closeDialog}
        />
      )}

      {dialog?.kind === 'rename' && (
        <TextPromptDialog
          title={t.dialogs.renamePlaylist}
          label={t.common.name}
          initialValue={dialog.playlist.name}
          confirmLabel={t.common.save}
          onConfirm={(name) => void collections.renamePlaylist(dialog.playlist.id, name)}
          onClose={closeDialog}
        />
      )}

      {dialog?.kind === 'delete' && (
        <ConfirmDialog
          title={t.dialogs.deletePlaylist}
          message={t.dialogs.deletePlaylistMessage(dialog.playlist.name)}
          confirmLabel={t.common.delete}
          danger
          onConfirm={() => void deletePlaylist(dialog.playlist)}
          onClose={closeDialog}
        />
      )}

      {dialog?.kind === 'remove' && (
        <ConfirmDialog
          title={t.dialogs.removeSongs(dialog.songs.length)}
          message={t.dialogs.removeSongsMessage}
          confirmLabel={t.common.remove}
          danger
          onConfirm={() => {
            removeFromLibrary(dialog.songs)
            clearSelection()
          }}
          onClose={closeDialog}
        />
      )}

      {dialog?.kind === 'add' && (
        <AddToPlaylistDialog
          songCount={dialog.songs.length}
          playlists={collections.playlists}
          onAdd={(id) => void collections.addToPlaylist(id, dialog.songs)}
          onCreate={(name) => void createPlaylist(name, dialog.songs)}
          onClose={closeDialog}
        />
      )}

      {dragging && <DropOverlay />}

      <ToastStack toasts={toasts} onDismiss={dismiss} />
    </div>
  )
}

export default App
