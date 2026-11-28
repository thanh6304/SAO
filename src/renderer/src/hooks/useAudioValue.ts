import { useSyncExternalStore } from 'react'

import { audioService, type AudioState } from '../services/audioService'

/**
 * Đọc một giá trị từ audioService. Component chỉ re-render khi GIÁ TRỊ ĐƯỢC CHỌN thay đổi.
 *
 * `select` phải trả về giá trị nguyên thuỷ (string / number / boolean / null).
 * Trả về object mới mỗi lần sẽ làm component re-render liên tục.
 *
 * @example const status = useAudioValue((state) => state.status)
 */
export function useAudioValue<T extends string | number | boolean | null>(
  select: (state: AudioState) => T
): T {
  return useSyncExternalStore(
    audioService.onChange,
    () => select(audioService.getSnapshot())
  )
}
