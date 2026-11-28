import type {
  ArtworkLookupResult,
  ImportProgress,
  ImportResult,
  LibrarySong,
  PlaybackSnapshot,
  PlayerCommand,
  PlayerStatus
} from '../shared/types'

interface SAOApi {
  system: {
    ping: () => Promise<string>
  }

  library: {
    get: () => Promise<LibrarySong[]>
    import: () => Promise<ImportResult>
    importFolder: () => Promise<ImportResult>
    importDropped: (files: File[]) => Promise<ImportResult>
    onImportProgress: (listener: (progress: ImportProgress) => void) => () => void
    refresh: () => Promise<LibrarySong[]>
    remove: (filePaths: string[]) => Promise<string[]>
    setArtwork: (filePath: string, artworkDataUrl: string) => Promise<void>
    rejectArtwork: (filePath: string) => Promise<void>
  }

  music: {
    getAudioSource: (filePath: string) => Promise<string>
    matchArtwork: (filePath: string) => Promise<ArtworkLookupResult>
  }

  playback: {
    get: () => Promise<PlaybackSnapshot | null>
    save: (snapshot: PlaybackSnapshot) => Promise<void>
    saveOnExit: (snapshot: PlaybackSnapshot) => void
  }

  player: {
    reportStatus: (status: PlayerStatus) => void
    onCommand: (listener: (command: PlayerCommand) => void) => () => void
  }
}

declare global {
  interface Window {
    api: SAOApi
  }
}

export {}
