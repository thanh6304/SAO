import { contextBridge, ipcRenderer, webUtils } from 'electron'

import type {
  AddToPlaylistResult,
  AppSettings,
  CustomArtworkResult,
  DataMoveResult,
  AddLinkResult,
  SyncConfigView,
  SyncConnectResult,
  SyncProgress,
  SyncRunResult,
  SongEdit,
  Lyrics,
  LibraryChanges,
  LocateResult,
  OpenedFiles,
  WatchedFolder,
  SettingsInfo,
  ArtworkLookupResult,
  ListeningStats,
  M3uImportResult,
  Playlist,
  PlaylistsState,
  ImportProgress,
  ImportResult,
  LibrarySong,
  PlaybackSnapshot,
  PlayerCommand,
  PlayerStatus
} from '../shared/types'

const PLAYER_COMMANDS: PlayerCommand[] = ['toggle', 'previous', 'next']

// Custom APIs for renderer
const api = {
  system: {
    ping: (): Promise<string> => ipcRenderer.invoke('system:ping'),

    openDataFolder: (): Promise<void> => ipcRenderer.invoke('system:open-data-folder')
  },

  library: {
    get: (): Promise<LibrarySong[]> =>
      ipcRenderer.invoke('library:get'),

    import: (): Promise<ImportResult> =>
      ipcRenderer.invoke('library:import'),

    importFolder: (): Promise<ImportResult> =>
      ipcRenderer.invoke('library:import-folder'),

    // Nhận object File THẬT từ sự kiện thả. Đường dẫn được lấy ở đây (preload) bằng
    // webUtils — trang web không tự tạo được File trỏ tới ổ đĩa, nên không giả mạo được.
    importDropped: (files: File[]): Promise<ImportResult> => {
      const paths = files
        .map((file) => webUtils.getPathForFile(file))
        .filter((filePath) => filePath.length > 0)

      return ipcRenderer.invoke('library:import-dropped', paths)
    },

    // Theo dõi tiến độ import. Trả về hàm huỷ đăng ký.
    onImportProgress: (listener: (progress: ImportProgress | null) => void): (() => void) => {
      const handler = (_: Electron.IpcRendererEvent, progress: ImportProgress | null): void => listener(progress)

      ipcRenderer.on('library:import-progress', handler)

      return () => {
        ipcRenderer.removeListener('library:import-progress', handler)
      }
    },

    // Đọc lại các file đã bị sửa tag bằng app khác. Trả về các bài thay đổi.
    refresh: (): Promise<LibrarySong[]> =>
      ipcRenderer.invoke('library:refresh'),

    remove: (filePaths: string[]): Promise<string[]> =>
      ipcRenderer.invoke('library:remove', filePaths),

    setArtwork: (filePath: string, artworkDataUrl: string): Promise<void> =>
      ipcRenderer.invoke('library:set-artwork', filePath, artworkDataUrl),

    rejectArtwork: (filePath: string): Promise<void> =>
      ipcRenderer.invoke('library:reject-artwork', filePath),

    // Main tự mở hộp thoại chọn ảnh — trang không gửi đường dẫn ảnh
    chooseArtwork: (filePaths: string[]): Promise<CustomArtworkResult> =>
      ipcRenderer.invoke('library:choose-artwork', filePaths),

    editSongs: (filePaths: string[], changes: SongEdit): Promise<LibrarySong[]> =>
      ipcRenderer.invoke('library:edit-songs', filePaths, changes),

    // Quét lại thư mục theo dõi
    sync: (): Promise<LibraryChanges> =>
      ipcRenderer.invoke('library:sync'),

    // Main tự mở hộp thoại chọn file mới
    locate: (filePath: string): Promise<LocateResult> =>
      ipcRenderer.invoke('library:locate', filePath),

    onChanged: (listener: (changes: LibraryChanges) => void): (() => void) => {
      const handler = (_: Electron.IpcRendererEvent, changes: LibraryChanges): void => listener(changes)

      ipcRenderer.on('library:changed', handler)

      return () => {
        ipcRenderer.removeListener('library:changed', handler)
      }
    }
  },

  music: {
    getAudioSource: (filePath: string): Promise<string> =>
      ipcRenderer.invoke('music:get-audio-source', filePath),

    matchArtwork: (filePath: string): Promise<ArtworkLookupResult> =>
      ipcRenderer.invoke('music:match-artwork', filePath)
  },

  playlists: {
    get: (): Promise<PlaylistsState> =>
      ipcRenderer.invoke('playlists:get'),

    create: (name: string, songs?: string[]): Promise<Playlist> =>
      ipcRenderer.invoke('playlists:create', name, songs),

    rename: (id: string, name: string): Promise<Playlist> =>
      ipcRenderer.invoke('playlists:rename', id, name),

    delete: (id: string): Promise<void> =>
      ipcRenderer.invoke('playlists:delete', id),

    addSongs: (id: string, songs: string[]): Promise<AddToPlaylistResult> =>
      ipcRenderer.invoke('playlists:add-songs', id, songs),

    removeSong: (id: string, filePaths: string | string[]): Promise<Playlist> =>
      ipcRenderer.invoke('playlists:remove-song', id, filePaths),

    moveSong: (id: string, from: number, to: number): Promise<Playlist> =>
      ipcRenderer.invoke('playlists:move-song', id, from, to),

    exportM3u: (id: string): Promise<boolean> =>
      ipcRenderer.invoke('playlists:export-m3u', id),

    importM3u: (): Promise<M3uImportResult | null> =>
      ipcRenderer.invoke('playlists:import-m3u'),

    setLiked: (filePath: string, liked: boolean): Promise<string[]> =>
      ipcRenderer.invoke('liked:set', filePath, liked),

    setLikedMany: (filePaths: string[], liked: boolean): Promise<string[]> =>
      ipcRenderer.invoke('liked:set-many', filePaths, liked)
  },

  stats: {
    get: (): Promise<ListeningStats> =>
      ipcRenderer.invoke('stats:get'),

    recordPlay: (filePath: string): Promise<ListeningStats> =>
      ipcRenderer.invoke('stats:record-play', filePath),

    clearRecent: (): Promise<ListeningStats> =>
      ipcRenderer.invoke('stats:clear-recent')
  },

  folders: {
    get: (): Promise<WatchedFolder[]> =>
      ipcRenderer.invoke('folders:get'),

    // Main tự mở hộp thoại chọn thư mục — trang không gửi đường dẫn thư mục mới
    add: (): Promise<ImportResult> =>
      ipcRenderer.invoke('folders:add'),

    remove: (folder: string): Promise<WatchedFolder[]> =>
      ipcRenderer.invoke('folders:remove', folder)
  },

  // File được mở bằng app (double-click trong File Explorer)
  files: {
    takeOpened: (): Promise<OpenedFiles> =>
      ipcRenderer.invoke('files:take-opened'),

    onOpened: (listener: () => void): (() => void) => {
      const handler = (): void => listener()

      ipcRenderer.on('files:opened', handler)

      return () => {
        ipcRenderer.removeListener('files:opened', handler)
      }
    }
  },

  // Bài từ link YouTube. Trang chỉ gửi chữ người dùng dán; main tự dựng địa chỉ
  links: {
    add: (input: string): Promise<AddLinkResult> =>
      ipcRenderer.invoke('links:add', input),

    setDuration: (filePath: string, duration: number): Promise<void> =>
      ipcRenderer.invoke('links:set-duration', filePath, duration),

    openExternal: (filePath: string): Promise<void> =>
      ipcRenderer.invoke('links:open', filePath)
  },

  // Đồng bộ online. Khoá bí mật chỉ gửi đi, không có hàm nào đọc lại
  sync: {
    getConfig: (): Promise<SyncConfigView> =>
      ipcRenderer.invoke('sync:get-config'),

    connect: (
      input: { endpoint: string; bucket: string; keyId: string; secretKey: string }
    ): Promise<SyncConnectResult> =>
      ipcRenderer.invoke('sync:connect', input),

    disconnect: (): Promise<void> =>
      ipcRenderer.invoke('sync:disconnect'),

    chooseFolder: (): Promise<SyncConfigView> =>
      ipcRenderer.invoke('sync:choose-folder'),

    run: (): Promise<SyncRunResult> =>
      ipcRenderer.invoke('sync:run'),

    cancel: (): Promise<void> =>
      ipcRenderer.invoke('sync:cancel'),

    onProgress: (listener: (progress: SyncProgress) => void): (() => void) => {
      const handler = (_: Electron.IpcRendererEvent, progress: SyncProgress): void => listener(progress)

      ipcRenderer.on('sync:progress', handler)

      return () => {
        ipcRenderer.removeListener('sync:progress', handler)
      }
    }
  },

  lyrics: {
    get: (filePath: string): Promise<Lyrics | null> =>
      ipcRenderer.invoke('lyrics:get', filePath)
  },

  // Đổi nơi lưu dữ liệu: main mở hộp thoại và hỏi xác nhận — trang không gửi đường dẫn
  data: {
    choose: (): Promise<DataMoveResult> =>
      ipcRenderer.invoke('data:choose'),

    reset: (): Promise<DataMoveResult> =>
      ipcRenderer.invoke('data:reset')
  },

  settings: {
    get: (): Promise<SettingsInfo> =>
      ipcRenderer.invoke('settings:get'),

    set: (patch: Partial<AppSettings>): Promise<AppSettings> =>
      ipcRenderer.invoke('settings:set', patch)
  },

  playback: {
    get: (): Promise<PlaybackSnapshot | null> =>
      ipcRenderer.invoke('playback:get'),

    save: (snapshot: PlaybackSnapshot): Promise<void> =>
      ipcRenderer.invoke('playback:save', snapshot),

    // Gửi một chiều lúc đóng cửa sổ — main ghi đồng bộ
    saveOnExit: (snapshot: PlaybackSnapshot): void =>
      ipcRenderer.send('playback:save-on-exit', snapshot)
  },

  player: {
    // Cửa sổ mini (video luôn nằm trên cùng)
    setMini: (mini: boolean): void =>
      ipcRenderer.send('window:set-mini', mini),

    onMiniChanged: (listener: (mini: boolean) => void): (() => void) => {
      const handler = (_: Electron.IpcRendererEvent, mini: unknown): void => listener(mini === true)

      ipcRenderer.on('window:mini-changed', handler)

      return () => {
        ipcRenderer.removeListener('window:mini-changed', handler)
      }
    },

    reportStatus: (status: PlayerStatus): void =>
      ipcRenderer.send('player:status', status),

    // Lệnh từ nút taskbar. Trả về hàm huỷ đăng ký.
    onCommand: (listener: (command: PlayerCommand) => void): (() => void) => {
      const handler = (_: Electron.IpcRendererEvent, command: unknown): void => {
        if (PLAYER_COMMANDS.includes(command as PlayerCommand)) {
          listener(command as PlayerCommand)
        }
      }

      ipcRenderer.on('player:command', handler)

      return () => {
        ipcRenderer.removeListener('player:command', handler)
      }
    }
  }
}

// Expose APIs to Renderer
if (process.contextIsolated) {
  try {
    // KHÔNG expose ipcRenderer / electronAPI chung: trang chỉ được gọi đúng các hàm trong `api`.
    // (Bản scaffold từng expose window.electron.ipcRenderer → trang gọi được MỌI kênh IPC.)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error('Failed to expose APIs:', error)
  }
} else {
  throw new Error('Context Isolation must be enabled')
}
