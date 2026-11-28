import type { ArtworkLookupResult, SongMetadata } from '../shared/types'

interface SAOApi {
  system: {
    ping: () => Promise<string>
  }

  music: {
    openFiles: () => Promise<string[]>
    getMetadata: (filePath: string) => Promise<SongMetadata>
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
