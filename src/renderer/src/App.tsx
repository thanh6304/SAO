
import { useCallback, useEffect, useRef, useState } from 'react'

import type { ArtworkOption, SongMetadata } from '../../shared/types'
import ArtworkPicker from './components/ArtworkPicker'
import { audioService, type AudioState } from './services/audioService'
import { formatDuration } from './utils/format'

// ========================================
// 1. LIBRARY TYPES
// ========================================

// Trạng thái tìm ảnh bìa online của một bài
type ArtworkLookupStatus =
  | 'done'          // đã có ảnh (nhúng hoặc online)
  | 'searching'     // đang tìm
  | 'needs-choice'  // nhiều kết quả, chờ người dùng chọn
  | 'not-found'     // không tìm thấy / người dùng từ chối
  | 'failed'        // lỗi mạng hoặc MusicBrainz, có thể thử lại

interface LibrarySong extends SongMetadata {
  artworkLookup: ArtworkLookupStatus
  artworkOptions: ArtworkOption[]
}

// Bài đã có ảnh nhúng thì không cần tìm online
function toLibrarySong(song: SongMetadata): LibrarySong {
  return {
    ...song,
    artworkLookup: song.artworkDataUrl ? 'done' : 'searching',
    artworkOptions: []
  }
}

const smallButtonStyle: React.CSSProperties = {
  background: '#193c62',
  color: '#e5f3ff',
  border: '1px solid #247db0',
  borderRadius: '5px',
  padding: '4px 10px',
  cursor: 'pointer',
  marginLeft: '8px'
}

// ========================================
// 2. APP
// ========================================

