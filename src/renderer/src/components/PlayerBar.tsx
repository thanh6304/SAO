import { useAudioValue } from '../hooks/useAudioValue'
import type { Player } from '../hooks/usePlayer'
import { audioService } from '../services/audioService'
import { formatDuration } from '../utils/format'
import ArtworkThumb from './ArtworkThumb'
import {
  MutedIcon,
  NextIcon,
  PauseIcon,
  PlayIcon,
  PreviousIcon,
  VolumeIcon
} from './icons'

// ========================================
// 1. PLAYBACK PROGRESS
// Component DUY NHẤT đọc currentTime → chỉ phần này re-render ~4 lần/giây
// ========================================

function PlaybackProgress({ enabled }: { enabled: boolean }): React.JSX.Element {
  const currentTime = useAudioValue((state) => state.currentTime)
  const duration = useAudioValue((state) => state.duration)

  const max = duration ?? 0
  const value = Math.min(currentTime, max)
  const percent = max > 0 ? (value / max) * 100 : 0

  return (
    <div className="progress">
      <span className="progress__time">{enabled ? formatDuration(value) : '0:00'}</span>

      <input
        type="range"
        className="slider"
        min={0}
        max={max}
        step={0.1}
        value={value}
        disabled={!enabled || duration === null}
        aria-label="Seek"
        aria-valuetext={`${formatDuration(value)} of ${formatDuration(duration)}`}
        onChange={(event) => audioService.seek(Number(event.target.value))}
        style={{ '--fill': `${percent}%` } as React.CSSProperties}
      />

      <span className="progress__time">{enabled ? formatDuration(duration) : '0:00'}</span>
    </div>
  )
}

// ========================================
// 2. VOLUME
// ========================================

function VolumeControl(): React.JSX.Element {
  const volume = useAudioValue((state) => state.volume)
  const muted = useAudioValue((state) => state.muted)

  const shownVolume = muted ? 0 : volume

  return (
    <div className="volume">
      <button
        type="button"
        className="icon-button"
        onClick={() => audioService.toggleMute()}
        aria-label={muted ? 'Unmute' : 'Mute'}
        title={muted ? 'Unmute' : 'Mute'}
      >
        {muted || volume === 0 ? <MutedIcon /> : <VolumeIcon />}
      </button>

      <input
        type="range"
        className="slider volume__slider"
        min={0}
        max={1}
        step={0.01}
        value={shownVolume}
        aria-label="Volume"
        aria-valuetext={`${Math.round(shownVolume * 100)}%`}
        onChange={(event) => audioService.setVolume(Number(event.target.value))}
        style={{ '--fill': `${shownVolume * 100}%` } as React.CSSProperties}
      />
    </div>
  )
}

// ========================================
// 3. PLAYER BAR
// ========================================

interface PlayerBarProps {
  player: Player
}

function PlayerBar({ player }: PlayerBarProps): React.JSX.Element {
  const song = player.currentSong
  const hasSong = song !== undefined

  return (
    <footer className="player-bar" aria-label="Player">
      {/* Bài đang phát */}
      <div className="player-bar__now">
        <ArtworkThumb src={song?.artworkDataUrl ?? null} size={56} />

        <div className="player-bar__info">
          <div className="player-bar__title">{song?.title ?? 'Nothing playing'}</div>

          {player.error && hasSong ? (
            <div className="player-bar__artist text-danger" role="alert">{player.error}</div>
          ) : (
            <div className="player-bar__artist">{song?.artist ?? 'Pick a song to start listening'}</div>
          )}
        </div>
      </div>

      {/* Điều khiển */}
      <div className="player-bar__center">
        <div className="player-bar__controls">
          <button
            type="button"
            className="icon-button"
            onClick={player.playPrevious}
            disabled={!player.previousSong}
            aria-label="Previous song"
            title="Previous"
          >
            <PreviousIcon />
          </button>

          <button
            type="button"
            className="play-button"
            onClick={() => void player.togglePlayback()}
            disabled={!hasSong}
            aria-label={player.isPlaying ? 'Pause' : 'Play'}
            title={player.isPlaying ? 'Pause' : 'Play'}
          >
            {player.isPlaying ? <PauseIcon size={22} /> : <PlayIcon size={22} />}
          </button>

          <button
            type="button"
            className="icon-button"
            onClick={player.playNext}
            disabled={!player.nextSong}
            aria-label="Next song"
            title="Next"
          >
            <NextIcon />
          </button>
        </div>

        <PlaybackProgress enabled={hasSong} />
      </div>

      <VolumeControl />
    </footer>
  )
}

export default PlayerBar
