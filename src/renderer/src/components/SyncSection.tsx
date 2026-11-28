import { useEffect, useRef, useState } from 'react'

import type { LibrarySong, SyncConfigView, SyncProgress, SyncRunResult } from '../../../shared/types'
import { useT } from '../hooks/useT'
import type { Notify } from '../types'

// ========================================
// ĐỒNG BỘ ONLINE (trang Cài đặt)
// Chưa kết nối: nhập thông tin kho. Đã kết nối: đồng bộ, tiến độ, thư mục tải về.
// ========================================

interface SyncSectionProps {
  notify: Notify
  onDownloaded: (songs: LibrarySong[]) => void
}

const formatSize = (bytes: number): string =>
  bytes >= 1e9 ? `${(bytes / 1e9).toFixed(2)} GB` : `${(bytes / 1e6).toFixed(1)} MB`

const EMPTY_FORM = { endpoint: '', bucket: '', keyId: '', secretKey: '' }

type FormKey = keyof typeof EMPTY_FORM

function SyncSection({ notify, onDownloaded }: SyncSectionProps): React.JSX.Element {
  const t = useT()
  const [config, setConfig] = useState<SyncConfigView | null>(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<SyncProgress | null>(null)
  const [summary, setSummary] = useState<string | null>(null)

  // Trang Cài đặt có thể bị đóng giữa lượt đồng bộ; kết quả vẫn phải tới thư viện
  const callbacks = useRef({ notify, onDownloaded })

  useEffect(() => {
    callbacks.current = { notify, onDownloaded }
  }, [notify, onDownloaded])

  useEffect(() => {
    window.api.sync.getConfig().then(setConfig).catch((error) => console.error(error))

    return window.api.sync.onProgress(setProgress)
  }, [])

  const connect = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault()
    setBusy(true)

    const result = await window.api.sync.connect(form).catch(() => 'error' as const)

    setBusy(false)

    if (result === 'ok') {
      // Không giữ khoá trong giao diện
      setForm(EMPTY_FORM)
      setConfig(await window.api.sync.getConfig())
      return
    }

    notify({
      invalid: t.sync.invalid,
      denied: t.sync.denied,
      'no-bucket': t.sync.noBucket,
      offline: t.sync.offline,
      error: t.sync.error
    }[result])
  }

  const report = (result: SyncRunResult): void => {
    const { notify: say, onDownloaded: add } = callbacks.current

    if (result.status === 'done') {
      add(result.added)
      say(t.sync.done(result.report.uploaded, result.report.downloaded), 'info')

      if (result.report.failed.length > 0) say(t.sync.failed(result.report.failed.length))

      setSummary(t.sync.total(result.report.remoteSongs, formatSize(result.report.remoteBytes)))
    } else if (result.status === 'cancelled') {
      say(t.sync.cancelled, 'info')
    } else if (result.status === 'busy') {
      say(t.sync.stillRunning, 'info')
    } else {
      say(result.status === 'denied' ? t.sync.denied : result.status === 'offline' ? t.sync.offline : t.sync.error)
    }
  }

  const run = async (): Promise<void> => {
    setBusy(true)
    setSummary(null)

    try {
      report(await window.api.sync.run())
    } catch (error) {
      console.error('Sync failed:', error)
      callbacks.current.notify(t.sync.error)
    }

    setBusy(false)
    setProgress(null)
  }

  const progressText = progress &&
    (progress.phase === 'checking'
      ? t.sync.checking(progress.done, progress.total)
      : t.sync[progress.phase](progress.done, progress.total, progress.name))

  const percent = progress?.size ? Math.min(100, Math.round(((progress.bytes ?? 0) / progress.size) * 100)) : null

  const fields: Array<{ key: FormKey; label: string; type: string; placeholder: string }> = [
    { key: 'endpoint', label: t.sync.endpoint, type: 'text', placeholder: 's3.us-west-004.backblazeb2.com' },
    { key: 'bucket', label: t.sync.bucket, type: 'text', placeholder: '' },
    { key: 'keyId', label: t.sync.keyId, type: 'text', placeholder: '' },
    { key: 'secretKey', label: t.sync.secretKey, type: 'password', placeholder: '' }
  ]

  return (
    <section className="settings__section sync">
      <h2 className="settings__title">{t.sync.title}</h2>
      <p className="settings__hint">{t.sync.hint}</p>

      {config && !config.configured && (
        <form className="sync__form" onSubmit={(event) => void connect(event)}>
          {fields.map((field) => (
            <label key={field.key} className="field">
              <span className="field__label">{field.label}</span>
              <input
                className={`field__input sync__${field.key}`}
                type={field.type}
                placeholder={field.placeholder}
                autoComplete="off"
                spellCheck={false}
                value={form[field.key]}
                onChange={(event) => setForm({ ...form, [field.key]: event.target.value })}
              />
            </label>
          ))}

          <p className="settings__hint">{t.sync.keyHint}</p>

          <div className="play-buttons">
            <button type="submit" className="button button--primary sync__connect" disabled={busy}>
              {busy ? t.sync.connecting : t.sync.connect}
            </button>
          </div>
        </form>
      )}

      {config?.configured && (
        <>
          <p className="settings__label">{t.sync.connected(config.bucket)}</p>

          <p className="settings__hint">{t.sync.folder}</p>
          <code className="settings__path" title={config.folder}>{config.folder}</code>

          {progressText && (
            <div className="sync__progress" role="status">
              <span className="settings__hint">{progressText}{percent !== null && ` — ${percent}%`}</span>
              <div className="import-status__bar">
                <span style={{ width: `${percent ?? 0}%` }} />
              </div>
            </div>
          )}

          {summary && <p className="settings__hint sync__summary">{summary}</p>}

          <div className="play-buttons">
            <button type="button" className="button button--primary sync__run" onClick={() => void run()} disabled={busy}>
              {t.sync.run}
            </button>

            {busy && (
              <button type="button" className="button sync__cancel" onClick={() => void window.api.sync.cancel()}>
                {t.sync.cancel}
              </button>
            )}

            <button
              type="button"
              className="button button--ghost"
              disabled={busy}
              onClick={() => void window.api.sync.chooseFolder().then(setConfig)}
            >
              {t.sync.changeFolder}
            </button>

            <button
              type="button"
              className="button button--ghost sync__disconnect"
              disabled={busy}
              onClick={() => void window.api.sync.disconnect().then(window.api.sync.getConfig).then(setConfig)}
            >
              {t.sync.disconnect}
            </button>
          </div>
        </>
      )}
    </section>
  )
}

export default SyncSection
