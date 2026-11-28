import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import type { NormalizationMode, PlaybackSnapshot } from '../../../shared/types'
import { normalizationFactor } from '../services/gain'
import { youtubeIdOf } from '../../../shared/youtube'
import { audioService, type AudioStatus } from '../services/audioService'
import { listenedDelta, playCountThreshold } from '../services/listening'
import * as Q from '../services/queue'
import type { LibraryItem, Notify } from '../types'
import { t } from '../services/i18n'
import { useAudioValue } from './useAudioValue'

// ========================================
// 1. CONFIGURATION
// ========================================

// "Previous" sau mốc này thì quay về đầu bài thay vì lùi bài
const RESTART_THRESHOLD_SECONDS = 3

// Số bài "sắp phát từ thư viện" hiện trong panel hàng đợi
const UPCOMING_LIMIT = 50

// Lưu trạng thái: gom nhiều thay đổi liên tiếp thành một lần ghi
const SAVE_DEBOUNCE_MS = 800

// Đang phát thì lưu vị trí định kỳ (phòng app bị tắt đột ngột)
const POSITION_SAVE_INTERVAL_MS = 5000

// Cài đặt phát lấy từ trang Cài đặt
export interface PlaybackOptions {
  normalization: NormalizationMode
  crossfadeSeconds: number
}

// Hẹn giờ tắt: sau một khoảng thời gian, hoặc khi hết bài đang phát
export type SleepTimer = { kind: 'time'; endsAt: number } | { kind: 'track' } | null

// Nhịp kiểm tra hẹn giờ
const SLEEP_CHECK_MS = 1000

// ========================================
// 2. TYPES
// ========================================

export interface QueueEntry {
  song: LibraryItem

  // Vị trí trong upNext — dùng cho xoá / sắp xếp lại
  index: number
}

export interface Player {
  currentSong: LibraryItem | undefined
  status: AudioStatus
  isPlaying: boolean
  error: string | null

  hasPrevious: boolean
  hasNext: boolean

  shuffle: boolean
  repeat: Q.RepeatMode

  // Hàng đợi người dùng + các bài sắp phát từ thư viện (cho panel)
  upNext: QueueEntry[]
  upcoming: LibraryItem[]

  // `context`: danh sách đang hiển thị (album, kết quả tìm kiếm...). Bỏ trống = cả thư viện.
  playSong: (song: LibraryItem, context?: string[] | null) => Promise<void>
  toggleSong: (song: LibraryItem, context?: string[] | null) => Promise<void>
  togglePlayback: () => Promise<void>

  // Nút "Play" / "Shuffle" của album, nghệ sĩ, danh sách: phát cả danh sách làm ngữ cảnh.
  // shuffle = true → bật shuffle rồi bắt đầu từ một bài ngẫu nhiên.
  playAll: (songs: LibraryItem[], shuffle?: boolean) => void
  playPrevious: () => void
  playNext: () => void
  stop: () => void

  toggleShuffle: () => void
  cycleRepeat: () => void

  // Một hoặc nhiều bài, giữ đúng thứ tự
  queuePlayNext: (songs: LibraryItem | LibraryItem[]) => void
  queueAdd: (songs: LibraryItem | LibraryItem[]) => void
  queueRemove: (index: number) => void
  queueMove: (from: number, to: number) => void
  queueClear: () => void
  playFromQueue: (index: number) => void
  playFromUpcoming: (song: LibraryItem) => void

  // Bài sắp bị xoá khỏi thư viện → dọn khỏi hàng đợi, dừng nếu đang phát
  forgetSongs: (filePaths: string[]) => void

  // Bài đổi đường dẫn → hàng đợi trỏ theo
  remapSongs: (moves: ReadonlyMap<string, string>) => void

  // Đã khôi phục xong trạng thái phát lần trước (từ lúc này phát bài mới sẽ không bị ghi đè)
  ready: boolean

  sleepTimer: SleepTimer
  // minutes = số phút; 'track' = hết bài này; null = tắt hẹn giờ
  setSleepTimer: (value: number | 'track' | null) => void

