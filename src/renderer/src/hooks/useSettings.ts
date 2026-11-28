import { useCallback, useEffect, useRef, useState } from 'react'

import type { AppSettings, SettingsInfo } from '../../../shared/types'
import { resolveLanguage } from '../../../shared/i18n'
import { setLanguage, t } from '../services/i18n'
import type { Notify } from '../types'

// ========================================
// SETTINGS
// Bản sao cài đặt của main (settings.json). Đổi cài đặt:
//   1. Cập nhật giao diện ngay (lạc quan)
//   2. Gửi main lưu — main kiểm tra từng field
//   3. Lỗi → trả lại giá trị cũ + toast
// ========================================

export interface Settings {
  info: SettingsInfo
  update: (patch: Partial<AppSettings>) => Promise<void>
  openDataFolder: () => void
}

// Ngôn ngữ thật sự dùng: 'auto' → ngôn ngữ hệ điều hành (main đã tính sẵn)
export function applyLanguage(info: SettingsInfo): void {
  setLanguage(resolveLanguage(info.settings.language, [info.systemLanguage]))
}

export function useSettings(initial: SettingsInfo, notify: Notify): Settings {
  const [info, setInfo] = useState(initial)

  const notifyRef = useRef(notify)

  useEffect(() => {
    notifyRef.current = notify
  }, [notify])

  // Đổi ngôn ngữ ngay khi cài đặt đổi (kể cả khi trả lại giá trị cũ vì lỗi)
  useEffect(() => {
    applyLanguage(info)
  }, [info])

  const update = useCallback(async (patch: Partial<AppSettings>): Promise<void> => {
    let previous: SettingsInfo | null = null

    setInfo((current) => {
      previous = current

      return { ...current, settings: { ...current.settings, ...patch } }
    })

    try {
      const saved = await window.api.settings.set(patch)

      setInfo((current) => ({ ...current, settings: saved }))
    } catch (error) {
      console.error('Cannot save settings:', error)

      if (previous) setInfo(previous)
      notifyRef.current(t().toast.settingsSaveFailed)
    }
  }, [])

  const openDataFolder = useCallback((): void => {
    window.api.system.openDataFolder().catch((error) => console.error('Cannot open data folder:', error))
  }, [])

  return { info, update, openDataFolder }
}
