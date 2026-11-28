// ========================================
// LINK YOUTUBE — hàm thuần, dùng chung main / renderer
//
// Bài từ link nằm chung thư viện. Thay cho đường dẫn file, khoá của nó là "youtube:<videoId>".
// Không có file nào trên đĩa: mọi chỗ đọc đĩa phải bỏ qua bài này (isYouTubeSong).
// ========================================

const PREFIX = 'youtube:'

// ID video: đúng 11 ký tự
const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/

const HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtu.be'])

export function isVideoId(value: unknown): value is string {
  return typeof value === 'string' && VIDEO_ID.test(value)
}

export function youtubeSongPath(videoId: string): string {
  return PREFIX + videoId
}

// "youtube:<id>" → id; đường dẫn file thường → null
export function youtubeIdOf(filePath: string): string | null {
  const id = filePath.startsWith(PREFIX) ? filePath.slice(PREFIX.length) : null

  return isVideoId(id) ? id : null
}

export function isYouTubeSong(filePath: string): boolean {
  return youtubeIdOf(filePath) !== null
}

export function watchUrl(videoId: string): string {
  return `https://www.youtube.com/watch?v=${videoId}`
}

// Link người dùng dán → videoId. Nhận: watch?v=, youtu.be/, /shorts/, /live/, /embed/. Khác → null.
export function parseYouTubeLink(input: string): string | null {
  const text = input.trim()

  let url: URL

  try {
    url = new URL(/^[a-z]+:/i.test(text) ? text : `https://${text}`)
  } catch {
    return null
  }

  if ((url.protocol !== 'https:' && url.protocol !== 'http:') || !HOSTS.has(url.hostname.toLowerCase())) {
    return null
  }

  const parts = url.pathname.split('/').filter(Boolean)
  const id = url.hostname.toLowerCase() === 'youtu.be'
    ? parts[0]
    : parts[0] === 'watch'
      ? url.searchParams.get('v')
      : ['shorts', 'live', 'embed'].includes(parts[0]) ? parts[1] : null

  return isVideoId(id) ? id : null
}
