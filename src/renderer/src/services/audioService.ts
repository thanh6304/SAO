import { crossfadeLevels, effectiveCrossfade } from './gain'
import { t } from './i18n'

export type AudioStatus = 'idle' | 'loading' | 'playing' | 'paused' | 'ended' | 'error'

export interface AudioState {
  status: AudioStatus
  error: string | null
  currentTime: number
  duration: number | null

  // Chiều rộng hình của file đang nạp; 0 = không có hình (hoặc codec hình không giải mã được)
  videoWidth: number

  volume: number
  muted: boolean

  // Đang là bài từ link: mã video, và mã lỗi của trình phát (null = không lỗi)
  externalId: string | null
  externalError: number | null
}

// Lệnh gửi cho trình phát bên ngoài (khung YouTube)
export type ExternalCommand =
  | { cmd: 'load'; id: string; start: number; autoplay: boolean }
  | { cmd: 'play' }
  | { cmd: 'pause' }
  | { cmd: 'seek'; time: number }
  | { cmd: 'volume'; volume: number; muted: boolean }

export type ExternalEvent =
  | { type: 'ready' }
  | { type: 'state'; state: number }
  | { type: 'time'; time: number; duration: number }
  | { type: 'error'; code: number }

// Mã trạng thái của YouTube IFrame API
const YT_ENDED = 0
const YT_PLAYING = 1
const YT_PAUSED = 2
const YT_BUFFERING = 3

interface External {
  id: string
  time: number
  duration: number | null
  error: number | null

  // Muốn phát ngay khi trình phát sẵn sàng
  autoplay: boolean
}

// Một "đầu đĩa". App có hai cái: một đang phát, một nạp sẵn bài kế (để chuyển bài liền mạch).
interface Deck {
  // Thẻ <video> phát được cả file chỉ có tiếng; màn hình đang phát mượn nó để hiện hình MV
  audio: HTMLVideoElement

  // Hệ số cân bằng âm lượng của bài đang nạp
  gain: number

  // Hệ số crossfade (1 = bình thường)
  fade: number

  // URL đã đưa vào thẻ. KHÔNG so với audio.src: trình duyệt chuẩn hoá lại URL (thêm "/" cuối)
  source: string | null
}

interface PreparedSource {
  source: string
  gain: number
}

// Nhịp cập nhật âm lượng khi crossfade
const FADE_STEP_MS = 50

/**
 * Keeps browser audio APIs out of React components. The renderer only receives
 * an internal Electron URL, never a local file-system path.
 *
 * React reads state through `useAudioValue` (useSyncExternalStore), so each component
 * re-renders only when the value it selects changes — `currentTime` ticks ~4×/s and
 * must not re-render the whole song list.
 *
 * Chuyển bài liền mạch:
 *   1. Player gọi `prepare()` với bài sẽ phát tiếp → nạp sẵn vào deck rảnh
 *   2. Bài hiện tại hết (hoặc còn đúng số giây crossfade) → phát deck kia ngay,
 *      rồi báo `onAdvance` để player cập nhật hàng đợi. Không có gì nạp sẵn → báo `onEnded`.
 */
class AudioService {
  // Chỗ "cất" hai thẻ khi không ai hiển thị. Thẻ rời khỏi trang sẽ bị trình duyệt tạm dừng
  private readonly host = this.createHost()
  private videoContainer: HTMLElement | null = null
  private active: Deck = this.createDeck()
  private standby: Deck = this.createDeck()
  private readonly listeners = new Set<() => void>()
  private readonly endedListeners = new Set<() => void>()
  private readonly advanceListeners = new Set<() => void>()

  // Bài kế đã được yêu cầu nạp (có thể đang đợi crossfade trước đó kết thúc)
  private prepared: PreparedSource | null = null
  private fadeTimer: number | null = null
  private crossfadeSeconds = 0

  // Bài từ link: không phát bằng deck mà bằng khung YouTube. `send` = null khi khung chưa hiện
  private external: External | null = null
  private send: ((command: ExternalCommand) => void) | null = null
  private readonly needsViewListeners = new Set<() => void>()

