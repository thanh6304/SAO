import { useAudioValue } from '../hooks/useAudioValue'
import type { Player } from '../hooks/usePlayer'
import { audioService } from '../services/audioService'
import { formatDuration } from '../utils/format'
import { displayArtist } from '../utils/library'
import ArtworkThumb from './ArtworkThumb'
import {
  HeartFilledIcon,
  HeartIcon,
  MutedIcon,
  NextIcon,
  PauseIcon,
  PlayIcon,
  PreviousIcon,
  QueueIcon,
  RepeatIcon,
  RepeatOneIcon,
  ShuffleIcon,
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

const repeatLabels = {
  off: 'Repeat: off',
  all: 'Repeat: all',
  one: 'Repeat: one song'
} as const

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
  queueOpen: boolean
  isLiked: boolean
  onToggleLike: () => void
  onToggleQueue: () => void
}

function PlayerBar({ player, queueOpen, isLiked, onToggleLike, onToggleQueue }: PlayerBarProps): React.JSX.Element {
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
            <div className="player-bar__artist">{song ? displayArtist(song.artist) : 'Pick a song to start listening'}</div>
          )}
        </div>

        {hasSong && (
          <button
            type="button"
            className={`icon-button song-row__like${isLiked ? ' is-active' : ''}`}
            onClick={onToggleLike}
            aria-pressed={isLiked}
            aria-label={isLiked ? 'Remove from Liked Songs' : 'Add to Liked Songs'}
            title={`${isLiked ? 'Remove from' : 'Add to'} Liked Songs (L)`}
          >
            {isLiked ? <HeartFilledIcon size={18} /> : <HeartIcon size={18} />}
          </button>
        )}
      </div>

      {/* Điều khiển */}
      <div className="player-bar__center">
        <div className="player-bar__controls">
          <button
            type="button"
            className={`icon-button toggle-button${player.shuffle ? ' is-active' : ''}`}
            onClick={player.toggleShuffle}
            aria-pressed={player.shuffle}
            aria-label="Shuffle"
            title={`Shuffle: ${player.shuffle ? 'on' : 'off'} (S)`}
          >
            <ShuffleIcon size={18} />
          </button>

          <button
            type="button"
            className="icon-button"
            onClick={player.playPrevious}
            disabled={!player.hasPrevious}
            aria-label="Previous song"
            title="Previous (Ctrl + ←)"
          >
            <PreviousIcon />
          </button>

          <button
            type="button"
            className="play-button"
            onClick={() => void player.togglePlayback()}
            disabled={!hasSong}
            aria-label={player.isPlaying ? 'Pause' : 'Play'}
            title={`${player.isPlaying ? 'Pause' : 'Play'} (Space)`}
          >
            {player.isPlaying ? <PauseIcon size={22} /> : <PlayIcon size={22} />}
          </button>

          <button
            type="button"
            className="icon-button"
            onClick={player.playNext}
            disabled={!player.hasNext}
            aria-label="Next song"
            title="Next (Ctrl + →)"
          >
            <NextIcon />
          </button>

          <button
            type="button"
            className={`icon-button toggle-button${player.repeat !== 'off' ? ' is-active' : ''}`}
            onClick={player.cycleRepeat}
            aria-label={repeatLabels[player.repeat]}
            title={`${repeatLabels[player.repeat]} (R)`}
          >
            {player.repeat === 'one' ? <RepeatOneIcon size={18} /> : <RepeatIcon size={18} />}
          </button>
        </div>

        <PlaybackProgress enabled={hasSong} />
      </div>

      <div className="player-bar__right">
        <button
          type="button"
          className={`icon-button toggle-button${queueOpen ? ' is-active' : ''}`}
          onClick={onToggleQueue}
          aria-pressed={queueOpen}
          aria-label="Queue"
          title="Queue (Q)"
        >
          <QueueIcon size={18} />
        </button>

        <VolumeControl />
      </div>
    </footer>
  )
}

export default PlayerBar
