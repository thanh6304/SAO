import { en } from './en'
import { vi } from './vi'

// ========================================
// I18N — dùng chung main / renderer
// Chỉ có dữ liệu + hàm thuần: không đụng Electron, không đụng DOM.
// ========================================

export type Messages = typeof en

export type Language = 'en' | 'vi'

// Cài đặt người dùng: 'auto' = theo ngôn ngữ hệ điều hành
export type LanguageSetting = Language | 'auto'

export const LANGUAGES: readonly Language[] = ['vi', 'en']

const MESSAGES: Record<Language, Messages> = { en, vi }

export function messagesFor(language: Language): Messages {
  return MESSAGES[language]
}

export function isLanguageSetting(value: unknown): value is LanguageSetting {
  return value === 'auto' || value === 'en' || value === 'vi'
}

// ========================================
// CHỌN NGÔN NGỮ
// 1. Người dùng chọn hẳn → dùng luôn
// 2. 'auto' → lấy ngôn ngữ ĐẦU TIÊN của hệ điều hành mà app hỗ trợ ("vi-VN" → vi)
// 3. Không khớp gì → tiếng Anh
// ========================================

export function resolveLanguage(setting: LanguageSetting, systemLocales: readonly string[]): Language {
  if (setting !== 'auto') return setting

  for (const locale of systemLocales) {
    const base = locale.toLowerCase().split(/[-_]/)[0]

    if ((LANGUAGES as readonly string[]).includes(base)) return base as Language
  }

  return 'en'
}
