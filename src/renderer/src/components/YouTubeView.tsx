import { useEffect, useRef } from 'react'

import { useAudioValue } from '../hooks/useAudioValue'
import { useT } from '../hooks/useT'
import { audioService, type ExternalCommand, type ExternalEvent } from '../services/audioService'
import { youtubeSongPath } from '../../../shared/youtube'

// ========================================
// KHUNG PHÁT YOUTUBE
// iframe tới trang cách ly sao-player:// (xem main/services/youtubeService). Không phủ gì lên trình phát
// (quy định của YouTube). Khung biến mất = tạm dừng.
// ========================================

const PLAYER_ORIGIN = 'sao-player://app'

// Chờ trước khi tạm dừng vì bị che: lúc chuyển app, cửa sổ bị che một thoáng rồi mới thành cửa sổ mini
const HIDDEN_GRACE_MS = 1200

// Mã lỗi của IFrame API
const EMBED_BLOCKED = [101, 150]
const NOT_AVAILABLE = 100
const LOAD_FAILED = 0

function YouTubeView(): React.JSX.Element {
  const t = useT()
  const frameRef = useRef<HTMLIFrameElement>(null)
  const error = useAudioValue((state) => state.externalError)
  const videoId = useAudioValue((state) => state.externalId)

  useEffect(() => {
    const send = (command: ExternalCommand): void => {
      frameRef.current?.contentWindow?.postMessage(command, PLAYER_ORIGIN)
    }

    let detach: (() => void) | null = null

    const handleMessage = (event: MessageEvent): void => {
      // Chỉ nghe đúng khung của mình
      if (event.source !== frameRef.current?.contentWindow || event.data?.source !== 'sao-player') return

      if (event.data.type === 'loaded') detach = audioService.attachExternal(send)
      else audioService.externalEvent(event.data as ExternalEvent)
    }

    // Thu nhỏ / ẩn / bị che: không còn thấy trình phát → tạm dừng
    let hiddenTimer: number | undefined

    const handleVisibility = (): void => {
      window.clearTimeout(hiddenTimer)

      if (!document.hidden) return

      hiddenTimer = window.setTimeout(() => {
        if (document.hidden && audioService.getSnapshot().externalId) audioService.pause()
      }, HIDDEN_GRACE_MS)
    }

    window.addEventListener('message', handleMessage)
    document.addEventListener('visibilitychange', handleVisibility)

    return () => {
      window.removeEventListener('message', handleMessage)
      document.removeEventListener('visibilitychange', handleVisibility)
      window.clearTimeout(hiddenTimer)
      detach?.()
    }
  }, [])

  const message = error === null
    ? null
    : EMBED_BLOCKED.includes(error)
      ? t.youtube.embedBlocked
      : error === NOT_AVAILABLE
        ? t.youtube.notAvailable
        : error === LOAD_FAILED ? t.youtube.offline : t.youtube.playerError

  return (
    <div className="youtube-view">
      <iframe
        ref={frameRef}
        className="youtube-view__frame"
        src={`${PLAYER_ORIGIN}/player.html`}
        title={t.youtube.player}
        allow="autoplay; encrypted-media; fullscreen"
        allowFullScreen
      />

      {/* Thông báo nằm DƯỚI trình phát, không đè lên */}
      <div className="youtube-view__bar">
        {message && <span className="youtube-view__error" role="alert">{message}</span>}

        {videoId && (
          <button
            type="button"
            className="button button--ghost youtube-view__open"
            onClick={() => void window.api.links.openExternal(youtubeSongPath(videoId))}
          >
            {t.youtube.openOnYouTube}
          </button>
        )}
      </div>
    </div>
  )
}

export default YouTubeView
