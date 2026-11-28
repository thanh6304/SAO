import type {
  AddToPlaylistResult,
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

interface SAOApi {
  system: {
    ping: () => Promise<string>
  }

  library: {
    get: () => Promise<LibrarySong[]>
    import: () => Promise<ImportResult>
    importFolder: () => Promise<ImportResult>
    importDropped: (files: File[]) => Promise<ImportResult>
    onImportProgress: (listener: (progress: ImportProgress | null) => void) => () => void
    refresh: () => Promise<LibrarySong[]>
    remove: (filePaths: string[]) => Promise<string[]>
    setArtwork: (filePath: string, artworkDataUrl: string) => Promise<void>
    rejectArtwork: (filePath: string) => Promise<void>
  }

  music: {
    getAudioSource: (filePath: string) => Promise<string>
    matchArtwork: (filePath: string) => Promise<ArtworkLookupResult>
  }

  playlists: {
    get: () => Promise<PlaylistsState>
    create: (name: string, songs?: string[]) => Promise<Playlist>
    rename: (id: string, name: string) => Promise<Playlist>
    delete: (id: string) => Promise<void>
    addSongs: (id: string, songs: string[]) => Promise<AddToPlaylistResult>
    removeSong: (id: string, filePaths: string | string[]) => Promise<Playlist>
    moveSong: (id: string, from: number, to: number) => Promise<Playlist>
    exportM3u: (id: string) => Promise<boolean>
    importM3u: () => Promise<M3uImportResult | null>
    setLiked: (filePath: string, liked: boolean) => Promise<string[]>
    setLikedMany: (filePaths: string[], liked: boolean) => Promise<string[]>
  }

  stats: {
    get: () => Promise<ListeningStats>
    recordPlay: (filePath: string) => Promise<ListeningStats>
    clearRecent: () => Promise<ListeningStats>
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
