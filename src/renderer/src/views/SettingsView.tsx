import PageHeader from '../components/PageHeader'
import PlaybackSection from '../components/PlaybackSection'
import WatchedFoldersSection from '../components/WatchedFoldersSection'
import type { Settings } from '../hooks/useSettings'
import { SHORTCUTS } from '../hooks/useKeyboardShortcuts'
import { useT } from '../hooks/useT'
import type { Notify } from '../types'
import { LANGUAGES, messagesFor, isLanguageSetting } from '../../../shared/i18n'

// ========================================
// SETTINGS VIEW
// Ngôn ngữ · ảnh bìa online · phím tắt · thư mục dữ liệu · phiên bản
// Thư mục nhạc theo dõi: Phase 10.
// ========================================

interface SettingsViewProps {
  settings: Settings

  // Số bài trong thư viện: đổi → thư mục vừa được quét, đọc lại danh sách
  songCount: number
  onAddFolder: () => Promise<void>
  onRescan: () => Promise<void>
  notify: Notify
}

function SettingsView({ settings, songCount, onAddFolder, onRescan, notify }: SettingsViewProps): React.JSX.Element {
  const t = useT()
  const { info, update, openDataFolder } = settings

  const systemName = messagesFor(info.systemLanguage).language.name
  const onlineEnabled = info.settings.onlineArtwork && !info.onlineArtworkForcedOff

  return (
    <>
      <PageHeader title={t.settings.title} />

      <div className="settings">
        {/* 1. Ngôn ngữ */}
        <section className="settings__section">
          <h2 className="settings__title">{t.settings.languageSection}</h2>

          <label className="settings__row">
            <span className="settings__label">{t.settings.languageLabel}</span>

            <span className="select">
              <select
                className="settings__language"
                value={info.settings.language}
                onChange={(event) => {
                  if (isLanguageSetting(event.target.value)) void update({ language: event.target.value })
                }}
              >
                <option value="auto">{t.settings.languageAuto(systemName)}</option>
                {/* Tên mỗi ngôn ngữ viết bằng chính ngôn ngữ đó — người không đọc được ngôn ngữ hiện tại vẫn tìm ra */}
                {LANGUAGES.map((language) => (
                  <option key={language} value={language}>{messagesFor(language).language.name}</option>
                ))}
              </select>
            </span>
          </label>
        </section>

        {/* 2. Ảnh bìa */}
        <section className="settings__section">
          <h2 className="settings__title">{t.settings.artworkSection}</h2>

          <label className="settings__row settings__row--toggle">
            <span>
              <span className="settings__label">{t.settings.onlineArtwork}</span>
              <span className="settings__hint">{t.settings.onlineArtworkHint}</span>
              {info.onlineArtworkForcedOff && (
                <span className="settings__hint text-danger">{t.settings.onlineArtworkForcedOff}</span>
              )}
            </span>

            <input
              type="checkbox"
              role="switch"
              className="switch settings__online-artwork"
              checked={onlineEnabled}
              disabled={info.onlineArtworkForcedOff}
              onChange={(event) => void update({ onlineArtwork: event.target.checked })}
            />
          </label>

          <p className="settings__hint">{t.settings.customArtworkHint}</p>
        </section>

        <PlaybackSection settings={settings} />

        <WatchedFoldersSection
          songCount={songCount}
          onAddFolder={onAddFolder}
          onRescan={onRescan}
          notify={notify}
        />

        {/* 3. Phím tắt */}
        <section className="settings__section">
          <h2 className="settings__title">{t.settings.shortcutsSection}</h2>

          <table className="shortcut-table">
            <thead>
              <tr>
                <th scope="col">{t.settings.shortcutKeys}</th>
                <th scope="col">{t.settings.shortcutAction}</th>
              </tr>
            </thead>
            <tbody>
              {SHORTCUTS.map((shortcut) => (
                <tr key={shortcut.action}>
                  <td><kbd>{shortcut.keys}</kbd></td>
                  <td>{t.shortcuts[shortcut.action]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        {/* 4. Dữ liệu */}
        <section className="settings__section">
          <h2 className="settings__title">{t.settings.dataSection}</h2>
          <p className="settings__hint">{t.settings.dataHint}</p>

          <div className="settings__row">
            <code className="settings__path">{info.dataPath}</code>
            <button type="button" className="button" onClick={openDataFolder}>{t.settings.openDataFolder}</button>
          </div>
        </section>

        {/* 5. Thông tin */}
        <section className="settings__section">
          <h2 className="settings__title">{t.settings.aboutSection}</h2>
          <p className="settings__hint">SAO Music Player · {t.settings.version(info.version)}</p>
        </section>
      </div>
    </>
  )
}

export default SettingsView
