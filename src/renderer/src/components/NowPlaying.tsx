import { useEffect, useRef, useState } from 'react'

import { useLyrics } from '../hooks/useLyrics'
import { useT } from '../hooks/useT'
import type { LibraryItem } from '../types'
import { displayAlbum, displayArtist } from '../utils/library'
import ArtworkThumb from './ArtworkThumb'
import LyricsPanel from './LyricsPanel'
import { CloseIcon, ExpandIcon } from './icons'

// ========================================
// MÀN HÌNH "ĐANG PHÁT"
// Phủ vùng nội dung (thanh phát nhạc vẫn ở dưới để điều khiển). Esc để đóng.
// Nút toàn màn hình: phủ cả màn hình máy tính.
// ========================================

interface NowPlayingProps {
  song: LibraryItem | undefined
  onClose: () => void
}

function NowPlaying({ song, onClose }: NowPlayingProps): React.JSX.Element {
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

  const toggleFullScreen = (): void => {
    const action = document.fullscreenElement
      ? document.exitFullscreen()
      : document.documentElement.requestFullscreen()

    action.catch((error) => console.error('Cannot toggle full screen:', error))
  }

  const fullScreenLabel = fullScreen ? t.nowPlaying.exitFullScreen : t.nowPlaying.fullScreen

  return (
    <div ref={panelRef} className="now-playing" role="region" aria-label={t.nowPlaying.title} tabIndex={-1}>
      <div className="now-playing__actions">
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
        <div className="now-playing__art">
          <ArtworkThumb src={song?.artworkUrl ?? null} fluid />
        </div>

        <h2 className="now-playing__title">{song?.title ?? t.player.nothingPlaying}</h2>

        {song && (
          <p className="now-playing__meta">{displayArtist(song.artist)} · {displayAlbum(song.album)}</p>
        )}
      </div>

      {/* key: đổi bài → khung lời bắt đầu lại từ đầu */}
      <LyricsPanel key={song?.filePath ?? ''} lyrics={lyrics} />
    </div>
  )
}

export default NowPlaying
