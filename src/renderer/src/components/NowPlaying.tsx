import { useEffect, useLayoutEffect, useRef, useState } from 'react'

import { useAudioValue } from '../hooks/useAudioValue'
import { useLyrics } from '../hooks/useLyrics'
import { useT } from '../hooks/useT'
import { audioService } from '../services/audioService'
import type { LibraryItem } from '../types'
import { displayAlbum, displayArtist } from '../utils/library'
import ArtworkThumb from './ArtworkThumb'
import LyricsPanel from './LyricsPanel'
import YouTubeView from './YouTubeView'
import { isYouTubeSong } from '../../../shared/youtube'
import { CloseIcon, ExpandIcon, MiniWindowIcon } from './icons'

// Hình MV: mượn thẻ <video> đang phát của audioService. Bấm = phát / tạm dừng, bấm đúp = toàn màn hình.
function VideoView({ onDoubleClick }: { onDoubleClick: () => void }): React.JSX.Element {
  const t = useT()
  const containerRef = useRef<HTMLDivElement>(null)

  // Layout effect: trả thẻ video về chỗ cất NGAY trong lượt gỡ DOM, để nó không bị tạm dừng
  useLayoutEffect(() => audioService.mountVideo(containerRef.current!), [])

  // Đã nạp xong mà không có chiều rộng = codec hình không giải mã được (vd. H.265 trên vài máy)
  const noPicture = useAudioValue((state) => state.duration !== null && state.videoWidth === 0)

  const togglePlay = (): void => {
    const { status } = audioService.getSnapshot()

    if (status === 'playing') audioService.pause()
    else void audioService.resume().catch((error) => console.error('Cannot resume video:', error))
  }

  return (
    <div className="video-view">
      <div ref={containerRef} className="video-view__frame" onClick={togglePlay} onDoubleClick={onDoubleClick} />
      {noPicture && <p className="video-view__notice">{t.nowPlaying.noPicture}</p>}
    </div>
  )
}

// ========================================
// MÀN HÌNH "ĐANG PHÁT"
// Phủ vùng nội dung (thanh phát nhạc vẫn ở dưới để điều khiển). Esc để đóng.
// Nút toàn màn hình: phủ cả màn hình máy tính.
// ========================================

interface NowPlayingProps {
  song: LibraryItem | undefined
  onClose: () => void

  // Cửa sổ đang ở chế độ mini: chỉ còn video và vài nút
  mini: boolean
  controls: React.ReactNode
}

function NowPlaying({ song, onClose, mini, controls }: NowPlayingProps): React.JSX.Element {
  const t = useT()
  const lyrics = useLyrics(song?.available ? song.filePath : null)
  const [fullScreen, setFullScreen] = useState(false)
  const panelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    // Focus vào KHUNG, không vào nút Đóng: nếu không Space sẽ bấm nút thay vì phát / tạm dừng
    panelRef.current?.focus()

    const handleKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      }
    }

    const handleFullScreen = (): void => setFullScreen(document.fullscreenElement !== null)

    window.addEventListener('keydown', handleKey)
    document.addEventListener('fullscreenchange', handleFullScreen)

    return () => {
      window.removeEventListener('keydown', handleKey)
      document.removeEventListener('fullscreenchange', handleFullScreen)

      // Đóng màn hình này thì thoát luôn toàn màn hình
      if (document.fullscreenElement) void document.exitFullscreen()
    }
  }, [onClose])

  const isVideo = song?.hasVideo === true
  const isLink = song !== undefined && isYouTubeSong(song.filePath)

  // MV: chỉ khung này phủ màn hình. Bài thường: cả app (giữ thanh phát nhạc)
  const toggleFullScreen = (): void => {
    const target = isVideo ? panelRef.current! : document.documentElement
    const action = document.fullscreenElement
      ? document.exitFullscreen()
      : target.requestFullscreen()

    action.catch((error) => console.error('Cannot toggle full screen:', error))
  }

  const fullScreenLabel = fullScreen ? t.nowPlaying.exitFullScreen : t.nowPlaying.fullScreen

  return (
    <div
      ref={panelRef}
      className={`now-playing${isVideo ? ' now-playing--video' : ''}${isVideo && lyrics ? ' has-lyrics' : ''}`}
      role="region" aria-label={t.nowPlaying.title} tabIndex={-1}>
      <div className="now-playing__actions">
        {isVideo && !mini && (
          <button
            type="button"
            className="icon-button now-playing__mini"
            onClick={() => window.api.player.setMini(true)}
            aria-label={t.nowPlaying.mini}
            title={t.nowPlaying.mini}
          >
            <MiniWindowIcon size={18} />
          </button>
        )}
        <button
          type="button"
          className="icon-button now-playing__fullscreen"
          onClick={toggleFullScreen}
          aria-label={fullScreenLabel}
          title={fullScreenLabel}
        >
          <ExpandIcon size={18} />
        </button>
        <button
          type="button"
          className="icon-button now-playing__close"
          onClick={onClose}
          aria-label={t.nowPlaying.close}
          title={t.nowPlaying.closeTitle}
        >
          <CloseIcon size={18} />
        </button>
      </div>

      <div className="now-playing__song">
        {isLink ? (
          <YouTubeView />
        ) : isVideo ? (
          <VideoView onDoubleClick={toggleFullScreen} />
        ) : (
          <div className="now-playing__art">
            <ArtworkThumb src={song?.artworkUrl ?? null} fluid />
          </div>
        )}

        {/* MV: không ghi tên dưới hình (thanh phát nhạc đã có), dành hết chỗ cho video */}
        {!isVideo && (
          <>
            <h2 className="now-playing__title">{song?.title ?? t.player.nothingPlaying}</h2>

            {song && (
              <p className="now-playing__meta">{displayArtist(song.artist)} · {displayAlbum(song.album)}</p>
            )}
          </>
        )}
      </div>

      {/* key: đổi bài → khung lời bắt đầu lại từ đầu */}
      {/* MV không có lời thì dành hết chỗ cho hình */}
      {mini && controls}

      {(!isVideo || lyrics) && !mini && <LyricsPanel key={song?.filePath ?? ''} lyrics={lyrics} />}
    </div>
  )
}

export default NowPlaying
