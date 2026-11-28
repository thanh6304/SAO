import { useCallback, useState } from 'react'

// ========================================
// PERSISTENT UI STATE
// Lưu TUỲ CHỌN GIAO DIỆN (cách sắp xếp, view đang mở) vào localStorage.
// Chỉ dùng cho tuỳ chọn hiển thị — KHÔNG lưu dữ liệu thư viện / đường dẫn ở đây
// (những thứ đó do main process quản lý, xem CLAUDE.md mục 4).
// ========================================

const PREFIX = 'sao-ui:'

function read<T>(key: string, fallback: T, isValid: (value: unknown) => value is T): T {
  try {
    const raw = window.localStorage.getItem(PREFIX + key)

    if (raw === null) return fallback

    const value: unknown = JSON.parse(raw)

    return isValid(value) ? value : fallback
  } catch {
    return fallback
  }
}

export function usePersistentState<T>(
  key: string,
  fallback: T,
  isValid: (value: unknown) => value is T
): [T, (value: T) => void] {

  const [value, setValue] = useState<T>(() => read(key, fallback, isValid))

  const update = useCallback(
    (next: T): void => {
      setValue(next)

      try {
        window.localStorage.setItem(PREFIX + key, JSON.stringify(next))
      } catch {
        // Bộ nhớ đầy / bị chặn — tuỳ chọn chỉ không được nhớ, app vẫn chạy
      }
    },
    [key]
  )

  return [value, update]
}
