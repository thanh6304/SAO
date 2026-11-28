import type { Settings } from '../hooks/useSettings'
import { useT } from '../hooks/useT'

// ========================================
// CỬA SỔ VÀ THÔNG BÁO (trang Cài đặt)
// ========================================

function WindowSection({ settings }: { settings: Settings }): React.JSX.Element {
  const t = useT()
  const { info, update } = settings

  const options = [
    { key: 'notifications', label: t.settings.notifications, hint: t.settings.notificationsHint },
    { key: 'closeToTray', label: t.settings.closeToTray, hint: t.settings.closeToTrayHint },
    { key: 'miniOnBlur', label: t.settings.miniOnBlur, hint: t.settings.miniOnBlurHint }
  ] as const

  return (
    <section className="settings__section">
      <h2 className="settings__title">{t.settings.windowSection}</h2>

      {options.map((option) => (
        <label key={option.key} className="settings__row settings__row--toggle">
          <span>
            <span className="settings__label">{option.label}</span>
            <span className="settings__hint">{option.hint}</span>
          </span>

          <input
            type="checkbox"
            role="switch"
            className={`switch settings__${option.key}`}
            checked={info.settings[option.key]}
            onChange={(event) => void update({ [option.key]: event.target.checked })}
          />
        </label>
      ))}
    </section>
  )
}

export default WindowSection
