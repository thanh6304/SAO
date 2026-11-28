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

interface SAOApi {
  system: {
    ping: () => Promise<string>
    openDataFolder: () => Promise<void>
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
    chooseArtwork: (filePaths: string[]) => Promise<CustomArtworkResult>
    editSongs: (filePaths: string[], changes: SongEdit) => Promise<LibrarySong[]>
    sync: () => Promise<LibraryChanges>
    locate: (filePath: string) => Promise<LocateResult>
    onChanged: (listener: (changes: LibraryChanges) => void) => () => void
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

  folders: {
    get: () => Promise<WatchedFolder[]>
    add: () => Promise<ImportResult>
    remove: (folder: string) => Promise<WatchedFolder[]>
  }

  files: {
    takeOpened: () => Promise<OpenedFiles>
    onOpened: (listener: () => void) => () => void
  }

  links: {
    add: (input: string) => Promise<AddLinkResult>
    setDuration: (filePath: string, duration: number) => Promise<void>
    openExternal: (filePath: string) => Promise<void>
  }

  sync: {
    getConfig: () => Promise<SyncConfigView>
    connect: (
      input: { endpoint: string; bucket: string; keyId: string; secretKey: string }
    ) => Promise<SyncConnectResult>
    disconnect: () => Promise<void>
    chooseFolder: () => Promise<SyncConfigView>
    run: () => Promise<SyncRunResult>
    cancel: () => Promise<void>
    onProgress: (listener: (progress: SyncProgress) => void) => () => void
  }

  lyrics: {
    get: (filePath: string) => Promise<Lyrics | null>
  }

  data: {
    choose: () => Promise<DataMoveResult>
    reset: () => Promise<DataMoveResult>
  }

  settings: {
    get: () => Promise<SettingsInfo>
    set: (patch: Partial<AppSettings>) => Promise<AppSettings>
  }

  playback: {
    get: () => Promise<PlaybackSnapshot | null>
    save: (snapshot: PlaybackSnapshot) => Promise<void>
    saveOnExit: (snapshot: PlaybackSnapshot) => void
  }

  player: {
    setMini: (mini: boolean) => void
    onMiniChanged: (listener: (mini: boolean) => void) => () => void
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
