
import { useCallback, useEffect, useRef, useState } from 'react'

import type { ArtworkOption, LibrarySong, SongMetadata } from '../../shared/types'
import ArtworkPicker from './components/ArtworkPicker'
import { audioService, type AudioState } from './services/audioService'
import { formatDuration } from './utils/format'

// ========================================
// 1. LIBRARY TYPES
// ========================================

// Trạng thái tìm ảnh bìa online của một bài (chỉ tồn tại trong phiên chạy)
type ArtworkLookupStatus =
  | 'done'          // đã có ảnh (nhúng hoặc online)
  | 'pending'       // chưa có ảnh, chưa tìm
  | 'searching'     // đang tìm
  | 'needs-choice'  // nhiều kết quả, chờ người dùng chọn
  | 'not-found'     // không tìm thấy / người dùng từ chối
  | 'failed'        // lỗi mạng hoặc MusicBrainz, có thể thử lại

// Bài từ thư viện (main) + trạng thái giao diện
interface LibraryItem extends LibrarySong {
  artworkLookup: ArtworkLookupStatus
  artworkOptions: ArtworkOption[]
}

function toLibraryItem(song: LibrarySong): LibraryItem {
  return {
    ...song,
    artworkLookup: song.artworkStatus,
    artworkOptions: []
  }
}

