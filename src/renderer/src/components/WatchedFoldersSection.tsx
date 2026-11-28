import { useState } from 'react'

import { useFolders } from '../hooks/useFolders'
import { useT } from '../hooks/useT'
import type { Notify } from '../types'
import { CloseIcon } from './icons'

// ========================================
// THƯ MỤC NHẠC THEO DÕI (trang Cài đặt)
// ========================================

interface WatchedFoldersSectionProps {
  songCount: number
  onAddFolder: () => Promise<void>
  onRescan: () => Promise<void>
  notify: Notify
}

function WatchedFoldersSection(
  { songCount, onAddFolder, onRescan, notify }: WatchedFoldersSectionProps
): React.JSX.Element {

  const t = useT()
  const { folders, reload, remove } = useFolders(songCount, notify)
  const [busy, setBusy] = useState(false)

  const run = (action: () => Promise<void>): void => {
    setBusy(true)

    void action().finally(() => {
      setBusy(false)
      reload()
    })
  }

  return (
    <section className="settings__section">
      <h2 className="settings__title">{t.settings.foldersSection}</h2>
      <p className="settings__hint">{t.settings.foldersHint}</p>

      {folders.length === 0 ? (
        <p className="settings__hint">{t.settings.foldersEmpty}</p>
      ) : (
        <ul className="folder-list">
          {folders.map((folder) => (
            <li key={folder.path} className="settings__row">
              <code className="settings__path" title={folder.path}>{folder.path}</code>

              {!folder.available && <span className="text-danger folder-list__state">{t.settings.folderUnavailable}</span>}

              <button
                type="button"
                className="icon-button folder-list__remove"
                onClick={() => remove(folder.path)}
                aria-label={t.settings.stopWatchingFolder(folder.path)}
                title={t.settings.stopWatching}
              >
                <CloseIcon size={14} />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="play-buttons">
        <button type="button" className="button folder-add" onClick={() => run(onAddFolder)} disabled={busy}>
          {t.settings.addFolder}
        </button>

        {folders.length > 0 && (
          <button type="button" className="button button--ghost folder-rescan" onClick={() => run(onRescan)} disabled={busy}>
            {t.settings.rescan}
          </button>
        )}
      </div>
    </section>
  )
}

export default WatchedFoldersSection
