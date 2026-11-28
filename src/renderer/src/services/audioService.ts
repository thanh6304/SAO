export type AudioStatus = 'idle' | 'loading' | 'playing' | 'paused' | 'ended' | 'error'

export interface AudioState {
  status: AudioStatus
  error: string | null
  currentTime: number
  duration: number | null
  volume: number
  muted: boolean
}

/**
 * Keeps browser audio APIs out of React components. The renderer only receives
 * an internal Electron URL, never a local file-system path.
 *
 * React reads state through `useAudioValue` (useSyncExternalStore), so each component
 * re-renders only when the value it selects changes — `currentTime` ticks ~4×/s and
 * must not re-render the whole song list.
 */
class AudioService {
  private readonly audio = new Audio()
  private readonly listeners = new Set<() => void>()
  private readonly endedListeners = new Set<() => void>()
  private state: AudioState = {
    status: 'idle',
    error: null,
    currentTime: 0,
    duration: null,
    volume: 1,
    muted: false
  }

  constructor() {
    this.audio.addEventListener('playing', () => this.updateState('playing'))
    this.audio.addEventListener('loadedmetadata', () => this.updateState(this.state.status, this.state.error))
    this.audio.addEventListener('durationchange', () => this.updateState(this.state.status, this.state.error))
    this.audio.addEventListener('timeupdate', () => this.updateState(this.state.status, this.state.error))
    this.audio.addEventListener('seeked', () => this.updateState(this.state.status, this.state.error))
    this.audio.addEventListener('volumechange', () => this.updateState(this.state.status, this.state.error))
    this.audio.addEventListener('pause', () => {
      if (!this.audio.ended) this.updateState('paused')
    })
    this.audio.addEventListener('ended', () => {
      this.updateState('ended')
      this.endedListeners.forEach((listener) => listener())
    })
    this.audio.addEventListener('error', () => {
      const errorCode = this.audio.error?.code
      const errorMessage = this.getErrorMessage(errorCode)
      console.error(`Audio element error: code=${errorCode ?? 'unknown'} source=${this.audio.currentSrc}`)
      this.updateState('error', errorMessage)
    })
  }

  // Arrow properties: useSyncExternalStore needs stable function references

  /** Current state. A new object is created on every change (never mutated). */
  readonly getSnapshot = (): AudioState => this.state

  /** Notifies on every state change. Returns an unsubscribe function. */
  readonly onChange = (listener: () => void): (() => void) => {
    this.listeners.add(listener)

    return () => {
      this.listeners.delete(listener)
    }
  }

  /**
   * Fires once per track end. Use this for auto-advance instead of watching
   * `status === 'ended'` in an effect, which would set state inside the effect.
   */
  onEnded(listener: () => void): () => void {
    this.endedListeners.add(listener)

    return () => this.endedListeners.delete(listener)
  }

  async play(source: string): Promise<void> {
    if (this.audio.src !== source) {
      this.audio.src = source
      this.audio.load()
    }

    this.updateState('loading')

    try {
      await this.audio.play()
    } catch (error) {
      console.error('Audio playback failed:', error)
      this.updateState('error', 'This audio file could not be played.')
      throw error
    }
  }

  /**
   * Loads a source WITHOUT playing it, optionally at a start position.
   * Used to restore the last song when the app reopens.
   */
  load(source: string, startAt = 0): void {
    this.audio.src = source
    this.audio.load()

    if (startAt > 0) {
      this.audio.addEventListener(
        'loadedmetadata',
        () => {
          if (Number.isFinite(this.audio.duration)) {
            // Bài ngắn hơn vị trí đã lưu (file bị thay) → về đầu bài
            this.audio.currentTime = startAt < this.audio.duration ? startAt : 0
          }
        },
        { once: true }
      )
    }

    this.updateState('paused')
  }

  pause(): void {
    this.audio.pause()
  }

  /** Stops playback and unloads the current source. */
  stop(): void {
    this.audio.pause()
    this.audio.removeAttribute('src')
    this.audio.load()
    this.updateState('idle')
  }

  async resume(): Promise<void> {
    if (!this.audio.src) {
      throw new Error('No audio source is loaded')
    }

    this.updateState('loading')

    try {
      await this.audio.play()
    } catch (error) {
      console.error('Audio resume failed:', error)
      this.updateState('error', 'This audio file could not be resumed.')
      throw error
    }
  }

  seek(seconds: number): void {
    if (!Number.isFinite(seconds) || !Number.isFinite(this.audio.duration)) {
      return
    }

    this.audio.currentTime = Math.min(Math.max(seconds, 0), this.audio.duration)
    this.updateState(this.state.status, this.state.error)
  }

  /** Seeks relative to the current position (keyboard ←/→). */
  seekBy(seconds: number): void {
    this.seek(this.audio.currentTime + seconds)
  }

  setVolume(volume: number): void {
    if (!Number.isFinite(volume)) {
      return
    }

    // Làm tròn 2 chữ số: cộng dồn 0.05 nhiều lần sinh ra 0.8499999999999999
    this.audio.volume = Math.round(Math.min(Math.max(volume, 0), 1) * 100) / 100

    if (this.audio.volume > 0) {
      this.audio.muted = false
    }
  }

  toggleMute(): void {
    this.audio.muted = !this.audio.muted
  }

  setMuted(muted: boolean): void {
    this.audio.muted = muted
  }

  private updateState(status: AudioStatus, error: string | null = null): void {
    this.state = {
      status,
      error,
      currentTime: Number.isFinite(this.audio.currentTime) ? this.audio.currentTime : 0,
      duration: Number.isFinite(this.audio.duration) ? this.audio.duration : null,
      volume: this.audio.volume,
      muted: this.audio.muted
    }
    this.listeners.forEach((listener) => listener())
  }

  private getErrorMessage(errorCode: number | undefined): string {
    if (errorCode === MediaError.MEDIA_ERR_ABORTED) {
      return 'Audio playback was cancelled.'
    }

    if (errorCode === MediaError.MEDIA_ERR_NETWORK) {
      return 'The audio file could not be loaded.'
    }

    if (errorCode === MediaError.MEDIA_ERR_DECODE) {
      return 'This audio format or codec is not supported by Electron.'
    }

    if (errorCode === MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED) {
      return 'Electron could not open this audio source.'
    }

    return 'This audio file could not be played.'
  }
}

export const audioService = new AudioService()
