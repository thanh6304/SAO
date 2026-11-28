import { useCallback, useEffect, useMemo, useState } from 'react'

import PageHeader from '../components/PageHeader'
import SongList, { type SecondaryColumn } from '../components/SongList'
import { HistoryIcon } from '../components/icons'
import type { ListeningStats } from '../../../shared/types'
import type { Player } from '../hooks/usePlayer'
import type { LibraryItem } from '../types'
import { useT } from '../hooks/useT'
import type { Messages } from '../../../shared/i18n'
import { PlayButtons, type SongHandlers } from './shared'

// ========================================
// RECENTLY PLAYED + MOST PLAYED
// ========================================

const RECENT_LIMIT = 50
const TOP_LIMIT = 25

// "5 min ago" / "3 hr ago" / "2 days ago"
function timeAgo(timestamp: number, now: number, text: Messages['recent']): string {
  const minutes = Math.floor((now - timestamp) / 60_000)

  if (minutes < 1) return text.justNow
  if (minutes < 60) return text.minutesAgo(minutes)

  const hours = Math.floor(minutes / 60)

  if (hours < 24) return text.hoursAgo(hours)

  const days = Math.floor(hours / 24)

  return days === 1 ? text.yesterday : text.daysAgo(days)
}

interface RecentViewProps {
  stats: ListeningStats
  songsByPath: Map<string, LibraryItem>
  player: Player
  handlers: SongHandlers
  onClearHistory: () => void
}

function RecentView({ stats, songsByPath, player, handlers, onClearHistory }: RecentViewProps): React.JSX.Element {
  const t = useT()

  // Mỗi bài một lần, theo lần nghe gần nhất
  const recent = useMemo(() => {
    const seen = new Set<string>()
    const result: Array<{ song: LibraryItem; playedAt: number }> = []

    for (const record of stats.recent) {
      const song = songsByPath.get(record.filePath)

      if (!song || seen.has(record.filePath)) continue

      seen.add(record.filePath)
      result.push({ song, playedAt: record.playedAt })

      if (result.length >= RECENT_LIMIT) break
    }

    return result
  }, [stats.recent, songsByPath])

  const top = useMemo(
    () =>
      Object.entries(stats.playCounts)
        .sort(([, a], [, b]) => b - a)
        .flatMap(([filePath]) => {
          const song = songsByPath.get(filePath)

          return song ? [song] : []
        })
        .slice(0, TOP_LIMIT),
    [stats.playCounts, songsByPath]
  )

  const recentSongs = useMemo(() => recent.map((item) => item.song), [recent])

  // "Bây giờ" là state, cập nhật mỗi phút → "5 min ago" tự đổi thành "6 min ago".
  // (Gọi Date.now() trong lúc render là không thuần — React có thể render lại bất kỳ lúc nào.)
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000)

    return () => window.clearInterval(timer)
  }, [])

  // Vừa có lượt nghe mới → cập nhật "bây giờ" để không hiện thời gian trong tương lai
  const latestPlay = stats.recent[0]?.playedAt ?? 0
  const effectiveNow = Math.max(now, latestPlay)

  // Cột thứ hai: thời điểm nghe / số lần nghe
  const recentColumn = useMemo<SecondaryColumn>(() => {
    const playedAt = new Map(recent.map((item) => [item.song.filePath, item.playedAt]))

    return {
      label: t.songList.columnPlayed,
      value: (song) => timeAgo(playedAt.get(song.filePath) ?? effectiveNow, effectiveNow, t.recent)
    }
  }, [recent, effectiveNow, t])

  const playsColumn = useMemo<SecondaryColumn>(
    () => ({ label: t.songList.columnPlays, value: (song) => t.count.plays(stats.playCounts[song.filePath] ?? 0) }),
    [stats.playCounts, t]
  )

  const { toggleSong } = player

  const recentContext = useMemo(() => recentSongs.map((song) => song.filePath), [recentSongs])
  const topContext = useMemo(() => top.map((song) => song.filePath), [top])

  const toggleRecent = useCallback(
    (song: LibraryItem) => void toggleSong(song, recentContext),
    [toggleSong, recentContext]
  )

  const toggleTop = useCallback(
    (song: LibraryItem) => void toggleSong(song, topContext),
    [toggleSong, topContext]
  )

  return (
    <>
      <PageHeader
        eyebrow={t.recent.eyebrow}
        title={t.recent.title}
        artwork={<span className="liked-cover liked-cover--history"><HistoryIcon size={72} /></span>}
        subtitle={recent.length > 0 ? t.recent.subtitle(recent.length) : null}
      >
        {recent.length > 0 && (
          <button type="button" className="button button--ghost" onClick={onClearHistory}>
            {t.recent.clear}
          </button>
        )}
      </PageHeader>

      {recent.length === 0 && top.length === 0 ? (
        <div className="empty-state text-muted">
          {t.recent.empty}
        </div>
      ) : (
        <>
          {recent.length > 0 && (
            <>
              <div className="view-toolbar">
                <PlayButtons songs={recentSongs} onPlayAll={player.playAll} />
              </div>

              <SongList
                songs={recentSongs}
                currentFilePath={player.currentSong?.filePath ?? null}
                isPlaying={player.isPlaying}
                secondaryColumn={recentColumn}
                onToggle={toggleRecent}
                {...handlers}
              />
            </>
          )}

          {top.length > 0 && (
            <>
              <h2 className="section-title">{t.recent.mostPlayed}</h2>

              <SongList
                songs={top}
                currentFilePath={player.currentSong?.filePath ?? null}
                isPlaying={player.isPlaying}
                secondaryColumn={playsColumn}
                primary={false}
                onToggle={toggleTop}
                {...handlers}
              />
            </>
          )}
        </>
      )}
    </>
  )
}

export default RecentView
