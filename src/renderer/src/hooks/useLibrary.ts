import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import type {
  ArtworkOption,
  ImportProgress,
  ImportResult,
  LibraryChanges,
  LibrarySong,
  SongEdit
} from '../../../shared/types'
import { applyLibraryChanges } from '../services/libraryChanges'
import { audioService } from '../services/audioService'
import { isYouTubeSong, youtubeSongPath } from '../../../shared/youtube'
import { useOnline } from './useOnline'
import type { LibraryItem, Notify } from '../types'
import { t } from '../services/i18n'

// ========================================
// 1. HELPERS
// ========================================

function toLibraryItem(song: LibrarySong): LibraryItem {
  return {
    ...song,
    artworkLookup: song.artworkStatus,
    artworkOptions: []
  }
}

// Bài cần tự tìm ảnh online: chưa có ảnh, chưa từng bị đánh dấu not-found, file còn tồn tại
function needsArtworkLookup(song: LibraryItem): boolean {
  // MV: tên file kiểu "... (Official MV)" và ảnh bìa album không hợp → không tìm online
  return song.available && !song.hasVideo && song.artworkLookup === 'pending'
}

// Liệt kê tên file cho thông báo, tối đa vài file
function formatFileList(fileNames: string[]): string {
  const shown = fileNames.slice(0, 3).join(', ')
  const rest = fileNames.length - 3

  return rest > 0 ? t().toast.andMore(shown, rest) : shown
}

// ========================================
// 2. HOOK
// ========================================

export interface Library {
  songs: LibraryItem[]
  loaded: boolean
  importing: boolean

  // Tiến độ lượt import đang chạy (null = không import)
  importProgress: ImportProgress | null

  importFiles: () => Promise<void>
  importFolder: () => Promise<void>
  importDropped: (files: File[]) => Promise<void>

  // Bài main vừa import qua đường khác (vd. import playlist M3U)
  addImported: (songs: LibrarySong[]) => void
  removeSongs: (filePaths: string[]) => Promise<string[]>

  findArtwork: (filePath: string) => Promise<void>
  selectArtwork: (filePath: string, option: ArtworkOption) => void
  rejectArtwork: (filePath: string) => void

  // Người dùng chọn file ảnh trên máy làm ảnh bìa (một hoặc nhiều bài)
  chooseCustomArtwork: (filePaths: string[]) => Promise<void>

  // Thêm thư mục nhạc theo dõi (main mở hộp thoại, import nội dung)
  addWatchedFolder: () => Promise<void>

  // Quét lại thư mục theo dõi
  syncFolders: () => Promise<void>

  // Chỉ chỗ mới cho bài bị mất file
  locateSong: (filePath: string) => Promise<void>

  // Import các file được mở bằng app; trả đường dẫn thư viện để phát
  takeOpenedFiles: () => Promise<string[]>

  // Lưu link YouTube thành một bài. Trả false nếu không lưu được (đã báo lý do).
  addLink: (input: string) => Promise<boolean>
  editSongs: (filePaths: string[], changes: SongEdit) => void

  // Đăng ký nghe khi bài đổi đường dẫn (hàng đợi, playlist cần đổi theo). Trả hàm huỷ.
  onRelocated: (listener: (moves: Map<string, string>) => void) => () => void
}

