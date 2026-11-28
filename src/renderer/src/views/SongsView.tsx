import { useCallback, useDeferredValue, useMemo, useState } from 'react'

import ImportButton from '../components/ImportButton'
import PageHeader from '../components/PageHeader'
import SearchBox from '../components/SearchBox'
import SongList from '../components/SongList'
import { SortAscendingIcon, SortDescendingIcon } from '../components/icons'
import type { Player } from '../hooks/usePlayer'
import { usePersistentState } from '../hooks/usePersistentState'
import { useT } from '../hooks/useT'
import type { LibraryItem } from '../types'
import {
  createSongMatcher,
  formatTotalDuration,
  SONG_KINDS,
  songKind,
  SORT_KEYS,
  sortSongs,
  totalDuration,
  type SongKind,
  type SortDirection,
  type SortKey
} from '../utils/library'
import { emptySelection } from '../services/selection'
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
    SORT_KEYS.includes(sort.key) &&
    (sort.direction === 'asc' || sort.direction === 'desc')
  )
}

type KindFilter = 'all' | SongKind

function isKindFilter(value: unknown): value is KindFilter {
  return value === 'all' || SONG_KINDS.includes(value as SongKind)
}

interface SongsViewProps {
  songs: LibraryItem[]
  loaded: boolean
  importing: boolean
  player: Player
  handlers: SongHandlers
  onImportFiles: () => void
  onImportFolder: () => void
  onAddLink: () => void
}

function SongsView({
  songs,
  loaded,
  importing,
  player,
  handlers,
  onImportFiles,
  onImportFolder,
  onAddLink
}: SongsViewProps): React.JSX.Element {

  const t = useT()
  const [query, setQuery] = useState('')

  // Ô nhập cập nhật ngay; việc lọc (nặng với thư viện lớn) chạy sau, không chặn gõ phím
  const deferredQuery = useDeferredValue(query)
  const [sort, setSort] = usePersistentState<SongSort>('songs-sort', DEFAULT_SORT, isSongSort)

  const [storedKind, setKind] = usePersistentState<KindFilter>('songs-kind', 'all', isKindFilter)

  // Các loại đang có trong thư viện; chỉ hiện bộ lọc khi có từ hai loại
  const kinds = useMemo(() => {
    const present = new Set(songs.map(songKind))

    return SONG_KINDS.filter((item) => present.has(item))
  }, [songs])

  // Loại đang chọn không còn bài nào (hoặc chỉ còn một loại) → coi như "Tất cả"
  const kind: KindFilter = storedKind !== 'all' && kinds.length > 1 && kinds.includes(storedKind) ? storedKind : 'all'

  const visible = useMemo(() => {
    const ofKind = kind === 'all' ? songs : songs.filter((song) => songKind(song) === kind)

    return sortSongs(ofKind.filter(createSongMatcher(deferredQuery)), sort.key, sort.direction)
  }, [songs, kind, deferredQuery, sort])

  // Ngữ cảnh phát = đúng danh sách đang hiển thị.
  // Không lọc + thứ tự mặc định → null (cả thư viện: bài mới import tự nối vào).
  const isDefaultList = kind === 'all' && !deferredQuery.trim() && sort.key === 'added' && sort.direction === 'asc'

  const context = useMemo(
    () => (isDefaultList ? null : visible.map((song) => song.filePath)),
    [isDefaultList, visible]
  )

  const { toggleSong } = player

  const handleToggle = useCallback(
    (song: LibraryItem): void => void toggleSong(song, context),
    [toggleSong, context]
  )

  const subtitle = deferredQuery.trim() || kind !== 'all'
    ? t.songs.filtered(visible.length, songs.length)
    : songs.length > 0
      ? `${t.count.songs(songs.length)} · ${formatTotalDuration(totalDuration(songs))}`
      : null

  return (
    <>
      <PageHeader title={t.songs.title} subtitle={subtitle}>
        <ImportButton importing={importing} onImportFiles={onImportFiles} onImportFolder={onImportFolder}
          onAddLink={onAddLink}
        />
      </PageHeader>

      {songs.length > 0 && (
        <div className="view-toolbar">
          <PlayButtons songs={visible} onPlayAll={player.playAll} />

          <div className="view-toolbar__right">
            <SearchBox value={query} onChange={setQuery} placeholder={t.songs.searchPlaceholder} />

            <label className="select">
              <span className="visually-hidden">{t.songs.sortBy}</span>
              <select
                value={sort.key}
                onChange={(event) => setSort({ ...sort, key: event.target.value as SortKey })}
              >
                {SORT_KEYS.map((key) => (
                  <option key={key} value={key}>{t.sort[key]}</option>
                ))}
              </select>
            </label>

            <button
              type="button"
              className="icon-button"
              onClick={() => setSort({ ...sort, direction: sort.direction === 'asc' ? 'desc' : 'asc' })}
              aria-label={sort.direction === 'asc' ? t.songs.sortAscending : t.songs.sortDescending}
              title={sort.direction === 'asc' ? t.songs.ascending : t.songs.descending}
            >
              {sort.direction === 'asc' ? <SortAscendingIcon size={18} /> : <SortDescendingIcon size={18} />}
            </button>
          </div>
        </div>
      )}

      {kinds.length > 1 && (
        <div className="kind-filter" role="group" aria-label={t.kinds.label}>
          {(['all', ...kinds] as KindFilter[]).map((item) => (
            <button
              key={item}
              type="button"
              className={`kind-filter__chip${kind === item ? ' is-active' : ''}`}
              aria-pressed={kind === item}
              onClick={() => {
                setKind(item)
                // Bài bị lọc đi không được nằm lại trong lựa chọn (thao tác nhóm sẽ đụng bài không thấy)
                handlers.onSelectionChange(emptySelection, [])
              }}
            >
              {t.kinds[item]}
            </button>
          ))}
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
        <div className="empty-state text-muted">{t.songs.loading}</div>
      ) : songs.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state__title">{t.songs.emptyTitle}</div>
          <p className="text-muted">
            {t.songs.emptyHint}
          </p>
          <div className="play-buttons">
            <button type="button" className="button button--primary" onClick={onImportFiles} disabled={importing}>
              {t.songs.importFiles}
            </button>
            <button type="button" className="button" onClick={onImportFolder} disabled={importing}>
              {t.songs.importFolder}
            </button>
          </div>
        </div>
      ) : (
        <div className="empty-state text-muted">{t.songs.noMatch(query)}</div>
      )}
    </>
  )
}

export default SongsView
