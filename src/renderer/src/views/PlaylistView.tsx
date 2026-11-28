import { useCallback, useMemo } from 'react'

import PageHeader from '../components/PageHeader'
import PlaylistCover from '../components/PlaylistCover'
import SongList from '../components/SongList'
import { ExportIcon, PencilIcon, TrashIcon } from '../components/icons'
import type { Player } from '../hooks/usePlayer'
import type { Playlist } from '../../../shared/types'
import type { LibraryItem } from '../types'
import { formatTotalDuration, pluralize, totalDuration } from '../utils/library'
import { PlayButtons, type SongHandlers } from './shared'

// ========================================
// PLAYLIST VIEW
// ========================================

interface PlaylistViewProps {
  playlist: Playlist | undefined
  songsByPath: Map<string, LibraryItem>
  player: Player
  handlers: SongHandlers
  onBack: () => void
  onRename: (playlist: Playlist) => void
  onDelete: (playlist: Playlist) => void
  onExport: (playlist: Playlist) => void
  onMove: (playlist: Playlist, from: number, to: number) => void
}

function PlaylistView({
  playlist,
  songsByPath,
  player,
  handlers,
  onBack,
  onRename,
  onDelete,
  onExport,
  onMove
}: PlaylistViewProps): React.JSX.Element {

  const songs = useMemo(
    () => (playlist?.songs ?? []).flatMap((filePath) => {
      const song = songsByPath.get(filePath)

      return song ? [song] : []
    }),
    [playlist, songsByPath]
  )

  // Ngữ cảnh phát = playlist theo thứ tự
  const context = useMemo(() => songs.map((song) => song.filePath), [songs])

  const { toggleSong } = player

  const handleToggle = useCallback(
    (song: LibraryItem): void => void toggleSong(song, context),
    [toggleSong, context]
  )

  // Vị trí hiển thị → vị trí trong playlist (thường trùng nhau; phòng khi có bài không tải được)
  const handleMove = useCallback(
    (from: number, to: number): void => {
      if (!playlist) return

      const fromIndex = playlist.songs.indexOf(songs[from].filePath)
      const toIndex = playlist.songs.indexOf(songs[to].filePath)

      if (fromIndex >= 0 && toIndex >= 0) onMove(playlist, fromIndex, toIndex)
    },
    [playlist, songs, onMove]
  )

  if (!playlist) {
    return (
      <>
        <PageHeader title="Playlist not found" onBack={onBack} />
        <div className="empty-state text-muted">This playlist no longer exists.</div>
      </>
    )
  }

  return (
    <>
      <PageHeader
        eyebrow="Playlist"
        title={playlist.name}
        onBack={onBack}
        artwork={<PlaylistCover songs={songs} size={176} className="playlist-cover--hero" />}
        subtitle={
          songs.length > 0
            ? `${pluralize(songs.length, 'song')} · ${formatTotalDuration(totalDuration(songs))}`
            : 'Empty playlist'
        }
      >
        <button type="button" className="icon-button" onClick={() => onRename(playlist)} aria-label="Rename playlist" title="Rename">
          <PencilIcon size={18} />
        </button>
        <button
          type="button"
          className="icon-button"
          onClick={() => onExport(playlist)}
          disabled={songs.length === 0}
          aria-label="Export playlist as M3U"
          title="Export as .m3u8"
        >
          <ExportIcon size={18} />
        </button>
        <button type="button" className="icon-button icon-button--danger" onClick={() => onDelete(playlist)} aria-label="Delete playlist" title="Delete">
          <TrashIcon size={18} />
        </button>
      </PageHeader>

      {songs.length > 0 ? (
        <>
          <div className="view-toolbar">
            <PlayButtons songs={songs} onPlayAll={player.playAll} />
            <span className="text-muted view-toolbar__hint">Drag songs (or Alt + ↑ / ↓) to reorder</span>
          </div>

          <SongList
            songs={songs}
            currentFilePath={player.currentSong?.filePath ?? null}
            isPlaying={player.isPlaying}
            onMove={handleMove}
            onToggle={handleToggle}
            {...handlers}
          />
        </>
      ) : (
        <div className="empty-state text-muted">
          Right-click any song and choose &ldquo;Add to playlist…&rdquo; to add it here.
        </div>
      )}
    </>
  )
}

export default PlaylistView
