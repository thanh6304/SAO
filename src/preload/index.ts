import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'

import type { ArtworkLookupResult, SongMetadata } from '../shared/types'

// Custom APIs for renderer
const api = {
  system: {
    ping: (): Promise<string> => ipcRenderer.invoke('system:ping')
  },

  music: {
    openFiles: (): Promise<string[]> =>
      ipcRenderer.invoke('music:open-files'),

    getMetadata: (filePath: string): Promise<SongMetadata> =>
      ipcRenderer.invoke('music:get-metadata', filePath),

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