  // Đăng ký nghe khi người dùng BẤM phát một video (tự chuyển bài thì không). Trả hàm huỷ.
  onVideoStarted: (listener: () => void) => () => void
}

// ========================================
// 3. HOOK
// KHÔNG đọc currentTime ở đây — xem PlaybackProgress
// ========================================

export function usePlayer(
  songs: LibraryItem[],
  libraryLoaded: boolean,
  notify: Notify,

  // Gọi một lần cho mỗi lượt nghe đủ lâu (xem services/listening.ts)
  onPlayCounted: (filePath: string) => void,
  options: PlaybackOptions
): Player {

  const { normalization, crossfadeSeconds } = options
  const normalizationRef = useRef(normalization)

  useEffect(() => {
    normalizationRef.current = normalization
  }, [normalization])

  const [sleepTimer, setSleepTimerState] = useState<SleepTimer>(null)
  const sleepTimerRef = useRef(sleepTimer)

  // Bài kế đã nạp sẵn: tính từ state hàng đợi nào (`base`) và state sẽ thành gì sau khi chuyển
  const preparedRef = useRef<{ base: Q.QueueState; next: Q.QueueState } | null>(null)

  const [queue, setQueueState] = useState<Q.QueueState>(Q.initialQueueState)

  const [ready, setReady] = useState(false)

  const status = useAudioValue((state) => state.status)
  const error = useAudioValue((state) => state.error)

  // ----------------------------------------
  // Bản mới nhất của state, cho callback của audioService / IPC / phím tắt
  // ----------------------------------------

  const queueRef = useRef(queue)
  const songsRef = useRef(songs)
  const notifyRef = useRef(notify)

  const onPlayCountedRef = useRef(onPlayCounted)

  useEffect(() => {
    onPlayCountedRef.current = onPlayCounted
  }, [onPlayCounted])

  // Lượt nghe hiện tại: đã nghe bao lâu (không tính đoạn tua), đã được đếm chưa
  const listenRef = useRef({ filePath: null as string | null, listened: 0, lastTime: 0, counted: false })

  const startListening = useCallback((filePath: string | null): void => {
    listenRef.current = { filePath, listened: 0, lastTime: 0, counted: false }
  }, [])

  // Chưa khôi phục xong thì KHÔNG được lưu — sẽ ghi đè trạng thái cũ bằng state rỗng
  const restoredRef = useRef(false)

  useEffect(() => {
    songsRef.current = songs
    notifyRef.current = notify
  }, [songs, notify])

  // Cập nhật ref ngay (không chờ render) để các lệnh gọi liên tiếp thấy state mới
  const setQueue = useCallback((next: Q.QueueState): void => {
    // Hàng đợi đổi → bài nạp sẵn có thể không còn là bài kế tiếp; effect bên dưới sẽ nạp lại
    if (next !== queueRef.current && preparedRef.current) {
      preparedRef.current = null
      audioService.cancelPrepared()
    }

    queueRef.current = next
    setQueueState(next)
  }, [])

  // ----------------------------------------
  // Tra cứu thư viện
  // ----------------------------------------

  const songsByPath = useMemo(
    () => new Map(songs.map((song) => [song.filePath, song])),
    [songs]
  )

  const libraryPaths = useMemo(() => songs.map((song) => song.filePath), [songs])

  const isPlayable = useCallback(
    (filePath: string): boolean => songsByPath.get(filePath)?.available === true,
    [songsByPath]
  )

  // Bản dùng trong callback (đọc qua ref, luôn mới nhất)
  const getLibrary = useCallback((): { paths: string[]; isPlayable: Q.IsPlayable } => {
    const byPath = new Map(songsRef.current.map((song) => [song.filePath, song]))

    return {
      paths: songsRef.current.map((song) => song.filePath),
      isPlayable: (filePath) => byPath.get(filePath)?.available === true
    }
  }, [])

  // ========================================
  // 4. LOADING AUDIO
  // ========================================

  const startPlayback = useCallback(async (filePath: string): Promise<void> => {
    const song = songsRef.current.find((item) => item.filePath === filePath)

    // Mỗi lần bắt đầu phát một bài = một lượt nghe mới
    startListening(filePath)

    // Bài từ link: không có file, phát bằng trình phát YouTube
    const videoId = youtubeIdOf(filePath)

    if (videoId) {
      audioService.playExternal(videoId)
      return
    }

    try {
      const source = await window.api.music.getAudioSource(filePath)
      await audioService.play(source, normalizationFactor(normalizationRef.current, song))
    } catch (playError) {
      console.error('Unable to play song:', playError)
      notifyRef.current(t().toast.cannotPlay(song?.title ?? null))
    }
  }, [startListening])

  // Chuyển sang state mới và phát bài `current` của nó
  const goTo = useCallback(
    (next: Q.QueueState): void => {
      setQueue(next)

      if (next.current) {
        void startPlayback(next.current)
      }
    },
    [setQueue, startPlayback]
  )

  // ========================================
  // 5. CONTROLS
  // ========================================

  const videoListeners = useRef(new Set<() => void>())

  const onVideoStarted = useCallback((listener: () => void): (() => void) => {
    const listeners = videoListeners.current

    listeners.add(listener)

    return () => {
      listeners.delete(listener)
    }
  }, [])

  // Gọi ở các thao tác BẤM phát của người dùng
  const announce = useCallback((filePath: string): void => {
    if (songsRef.current.find((song) => song.filePath === filePath)?.hasVideo) {
      videoListeners.current.forEach((listener) => listener())
    }
  }, [])

  const playSong = useCallback(
    async (song: LibraryItem, context: string[] | null = null): Promise<void> => {
      if (!song.available) return

      const next = Q.startFrom(queueRef.current, getLibrary().paths, song.filePath, undefined, context)

      setQueue(next)
      announce(song.filePath)
      await startPlayback(song.filePath)
    },
    [announce, getLibrary, setQueue, startPlayback]
  )

  const togglePlayback = useCallback(async (): Promise<void> => {
    const { status: currentStatus } = audioService.getSnapshot()

    try {
      if (currentStatus === 'playing' || currentStatus === 'loading') {
        audioService.pause()
      } else if (currentStatus === 'idle' && queueRef.current.current) {
        // Đã dừng hẳn (vd. sau khi xoá bài) nhưng còn bài trong state → phát lại
        await startPlayback(queueRef.current.current)
      } else if (currentStatus === 'idle') {
        // Chưa nạp bài nào (Space / phím media lúc mới mở app) → không có gì để phát
        return
      } else if (currentStatus === 'ended') {
        audioService.seek(0)
        await audioService.resume()
      } else {
        await audioService.resume()
      }
    } catch (resumeError) {
      console.error('Unable to resume song:', resumeError)
    }
  }, [startPlayback])

  // Bấm vào bài đang phát = play / pause, bấm bài khác = phát bài đó
  const toggleSong = useCallback(
    async (song: LibraryItem, context: string[] | null = null): Promise<void> => {
      if (song.filePath === queueRef.current.current && audioService.getSnapshot().status !== 'idle') {
        await togglePlayback()
        return
      }

      await playSong(song, context)
    },
    [playSong, togglePlayback]
  )

  const playAll = useCallback(
    (songs: LibraryItem[], shuffle = false): void => {
      const playable = songs.filter((song) => song.available)

      if (playable.length === 0) return

      const shuffled = shuffle || queueRef.current.shuffle
      const first = shuffled
        ? playable[Math.floor(Math.random() * playable.length)]
        : playable[0]

      const next = Q.startFrom(
        { ...queueRef.current, shuffle: shuffled },
        getLibrary().paths,
        first.filePath,
        undefined,
        songs.map((song) => song.filePath)
      )

      goTo(next)
      announce(first.filePath)
    },
    [announce, getLibrary, goTo]
  )

  const stop = useCallback((): void => {
    audioService.stop()
    setQueue({ ...queueRef.current, current: null })
  }, [setQueue])

  const playPrevious = useCallback((): void => {
    // Đã nghe được một đoạn → quay về đầu bài
    if (queueRef.current.current && audioService.getSnapshot().currentTime > RESTART_THRESHOLD_SECONDS) {
      audioService.seek(0)
      return
    }

    const library = getLibrary()
    const previous = Q.retreat(queueRef.current, library.paths, library.isPlayable)

    if (previous) {
      goTo(previous)
    } else if (queueRef.current.current) {
      // Bài đầu tiên → quay về đầu bài
      audioService.seek(0)
    }
  }, [getLibrary, goTo])

  const playNext = useCallback((): void => {
    const library = getLibrary()
    const next = Q.advance(queueRef.current, library.paths, library.isPlayable, false)

    if (next) goTo(next)
  }, [getLibrary, goTo])

  // Hết bài: repeat one → phát lại; còn bài → phát tiếp; hết danh sách → dừng ở bài cuối
  useEffect(
    () =>
      audioService.onEnded(() => {
        // Hẹn "hết bài này" → dừng tại đây
        if (sleepTimerRef.current?.kind === 'track') {
          sleepTimerRef.current = null
          setSleepTimerState(null)
          return
        }

        const library = getLibrary()
        const next = Q.advance(queueRef.current, library.paths, library.isPlayable, true)

        if (!next) return

        if (next === queueRef.current) {
          // Repeat one: nghe lại từ đầu = lượt nghe mới
          startListening(next.current)
          audioService.seek(0)
          void audioService.resume()
          return
        }

        goTo(next)
      }),
    [getLibrary, goTo, startListening]
  )

  // ----------------------------------------
  // Chuyển bài liền mạch: nạp sẵn bài kế
  // ----------------------------------------

  useEffect(() => {
    audioService.setCrossfade(crossfadeSeconds)
  }, [crossfadeSeconds])

  // Đổi chế độ cân bằng âm lượng → áp ngay cho bài đang phát
  useEffect(() => {
    const song = songsRef.current.find((item) => item.filePath === queueRef.current.current)

    audioService.setGain(normalizationFactor(normalization, song))
  }, [normalization])

  const loaded = status === 'playing' || status === 'loading' || status === 'paused'

  // Bài kế đã nạp theo chế độ cân bằng nào — đổi chế độ thì nạp lại
  const preparedModeRef = useRef(normalization)

  useEffect(() => {
    const cancel = (): void => {
      preparedRef.current = null
      audioService.cancelPrepared()
    }

    // Đang dừng / hẹn tắt sau bài này → không nạp gì
    if (!loaded || !queue.current || sleepTimer?.kind === 'track') {
      cancel()
      return
    }

    const prepared = preparedRef.current

    // Đã nạp đúng cho hàng đợi này rồi (thư viện đổi vì lý do khác, vd. có ảnh bìa mới)
    if (
      prepared?.base === queue &&
      preparedModeRef.current === normalization &&
      prepared.next.current &&
      isPlayable(prepared.next.current)
    ) {
      return
    }

    const next = Q.advance(queue, libraryPaths, isPlayable, true)

    // Gapless / crossfade chỉ cho âm thanh: video đang phát hoặc sắp phát thì chuyển bài thường
    if (!next?.current || songsByPath.get(queue.current)?.hasVideo || songsByPath.get(next.current)?.hasVideo) {
      cancel()
      return
    }

    const filePath = next.current
    let stale = false

    window.api.music
      .getAudioSource(filePath)
      .then((source) => {
        if (stale) return

        preparedRef.current = { base: queue, next }
        preparedModeRef.current = normalization
        audioService.prepare(source, normalizationFactor(normalization, songsByPath.get(filePath)))
      })
      .catch((prepareError) => {
        // Không sao: hết bài sẽ đi đường thường và báo lỗi ở đó
        console.warn('Cannot preload next song:', prepareError)
      })

    return () => {
      stale = true
    }
  }, [loaded, queue, libraryPaths, isPlayable, songsByPath, sleepTimer, normalization])

  // audioService đã chuyển sang bài nạp sẵn → cập nhật hàng đợi theo
  useEffect(
    () =>
      audioService.onAdvance(() => {
        const prepared = preparedRef.current

        if (!prepared) return

        preparedRef.current = null
        startListening(prepared.next.current)

        // Bản SAO: repeat one trả lại đúng state cũ, phải đổi tham chiếu để nạp sẵn lần nữa
        setQueue({ ...prepared.next })
      }),
    [setQueue, startListening]
  )

  // ----------------------------------------
  // Hẹn giờ tắt
  // ----------------------------------------

  const setSleepTimer = useCallback((value: number | 'track' | null): void => {
    const next: SleepTimer =
      value === null ? null
        : value === 'track' ? { kind: 'track' }
          : { kind: 'time', endsAt: Date.now() + value * 60_000 }

    sleepTimerRef.current = next
    setSleepTimerState(next)

    // Huỷ bài nạp sẵn NGAY: bài đang phát có thể sắp hết
    if (next?.kind === 'track') {
      preparedRef.current = null
      audioService.cancelPrepared()
    }
  }, [])

  useEffect(() => {
    if (sleepTimer?.kind !== 'time') return

    // So với đồng hồ thật: máy ngủ / timer bị làm chậm vẫn tắt đúng
    const timer = window.setInterval(() => {
      if (Date.now() < sleepTimer.endsAt) return

      audioService.pause()
      sleepTimerRef.current = null
      setSleepTimerState(null)
    }, SLEEP_CHECK_MS)

    return () => window.clearInterval(timer)
  }, [sleepTimer])

  // Đếm lượt nghe: cộng dồn thời gian phát thật, bỏ qua đoạn tua
  useEffect(
    () =>
      audioService.onChange(() => {
        const session = listenRef.current
        const audio = audioService.getSnapshot()

        if (session.counted || !session.filePath || session.filePath !== queueRef.current.current) return

        if (audio.status === 'playing') {
          session.listened += listenedDelta(session.lastTime, audio.currentTime)
        }

        session.lastTime = audio.currentTime

        if (session.listened >= playCountThreshold(audio.duration)) {
          session.counted = true
          onPlayCountedRef.current?.(session.filePath)
        }
      }),
    []
  )

  // ========================================
  // 6. MODES & USER QUEUE
  // ========================================

  const toggleShuffle = useCallback((): void => {
    setQueue(Q.toggleShuffle(queueRef.current, getLibrary().paths))
  }, [getLibrary, setQueue])

  const cycleRepeat = useCallback((): void => {
    setQueue(Q.cycleRepeat(queueRef.current))
  }, [setQueue])

  // Thêm một hoặc nhiều bài vào hàng đợi (giữ đúng thứ tự truyền vào).
  // Chưa phát gì → phát bài đầu tiên luôn, các bài còn lại vào hàng đợi.
  const enqueue = useCallback(
    (input: LibraryItem | LibraryItem[], position: 'next' | 'end'): void => {
      const songs = (Array.isArray(input) ? input : [input]).filter((song) => song.available)

      if (songs.length === 0) return

      let rest = songs

      if (!queueRef.current.current) {
        // playSong cập nhật queueRef NGAY (trước khi chờ nạp âm thanh) → thêm phần còn lại sau nó
        void playSong(songs[0])
        rest = songs.slice(1)

        if (rest.length === 0) return
      }

      const paths = rest.map((song) => song.filePath)

      setQueue(
        position === 'next'
          ? Q.playNext(queueRef.current, paths)
          : Q.addToQueue(queueRef.current, paths)
      )

      const what = songs.length === 1 ? t().toast.songName(songs[0].title) : t().count.songs(songs.length)

      notifyRef.current(position === 'next' ? t().toast.willPlayNext(what) : t().toast.addedToQueue(what), 'info')
    },
    [playSong, setQueue]
  )

  const queuePlayNext = useCallback((songs: LibraryItem | LibraryItem[]) => enqueue(songs, 'next'), [enqueue])
  const queueAdd = useCallback((songs: LibraryItem | LibraryItem[]) => enqueue(songs, 'end'), [enqueue])

  const queueRemove = useCallback((index: number): void => {
    setQueue(Q.removeFromQueue(queueRef.current, index))
  }, [setQueue])

  const queueMove = useCallback((from: number, to: number): void => {
    setQueue(Q.moveInQueue(queueRef.current, from, to))
  }, [setQueue])

  const queueClear = useCallback((): void => {
    setQueue(Q.clearQueue(queueRef.current))
  }, [setQueue])

  // Bấm một bài trong hàng đợi → nhảy tới đó, bỏ các bài đứng trước nó
  const playFromQueue = useCallback(
    (index: number): void => {
      const state = queueRef.current
      const filePath = state.upNext[index]

      if (!filePath || !getLibrary().isPlayable(filePath)) return

      goTo({ ...state, current: filePath, upNext: state.upNext.slice(index + 1) })
      announce(filePath)
    },
    [announce, getLibrary, goTo]
  )

  // Bấm một bài "sắp phát từ thư viện" → ngữ cảnh nhảy tới đó, giữ nguyên hàng đợi
  const playFromUpcoming = useCallback(
    (song: LibraryItem): void => {
      if (!song.available) return

      goTo({ ...queueRef.current, current: song.filePath, anchor: song.filePath })
      announce(song.filePath)
    },
    [announce, goTo]
  )

  const forgetSongs = useCallback(
    (filePaths: string[]): void => {
      const paths = getLibrary().paths
      const removed = new Set(filePaths)

      if (queueRef.current.current && removed.has(queueRef.current.current)) {
        audioService.stop()
      }

      setQueue(Q.pruneRemoved(queueRef.current, paths, paths.filter((item) => !removed.has(item))))
    },
    [getLibrary, setQueue]
  )

  const remapSongs = useCallback(
    (moves: ReadonlyMap<string, string>): void => {
      const session = listenRef.current

      if (session.filePath) session.filePath = moves.get(session.filePath) ?? session.filePath

      setQueue(Q.remapPaths(queueRef.current, moves))
    },
    [setQueue]
  )

  // ========================================
  // 7. PERSISTENCE
  // ========================================

  const buildSnapshot = useCallback((): PlaybackSnapshot => {
    const state = queueRef.current
    const audio = audioService.getSnapshot()

    return {
      current: state.current,
      position: state.current ? audio.currentTime : 0,
      volume: audio.volume,
      muted: audio.muted,
      shuffle: state.shuffle,
      repeat: state.repeat,
      anchor: state.anchor,
      upNext: state.upNext,
      shuffledOrder: state.shuffledOrder,
      context: state.context
    }
  }, [])

  // Khôi phục khi thư viện đã tải xong (cần thư viện để biết bài nào còn tồn tại)
  useEffect(() => {
    if (!libraryLoaded || restoredRef.current) return

    let cancelled = false

    window.api.playback
      .get()
      .then(async (snapshot) => {
        if (cancelled || restoredRef.current) return

        restoredRef.current = true

        if (!snapshot) return

        audioService.setVolume(snapshot.volume)
        audioService.setMuted(snapshot.muted)

        // Bỏ các bài không còn trong thư viện
        const paths = songsRef.current.map((song) => song.filePath)
        const restored = Q.pruneRemoved(
          {
            current: snapshot.current,
            anchor: snapshot.anchor,
            upNext: snapshot.upNext,
            shuffle: snapshot.shuffle,
            repeat: snapshot.repeat,
            shuffledOrder: snapshot.shuffledOrder,
            context: snapshot.context
          },
          paths,
          paths
        )

        const currentSong = songsRef.current.find((song) => song.filePath === restored.current)

        if (!currentSong?.available) {
          setQueue({ ...restored, current: null })
          return
        }

        setQueue(restored)

        // Nạp lại bài cũ ở đúng vị trí, KHÔNG tự phát
        const videoId = youtubeIdOf(currentSong.filePath)

        if (videoId) {
          audioService.cueExternal(videoId, snapshot.position)
          return
        }

        try {
          const source = await window.api.music.getAudioSource(currentSong.filePath)
          audioService.load(
            source,
            snapshot.position,
            normalizationFactor(normalizationRef.current, currentSong)
          )

          // Nghe tiếp bài khôi phục cũng là một lượt nghe, tính từ vị trí đã lưu
          listenRef.current = {
            filePath: currentSong.filePath,
            listened: 0,
            lastTime: snapshot.position,
            counted: false
          }
        } catch (loadError) {
          console.error('Cannot restore last song:', loadError)
          setQueue({ ...restored, current: null })
        }
      })
      .catch((loadError) => {
        console.error('Cannot load playback state:', loadError)
        restoredRef.current = true
      })
      .finally(() => {
        if (!cancelled) setReady(true)
      })

    return () => {
      cancelled = true
    }
  }, [libraryLoaded, setQueue])

  // Lưu: khi hàng đợi / chế độ đổi, khi âm lượng / play-pause đổi, định kỳ khi đang phát,
  // và lần cuối khi đóng cửa sổ
  useEffect(() => {
    let saveTimer: number | undefined

    const save = (): void => {
      if (!restoredRef.current) return

      window.api.playback.save(buildSnapshot()).catch((saveError) => {
        console.error('Cannot save playback state:', saveError)
      })
    }

    const scheduleSave = (): void => {
      window.clearTimeout(saveTimer)
      saveTimer = window.setTimeout(save, SAVE_DEBOUNCE_MS)
    }

    // Âm lượng / mute / trạng thái phát đổi → lưu
    let last = audioService.getSnapshot()

    const unsubscribe = audioService.onChange(() => {
      const now = audioService.getSnapshot()

      if (now.volume !== last.volume || now.muted !== last.muted || now.status !== last.status) {
        scheduleSave()
      }

      last = now
    })

    const positionTimer = window.setInterval(() => {
      if (audioService.getSnapshot().status === 'playing') save()
    }, POSITION_SAVE_INTERVAL_MS)

    const saveOnExit = (): void => {
      if (restoredRef.current) window.api.playback.saveOnExit(buildSnapshot())
    }

    window.addEventListener('beforeunload', saveOnExit)

    return () => {
      window.clearTimeout(saveTimer)
      window.clearInterval(positionTimer)
      window.removeEventListener('beforeunload', saveOnExit)
      unsubscribe()
    }
  }, [buildSnapshot])

  // Hàng đợi / chế độ đổi → lưu (debounce)
  useEffect(() => {
    if (!restoredRef.current) return

    const timer = window.setTimeout(() => {
      window.api.playback.save(buildSnapshot()).catch((saveError) => {
        console.error('Cannot save playback state:', saveError)
      })
    }, SAVE_DEBOUNCE_MS)

    return () => window.clearTimeout(timer)
  }, [queue, buildSnapshot])

  // ========================================
  // 8. DERIVED VIEW STATE
  // ========================================

  const currentSong = queue.current ? songsByPath.get(queue.current) : undefined
  const isPlaying = status === 'playing' || status === 'loading'

  // Có bài trong player thì "Previous" luôn dùng được (ít nhất là quay về đầu bài)
  const hasPrevious = currentSong !== undefined
  const hasNext = useMemo(
    () => Q.advance(queue, libraryPaths, isPlayable, false) !== null,
    [queue, libraryPaths, isPlayable]
  )

  const upNext = useMemo(
    () =>
      queue.upNext.flatMap((filePath, index): QueueEntry[] => {
        const song = songsByPath.get(filePath)

        return song ? [{ song, index }] : []
      }),
    [queue.upNext, songsByPath]
  )

  const upcoming = useMemo(
    () =>
      Q.upcomingFromContext(queue, libraryPaths, isPlayable, UPCOMING_LIMIT)
        .map((filePath) => songsByPath.get(filePath))
        .filter((song): song is LibraryItem => song !== undefined),
    [queue, libraryPaths, isPlayable, songsByPath]
  )

  return {
    currentSong,
    status,
    isPlaying,
    error,
    hasPrevious,
    hasNext,
    shuffle: queue.shuffle,
    repeat: queue.repeat,
    upNext,
    upcoming,
    playSong,
    toggleSong,
    togglePlayback,
    playAll,
    playPrevious,
    playNext,
    stop,
    toggleShuffle,
    cycleRepeat,
    queuePlayNext,
    queueAdd,
    queueRemove,
    queueMove,
    queueClear,
    playFromQueue,
    playFromUpcoming,
    forgetSongs,
    remapSongs,
    ready,
    sleepTimer,
    setSleepTimer,
    onVideoStarted
  }
}
