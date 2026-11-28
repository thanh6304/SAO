
import { useEffect, useRef, useState } from 'react'
import { audioService, type AudioState } from './services/audioService'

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

function formatDuration(seconds: number | null): string {
  if (seconds === null) return 'Unknown'

  const minutes = Math.floor(seconds / 60)
  const remainingSeconds = Math.floor(seconds % 60)

  return `${minutes}:${String(remainingSeconds).padStart(2, '0')}`
}

function App(): React.JSX.Element {
  const [songs, setSongs] = useState<SongMetadata[]>([])
  const [loading, setLoading] = useState(false)
  const [audioState, setAudioState] = useState<AudioState>({
    status: 'idle',
    error: null,
    currentTime: 0,
    duration: null,
    volume: 1,
    muted: false
  })
  const [playingFilePath, setPlayingFilePath] = useState<string | null>(null)
  const lastEndedSongPath = useRef<string | null>(null)

  useEffect(() => audioService.subscribe(setAudioState), [])

  const playSong = async (song: SongMetadata): Promise<void> => {
    try {
      const source = await window.api.music.getAudioSource(song.filePath)
      await audioService.play(source)
      setPlayingFilePath(song.filePath)
    } catch (error) {
      console.error('Unable to play song:', error)
      setPlayingFilePath(null)
    }
  }

  const toggleSong = async (song: SongMetadata): Promise<void> => {
    if (playingFilePath !== song.filePath) {
      await playSong(song)
      return
    }

    try {
      if (audioState.status === 'playing') {
        audioService.pause()
      } else {
        await audioService.resume()
      }
    } catch (error) {
      console.error('Unable to resume song:', error)
    }
  }

  const playingIndex = songs.findIndex((song) => song.filePath === playingFilePath)
  const hasPreviousSong = playingIndex > 0
  const hasNextSong = playingIndex >= 0 && playingIndex < songs.length - 1

  const playPreviousSong = (): void => {
    if (hasPreviousSong) {
      void playSong(songs[playingIndex - 1])
    }
  }

  const playNextSong = (): void => {
    if (hasNextSong) {
      void playSong(songs[playingIndex + 1])
    }
  }

  useEffect(() => {
    if (audioState.status === 'playing') {
      lastEndedSongPath.current = null
    }
  }, [audioState.status])

  useEffect(() => {
    if (
      audioState.status !== 'ended' ||
      !playingFilePath ||
      lastEndedSongPath.current === playingFilePath
    ) {
      return
    }

    lastEndedSongPath.current = playingFilePath

    const endedSongIndex = songs.findIndex((song) => song.filePath === playingFilePath)
    const nextSong = songs[endedSongIndex + 1]

    if (nextSong) {
      void playSong(nextSong)
    }
  }, [audioState.status, playingFilePath, songs])

  
const importMusic = async (): Promise<void> => {
  try {
    setLoading(true)

    // Bước 1: Chọn file nhạc
    const files = await window.api.music.openFiles()

    // Bước 2: Đọc Metadata và ảnh nhúng
    const metadataList = await Promise.all(
      files.map((filePath) =>
        window.api.music.getMetadata(filePath)
      )
    )

    // Bước 3: Tìm ảnh trực tuyến nếu không có ảnh nhúng
    const completedSongs = await Promise.all(
      metadataList.map(async (song) => {

        // Nếu đã có ảnh nhúng, giữ nguyên ảnh đó
        if (song.artworkDataUrl) {
          return song
        }

        // Không tìm kiếm nếu thiếu thông tin nhận dạng
        if (
          !song.title ||
          song.title === 'Unknown' ||
          !song.artist ||
          song.artist === 'Unknown'
        ) {
          return song
        }

        // Tìm ảnh trên Internet
        const onlineArtwork =
          await window.api.music.searchOnlineArtwork(
            song.title,
            song.artist
          )

        // Không tìm thấy ảnh
        if (!onlineArtwork) {
          return song
        }

        // Trả về bài hát có ảnh trực tuyến
        return {
          ...song,
          artworkDataUrl: onlineArtwork,
          artworkSource: 'online' as const
        }
      })
    )

    // Bước 4: Cập nhật danh sách bài hát
    setSongs((currentSongs) => {
      const newSongs = completedSongs.filter(
        (song) =>
          !currentSongs.some(
            (current) => current.filePath === song.filePath
          )
      )

      return [...currentSongs, ...newSongs]
    })

  } catch (error) {
    console.error('Import music failed:', error)
  } finally {
    setLoading(false)
  }
}


  return (
    <main style={{
      minHeight: '100vh',
      background: '#07111f',
      color: '#e5f3ff',
      padding: '40px',
      fontFamily: 'Arial, sans-serif'
    }}>
      <h1 style={{ color: '#55cfff', letterSpacing: '3px' }}>
        SAO MUSIC PLAYER
      </h1>

      <p style={{ color: '#8caac5' }}>
        LOCAL MUSIC LIBRARY
      </p>

      <button
        onClick={importMusic}
        disabled={loading}
        style={{
          background: '#168acb',
          color: 'white',
          border: 'none',
          borderRadius: '6px',
          padding: '12px 24px',
          cursor: loading ? 'not-allowed' : 'pointer'
        }}
      >
        {loading ? 'Reading Metadata...' : 'Import Music'}
      </button>

      <h2>My Music ({songs.length})</h2>

      {playingFilePath && (
        <section
          aria-label="Playback navigation"
          style={{
            display: 'flex',
            gap: '10px',
            maxWidth: '420px',
            marginBottom: '10px'
          }}
        >
          <button
            type="button"
            onClick={playPreviousSong}
            disabled={!hasPreviousSong}
          >
            Previous
          </button>
          <button
            type="button"
            onClick={playNextSong}
            disabled={!hasNextSong}
          >
            Next
          </button>
        </section>
      )}

      {playingFilePath && (
        <section
          aria-label="Volume control"
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            maxWidth: '420px',
            marginBottom: '16px',
            padding: '10px 12px',
            border: '1px solid #247db0',
            borderRadius: '8px',
            background: '#0c1d30'
          }}
        >
          <button
            type="button"
            onClick={() => audioService.toggleMute()}
            aria-label={audioState.muted ? 'Unmute' : 'Mute'}
            style={{
              background: '#193c62',
              color: '#e5f3ff',
              border: '1px solid #247db0',
              borderRadius: '5px',
              padding: '6px 10px',
              cursor: 'pointer'
            }}
          >
            {audioState.muted ? 'Unmute' : 'Mute'}
          </button>
          <input
            type="range"
            min="0"
            max="1"
            step="0.01"
            value={audioState.volume}
            aria-label="Volume"
            onChange={(event) => audioService.setVolume(Number(event.target.value))}
            style={{ flex: 1, accentColor: '#55cfff' }}
          />
          <small>{Math.round(audioState.volume * 100)}%</small>
        </section>
      )}

      {songs.length === 0 ? (
        <p style={{ color: '#8caac5' }}>
          No music imported.
        </p>
      ) : (
        songs.map((song, index) => (          
          <div
            key={song.filePath}
            onClick={() => void toggleSong(song)}
            role="button"
            tabIndex={0}
            aria-label={
              playingFilePath === song.filePath && audioState.status === 'playing'
                ? `Pause ${song.title}`
                : `Play ${song.title}`
            }
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                void toggleSong(song)
              }
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '16px',
              background: '#10243a',
              border: '1px solid #247db0',
              borderRadius: '10px',
              padding: '14px',
              marginBottom: '12px',
              cursor: 'pointer',
              outline: playingFilePath === song.filePath ? '2px solid #55cfff' : 'none'
            }}
          >
            {/* Album Artwork */}
            {song.artworkDataUrl ? (
              <img
                src={song.artworkDataUrl}
                alt={song.album}
                style={{
                  width: '90px',
                  height: '90px',
                  objectFit: 'cover',
                  borderRadius: '8px'
                }}
              />
            ) : (
              <div
                style={{
                  width: '90px',
                  height: '90px',
                  background: '#193c62',
                  borderRadius: '8px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '32px'
                }}
              >
                ♪
              </div>
            )}

            {/* Song Information */}
            <div style={{ flex: 1, minWidth: 0 }}>
              <h3 style={{ margin: '0 0 8px' }}>
                {index + 1}. {song.title}
              </h3>

              {playingFilePath === song.filePath && (
                <div style={{ color: '#55cfff', marginBottom: '8px' }}>
                  <small>
                    {audioState.status === 'playing' ? 'Playing — click to pause' : 'Paused — click to resume'}
                  </small>

                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '6px' }}>
                    <small>{formatDuration(audioState.currentTime)}</small>
                    <input
                      type="range"
                      min="0"
                      max={audioState.duration ?? 0}
                      step="0.1"
                      value={Math.min(audioState.currentTime, audioState.duration ?? 0)}
                      disabled={audioState.duration === null}
                      aria-label={`Seek ${song.title}`}
                      onClick={(event) => event.stopPropagation()}
                      onKeyDown={(event) => event.stopPropagation()}
                      onChange={(event) => audioService.seek(Number(event.target.value))}
                      style={{ flex: 1, accentColor: '#55cfff' }}
                    />
                    <small>{formatDuration(audioState.duration)}</small>
                  </div>
                </div>
              )}

              <p>Artist: {song.artist}</p>
              <p>Album: {song.album}</p>
              <p>Duration: {formatDuration(song.duration)}</p>
              <p>Format: {song.format}</p>

              <small style={{ color: '#8caac5' }}>
                Artwork: {song.artworkSource}
              </small>
            </div>
          </div>
        ))
      )}

      {audioState.error && (
        <p role="alert" style={{ color: '#ff8b8b' }}>
          {audioState.error}
        </p>
      )}
    </main>
  )
}

export default App
