import type { DataMoveResult } from '../../../shared/types'
import type { Settings } from '../hooks/useSettings'
import { useT } from '../hooks/useT'
import type { Notify } from '../types'

// ========================================
// DỮ LIỆU CỦA BẠN (trang Cài đặt)
// Đổi nơi lưu: main mở hộp thoại, hỏi xác nhận rồi khởi động lại app.
// ========================================

function DataSection({ settings, notify }: { settings: Settings; notify: Notify }): React.JSX.Element {
  const t = useT()
  const { info, openDataFolder, moveData } = settings

  const move = (action: () => Promise<DataMoveResult>): void => {
    void moveData(action).then((status) => {
      if (status === 'same') notify(t.settings.dataSame, 'info')
      else if (status === 'invalid') notify(t.settings.dataInvalid)
    })
  }

  return (
    <section className="settings__section">
      <h2 className="settings__title">{t.settings.dataSection}</h2>
      <p className="settings__hint">{t.settings.dataHint}</p>

      {info.dataMoveFailed && <p className="settings__hint text-danger">{t.settings.dataMoveFailed}</p>}

      <code className="settings__path" title={info.dataPath}>{info.dataPath}</code>

      <div className="play-buttons">
        <button type="button" className="button" onClick={openDataFolder}>{t.settings.openDataFolder}</button>

        <button type="button" className="button data-change" onClick={() => move(window.api.data.choose)}>
          {t.settings.changeDataFolder}
        </button>

        {info.customDataPath && (
          <button type="button" className="button button--ghost data-reset" onClick={() => move(window.api.data.reset)}>
            {t.settings.resetDataFolder}
          </button>
        )}
      </div>

      <p className="settings__hint">{t.settings.dataLocationHint}</p>
    </section>
  )
}

export default DataSection
