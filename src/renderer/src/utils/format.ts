import { t } from '../services/i18n'

// Định dạng số giây thành m:ss
export function formatDuration(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds)) return t().common.unknownDuration

  const minutes = Math.floor(seconds / 60)
  const remainingSeconds = Math.floor(seconds % 60)

  return `${minutes}:${String(remainingSeconds).padStart(2, '0')}`
}
