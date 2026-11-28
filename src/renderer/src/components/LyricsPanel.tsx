import { useEffect, useRef } from 'react'

import type { Lyrics } from '../../../shared/types'
import { useAudioValue } from '../hooks/useAudioValue'
import { useT } from '../hooks/useT'
import { audioService } from '../services/audioService'
import { findLyricLine } from '../services/lyrics'

// ========================================
// LỜI BÀI HÁT
// Lời đồng bộ: tô sáng dòng đang hát, tự cuộn, bấm dòng để tua tới.
// Chỉ re-render khi ĐỔI DÒNG (selector trả số thứ tự dòng, không trả thời gian).
// ========================================

function SyncedLyrics({ lines }: { lines: Lyrics['lines'] }): React.JSX.Element {
  const t = useT()
  const active = useAudioValue((state) => findLyricLine(lines, state.currentTime))
  const containerRef = useRef<HTMLOListElement>(null)

  // Giữ dòng đang hát ở giữa. Cuộn CHỈ khung lời (scrollIntoView sẽ cuộn cả các khung cha).
  useEffect(() => {
    const container = containerRef.current
    const row = container?.children[active] as HTMLElement | undefined

    if (!container || !row) return

    container.scrollTo({
      top: row.offsetTop - container.clientHeight / 2 + row.clientHeight / 2,
      behavior: 'smooth'
    })
  }, [active])

  return (
    <ol ref={containerRef} className="lyrics__lines">
      {lines.map((line, index) => (
        <li key={index}>
          <button
            type="button"
            className={`lyrics__line${index === active ? ' is-active' : ''}`}
            aria-current={index === active ? 'true' : undefined}
            onClick={() => audioService.seek(line.time ?? 0)}
            title={t.nowPlaying.seekToLine(line.text)}
          >
            {line.text || '♪'}
          </button>
        </li>
      ))}
    </ol>
  )
}

function LyricsPanel({ lyrics }: { lyrics: Lyrics | null | undefined }): React.JSX.Element {
  const t = useT()

  return (
    <section className="lyrics" aria-label={t.nowPlaying.lyrics}>
      {lyrics === undefined ? (
        <p className="lyrics__empty">{t.nowPlaying.loadingLyrics}</p>
      ) : lyrics === null ? (
        <div className="lyrics__empty">
          <p>{t.nowPlaying.noLyrics}</p>
          <p className="lyrics__hint">{t.nowPlaying.noLyricsHint}</p>
        </div>
      ) : lyrics.synced ? (
        <SyncedLyrics lines={lyrics.lines} />
      ) : (
        <div className="lyrics__lines lyrics__lines--plain">
          {lyrics.lines.map((line, index) => <p key={index}>{line.text || ' '}</p>)}
        </div>
      )}
    </section>
  )
}

export default LyricsPanel
