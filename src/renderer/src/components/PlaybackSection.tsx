import type { Settings } from '../hooks/useSettings'
import { useT } from '../hooks/useT'
import type { NormalizationMode } from '../../../shared/types'

// ========================================
// PHÁT NHẠC (trang Cài đặt): cân bằng âm lượng, crossfade
// ========================================

const MODES: NormalizationMode[] = ['off', 'track', 'album']

// Khớp MAX_CROSSFADE_SECONDS ở settingsService (main kiểm tra lại)
const CROSSFADE_CHOICES = [0, 2, 4, 6, 8, 10, 12]

function PlaybackSection({ settings }: { settings: Settings }): React.JSX.Element {
  const t = useT()
  const { info, update } = settings

  const modeLabels: Record<NormalizationMode, string> = {
    off: t.settings.normalizationOff,
    track: t.settings.normalizationTrack,
    album: t.settings.normalizationAlbum
  }

  return (
    <section className="settings__section">
      <h2 className="settings__title">{t.settings.playbackSection}</h2>
      <p className="settings__hint">{t.settings.playbackHint}</p>

      <label className="settings__row">
        <span>
          <span className="settings__label">{t.settings.normalization}</span>
          <span className="settings__hint">{t.settings.normalizationHint}</span>
        </span>

        <span className="select">
          <select
            className="settings__normalization"
            value={info.settings.normalization}
            onChange={(event) => void update({ normalization: event.target.value as NormalizationMode })}
          >
            {MODES.map((mode) => <option key={mode} value={mode}>{modeLabels[mode]}</option>)}
          </select>
        </span>
      </label>

      <label className="settings__row">
        <span>
          <span className="settings__label">{t.settings.crossfade}</span>
          <span className="settings__hint">{t.settings.crossfadeHint}</span>
        </span>

        <span className="select">
          <select
            className="settings__crossfade"
            value={info.settings.crossfadeSeconds}
            onChange={(event) => void update({ crossfadeSeconds: Number(event.target.value) })}
          >
            {CROSSFADE_CHOICES.map((seconds) => (
              <option key={seconds} value={seconds}>{t.settings.crossfadeValue(seconds)}</option>
            ))}
          </select>
        </span>
      </label>
    </section>
  )
}

export default PlaybackSection
