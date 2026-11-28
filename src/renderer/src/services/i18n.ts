import { messagesFor, type Language, type Messages } from '../../../shared/i18n'

// ========================================
// I18N RUNTIME (renderer)
// Một ngôn ngữ hiện hành cho cả giao diện.
//
// - Component: dùng hook useT() → re-render khi đổi ngôn ngữ.
// - Hook / hàm tiện ích (toast, "Unknown artist"...): gọi t() lúc CẦN chuỗi, đừng lưu kết quả lại.
// ========================================

let language: Language = 'en'
let messages: Messages = messagesFor(language)

const listeners = new Set<() => void>()

export function t(): Messages {
  return messages
}

export function getLanguage(): Language {
  return language
}

export function setLanguage(next: Language): void {
  if (next === language) return

  language = next
  messages = messagesFor(next)

  // Trình đọc màn hình + gạch nối / ngắt từ theo đúng ngôn ngữ
  document.documentElement.lang = next

  listeners.forEach((listener) => listener())
}

export function onLanguageChange(listener: () => void): () => void {
  listeners.add(listener)

  return () => {
    listeners.delete(listener)
  }
}
