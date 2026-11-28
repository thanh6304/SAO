import { watchUrl } from '../../shared/youtube'

// ========================================
// YOUTUBE
//
// CHỈ dùng những gì YouTube cung cấp cho bên ngoài:
// - oEmbed: tên video, tên kênh, ảnh thu nhỏ
// - Trình phát nhúng chính thức (IFrame Player API)
// Không tải video, không tách tiếng, không chặn quảng cáo, không lách giới hạn nhúng.
// ========================================

const TIMEOUT_MS = 10_000
const MAX_THUMBNAIL_BYTES = 5 * 1024 * 1024

export interface VideoInfo {
  title: string
  author: string | null
  thumbnail: Buffer | null
}

export type VideoLookup =
  | { status: 'ok'; info: VideoInfo }
  // Chủ video cấm nhúng: không lấy được thông tin, không phát được trong app
  | { status: 'restricted' }
  | { status: 'not-found' }
  | { status: 'offline' }

async function fetchThumbnail(address: unknown): Promise<Buffer | null> {
  try {
    const url = new URL(String(address))

    // Chỉ lấy ảnh từ máy chủ ảnh của YouTube
    if (url.protocol !== 'https:' || !url.hostname.endsWith('.ytimg.com')) return null

    const response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) })

    if (!response.ok) return null

    const data = Buffer.from(await response.arrayBuffer())

    return data.byteLength <= MAX_THUMBNAIL_BYTES ? data : null
  } catch {
    return null
  }
}

export async function lookupVideo(videoId: string): Promise<VideoLookup> {
  const url = `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(watchUrl(videoId))}`

  let response: Response

  try {
    response = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) })
  } catch {
    return { status: 'offline' }
  }

  if (response.status === 401 || response.status === 403) return { status: 'restricted' }
  if (response.status === 400 || response.status === 404) return { status: 'not-found' }
  if (!response.ok) return { status: 'offline' }

  const data = (await response.json().catch(() => null)) as Record<string, unknown> | null
  const title = typeof data?.title === 'string' ? data.title.trim().slice(0, 300) : ''

  if (!title) return { status: 'not-found' }

  return {
    status: 'ok',
    info: {
      title,
      author: typeof data?.author_name === 'string' ? data.author_name.trim().slice(0, 300) || null : null,
      thumbnail: await fetchThumbnail(data?.thumbnail_url)
    }
  }
}

// ========================================
// TRANG TRÌNH PHÁT (sao-player://app/player.html)
//
// Trang riêng, cách ly: không preload, không window.api, origin khác giao diện chính. Nó là trang
// DUY NHẤT được nạp script của YouTube. Nói chuyện với giao diện bằng postMessage.
// ========================================

export const PLAYER_SCHEME = 'sao-player'

export const PLAYER_CSP = [
  "default-src 'none'",
  "script-src 'unsafe-inline' https://www.youtube.com",
  'frame-src https://www.youtube.com',
  "style-src 'unsafe-inline'"
].join('; ')

// Tài liệu YouTube (Required Minimum Functionality): app desktop phải tự giới thiệu bằng header
// Referer chứa mã định danh app đăng ký lúc cài đặt.
export const APP_REFERER = 'https://com.sao.musicplayer'

export const PLAYER_PAGE = `<!doctype html>
<html><head><meta charset="utf-8">
<style>html,body{margin:0;height:100%;overflow:hidden;background:#000}#player{width:100%;height:100%;border:0}</style>
</head><body><div id="player"></div><script>
var player = null, ready = false, pending = null

function say(message) { message.source = 'sao-player'; parent.postMessage(message, '*') }

function apply(command) {
  if (command.cmd === 'load') {
    if (!/^[A-Za-z0-9_-]{11}$/.test(command.id)) return
    var options = { videoId: command.id, startSeconds: command.start || 0 }
    if (command.autoplay) player.loadVideoById(options)
    else player.cueVideoById(options)
  } else if (command.cmd === 'play') player.playVideo()
  else if (command.cmd === 'pause') player.pauseVideo()
  else if (command.cmd === 'seek') player.seekTo(command.time, true)
  else if (command.cmd === 'volume') {
    player.setVolume(Math.round(command.volume * 100))
    if (command.muted) player.mute()
    else player.unMute()
  }
}

addEventListener('message', function (event) {
  if (event.source !== parent || !event.data) return
  if (ready) apply(event.data)
  else if (event.data.cmd === 'load') pending = event.data
})

window.onYouTubeIframeAPIReady = function () {
  player = new YT.Player('player', {
    width: '100%',
    height: '100%',
    playerVars: { playsinline: 1, rel: 0 },
    events: {
      onReady: function () {
        ready = true
        say({ type: 'ready' })
        if (pending) apply(pending)
        pending = null
        setInterval(function () {
          if (player.getCurrentTime) say({ type: 'time', time: player.getCurrentTime() || 0, duration: player.getDuration() || 0 })
        }, 250)
      },
      onStateChange: function (event) { say({ type: 'state', state: event.data }) },
      onError: function (event) { say({ type: 'error', code: event.data }) }
    }
  })
}

var script = document.createElement('script')
script.src = 'https://www.youtube.com/iframe_api'
script.onerror = function () { say({ type: 'error', code: 0 }) }
document.head.appendChild(script)
say({ type: 'loaded' })
</script></body></html>`
