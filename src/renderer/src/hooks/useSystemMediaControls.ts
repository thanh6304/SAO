import { useEffect, useRef } from 'react'

import { audioService } from '../services/audioService'
import type { Player } from './usePlayer'
import { isYouTubeSong } from '../../../shared/youtube'

// Bước tua của nút tua trong bảng điều khiển media hệ thống
const SEEK_STEP_SECONDS = 10

/**
 * Nối player với điều khiển media của hệ điều hành:
 * - Media Session API: phím media trên bàn phím, bảng media của Windows (SMTC) / macOS
 * - Nút Previous / Play / Next dưới ảnh thu nhỏ trên taskbar Windows (qua main process)
 */
export function useSystemMediaControls(player: Player): void {
  const playerRef = useRef(player)

  useEffect(() => {
    playerRef.current = player
  }, [player])

  const song = player.currentSong

  // ========================================
  // 1. MEDIA SESSION — thông tin bài đang phát
  // ========================================

  useEffect(() => {
    if (!('mediaSession' in navigator)) return

    navigator.mediaSession.metadata = song
      ? new MediaMetadata({
        title: song.title,
        artist: song.artist === 'Unknown' ? '' : song.artist,
        album: song.album === 'Unknown' ? '' : song.album,
        artwork: song.artworkUrl ? [{ src: song.artworkUrl }] : []
      })
      : null
  }, [song?.title, song?.artist, song?.album, song?.artworkUrl, song])

  useEffect(() => {
    if (!('mediaSession' in navigator)) return

    navigator.mediaSession.playbackState = !song
      ? 'none'
      : player.isPlaying ? 'playing' : 'paused'
  }, [song, player.isPlaying])

  // ========================================
  // 2. MEDIA SESSION — nút điều khiển (đăng ký một lần, đọc player qua ref)
  // ========================================

  useEffect(() => {
    if (!('mediaSession' in navigator)) return

    const session = navigator.mediaSession

    const handlers: Array<[MediaSessionAction, MediaSessionActionHandler]> = [
      ['play', () => {
        if (!playerRef.current.isPlaying) void playerRef.current.togglePlayback()
      }],
      ['pause', () => audioService.pause()],
      ['previoustrack', () => playerRef.current.playPrevious()],
      ['nexttrack', () => playerRef.current.playNext()],
      ['seekbackward', (details) => audioService.seekBy(-(details.seekOffset ?? SEEK_STEP_SECONDS))],
      ['seekforward', (details) => audioService.seekBy(details.seekOffset ?? SEEK_STEP_SECONDS)],
      ['seekto', (details) => {
        if (details.seekTime !== undefined) audioService.seek(details.seekTime)
      }],
      ['stop', () => audioService.pause()]
    ]

    for (const [action, handler] of handlers) {
      try {
        session.setActionHandler(action, handler)
      } catch {
        // Trình duyệt không hỗ trợ action này — bỏ qua
      }
    }

    return () => {
      for (const [action] of handlers) {
        try {
          session.setActionHandler(action, null)
        } catch {
          // Bỏ qua
        }
      }
    }
  }, [])

  // ========================================
  // 3. TASKBAR (Windows) + TIÊU ĐỀ CỬA SỔ
  // ========================================

  useEffect(() => {
    window.api.player.reportStatus({
      hasSong: song !== undefined,
      isPlaying: player.isPlaying,
      hasPrevious: player.hasPrevious,
      hasNext: player.hasNext,
      title: song?.title ?? null,
      artist: song && song.artist !== 'Unknown' ? song.artist : null,
      linkPlaying: player.isPlaying && song !== undefined && isYouTubeSong(song.filePath),
      // Chỉ ảnh trong cache (sao-artwork) — main kiểm tra lại
      artworkUrl: song?.artworkUrl?.startsWith('sao-artwork:') ? song.artworkUrl : null
    })
  }, [song, player.isPlaying, player.hasPrevious, player.hasNext])

  // Bấm nút trên taskbar
  useEffect(
    () =>
      window.api.player.onCommand((command) => {
        const current = playerRef.current

        if (command === 'toggle') void current.togglePlayback()
        if (command === 'previous') current.playPrevious()
        if (command === 'next') current.playNext()
      }),
    []
  )
}
