import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'

import type { ArtworkLookupResult, ImportResult, LibrarySong } from '../shared/types'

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