function App(): React.JSX.Element {
  const [songs, setSongs] = useState<LibrarySong[]>([])
  const [loading, setLoading] = useState(false)
  const [pickerFilePath, setPickerFilePath] = useState<string | null>(null)
  const [audioState, setAudioState] = useState<AudioState>({
    status: 'idle',
    error: null,
    currentTime: 0,
    duration: null,
    volume: 1,
    muted: false
  })
  const [playingFilePath, setPlayingFilePath] = useState<string | null>(null)

  // Bản mới nhất của state, dùng trong callback của audioService
  const songsRef = useRef(songs)
  const playingFilePathRef = useRef(playingFilePath)

  useEffect(() => {
    songsRef.current = songs
    playingFilePathRef.current = playingFilePath
  }, [songs, playingFilePath])

  useEffect(() => audioService.subscribe(setAudioState), [])

  // ========================================
  // 3. PLAYBACK
  // ========================================

  const playSong = useCallback(async (song: SongMetadata): Promise<void> => {
    try {
      const source = await window.api.music.getAudioSource(song.filePath)
      await audioService.play(source)
      setPlayingFilePath(song.filePath)
    } catch (error) {
      console.error('Unable to play song:', error)
      setPlayingFilePath(null)
    }
  }, [])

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

  // Hết bài thì tự phát bài kế tiếp
  useEffect(
    () =>
      audioService.onEnded(() => {
        const currentSongs = songsRef.current
        const endedIndex = currentSongs.findIndex(
          (song) => song.filePath === playingFilePathRef.current
        )
        const nextSong = endedIndex >= 0 ? currentSongs[endedIndex + 1] : undefined

        if (nextSong) {
          void playSong(nextSong)
        }
      }),
    [playSong]
  )

  // ========================================
  // 4. ARTWORK LOOKUP
  // ========================================

  const updateSong = useCallback(
    (filePath: string, changes: Partial<LibrarySong>): void => {
      setSongs((currentSongs) =>
        currentSongs.map((song) =>
          song.filePath === filePath ? { ...song, ...changes } : song
        )
      )
    },
    []
  )

  // Hỏi main process tìm ảnh bìa online cho một bài
  const findArtwork = useCallback(
    async (filePath: string): Promise<void> => {
      updateSong(filePath, { artworkLookup: 'searching' })

      try {
        const result = await window.api.music.matchArtwork(filePath)

        // Chắc chắn → dùng luôn
        if (result.status === 'matched') {
          updateSong(filePath, {
            artworkDataUrl: result.option.artworkDataUrl,
            artworkSource: 'online',
            artworkLookup: 'done',
            artworkOptions: []
          })
          return
        }

        // Không chắc → chờ người dùng chọn
        if (result.status === 'multiple') {
          updateSong(filePath, {
            artworkLookup: 'needs-choice',
            artworkOptions: result.options
          })
          return
        }

        updateSong(filePath, { artworkLookup: 'not-found' })
      } catch (error) {
        console.error('Artwork lookup failed:', error)
        updateSong(filePath, { artworkLookup: 'failed' })
      }
    },
    [updateSong]
  )

  const pickerSong = songs.find((song) => song.filePath === pickerFilePath)

  // Giữ tham chiếu ổn định để ArtworkPicker không bị gắn lại listener mỗi lần render
  const closePicker = useCallback(() => setPickerFilePath(null), [])

  const selectArtwork = (option: ArtworkOption): void => {
    if (!pickerFilePath) return

    updateSong(pickerFilePath, {
      artworkDataUrl: option.artworkDataUrl,
      artworkSource: 'online',
      artworkLookup: 'done',
      artworkOptions: []
    })
    closePicker()
  }

  const rejectArtwork = (): void => {
    if (!pickerFilePath) return

    updateSong(pickerFilePath, {
      artworkLookup: 'not-found',
      artworkOptions: []
    })
    closePicker()
  }

  // ========================================
  // 5. IMPORT
  // ========================================

  const importMusic = async (): Promise<void> => {
    try {
      setLoading(true)

      // Bước 1: Chọn file nhạc
      const files = await window.api.music.openFiles()

      // Bước 2: Đọc Metadata và ảnh nhúng
      // Một file hỏng không được làm hỏng cả lượt import
      const results = await Promise.allSettled(
        files.map((filePath) => window.api.music.getMetadata(filePath))
      )

      const metadataList = results.flatMap((result, index) => {
        if (result.status === 'fulfilled') {
          return [result.value]
        }

        console.error(`Cannot read metadata: ${files[index]}`, result.reason)
        return []
      })

      // Bước 3: Bỏ bài đã có trong thư viện
      const knownPaths = new Set(songsRef.current.map((song) => song.filePath))
      const newSongs = metadataList
        .filter((song) => !knownPaths.has(song.filePath))
        .map(toLibrarySong)

      // Bước 4: Hiện bài ngay, không chờ ảnh online
      setSongs((currentSongs) => [...currentSongs, ...newSongs])

      // Bước 5: Tìm ảnh online ở nền cho bài thiếu ảnh
      newSongs
        .filter((song) => song.artworkLookup === 'searching')
        .forEach((song) => void findArtwork(song.filePath))
    } catch (error) {
      console.error('Import music failed:', error)
    } finally {
      setLoading(false)
    }
  }

  // ========================================
  // 6. RENDER
  // ========================================

  // Dòng trạng thái ảnh bìa dưới mỗi bài
  const renderArtworkStatus = (song: LibrarySong): React.JSX.Element => {
    const stop = (event: React.SyntheticEvent): void => event.stopPropagation()

    switch (song.artworkLookup) {
      case 'searching':
        return <small style={{ color: '#8caac5' }}>Searching artwork online…</small>

      case 'needs-choice':
        return (
          <small style={{ color: '#facc15' }}>
            {song.artworkOptions.length} possible artworks found
            <button
              type="button"
              style={smallButtonStyle}
              onClick={(event) => {
                stop(event)
                setPickerFilePath(song.filePath)
              }}
              onKeyDown={stop}
            >
              Choose artwork
            </button>
          </small>
        )

      case 'failed':
        return (
          <small style={{ color: '#ff8b8b' }}>
            Artwork lookup failed
            <button
              type="button"
              style={smallButtonStyle}
              onClick={(event) => {
                stop(event)
                void findArtwork(song.filePath)
              }}
              onKeyDown={stop}
            >
              Retry
            </button>
          </small>
        )

      case 'not-found':
        return <small style={{ color: '#8caac5' }}>No artwork found</small>

      default:
        return <small style={{ color: '#8caac5' }}>Artwork: {song.artworkSource}</small>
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

              {renderArtworkStatus(song)}
            </div>
          </div>
        ))
      )}

      {audioState.error && (
        <p role="alert" style={{ color: '#ff8b8b' }}>
          {audioState.error}
        </p>
      )}

      {pickerSong && pickerSong.artworkOptions.length > 0 && (
        <ArtworkPicker
          songTitle={pickerSong.title}
          songArtist={pickerSong.artist}
          options={pickerSong.artworkOptions}
          onSelect={selectArtwork}
          onReject={rejectArtwork}
          onClose={closePicker}
        />
      )}
    </main>
  )
}

export default App
