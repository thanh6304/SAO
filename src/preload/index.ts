import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'

// Custom APIs for renderer
const api = {
  system: {
    ping: (): Promise<string> => ipcRenderer.invoke('system:ping')
  },

  music: {
  openFiles: (): Promise<string[]> =>
    ipcRenderer.invoke('music:open-files'),

  getMetadata: (filePath: string) =>
    ipcRenderer.invoke('music:get-metadata', filePath),

  getAudioSource: (filePath: string): Promise<string> =>
    ipcRenderer.invoke('music:get-audio-source', filePath),

  searchOnlineArtwork: (
  title: string,
  artist: string
  ): Promise<string | null> =>
  ipcRenderer.invoke(
    'music:search-online-artwork',
    title,
    artist
  ) 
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
