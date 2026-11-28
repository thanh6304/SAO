import type { Player } from '../hooks/usePlayer'
import { useT } from '../hooks/useT'
import { ExpandIcon, NextIcon, PauseIcon, PlayIcon, PreviousIcon } from './icons'

// ========================================
// NÚT CỦA CỬA SỔ MINI — nằm DƯỚI video, không đè lên trình phát
// ========================================

function MiniControls({ player }: { player: Player }): React.JSX.Element {
  const t = useT()

  return (
    <div className="mini-controls">
      <span className="mini-controls__title">{player.currentSong?.title ?? ''}</span>

      <button type="button" className="icon-button" onClick={player.playPrevious} aria-label={t.player.previous}>
        <PreviousIcon size={18} />
      </button>
      <button
        type="button"
        className="icon-button mini-controls__play"
        onClick={() => void player.togglePlayback()}
        aria-label={player.isPlaying ? t.common.pause : t.common.play}
      >
        {player.isPlaying ? <PauseIcon size={20} /> : <PlayIcon size={20} />}
      </button>
      <button
        type="button"
        className="icon-button"
        onClick={player.playNext}
        disabled={!player.hasNext}
        aria-label={t.player.next}
      >
        <NextIcon size={18} />
      </button>
      <button
        type="button"
        className="icon-button mini-controls__expand"
        onClick={() => window.api.player.setMini(false)}
        aria-label={t.nowPlaying.leaveMini}
        title={t.nowPlaying.leaveMini}
      >
        <ExpandIcon size={16} />
      </button>
    </div>
  )
}

export default MiniControls