  private userVolume = 1
  private userMuted = false

  private state: AudioState = {
    status: 'idle',
    error: null,
    currentTime: 0,
    duration: null,
    videoWidth: 0,
    volume: 1,
    muted: false,
    externalId: null,
    externalError: null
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
   * Fires once per track end when nothing was prepared. Use this for auto-advance instead of watching
   * `status === 'ended'` in an effect, which would set state inside the effect.
   */
  onEnded(listener: () => void): () => void {
    this.endedListeners.add(listener)

    return () => this.endedListeners.delete(listener)
  }

  /** Fires when playback has moved on to the prepared source. */
  onAdvance(listener: () => void): () => void {
    this.advanceListeners.add(listener)

    return () => this.advanceListeners.delete(listener)
  }

  // ----------------------------------------
  // BÀI TỪ LINK (trình phát YouTube)
  // Quy định của YouTube: trình phát phải đang HIỆN mới được phát → không có khung thì xin mở,
  // khung đóng thì tạm dừng.
  // ----------------------------------------

  /** Fires when an external song wants to play but its player is not on screen. */
  onNeedsView(listener: () => void): () => void {
    this.needsViewListeners.add(listener)

    return () => this.needsViewListeners.delete(listener)
  }

  playExternal(id: string): void {
    this.startExternal(id, 0, !document.hidden)

    if (!this.send && !document.hidden) this.needsViewListeners.forEach((listener) => listener())
  }

  /** Restores an external song without playing it (app reopened). */
  cueExternal(id: string, start: number): void {
    this.startExternal(id, start, false)
  }

  /** The player frame is ready. Returns a function to call when it goes away. */
  attachExternal(send: (command: ExternalCommand) => void): () => void {
    this.send = send
    this.loadExternal()

    return () => {
      if (this.send !== send) return

      this.send = null

      if (this.external) {
        this.external.autoplay = false
        this.external.error = null
        this.updateState('paused')
      }
    }
  }

  externalEvent(event: ExternalEvent): void {
    const external = this.external

    if (!external) return

    if (event.type === 'ready') {
      // Lệnh âm lượng gửi trước khi trình phát sẵn sàng bị bỏ qua → gửi lại
      this.send?.({ cmd: 'volume', volume: this.userVolume, muted: this.userMuted })
    } else if (event.type === 'time') {
      external.time = event.time
      external.duration = event.duration > 0 ? event.duration : external.duration
      this.updateState(this.state.status, this.state.error)
    } else if (event.type === 'error') {
      external.error = event.code
      this.updateState('error', t().audioError.cannotPlay)
    } else if (event.type === 'state') {
      if (event.state === YT_PLAYING) {
        external.error = null
        this.updateState('playing')
      } else if (event.state === YT_PAUSED) {
        this.updateState('paused')
      } else if (event.state === YT_BUFFERING) {
        this.updateState('loading')
      } else if (event.state === YT_ENDED) {
        this.updateState('ended')
        this.endedListeners.forEach((listener) => listener())
      }
    }
  }

  private startExternal(id: string, start: number, autoplay: boolean): void {
    this.reset()
    this.unload(this.active)
    this.external = { id, time: start, duration: null, error: null, autoplay }
    this.updateState(autoplay ? 'loading' : 'paused')
    this.loadExternal()
  }

  private loadExternal(): void {
    const external = this.external

    if (!external || !this.send) return

    this.send({ cmd: 'volume', volume: this.userVolume, muted: this.userMuted })
    this.send({ cmd: 'load', id: external.id, start: external.time, autoplay: external.autoplay && !document.hidden })
  }

  private leaveExternal(): void {
    if (!this.external) return

    this.send?.({ cmd: 'pause' })
    this.external = null
  }

  async play(source: string, gain = 1): Promise<void> {
    this.leaveExternal()
    this.reset()

    const deck = this.active

    deck.gain = gain
    this.applyVolume(deck)

    if (deck.source !== source) {
      this.setSource(deck, source)
    }

    this.updateState('loading')

    try {
      await deck.audio.play()
    } catch (error) {
      // Người dùng chọn bài khác khi bài này chưa kịp phát → không phải lỗi
      if (error instanceof DOMException && error.name === 'AbortError') return

      console.error('Audio playback failed:', error)
      this.updateState('error', t().audioError.cannotPlay)
      throw error
    }
  }

  /**
   * Loads a source WITHOUT playing it, optionally at a start position.
   * Used to restore the last song when the app reopens.
   */
  load(source: string, startAt = 0, gain = 1): void {
    this.leaveExternal()
    this.reset()

    const deck = this.active

    deck.gain = gain
    this.applyVolume(deck)
    this.setSource(deck, source)

    if (startAt > 0) {
      deck.audio.addEventListener(
        'loadedmetadata',
        () => {
          if (Number.isFinite(deck.audio.duration)) {
            // Bài ngắn hơn vị trí đã lưu (file bị thay) → về đầu bài
            deck.audio.currentTime = startAt < deck.audio.duration ? startAt : 0
          }
        },
        { once: true }
      )
    }

    this.updateState('paused')
  }

  /** Preloads the source that should follow the current one. */
  prepare(source: string, gain = 1): void {
    this.prepared = { source, gain }

    // Đang crossfade thì deck kia còn bận → nạp khi fade xong
    if (this.fadeTimer === null) this.loadPrepared()
  }

  cancelPrepared(): void {
    this.prepared = null

    if (this.fadeTimer === null) this.unload(this.standby)
  }

  /**
   * Shows the playing video inside `container`. Returns a function that puts it back.
   * Moving a media element within the document does not interrupt playback.
   */
  mountVideo(container: HTMLElement): () => void {
    this.videoContainer = container
    this.placeDecks()

    return () => {
      if (this.videoContainer !== container) return

      this.videoContainer = null
      this.placeDecks()
    }
  }

  setCrossfade(seconds: number): void {
    this.crossfadeSeconds = Math.max(0, seconds)
  }

  /** Volume factor of the song playing now (normalization setting changed). */
  setGain(gain: number): void {
    this.active.gain = gain
    this.applyVolume(this.active)
  }

  pause(): void {
    if (this.external) {
      this.external.autoplay = false
      this.send?.({ cmd: 'pause' })

      if (!this.send) this.updateState('paused')
      return
    }

    this.finishFade()
    this.active.audio.pause()
  }

  /** Stops playback and unloads the current source. */
  stop(): void {
    this.leaveExternal()
    this.reset()
    this.unload(this.active)
    this.updateState('idle')
  }

  async resume(): Promise<void> {
    if (this.external) {
      this.external.autoplay = true

      // Khung chưa hiện → xin mở; khung sẵn sàng sẽ tự phát
      if (this.send) this.send({ cmd: 'play' })
      else this.needsViewListeners.forEach((listener) => listener())
      return
    }

    const { audio } = this.active

    if (!audio.src) {
      throw new Error('No audio source is loaded')
    }

    this.updateState('loading')

    try {
      await audio.play()
    } catch (error) {
      console.error('Audio resume failed:', error)
      this.updateState('error', t().audioError.cannotResume)
      throw error
    }
  }

  seek(seconds: number): void {
    if (this.external) {
      if (!Number.isFinite(seconds)) return

      this.external.time = Math.max(0, Math.min(seconds, this.external.duration ?? seconds))
      this.send?.({ cmd: 'seek', time: this.external.time })
      this.updateState(this.state.status, this.state.error)
      return
    }

    const { audio } = this.active

    if (!Number.isFinite(seconds) || !Number.isFinite(audio.duration)) {
      return
    }

    this.finishFade()
    audio.currentTime = Math.min(Math.max(seconds, 0), audio.duration)
    this.updateState(this.state.status, this.state.error)
  }

  /** Seeks relative to the current position (keyboard ←/→). */
  seekBy(seconds: number): void {
    this.seek((this.external ? this.external.time : this.active.audio.currentTime) + seconds)
  }

  setVolume(volume: number): void {
    if (!Number.isFinite(volume)) {
      return
    }

    // Làm tròn 2 chữ số: cộng dồn 0.05 nhiều lần sinh ra 0.8499999999999999
    this.userVolume = Math.round(Math.min(Math.max(volume, 0), 1) * 100) / 100

    if (this.userVolume > 0) {
      this.userMuted = false
    }

    this.volumeChanged()
  }

  toggleMute(): void {
    this.setMuted(!this.userMuted)
  }

  setMuted(muted: boolean): void {
    this.userMuted = muted
    this.volumeChanged()
  }

  // ========================================
  // INTERNAL
  // ========================================

  private createHost(): HTMLDivElement {
    const host = document.createElement('div')

    host.hidden = true
    host.className = 'media-host'
    document.body.appendChild(host)

    return host
  }

  // Deck đang phát vào khung hiển thị (nếu có), deck kia về chỗ cất
  private placeDecks(): void {
    for (const deck of [this.active, this.standby]) {
      const target = deck === this.active && this.videoContainer ? this.videoContainer : this.host

      if (deck.audio.parentNode !== target) target.appendChild(deck.audio)
    }
  }

  private createDeck(): Deck {
    const audio = document.createElement('video')
    const deck: Deck = { audio, gain: 1, fade: 1, source: null }

    audio.preload = 'auto'
    audio.playsInline = true
    audio.disablePictureInPicture = true
    this.host.appendChild(audio)

    // Chỉ deck ĐANG PHÁT được cập nhật trạng thái giao diện
    const on = (event: string, handle: () => void): void => {
      audio.addEventListener(event, () => {
        if (this.active === deck && !this.external) handle()
      })
    }

    const refresh = (): void => this.updateState(this.state.status, this.state.error)

    on('playing', () => this.updateState('playing'))
    on('loadedmetadata', refresh)
    on('durationchange', refresh)
    on('resize', refresh)
    on('seeked', refresh)
    on('timeupdate', () => {
      this.maybeCrossfade()
      refresh()
    })
    on('pause', () => {
      if (!audio.ended) this.updateState('paused')
    })
    on('ended', () => this.handleEnded())
    on('error', () => {
      const errorCode = audio.error?.code

      console.error(`Audio element error: code=${errorCode ?? 'unknown'} source=${audio.currentSrc}`)
      this.updateState('error', this.getErrorMessage(errorCode))
    })

    // Deck còn lại: bài nạp sẵn hỏng → bỏ, hết bài sẽ đi đường thường (onEnded) và báo lỗi ở đó.
    // Bài đang fade ra mà hết → kết thúc crossfade.
    audio.addEventListener('error', () => {
      if (this.standby === deck && this.fadeTimer === null) this.prepared = null
    })
    audio.addEventListener('ended', () => {
      if (this.standby === deck) this.finishFade()
    })

    return deck
  }

  private loadPrepared(): void {
    if (!this.prepared) return

    const deck = this.standby

    deck.gain = this.prepared.gain
    deck.fade = 1
    this.applyVolume(deck)
    this.setSource(deck, this.prepared.source)
  }

  private setSource(deck: Deck, source: string): void {
    deck.source = source
    deck.audio.src = source
    deck.audio.load()
  }

  // Bài kế đã nạp đủ để phát ngay
  private get ready(): boolean {
    const { audio } = this.standby

    return (
      this.prepared !== null &&
      this.fadeTimer === null &&
      this.standby.source === this.prepared.source &&
      audio.readyState >= HTMLMediaElement.HAVE_FUTURE_DATA
    )
  }

  private handleEnded(): void {
    if (this.ready) {
      this.advance(0)
      return
    }

    this.updateState('ended')
    this.endedListeners.forEach((listener) => listener())
  }

  private maybeCrossfade(): void {
    const { audio } = this.active

    if (this.crossfadeSeconds <= 0 || audio.paused || !this.ready) return

    const fade = effectiveCrossfade(this.crossfadeSeconds, audio.duration)
    const remaining = audio.duration - audio.currentTime

    if (fade > 0 && remaining > 0 && remaining <= fade) {
      this.advance(remaining)
    }
  }

  // Chuyển sang deck nạp sẵn. fadeSeconds > 0: hai bài chồng lên nhau trong lúc đó.
  private advance(fadeSeconds: number): void {
    const outgoing = this.active
    const incoming = this.standby

    this.active = incoming
    this.standby = outgoing
    this.prepared = null
    this.placeDecks()

    if (fadeSeconds > 0) {
      this.startFade(fadeSeconds * 1000)
    } else {
      this.unload(outgoing)
    }

    incoming.audio.play().catch((error) => {
      console.error('Audio playback failed:', error)
      this.updateState('error', t().audioError.cannotPlay)
    })

    // Player cập nhật bài hiện tại TRƯỚC khi giao diện thấy thời gian của deck mới
    this.advanceListeners.forEach((listener) => listener())
    this.updateState('loading')
  }

  private startFade(durationMs: number): void {
    const start = performance.now()

    const step = (): void => {
      // Tính theo thời gian thực → timer bị trình duyệt làm chậm vẫn kết thúc đúng lúc
      const progress = (performance.now() - start) / durationMs
      const levels = crossfadeLevels(progress)

      this.active.fade = levels.incoming
      this.standby.fade = levels.outgoing
      this.applyVolume(this.active)
      this.applyVolume(this.standby)

      if (progress >= 1) this.finishFade()
    }

    this.fadeTimer = window.setInterval(step, FADE_STEP_MS)
    step()
  }

  private finishFade(): void {
    if (this.fadeTimer === null) return

    window.clearInterval(this.fadeTimer)
    this.fadeTimer = null

    this.active.fade = 1
    this.applyVolume(this.active)
    this.unload(this.standby)
    this.loadPrepared()
  }

  // Bỏ bài nạp sẵn và crossfade đang dở (người dùng tự chọn bài / dừng)
  private reset(): void {
    this.prepared = null

    if (this.fadeTimer !== null) {
      window.clearInterval(this.fadeTimer)
      this.fadeTimer = null
      this.active.fade = 1
    }

    this.unload(this.standby)
  }

  private unload(deck: Deck): void {
    deck.fade = 1
    deck.source = null

    if (!deck.audio.getAttribute('src')) return

    deck.audio.pause()
    deck.audio.removeAttribute('src')
    deck.audio.load()
  }

  private applyVolume(deck: Deck): void {
    deck.audio.volume = Math.min(1, Math.max(0, this.userVolume * deck.gain * deck.fade))
    deck.audio.muted = this.userMuted
  }

  private volumeChanged(): void {
    this.applyVolume(this.active)
    this.applyVolume(this.standby)
    this.send?.({ cmd: 'volume', volume: this.userVolume, muted: this.userMuted })
    this.updateState(this.state.status, this.state.error)
  }

  private updateState(status: AudioStatus, error: string | null = null): void {
    const { audio } = this.active
    const external = this.external

    this.state = {
      status,
      error,
      currentTime: external ? external.time : Number.isFinite(audio.currentTime) ? audio.currentTime : 0,
      duration: external ? external.duration : Number.isFinite(audio.duration) ? audio.duration : null,
      videoWidth: audio.videoWidth,
      externalId: external?.id ?? null,
      externalError: external?.error ?? null,

      // Âm lượng NGƯỜI DÙNG đặt, không phải âm lượng thật của thẻ (đã nhân cân bằng / crossfade)
      volume: this.userVolume,
      muted: this.userMuted
    }
    this.listeners.forEach((listener) => listener())
  }

  private getErrorMessage(errorCode: number | undefined): string {
    if (errorCode === MediaError.MEDIA_ERR_ABORTED) {
      return t().audioError.aborted
    }

    if (errorCode === MediaError.MEDIA_ERR_NETWORK) {
      return t().audioError.network
    }

    if (errorCode === MediaError.MEDIA_ERR_DECODE) {
      return t().audioError.decode
    }

    if (errorCode === MediaError.MEDIA_ERR_SRC_NOT_SUPPORTED) {
      return t().audioError.unsupportedSource
    }

    return t().audioError.cannotPlay
  }
}

export const audioService = new AudioService()
