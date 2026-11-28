import { contextBridge, ipcRenderer, webUtils } from 'electron'

import type {
  ArtworkLookupResult,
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
    ping: (): Promise<string> => ipcRenderer.invoke('system:ping')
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
    onImportProgress: (listener: (progress: ImportProgress) => void): (() => void) => {
      const handler = (_: Electron.IpcRendererEvent, progress: ImportProgress): void => listener(progress)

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
      ipcRenderer.invoke('library:reject-artwork', filePath)
  },

  music: {
    getAudioSource: (filePath: string): Promise<string> =>
      ipcRenderer.invoke('music:get-audio-source', filePath),

    matchArtwork: (filePath: string): Promise<ArtworkLookupResult> =>
      ipcRenderer.invoke('music:match-artwork', filePath)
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
