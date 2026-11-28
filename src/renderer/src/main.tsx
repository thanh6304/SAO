import './assets/main.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'

import type { SettingsInfo } from '../../shared/types'
import App from './App'
import { applyLanguage } from './hooks/useSettings'

// Không đọc được cài đặt (hiếm) → vẫn mở app với mặc định
const FALLBACK_SETTINGS: SettingsInfo = {
  settings: { language: 'auto', onlineArtwork: true, normalization: 'off', crossfadeSeconds: 0, notifications: true, closeToTray: false, miniOnBlur: false },
  systemLanguage: 'en',
  onlineArtworkForcedOff: false,
  dataPath: '',
  customDataPath: false,
  dataMoveFailed: false,
  version: ''
}

// Đọc cài đặt TRƯỚC lần vẽ đầu: giao diện hiện đúng ngôn ngữ ngay, không nháy tiếng Anh → tiếng Việt
window.api.settings
  .get()
  .catch((error) => {
    console.error('Cannot load settings:', error)
    return FALLBACK_SETTINGS
  })
  .then((settings) => {
    applyLanguage(settings)

    createRoot(document.getElementById('root')!).render(
      <StrictMode>
        <App initialSettings={settings} />
      </StrictMode>
    )
  })
