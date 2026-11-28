import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'

import type {
  ArtworkLookupResult,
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
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error('Failed to expose APIs:', error)
  }
} else {
  throw new Error('Context Isolation must be enabled')
}
