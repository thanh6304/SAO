import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'

import { clickSelect, emptySelection, orderedSelection, selectAll, type SelectMode, type Selection } from '../services/selection'
import type { LibraryItem } from '../types'
import { displayAlbum } from '../utils/library'
import { t } from '../services/i18n'
import { useT } from '../hooks/useT'
import SongRow, { type ReorderHandlers } from './SongRow'

// ========================================
// SONG LIST
// ========================================

// Cột thứ hai: mặc định Album; trang khác có thể thay (vd. số lần nghe)
export interface SecondaryColumn {
  label: string
  value: (song: LibraryItem) => string
}

// label là getter: đọc theo ngôn ngữ hiện hành mỗi lần vẽ
const ALBUM_COLUMN: SecondaryColumn = {
  get label() {
    return t().songList.columnAlbum
  },
  value: (song) => displayAlbum(song.album)
}

// Chiều cao một dòng — PHẢI khớp `.song-row { height }` trong main.css (danh sách ảo tính theo nó)
const ROW_HEIGHT = 60

// Số dòng vẽ thêm phía trên / dưới vùng nhìn thấy (cuộn nhanh không thấy khoảng trống)
const OVERSCAN_ROWS = 10

// Lần vẽ đầu (chưa đo được vùng cuộn): đủ lấp một màn hình lớn
const INITIAL_ROWS = 40

interface SongListProps {
  songs: LibraryItem[]
  currentFilePath: string | null
  isPlaying: boolean
  liked: Set<string>

  // null = ẩn cột thứ hai (vd. đang xem một album thì không cần cột Album)
  secondaryColumn?: SecondaryColumn | null

  // Cột đầu: số thứ tự trong danh sách hoặc số track
  numbering?: 'index' | 'track'

  // Có → cho kéo thả / Alt+↑↓ để sắp xếp (playlist)
  onMove?: (from: number, to: number) => void

  // Chọn nhiều bài. `list` = thứ tự đang hiển thị (để tính dải Shift + click, thứ tự thao tác).
  selection: Selection
  onSelectionChange: (selection: Selection, list: readonly string[]) => void

  // Danh sách nhận Ctrl + A (trang có 2 danh sách: chỉ danh sách chính nhận)
  primary?: boolean

  onToggle: (song: LibraryItem) => void
  onToggleLike: (song: LibraryItem) => void
  onOpenMenu: (song: LibraryItem, x: number, y: number) => void
  onChooseArtwork: (song: LibraryItem) => void
  onRetryArtwork: (song: LibraryItem) => void
}

