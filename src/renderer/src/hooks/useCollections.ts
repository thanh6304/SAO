import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import type { ListeningStats, M3uImportResult, Playlist } from '../../../shared/types'
import type { Notify } from '../types'
import { t } from '../services/i18n'

// ========================================
// COLLECTIONS
// Playlist người dùng, Yêu thích, lịch sử nghe. Dữ liệu do main quản lý (playlists.json,
// stats.json) — hook này chỉ giữ bản sao để hiển thị và gửi yêu cầu thay đổi.
// ========================================

export interface Collections {
  loaded: boolean
  playlists: Playlist[]
  liked: Set<string>

  // Thứ tự bấm thích (cũ → mới)
  likedOrder: string[]
  stats: ListeningStats

  createPlaylist: (name: string, songs?: string[]) => Promise<Playlist | null>
  renamePlaylist: (id: string, name: string) => Promise<void>
  deletePlaylist: (id: string) => Promise<boolean>
  addToPlaylist: (id: string, songs: string[]) => Promise<void>
  removeFromPlaylist: (id: string, filePaths: string | string[]) => Promise<void>
  movePlaylistSong: (id: string, from: number, to: number) => Promise<void>
  exportPlaylist: (id: string) => Promise<void>
  // Có thể import thêm bài vào thư viện → người gọi phải đưa result.import.added vào useLibrary
  importPlaylist: () => Promise<M3uImportResult | null>

  toggleLiked: (filePath: string) => Promise<void>
  setLikedMany: (filePaths: string[], liked: boolean) => Promise<void>
  recordPlay: (filePath: string) => void
  clearRecent: () => Promise<void>

  // Bài bị xoá khỏi thư viện → main đã dọn, cập nhật bản sao ở đây
  forgetSongs: (filePaths: string[]) => void

  // Đọc lại từ main (đường dẫn bài vừa đổi)
  reload: () => void
// Đọc lại từ main (đường dẫn bài vừa đổi)  reload: () => void
}

const EMPTY_STATS: ListeningStats = { recent: [], playCounts: {} }