// Bài cần tự tìm ảnh online: chưa có ảnh, chưa từng bị đánh dấu not-found, file còn tồn tại
function needsArtworkLookup(song: LibraryItem): boolean {
  return song.available && song.artworkLookup === 'pending'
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
  const [songs, setSongs] = useState<LibraryItem[]>([])
  const [libraryLoaded, setLibraryLoaded] = useState(false)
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

  const toggleSong = async (song: LibraryItem): Promise<void> => {
    if (!song.available) return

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

  // Bài phát được gần nhất trước / sau bài hiện tại (bỏ qua file bị mất)
  const findPlayableSong = (
    list: LibraryItem[],
    currentPath: string | null,
    direction: 1 | -1
  ): LibraryItem | undefined => {
    const currentIndex = list.findIndex((song) => song.filePath === currentPath)

    if (currentIndex < 0) return undefined

    for (let index = currentIndex + direction; index >= 0 && index < list.length; index += direction) {
      if (list[index].available) return list[index]
    }

    return undefined
  }

  const previousSong = findPlayableSong(songs, playingFilePath, -1)
  const nextSong = findPlayableSong(songs, playingFilePath, 1)

  const playPreviousSong = (): void => {
    if (previousSong) {
      void playSong(previousSong)
    }
  }

  const playNextSong = (): void => {
    if (nextSong) {
      void playSong(nextSong)
    }
  }

  // Hết bài thì tự phát bài kế tiếp
  useEffect(
    () =>
      audioService.onEnded(() => {
        const upcoming = findPlayableSong(songsRef.current, playingFilePathRef.current, 1)

        if (upcoming) {
          void playSong(upcoming)
        }
      }),
    [playSong]
  )

  // ========================================
  // 4. ARTWORK LOOKUP
  // ========================================

  const updateSong = useCallback(
    (filePath: string, changes: Partial<LibraryItem>): void => {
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

    const filePath = pickerFilePath

    updateSong(filePath, {
      artworkDataUrl: option.artworkDataUrl,
      artworkSource: 'online',
      artworkLookup: 'done',
      artworkOptions: []
    })
    closePicker()

    // Lưu lựa chọn vào thư viện
    window.api.library.setArtwork(filePath, option.artworkDataUrl).catch((error) => {
      console.error('Cannot save artwork:', error)
    })
  }

  const rejectArtwork = (): void => {
    if (!pickerFilePath) return

    const filePath = pickerFilePath

    updateSong(filePath, {
      artworkLookup: 'not-found',
      artworkOptions: []
    })
    closePicker()

    // Ghi nhớ để lần mở app sau không tự tìm lại
    window.api.library.rejectArtwork(filePath).catch((error) => {
      console.error('Cannot save artwork decision:', error)
    })
  }

  // ========================================
  // 5. LIBRARY
  // ========================================

  // Đọc thư viện đã lưu khi mở app
  useEffect(() => {
    // StrictMode chạy effect 2 lần ở dev — bỏ kết quả của lần đã bị huỷ
    let cancelled = false

    window.api.library
      .get()
      .then((librarySongs) => {
        if (cancelled) return

        const items = librarySongs.map(toLibraryItem)

        setSongs(items)
        setLibraryLoaded(true)

        // Tiếp tục tìm ảnh cho bài còn dang dở từ lần trước
        items.filter(needsArtworkLookup).forEach((song) => void findArtwork(song.filePath))
      })
      .catch((error) => {
        console.error('Cannot load library:', error)
        if (!cancelled) setLibraryLoaded(true)
      })

    return () => {
      cancelled = true
    }
  }, [findArtwork])

  const importMusic = async (): Promise<void> => {
    try {
      setLoading(true)

      // Main mở dialog, đọc metadata và lưu vào thư viện
      // Chỉ trả về bài MỚI — bài đã có được bỏ qua
      const added = (await window.api.library.import()).map(toLibraryItem)

      // Hiện bài ngay, không chờ ảnh online
      setSongs((currentSongs) => [...currentSongs, ...added])

      // Tìm ảnh online ở nền cho bài thiếu ảnh
      added.filter(needsArtworkLookup).forEach((song) => void findArtwork(song.filePath))
    } catch (error) {
      console.error('Import music failed:', error)
    } finally {
      setLoading(false)
    }
  }

  // Xoá bài khỏi thư viện (không xoá file trên ổ đĩa)
  const removeSong = async (song: LibraryItem): Promise<void> => {
    try {
      if (playingFilePath === song.filePath) {
        audioService.stop()
        setPlayingFilePath(null)
      }

      const removed = await window.api.library.remove([song.filePath])
      const removedPaths = new Set(removed)

      setSongs((currentSongs) =>
        currentSongs.filter((item) => !removedPaths.has(item.filePath))
      )

      if (pickerFilePath && removedPaths.has(pickerFilePath)) {
        closePicker()
      }
    } catch (error) {
      console.error('Cannot remove song:', error)
    }
  }

  // ========================================
  // 6. RENDER
  // ========================================

  // Dòng trạng thái ảnh bìa dưới mỗi bài
  const renderArtworkStatus = (song: LibraryItem): React.JSX.Element => {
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

      case 'pending':
        return <small style={{ color: '#8caac5' }}>No artwork</small>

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
            disabled={!previousSong}
          >
            Previous
          </button>
          <button
            type="button"
            onClick={playNextSong}
            disabled={!nextSong}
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
          {libraryLoaded ? 'No music imported.' : 'Loading library…'}
        </p>
      ) : (
        songs.map((song, index) => (
          <div
            key={song.filePath}
            onClick={() => void toggleSong(song)}
            role="button"
            tabIndex={0}
            aria-disabled={!song.available}
            aria-label={
              !song.available
                ? `${song.title} — file missing`
                : playingFilePath === song.filePath && audioState.status === 'playing'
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
              cursor: song.available ? 'pointer' : 'default',
              opacity: song.available ? 1 : 0.55,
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

              {!song.available && (
                <p style={{ color: '#ff8b8b', margin: '0 0 8px' }}>
                  File not found — it may have been moved, renamed or is on a disconnected drive.
                </p>
              )}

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

            <button
              type="button"
              aria-label={`Remove ${song.title} from library`}
              title="Remove from library (the file stays on disk)"
              onClick={(event) => {
                event.stopPropagation()
                void removeSong(song)
              }}
              onKeyDown={(event) => event.stopPropagation()}
              style={{
                alignSelf: 'flex-start',
                background: 'transparent',
                color: '#8caac5',
                border: '1px solid #3a5875',
                borderRadius: '5px',
                padding: '4px 10px',
                cursor: 'pointer'
              }}
            >
              Remove
            </button>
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
