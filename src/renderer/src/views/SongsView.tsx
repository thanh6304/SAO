import { useCallback, useDeferredValue, useMemo, useState } from 'react'

import ImportButton from '../components/ImportButton'
import PageHeader from '../components/PageHeader'
import SearchBox from '../components/SearchBox'
import SongList from '../components/SongList'
import { SortAscendingIcon, SortDescendingIcon } from '../components/icons'
import type { Player } from '../hooks/usePlayer'
import { usePersistentState } from '../hooks/usePersistentState'
import type { LibraryItem } from '../types'
import {
  createSongMatcher,
  formatTotalDuration,
  pluralize,
  SORT_OPTIONS,
  sortSongs,
  totalDuration,
  type SortDirection,
  type SortKey
} from '../utils/library'
import { PlayButtons, type SongHandlers } from './shared'

// ========================================
// SONGS VIEW — toàn bộ thư viện, tìm kiếm + sắp xếp
// ========================================

interface SongSort {
  key: SortKey
  direction: SortDirection
}

const DEFAULT_SORT: SongSort = { key: 'added', direction: 'asc' }

function isSongSort(value: unknown): value is SongSort {
  const sort = value as SongSort | null

  return (
    typeof sort === 'object' && sort !== null &&
    SORT_OPTIONS.some((option) => option.key === sort.key) &&
    (sort.direction === 'asc' || sort.direction === 'desc')
  )
}

interface SongsViewProps {
  songs: LibraryItem[]
  loaded: boolean
  importing: boolean
  player: Player
  handlers: SongHandlers
  onImportFiles: () => void
  onImportFolder: () => void
}

function SongsView({
  songs,
  loaded,
  importing,
  player,
  handlers,
  onImportFiles,
  onImportFolder
}: SongsViewProps): React.JSX.Element {

  const [query, setQuery] = useState('')

  // Ô nhập cập nhật ngay; việc lọc (nặng với thư viện lớn) chạy sau, không chặn gõ phím
  const deferredQuery = useDeferredValue(query)
  const [sort, setSort] = usePersistentState<SongSort>('songs-sort', DEFAULT_SORT, isSongSort)

  const visible = useMemo(
    () => sortSongs(songs.filter(createSongMatcher(deferredQuery)), sort.key, sort.direction),
    [songs, deferredQuery, sort]
  )

  // Ngữ cảnh phát = đúng danh sách đang hiển thị.
  // Không lọc + thứ tự mặc định → null (cả thư viện: bài mới import tự nối vào).
  const isDefaultList = !deferredQuery.trim() && sort.key === 'added' && sort.direction === 'asc'

  const context = useMemo(
    () => (isDefaultList ? null : visible.map((song) => song.filePath)),
    [isDefaultList, visible]
  )

  const { toggleSong } = player

  const handleToggle = useCallback(
    (song: LibraryItem): void => void toggleSong(song, context),
    [toggleSong, context]
  )

  const subtitle = deferredQuery.trim()
    ? `${visible.length} of ${pluralize(songs.length, 'song')}`
    : songs.length > 0
      ? `${pluralize(songs.length, 'song')} · ${formatTotalDuration(totalDuration(songs))}`
      : null

  return (
    <>
      <PageHeader title="Songs" subtitle={subtitle}>
        <ImportButton importing={importing} onImportFiles={onImportFiles} onImportFolder={onImportFolder} />
      </PageHeader>

      {songs.length > 0 && (
        <div className="view-toolbar">
          <PlayButtons songs={visible} onPlayAll={player.playAll} />

          <div className="view-toolbar__right">
            <SearchBox value={query} onChange={setQuery} placeholder="Search songs, artists, albums" />

            <label className="select">
              <span className="visually-hidden">Sort by</span>
              <select
                value={sort.key}
                onChange={(event) => setSort({ ...sort, key: event.target.value as SortKey })}
              >
                {SORT_OPTIONS.map((option) => (
                  <option key={option.key} value={option.key}>{option.label}</option>
                ))}
              </select>
            </label>

            <button
              type="button"
              className="icon-button"
              onClick={() => setSort({ ...sort, direction: sort.direction === 'asc' ? 'desc' : 'asc' })}
              aria-label={sort.direction === 'asc' ? 'Sort ascending' : 'Sort descending'}
              title={sort.direction === 'asc' ? 'Ascending' : 'Descending'}
            >
              {sort.direction === 'asc' ? <SortAscendingIcon size={18} /> : <SortDescendingIcon size={18} />}
            </button>
          </div>
        </div>
      )}

      {visible.length > 0 ? (
        <SongList
          songs={visible}
          currentFilePath={player.currentSong?.filePath ?? null}
          isPlaying={player.isPlaying}
          onToggle={handleToggle}
          {...handlers}
        />
      ) : !loaded ? (
        <div className="empty-state text-muted">Loading library…</div>
      ) : songs.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state__title">Your library is empty</div>
          <p className="text-muted">
            Import music files or a whole folder — or just drag them into this window.
            Songs play straight from your disk; nothing is uploaded.
          </p>
          <div className="play-buttons">
            <button type="button" className="button button--primary" onClick={onImportFiles} disabled={importing}>
              Import files
            </button>
            <button type="button" className="button" onClick={onImportFolder} disabled={importing}>
              Import folder
            </button>
          </div>
        </div>
      ) : (
        <div className="empty-state text-muted">No songs match &ldquo;{query}&rdquo;.</div>
      )}
    </>
  )
}

export default SongsView
