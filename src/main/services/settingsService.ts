import type { AppSettings } from '../../shared/types'
import { isLanguageSetting } from '../../shared/i18n'
import { createJsonStore } from './jsonStore'

// ========================================
// SETTINGS
// userData/settings.json — tuỳ chọn ảnh hưởng tới MAIN (ngôn ngữ hộp thoại / taskbar,
// có được gọi MusicBrainz hay không). Tuỳ chọn thuần giao diện (sắp xếp, view gốc...)
// vẫn để renderer lưu localStorage.
//
// Main là nơi THỰC THI cài đặt: renderer tắt tìm ảnh online thì main cũng từ chối
// music:match-artwork — không chỉ dựa vào việc giao diện không gọi.
// ========================================

export const DEFAULT_SETTINGS: AppSettings = {
  language: 'auto',
  onlineArtwork: true
}

// Đọc từ file (có thể bị sửa tay): field sai kiểu → giá trị mặc định
export function parseSettings(value: unknown): AppSettings {
  const data = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>

  return {
    language: isLanguageSetting(data.language) ? data.language : DEFAULT_SETTINGS.language,
    onlineArtwork: typeof data.onlineArtwork === 'boolean' ? data.onlineArtwork : DEFAULT_SETTINGS.onlineArtwork
  }
}

// Renderer gửi một phần cài đặt → kiểm tra TỪNG field, bỏ field lạ.
// Sai kiểu → ném lỗi (không âm thầm lưu giá trị rác).
export function applySettingsPatch(current: AppSettings, patch: unknown): AppSettings {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
    throw new Error('Invalid settings')
  }

  const data = patch as Record<string, unknown>
  const next = { ...current }

  if ('language' in data) {
    if (!isLanguageSetting(data.language)) throw new Error('Invalid language')
    next.language = data.language
  }

  if ('onlineArtwork' in data) {
    if (typeof data.onlineArtwork !== 'boolean') throw new Error('Invalid onlineArtwork')
    next.onlineArtwork = data.onlineArtwork
  }

  return next
}

const store = createJsonStore<AppSettings>('settings.json', parseSettings, () => ({ ...DEFAULT_SETTINGS }))

let settings: AppSettings = { ...DEFAULT_SETTINGS }

export async function initSettings(): Promise<void> {
  settings = await store.load()
}

export function getSettings(): AppSettings {
  return settings
}

export async function updateSettings(patch: unknown): Promise<AppSettings> {
  settings = applySettingsPatch(settings, patch)

  await store.save(settings)

  return settings
}
