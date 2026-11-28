import type { ArtworkLookupResult, ImportResult, LibrarySong } from '../shared/types'

interface SAOApi {
  system: {
    ping: () => Promise<string>
  }

  library: {
    get: () => Promise<LibrarySong[]>
    import: () => Promise<ImportResult>
    remove: (filePaths: string[]) => Promise<string[]>
    setArtwork: (filePath: string, artworkDataUrl: string) => Promise<void>
    rejectArtwork: (filePath: string) => Promise<void>
  }

  music: {
    getAudioSource: (filePath: string) => Promise<string>
    matchArtwork: (filePath: string) => Promise<ArtworkLookupResult>
  }
}

declare global {
  interface Window {
    api: SAOApi
  }
}

export {}
