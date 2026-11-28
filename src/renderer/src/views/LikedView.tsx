import { useCallback, useMemo } from 'react'

import PageHeader from '../components/PageHeader'
import SongList from '../components/SongList'
import { HeartFilledIcon } from '../components/icons'
import type { Player } from '../hooks/usePlayer'
import type { LibraryItem } from '../types'
import { useT } from '../hooks/useT'
import { formatTotalDuration, totalDuration } from '../utils/library'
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
  const t = useT()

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
        eyebrow={t.playlist.eyebrow}
        title={t.liked.title}
        artwork={<span className="liked-cover"><HeartFilledIcon size={72} /></span>}
        subtitle={songs.length > 0 ? `${t.count.songs(songs.length)} · ${formatTotalDuration(totalDuration(songs))}` : null}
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
          {t.liked.empty}
        </div>
      )}
    </>
  )
}

export default LikedView