function SongList({
  songs,
  currentFilePath,
  isPlaying,
  liked,
  secondaryColumn = ALBUM_COLUMN,
  numbering = 'index',
  onMove,
  selection,
  onSelectionChange,
  primary = true,
  onToggle,
  onToggleLike,
  onOpenMenu,
  onChooseArtwork,
  onRetryArtwork
}: SongListProps): React.JSX.Element {

  // ----------------------------------------
  // Chọn nhiều bài
  // Callback đọc state qua ref → tham chiếu ổn định → SongRow (memo) không re-render vô ích
  // ----------------------------------------

  const listPaths = useMemo(() => songs.map((song) => song.filePath), [songs])
  const selectionRef = useRef(selection)
  const listPathsRef = useRef(listPaths)
  const onSelectionChangeRef = useRef(onSelectionChange)
  const onToggleRef = useRef(onToggle)

  useEffect(() => {
    selectionRef.current = selection
    listPathsRef.current = listPaths
    onSelectionChangeRef.current = onSelectionChange
    onToggleRef.current = onToggle
  })

  const handleSelect = useCallback((song: LibraryItem, mode: SelectMode): void => {
    const list = listPathsRef.current

    onSelectionChangeRef.current(clickSelect(selectionRef.current, list, song.filePath, mode), list)
  }, [])

  // Click thường khi đang chọn: bỏ chọn rồi phát (giống File Explorer)
  const handleToggle = useCallback((song: LibraryItem): void => {
    if (selectionRef.current.paths.size > 0) {
      onSelectionChangeRef.current(emptySelection, listPathsRef.current)
    }

    onToggleRef.current(song)
  }, [])

  // Kéo một bài đang chọn → kéo cả nhóm (theo thứ tự hiển thị); kéo bài khác → chỉ bài đó
  const getDragPaths = useCallback((song: LibraryItem): string[] =>
    selectionRef.current.paths.has(song.filePath)
      ? orderedSelection(selectionRef.current, listPathsRef.current)
      : [song.filePath],
  [])

  // Ctrl + A chọn hết, Esc bỏ chọn (không bắt phím khi đang gõ / đang mở hộp thoại, menu)
  useEffect(() => {
    if (!primary) return

    const handleKeyDown = (event: KeyboardEvent): void => {
      const target = event.target as HTMLElement | null

      if (target?.closest('input, textarea, select, [contenteditable="true"]')) return
      if (document.querySelector('[role="dialog"], [role="menu"]')) return

      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a') {
        event.preventDefault()
        onSelectionChangeRef.current(selectAll(listPathsRef.current), listPathsRef.current)
      } else if (event.key === 'Escape' && selectionRef.current.paths.size > 0) {
        event.preventDefault()
        onSelectionChangeRef.current(emptySelection, listPathsRef.current)
      }
    }

    window.addEventListener('keydown', handleKeyDown)

    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [primary])

  // Album nhiều đĩa: đánh số "đĩa-track" (1-1, 1-3, 2-1), nếu không "1, 3, 1" rất khó hiểu
  const multiDisc = numbering === 'track' && songs.some((song) => (song.discNumber ?? 1) > 1)

  const numberOf = (song: LibraryItem, index: number): string => {
    if (numbering === 'index') return String(index + 1)

    const track = song.trackNumber ?? '–'

    return multiDisc ? `${song.discNumber ?? 1}-${track}` : String(track)
  }

  // ----------------------------------------
  // Kéo thả sắp xếp
  // ----------------------------------------

  const [drag, setDrag] = useState<{ from: number; over: number } | null>(null)
  const dragRef = useRef(drag)
  const onMoveRef = useRef(onMove)
  const lengthRef = useRef(songs.length)

  useEffect(() => {
    dragRef.current = drag
    onMoveRef.current = onMove
    lengthRef.current = songs.length
  })

  const canReorder = onMove !== undefined

  // Ổn định qua các lần render → SongRow (memo) không re-render vì handlers đổi
  const reorder = useMemo<ReorderHandlers | undefined>(
    () =>
      canReorder
        ? {
          start: (index) => setDrag({ from: index, over: index }),
          over: (index) => setDrag((current) =>
            current && current.over !== index ? { ...current, over: index } : current
          ),
          drop: (index) => {
            const current = dragRef.current

            if (current && current.from !== index) onMoveRef.current?.(current.from, index)
            setDrag(null)
          },
          end: () => setDrag(null),
          isActive: () => dragRef.current !== null,
          moveBy: (index, delta) => {
            const target = index + delta

            if (target >= 0 && target < lengthRef.current) onMoveRef.current?.(index, target)
          }
        }
        : undefined,
    [canReorder]
  )

  const messages = useT()
  const showSecondary = secondaryColumn !== null

  // ----------------------------------------
  // Danh sách ảo: chỉ vẽ các dòng đang nhìn thấy (+ dự phòng).
  // Đã đo với 5.000 bài: vẽ hết = 95.000 phần tử DOM, cuộn ~35 fps.
  // ----------------------------------------

  const listRef = useRef<HTMLUListElement>(null)
  const [range, setRange] = useState({ start: 0, end: INITIAL_ROWS })

  useLayoutEffect(() => {
    const list = listRef.current
    const scroller = list?.closest<HTMLElement>('.content')

    if (!list || !scroller) return

    const update = (): void => {
      // Vị trí của danh sách bên trong vùng cuộn (phía trên có tiêu đề, nút, có thể có lưới album)
      const listTop = list.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop
      const visibleTop = scroller.scrollTop - listTop

      const start = Math.max(0, Math.floor(visibleTop / ROW_HEIGHT) - OVERSCAN_ROWS)
      const end = Math.min(songs.length, Math.ceil((visibleTop + scroller.clientHeight) / ROW_HEIGHT) + OVERSCAN_ROWS)

      setRange((current) => (current.start === start && current.end === end ? current : { start, end }))
    }

    update()

    scroller.addEventListener('scroll', update, { passive: true })

    const observer = new ResizeObserver(update)
    observer.observe(scroller)

    return () => {
      scroller.removeEventListener('scroll', update)
      observer.disconnect()
    }
  }, [songs.length])

  const start = Math.min(range.start, songs.length)
  const end = Math.min(Math.max(range.end, start), songs.length)

  return (
    <section className={`song-list${showSecondary ? '' : ' song-list--no-album'}`} aria-label={messages.songList.label}>
      <div className="song-list__header" aria-hidden="true">
        <span className="song-row__index">#</span>
        <span />
        <span>{messages.songList.columnTitle}</span>
        {showSecondary && <span>{secondaryColumn.label}</span>}
        <span />
        <span className="song-row__duration">{messages.songList.columnTime}</span>
        <span />
      </div>

      <ul
        ref={listRef}
        className="song-list__rows"
        // Khoảng trống thay cho các dòng không vẽ → thanh cuộn vẫn đúng chiều dài
        style={{ paddingTop: start * ROW_HEIGHT, paddingBottom: (songs.length - end) * ROW_HEIGHT }}
      >
        {songs.slice(start, end).map((song, offset) => {
          const index = start + offset
          const isCurrent = song.filePath === currentFilePath

          const dragState = !drag
            ? null
            : drag.from === index
              ? 'dragging'
              : drag.over === index
                ? 'target'
                : null

          return (
            <SongRow
              // Playlist không có bài trùng → đường dẫn đủ làm key
              key={song.filePath}
              song={song}
              index={index}
              number={numberOf(song, index)}
              secondaryText={showSecondary ? secondaryColumn.value(song) : null}
              isCurrent={isCurrent}
              isPlaying={isCurrent && isPlaying}
              isLiked={liked.has(song.filePath)}
              isSelected={selection.paths.has(song.filePath)}
              reorder={reorder}
              dragState={dragState}
              onToggle={handleToggle}
              onSelect={handleSelect}
              getDragPaths={getDragPaths}
              onToggleLike={onToggleLike}
              onOpenMenu={onOpenMenu}
              onChooseArtwork={onChooseArtwork}
              onRetryArtwork={onRetryArtwork}
            />
          )
        })}
      </ul>
    </section>
  )
}

export default SongList
