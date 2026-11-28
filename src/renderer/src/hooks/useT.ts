import { useSyncExternalStore } from 'react'

import { getLanguage, onLanguageChange, t } from '../services/i18n'
import type { Language, Messages } from '../../../shared/i18n'

// Chuỗi giao diện theo ngôn ngữ hiện hành. Component re-render khi đổi ngôn ngữ.
// (Object messages của mỗi ngôn ngữ là cố định → snapshot ổn định, không re-render thừa.)
export function useT(): Messages {
  return useSyncExternalStore(onLanguageChange, t)
}

export function useLanguage(): Language {
  return useSyncExternalStore(onLanguageChange, getLanguage)
}
