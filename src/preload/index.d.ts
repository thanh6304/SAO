interface SongMetadata {
  filePath: string
  fileName: string
  title: string
  artist: string
  album: string
  duration: number | null
  format: string
  artworkDataUrl: string | null
  artworkSource: 'embedded' | 'online' | 'none'
}

interface SAOApi {
  system: {
    ping: () => Promise<string>
  }

  music: {
    openFiles: () => Promise<string[]>
    getMetadata: (filePath: string) => Promise<SongMetadata>
    getAudioSource: (filePath: string) => Promise<string>
    searchOnlineArtwork: (
      title: string,
      artist: string
    ) => Promise<string | null>
  }
}

declare global {
  interface Window {
    api: SAOApi
  }
}

export {}