// onlineArtwork: cài đặt "Tìm ảnh bìa trên Internet". Tắt → không gọi music:match-artwork
// (main cũng tự từ chối). Bài thiếu ảnh giữ trạng thái pending → bật lại là tìm tiếp.
export function useLibrary(notify: Notify, onlineArtwork: boolean): Library {
  const [songs, setSongs] = useState<LibraryItem[]>([])
  const [loaded, setLoaded] = useState(false)
  const [importing, setImporting] = useState(false)
  const [importProgress, setImportProgress] = useState<ImportProgress | null>(null)

  // Một lượt import tại một thời điểm (bấm liên tục / vừa kéo thả vừa bấm nút)
  const importingRef = useRef(false)

  useEffect(() => window.api.library.onImportProgress(setImportProgress), [])

  // Giữ notify mới nhất mà không làm thay đổi tham chiếu các callback bên dưới
  const notifyRef = useRef(notify)

  useEffect(() => {
    notifyRef.current = notify
  }, [notify])

  const onlineArtworkRef = useRef(onlineArtwork)

  // Bản sao danh sách bài cho effect "bật lại tìm ảnh" (không muốn effect chạy lại mỗi lần đổi bài)
  const songsRef = useRef(songs)

  useEffect(() => {
    songsRef.current = songs
  }, [songs])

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

  // ========================================
  // 3. ARTWORK LOOKUP
  // ========================================

  // Hỏi main process tìm ảnh bìa online cho một bài
  const findArtwork = useCallback(
    async (filePath: string): Promise<void> => {
      // Tắt trong Cài đặt → giữ nguyên 'pending'
      if (!onlineArtworkRef.current) return

      updateSong(filePath, { artworkLookup: 'searching' })

      try {
        const result = await window.api.music.matchArtwork(filePath)

        // Chắc chắn → dùng luôn (main đã lưu vào thư viện)
        if (result.status === 'matched') {
          updateSong(filePath, {
            artworkUrl: result.option.artworkDataUrl,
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
        // Không báo toast: mất mạng thì mọi bài đều lỗi, sẽ thành một tràng thông báo.
        // Dòng trạng thái "Retry" trên từng bài là đủ.
        console.error('Artwork lookup failed:', error)
        updateSong(filePath, { artworkLookup: 'failed' })
      }
    },
    [updateSong]
  )

  const selectArtwork = useCallback(
    (filePath: string, option: ArtworkOption): void => {
      updateSong(filePath, {
        artworkUrl: option.artworkDataUrl,
        artworkSource: 'online',
        artworkLookup: 'done',
        artworkOptions: []
      })

      // Lưu lựa chọn vào thư viện
      window.api.library.setArtwork(filePath, option.artworkDataUrl).catch((error) => {
        console.error('Cannot save artwork:', error)
        notifyRef.current(t().toast.artworkSaveFailed)
      })
    },
    [updateSong]
  )

  const rejectArtwork = useCallback(
    (filePath: string): void => {
      updateSong(filePath, {
        artworkLookup: 'not-found',
        artworkOptions: []
      })

      // Ghi nhớ để lần mở app sau không tự tìm lại
      window.api.library.rejectArtwork(filePath).catch((error) => {
        console.error('Cannot save artwork decision:', error)
      })
    },
    [updateSong]
  )

  // Tắt → bật lại tìm ảnh online: tìm tiếp các bài còn thiếu ảnh
  useEffect(() => {
    const wasEnabled = onlineArtworkRef.current

    onlineArtworkRef.current = onlineArtwork

    if (onlineArtwork && !wasEnabled) {
      songsRef.current.filter(needsArtworkLookup).forEach((song) => void findArtwork(song.filePath))
    }
  }, [onlineArtwork, findArtwork])

  // Ảnh tự chọn: main mở hộp thoại, kiểm tra ảnh, lưu; trả URL ảnh mới cho các bài
  const chooseCustomArtwork = useCallback(async (filePaths: string[]): Promise<void> => {
    try {
      const result = await window.api.library.chooseArtwork(filePaths)

      if (result.status === 'cancelled') return

      if (result.status === 'invalid') {
        notifyRef.current(t().toast.artworkInvalid)
        return
      }

      const changed = new Set(result.filePaths)

      setSongs((currentSongs) =>
        currentSongs.map((song) =>
          changed.has(song.filePath)
            ? { ...song, artworkUrl: result.artworkUrl, artworkSource: 'custom', artworkLookup: 'done', artworkOptions: [] }
            : song
        )
      )

      notifyRef.current(t().toast.artworkChanged(result.filePaths.length), 'info')
    } catch (error) {
      console.error('Cannot set custom artwork:', error)
      notifyRef.current(t().toast.artworkSaveFailed)
    }
  }, [])

  // ========================================
  // CHANGES TỪ MAIN (thư mục theo dõi, tìm lại file)
  // ========================================

  const relocatedListeners = useRef(new Set<(moves: Map<string, string>) => void>())

  const onRelocated = useCallback((listener: (moves: Map<string, string>) => void): (() => void) => {
    const listeners = relocatedListeners.current

    listeners.add(listener)

    return () => {
      listeners.delete(listener)
    }
  }, [])

  const applyChanges = useCallback(
    (changes: LibraryChanges): void => {
      setSongs((currentSongs) => applyLibraryChanges(currentSongs, changes, toLibraryItem))

      if (changes.relocated.length > 0) {
        const moves = new Map(changes.relocated.map(({ from, song }) => [from, song.filePath]))

        relocatedListeners.current.forEach((listener) => listener(moves))
      }

      changes.added.map(toLibraryItem).filter(needsArtworkLookup).forEach((song) => void findArtwork(song.filePath))

      if (changes.added.length > 0) {
        notifyRef.current(t().toast.added(changes.added.length), 'info')
      }
    },
    [findArtwork]
  )

  useEffect(() => window.api.library.onChanged(applyChanges), [applyChanges])

  const syncFolders = useCallback(async (): Promise<void> => {
    try {
      applyChanges(await window.api.library.sync())
    } catch (error) {
      console.error('Cannot sync watched folders:', error)
    }
  }, [applyChanges])

  const locateSong = useCallback(async (filePath: string): Promise<void> => {
    try {
      const result = await window.api.library.locate(filePath)

      if (result.status === 'invalid') {
        notifyRef.current(t().toast.locateInvalid)
      } else if (result.status === 'done') {
        applyChanges(result.changes)
        notifyRef.current(t().toast.located(result.changes.relocated.length), 'info')
      }
    } catch (error) {
      console.error('Cannot locate file:', error)
      notifyRef.current(t().toast.locateInvalid)
    }
  }, [applyChanges])

  // ========================================
  // 4. LOAD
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
        setLoaded(true)

        // Tiếp tục tìm ảnh cho bài còn dang dở từ lần trước
        items.filter(needsArtworkLookup).forEach((song) => void findArtwork(song.filePath))

        // Sau đó, ở nền: đọc lại các file bị sửa tag bằng app khác, rồi quét thư mục theo dõi
        return window.api.library.refresh().then((updated) => {
          if (cancelled || updated.length === 0) return

          const updates = new Map(updated.map((song) => [song.filePath, song]))

          setSongs((currentSongs) =>
            currentSongs.map((song) => {
              const fresh = updates.get(song.filePath)

              if (!fresh) return song

              // Giữ trạng thái tìm ảnh đang dở nếu file vẫn chưa có ảnh
              return fresh.artworkUrl
                ? toLibraryItem(fresh)
                : { ...toLibraryItem(fresh), artworkLookup: song.artworkLookup, artworkOptions: song.artworkOptions }
            })
          )
        }).catch((error) => {
          // Thư viện đã tải xong — lỗi đọc lại không đáng làm phiền người dùng
          console.error('Cannot refresh library metadata:', error)
        }).then(() => (cancelled ? undefined : syncFolders()))
      })
      .catch((error) => {
        console.error('Cannot load library:', error)

        if (cancelled) return

        setLoaded(true)
        notifyRef.current(t().toast.libraryLoadFailed)
      })

    return () => {
      cancelled = true
    }
  }, [findArtwork, syncFolders])

  // ========================================
  // 5. IMPORT & REMOVE
  // ========================================

  // Chạy một lượt import (chọn file / chọn thư mục / kéo thả) và báo kết quả
  const runImport = useCallback(
    async (start: () => Promise<ImportResult>): Promise<void> => {
      if (importingRef.current) {
        notifyRef.current(t().toast.importRunning, 'info')
        return
      }

      importingRef.current = true

      try {
        setImporting(true)

        // Main đọc metadata và lưu vào thư viện
        const result = await start()
        const added = result.added.map(toLibraryItem)

        // Hiện bài ngay, không chờ ảnh online.
        // Bỏ bài đã có: thư mục theo dõi có thể vừa đẩy cùng bài đó sang
        setSongs((currentSongs) => {
          const known = new Set(currentSongs.map((song) => song.filePath))

          return [...currentSongs, ...added.filter((song) => !known.has(song.filePath))]
        })

        // Tìm ảnh online ở nền cho bài thiếu ảnh
        added.filter(needsArtworkLookup).forEach((song) => void findArtwork(song.filePath))

        if (added.length > 1) {
          notifyRef.current(t().toast.added(added.length), 'info')
        }

        if (result.failed.length > 0) {
          notifyRef.current(
            t().toast.failed(result.failed.length, formatFileList(result.failed))
          )
        }

        if (result.unsupported.length > 0) {
          notifyRef.current(
            t().toast.unsupported(result.unsupported.length, formatFileList(result.unsupported))
          )
        }

        if (result.truncated) {
          notifyRef.current(t().toast.truncated)
        }

        if (result.skipped > 0 && added.length === 0 && result.failed.length === 0 && result.unsupported.length === 0) {
          notifyRef.current(t().toast.alreadyInLibrary, 'info')
        }
      } catch (error) {
        console.error('Import music failed:', error)
        notifyRef.current(t().toast.importFailed)
      } finally {
        importingRef.current = false
        setImporting(false)
        setImportProgress(null)
      }
    },
    [findArtwork]
  )

  const importFiles = useCallback(
    () => runImport(() => window.api.library.import()),
    [runImport]
  )

  const importFolder = useCallback(
    () => runImport(() => window.api.library.importFolder()),
    [runImport]
  )

  const importDropped = useCallback(
    (files: File[]) => runImport(() => window.api.library.importDropped(files)),
    [runImport]
  )

  const addWatchedFolder = useCallback(
    () => runImport(() => window.api.folders.add()),
    [runImport]
  )

  const takeOpenedFiles = useCallback(async (): Promise<string[]> => {
    let paths: string[] = []

    // Không đi qua runImport: file được mở phải được xử lý kể cả khi đang có lượt import khác
    // (main xếp hàng các thao tác thư viện)
    try {
      const opened = await window.api.files.takeOpened()

      paths = opened.paths

      const added = opened.result.added.map(toLibraryItem)

      setSongs((currentSongs) => {
        const known = new Set(currentSongs.map((song) => song.filePath))

        return [...currentSongs, ...added.filter((song) => !known.has(song.filePath))]
      })

      added.filter(needsArtworkLookup).forEach((song) => void findArtwork(song.filePath))

      const failed = [...opened.result.failed, ...opened.result.unsupported]

      if (failed.length > 0) {
        notifyRef.current(t().toast.failed(failed.length, formatFileList(failed)))
      }
    } catch (error) {
      console.error('Cannot open files:', error)
      notifyRef.current(t().toast.importFailed)
    }

    return paths
  }, [findArtwork])

  const addLink = useCallback(async (input: string): Promise<boolean> => {
    try {
      const result = await window.api.links.add(input)

      if (result.status === 'invalid') notifyRef.current(t().youtube.invalidLink)
      else if (result.status === 'not-found') notifyRef.current(t().youtube.notFound)
      else if (result.status === 'offline') notifyRef.current(t().youtube.offline)

      if (!('song' in result)) return false

      const item = toLibraryItem(result.song)

      setSongs((currentSongs) =>
        currentSongs.some((song) => song.filePath === item.filePath) ? currentSongs : [...currentSongs, item]
      )

      if (result.status === 'exists') notifyRef.current(t().youtube.exists(item.title), 'info')
      else if (result.status === 'restricted') notifyRef.current(t().youtube.savedRestricted)
      else notifyRef.current(t().youtube.added(item.title), 'info')

      return true
    } catch (error) {
      console.error('Cannot add link:', error)
      notifyRef.current(t().youtube.addFailed)
      return false
    }
  }, [])

  const editSongs = useCallback((filePaths: string[], changes: SongEdit): void => {
    window.api.library
      .editSongs(filePaths, changes)
      .then((edited) => {
        const byPath = new Map(edited.map((song) => [song.filePath, song]))

        setSongs((currentSongs) =>
          currentSongs.map((song) => {
            const fresh = byPath.get(song.filePath)

            if (!fresh) return song

            const { title, artist, album, albumArtist } = fresh

            return { ...song, title, artist, album, albumArtist }
          })
        )
      })
      .catch((error) => {
        console.error('Cannot edit songs:', error)
        notifyRef.current(t().edit.failed)
      })
  }, [])

  // Thời lượng của link chỉ biết khi trình phát đã nạp video
  const knownDurations = useRef(new Set<string>())

  useEffect(
    () =>
      audioService.onChange(() => {
        const { externalId, duration } = audioService.getSnapshot()

        if (!externalId || !duration || knownDurations.current.has(externalId)) return

        const filePath = youtubeSongPath(externalId)

        knownDurations.current.add(externalId)
        updateSong(filePath, { duration })
        window.api.links.setDuration(filePath, duration).catch((error) => console.error(error))
      }),
    [updateSong]
  )

  // Offline: bài từ link coi như không phát được (hiện mờ, hàng đợi bỏ qua)
  const online = useOnline()
  const visibleSongs = useMemo(
    () => (online ? songs : songs.map((song) => (isYouTubeSong(song.filePath) ? { ...song, available: false } : song))),
    [songs, online]
  )

  const addImported = useCallback(
    (newSongs: LibrarySong[]): void => {
      const added = newSongs.map(toLibraryItem)

      setSongs((currentSongs) => {
        const known = new Set(currentSongs.map((song) => song.filePath))

        return [...currentSongs, ...added.filter((song) => !known.has(song.filePath))]
      })

      added.filter(needsArtworkLookup).forEach((song) => void findArtwork(song.filePath))
    },
    [findArtwork]
  )

  // Xoá một hoặc nhiều bài khỏi thư viện (KHÔNG xoá file trên ổ đĩa).
  // Trả về các đường dẫn thực sự đã xoá.
  const removeSongs = useCallback(async (filePaths: string[]): Promise<string[]> => {
    try {
      const removedList = await window.api.library.remove(filePaths)
      const removed = new Set(removedList)

      setSongs((currentSongs) =>
        currentSongs.filter((song) => !removed.has(song.filePath))
      )

      if (removedList.length > 1) {
        notifyRef.current(t().toast.removed(removedList.length), 'info')
      }

      return removedList
    } catch (error) {
      console.error('Cannot remove songs:', error)
      notifyRef.current(t().toast.removeFailed(filePaths.length))
      return []
    }
  }, [])

  return {
    songs: visibleSongs,
    addLink,
    editSongs,
    loaded,
    importing,
    importProgress,
    importFiles,
    importFolder,
    importDropped,
    addImported,
    removeSongs,
    findArtwork,
    selectArtwork,
    rejectArtwork,
    chooseCustomArtwork,
    addWatchedFolder,
    syncFolders,
    locateSong,
    takeOpenedFiles,
    onRelocated
  }
}
