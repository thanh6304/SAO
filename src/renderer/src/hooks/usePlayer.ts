import { useCallback, useEffect, useRef, useState } from 'react'

import { audioService, type AudioStatus } from '../services/audioService'
import type { LibraryItem, Notify } from '../types'
import { useAudioValue } from './useAudioValue'

// ========================================
// 1. HELPERS
// ========================================

// Bài phát được gần nhất trước / sau bài hiện tại (bỏ qua file bị mất)
function findPlayableSong(
  songs: LibraryItem[],
  currentPath: string | null,
  direction: 1 | -1
): LibraryItem | undefined {

  const currentIndex = songs.findIndex((song) => song.filePath === currentPath)

  if (currentIndex < 0) return undefined

  for (let index = currentIndex + direction; index >= 0 && index < songs.length; index += direction) {
    if (songs[index].available) return songs[index]
  }

  return undefined
}

// ========================================
// 2. HOOK
// ========================================

export interface Player {
  // Bài đang được nạp vào player (đang phát hoặc tạm dừng)
  currentSong: LibraryItem | undefined
  status: AudioStatus
  isPlaying: boolean
  error: string | null

  previousSong: LibraryItem | undefined
  nextSong: LibraryItem | undefined

  playSong: (song: LibraryItem) => Promise<void>
  toggleSong: (song: LibraryItem) => Promise<void>
  togglePlayback: () => Promise<void>
  playPrevious: () => void
  playNext: () => void
  stop: () => void
}

// KHÔNG đọc currentTime ở đây — xem PlaybackProgress
export function usePlayer(songs: LibraryItem[], notify: Notify): Player {
  const [playingFilePath, setPlayingFilePath] = useState<string | null>(null)

  const status = useAudioValue((state) => state.status)
  const error = useAudioValue((state) => state.error)

  // Bản mới nhất của state, dùng trong callback của audioService
  const songsRef = useRef(songs)
  const playingFilePathRef = useRef(playingFilePath)
  const notifyRef = useRef(notify)

  useEffect(() => {
    songsRef.current = songs
    playingFilePathRef.current = playingFilePath
    notifyRef.current = notify
  }, [songs, playingFilePath, notify])

  const currentSong = songs.find((song) => song.filePath === playingFilePath)
  const isPlaying = status === 'playing' || status === 'loading'

  // ========================================
  // 3. CONTROLS
  // ========================================

  const playSong = useCallback(async (song: LibraryItem): Promise<void> => {
    if (!song.available) return

    try {
      // Đặt trước để giao diện chuyển ngay sang bài mới
      setPlayingFilePath(song.filePath)

      const source = await window.api.music.getAudioSource(song.filePath)
      await audioService.play(source)
    } catch (playError) {
      console.error('Unable to play song:', playError)
      notifyRef.current(`"${song.title}" could not be played.`)
    }
  }, [])

  const togglePlayback = useCallback(async (): Promise<void> => {
    try {
      if (audioService.getSnapshot().status === 'playing') {
        audioService.pause()
      } else {
        await audioService.resume()
      }
    } catch (resumeError) {
      console.error('Unable to resume song:', resumeError)
    }
  }, [])

  // Bấm vào bài đang phát = play / pause, bấm bài khác = phát bài đó
  const toggleSong = useCallback(
    async (song: LibraryItem): Promise<void> => {
      if (song.filePath === playingFilePathRef.current && audioService.getSnapshot().status !== 'idle') {
        await togglePlayback()
        return
      }

      await playSong(song)
    },
    [playSong, togglePlayback]
  )

  const stop = useCallback((): void => {
    audioService.stop()
    setPlayingFilePath(null)
  }, [])

  const previousSong = findPlayableSong(songs, playingFilePath, -1)
  const nextSong = findPlayableSong(songs, playingFilePath, 1)

  const playPrevious = useCallback((): void => {
    const song = findPlayableSong(songsRef.current, playingFilePathRef.current, -1)

    if (song) void playSong(song)
  }, [playSong])

  const playNext = useCallback((): void => {
    const song = findPlayableSong(songsRef.current, playingFilePathRef.current, 1)

    if (song) void playSong(song)
  }, [playSong])

  // Hết bài thì tự phát bài kế tiếp
  useEffect(() => audioService.onEnded(playNext), [playNext])

  return {
    currentSong,
    status,
    isPlaying,
    error,
    previousSong,
    nextSong,
    playSong,
    toggleSong,
    togglePlayback,
    playPrevious,
    playNext,
    stop
  }
}
