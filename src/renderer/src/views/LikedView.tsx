import { useCallback, useMemo } from 'react'

import PageHeader from '../components/PageHeader'
import SongList from '../components/SongList'
import { HeartFilledIcon } from '../components/icons'
import type { Player } from '../hooks/usePlayer'
import type { LibraryItem } from '../types'
import { formatTotalDuration, pluralize, totalDuration } from '../utils/library'
import { PlayButtons, type SongHandlers } from './shared'

// ========================================
// LIKED SONGS — mới thích nhất ở trên cùng
// ========================================

interface LikedViewProps {
  likedOrder: string[]
  songsByPath: Map<string, LibraryItem>
  player: Player
  handlers: SongHandlers
}

function LikedView({ likedOrder, songsByPath, player, handlers }: LikedViewProps): React.JSX.Element {
  const songs = useMemo(
    () => [...likedOrder].reverse().flatMap((filePath) => {
      const song = songsByPath.get(filePath)

      return song ? [song] : []
    }),
    [likedOrder, songsByPath]
  )

  const context = useMemo(() => songs.map((song) => song.filePath), [songs])
  const { toggleSong } = player

  const handleToggle = useCallback(
    (song: LibraryItem): void => void toggleSong(song, context),
    [toggleSong, context]
  )

  return (
    <>
      <PageHeader
        eyebrow="Playlist"
        title="Liked Songs"
        artwork={<span className="liked-cover"><HeartFilledIcon size={72} /></span>}
        subtitle={songs.length > 0 ? `${pluralize(songs.length, 'song')} · ${formatTotalDuration(totalDuration(songs))}` : null}
      />

      {songs.length > 0 ? (
        <>
          <div className="view-toolbar">
            <PlayButtons songs={songs} onPlayAll={player.playAll} />
          </div>

          <SongList
            songs={songs}
            currentFilePath={player.currentSong?.filePath ?? null}
            isPlaying={player.isPlaying}
            onToggle={handleToggle}
            {...handlers}
          />
        </>
      ) : (
        <div className="empty-state text-muted">
          Songs you like will appear here. Click the ♥ next to any song, or press L while it plays.
        </div>
      )}
    </>
  )
}

export default LikedView