export function useCollections(notify: Notify): Collections {
  const [loaded, setLoaded] = useState(false)
  const [playlists, setPlaylists] = useState<Playlist[]>([])
  const [likedOrder, setLikedOrder] = useState<string[]>([])
  const [stats, setStats] = useState<ListeningStats>(EMPTY_STATS)

  const notifyRef = useRef(notify)

  useEffect(() => {
    notifyRef.current = notify
  }, [notify])

  // Báo lỗi chung cho mọi thao tác
  const attempt = useCallback(async <T>(action: () => Promise<T>, failure: string): Promise<T | null> => {
    try {
      return await action()
    } catch (error) {
      console.error(failure, error)
      notifyRef.current(failure)
      return null
    }
  }, [])

  // ========================================
  // 1. LOAD
  // ========================================

  useEffect(() => {
    let cancelled = false

    Promise.all([window.api.playlists.get(), window.api.stats.get()])
      .then(([state, listening]) => {
        if (cancelled) return

        setPlaylists(state.playlists)
        setLikedOrder(state.liked)
        setStats(listening)
        setLoaded(true)
      })
      .catch((error) => {
        console.error('Cannot load playlists:', error)

        if (cancelled) return

        setLoaded(true)
        notifyRef.current(t().toast.playlistsLoadFailed)
      })

    return () => {
      cancelled = true
    }
  }, [])

  const replacePlaylist = useCallback((updated: Playlist): void => {
    setPlaylists((current) => current.map((item) => (item.id === updated.id ? updated : item)))
  }, [])

  // Main vừa đổi đường dẫn bài trong playlist / lượt nghe → đọc lại
  const reload = useCallback((): void => {
    Promise.all([window.api.playlists.get(), window.api.stats.get()])
      .then(([state, listening]) => {
        setPlaylists(state.playlists)
        setLikedOrder(state.liked)
        setStats(listening)
      })
      .catch((error) => console.error('Cannot reload playlists:', error))
  }, [])

  // ========================================
  // 2. PLAYLISTS
  // ========================================

  const createPlaylist = useCallback(
    async (name: string, songs?: string[]): Promise<Playlist | null> => {
      const playlist = await attempt(() => window.api.playlists.create(name, songs), t().toast.playlistCreateFailed)

      if (playlist) setPlaylists((current) => [...current, playlist])

      return playlist
    },
    [attempt]
  )

  const renamePlaylist = useCallback(
    async (id: string, name: string): Promise<void> => {
      const updated = await attempt(() => window.api.playlists.rename(id, name), t().toast.playlistRenameFailed)

      if (updated) replacePlaylist(updated)
    },
    [attempt, replacePlaylist]
  )

  const deletePlaylist = useCallback(
    async (id: string): Promise<boolean> => {
      const done = await attempt(async () => {
        await window.api.playlists.delete(id)
        return true
      }, t().toast.playlistDeleteFailed)

      if (done) setPlaylists((current) => current.filter((item) => item.id !== id))

      return done === true
    },
    [attempt]
  )

  const addToPlaylist = useCallback(
    async (id: string, songs: string[]): Promise<void> => {
      const result = await attempt(() => window.api.playlists.addSongs(id, songs), t().toast.playlistAddFailed)

      if (!result) return

      replacePlaylist(result.playlist)

      const name = result.playlist.name

      if (result.added > 0 && result.duplicates > 0) {
        notifyRef.current(t().toast.addedSomeToPlaylist(name, result.added, result.duplicates), 'info')
      } else if (result.added > 0) {
        notifyRef.current(t().toast.addedToPlaylist(name, result.added), 'info')
      } else if (result.duplicates > 0) {
        notifyRef.current(t().toast.alreadyInPlaylist(name), 'info')
      }
    },
    [attempt, replacePlaylist]
  )

  const removeFromPlaylist = useCallback(
    async (id: string, filePaths: string | string[]): Promise<void> => {
      const updated = await attempt(
        () => window.api.playlists.removeSong(id, filePaths),
        t().toast.playlistRemoveFailed
      )

      if (updated) replacePlaylist(updated)
    },
    [attempt, replacePlaylist]
  )

  const movePlaylistSong = useCallback(
    async (id: string, from: number, to: number): Promise<void> => {
      // Cập nhật ngay để kéo thả mượt, main xác nhận sau
      setPlaylists((current) =>
        current.map((item) => {
          if (item.id !== id) return item

          const songs = [...item.songs]
          const [song] = songs.splice(from, 1)

          songs.splice(to, 0, song)

          return { ...item, songs }
        })
      )

      const updated = await attempt(() => window.api.playlists.moveSong(id, from, to), t().toast.playlistReorderFailed)

      if (updated) replacePlaylist(updated)
    },
    [attempt, replacePlaylist]
  )

  const exportPlaylist = useCallback(
    async (id: string): Promise<void> => {
      const saved = await attempt(() => window.api.playlists.exportM3u(id), t().toast.playlistExportFailed)

      if (saved) notifyRef.current(t().toast.playlistExported, 'info')
    },
    [attempt]
  )

  const importPlaylist = useCallback(async (): Promise<M3uImportResult | null> => {
    const result = await attempt(() => window.api.playlists.importM3u(), t().toast.playlistImportFailed)

    if (!result) return null

    if (result.playlist) {
      const playlist = result.playlist

      setPlaylists((current) => [...current, playlist])
      notifyRef.current(t().toast.playlistImported(playlist.name, playlist.songs.length), 'info')
    }

    if (result.missing > 0) {
      notifyRef.current(t().toast.playlistMissing(result.missing))
    }

    if (!result.playlist && result.missing === 0) {
      notifyRef.current(t().toast.playlistFileEmpty, 'info')
    }

    return result
  }, [attempt])

  // ========================================
  // 3. LIKED & STATS
  // ========================================

  const liked = useMemo(() => new Set(likedOrder), [likedOrder])
  const likedRef = useRef(liked)
  const likedOrderRef = useRef(likedOrder)

  useEffect(() => {
    likedRef.current = liked
    likedOrderRef.current = likedOrder
  }, [liked, likedOrder])

  const toggleLiked = useCallback(
    async (filePath: string): Promise<void> => {
      const next = !likedRef.current.has(filePath)

      // Đổi ngay trên giao diện, hoàn tác nếu main báo lỗi
      setLikedOrder((current) => (next ? [...current, filePath] : current.filter((item) => item !== filePath)))

      const saved = await attempt(() => window.api.playlists.setLiked(filePath, next), t().toast.likedUpdateFailed)

      if (saved) {
        setLikedOrder(saved)
      } else {
        setLikedOrder((current) => (next ? current.filter((item) => item !== filePath) : [...current, filePath]))
      }
    },
    [attempt]
  )

  // Thích / bỏ thích nhiều bài (thanh thao tác khi chọn nhiều bài)
  const setLikedMany = useCallback(
    async (filePaths: string[], liked: boolean): Promise<void> => {
      if (filePaths.length === 0) return

      const before = likedOrderRef.current
      const targets = new Set(filePaths)

      // Đổi ngay trên giao diện, hoàn tác nếu main báo lỗi
      setLikedOrder((current) =>
        liked
          ? [...current, ...filePaths.filter((filePath) => !current.includes(filePath))]
          : current.filter((filePath) => !targets.has(filePath))
      )

      const saved = await attempt(
        () => window.api.playlists.setLikedMany(filePaths, liked),
        t().toast.likedUpdateFailed
      )

      setLikedOrder(saved ?? before)

      if (saved) {
        notifyRef.current(
          liked
            ? t().toast.likedMany(filePaths.length)
            : t().toast.unlikedMany(filePaths.length),
          'info'
        )
      }
    },
    [attempt]
  )

  const recordPlay = useCallback((filePath: string): void => {
    window.api.stats
      .recordPlay(filePath)
      .then(setStats)
      .catch((error) => console.error('Cannot record play:', error))
  }, [])

  const clearRecent = useCallback(async (): Promise<void> => {
    const updated = await attempt(() => window.api.stats.clearRecent(), t().toast.historyClearFailed)

    if (updated) setStats(updated)
  }, [attempt])

  const forgetSongs = useCallback((filePaths: string[]): void => {
    const removed = new Set(filePaths)
    const keep = (filePath: string): boolean => !removed.has(filePath)

    setPlaylists((current) => current.map((item) => ({ ...item, songs: item.songs.filter(keep) })))
    setLikedOrder((current) => current.filter(keep))
    setStats((current) => ({
      recent: current.recent.filter((record) => keep(record.filePath)),
      playCounts: Object.fromEntries(Object.entries(current.playCounts).filter(([filePath]) => keep(filePath)))
    }))
  }, [])

  return {
    loaded,
    playlists,
    liked,
    likedOrder,
    stats,
    createPlaylist,
    renamePlaylist,
    deletePlaylist,
    addToPlaylist,
    removeFromPlaylist,
    movePlaylistSong,
    exportPlaylist,
    importPlaylist,
    toggleLiked,
    setLikedMany,
    recordPlay,
    clearRecent,
    forgetSongs,
    reload
  }
}
