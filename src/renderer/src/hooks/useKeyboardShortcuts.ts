import { useEffect, useRef } from 'react'

import { audioService } from '../services/audioService'
import type { Player } from './usePlayer'
import type { Messages } from '../../../shared/i18n'

// ========================================
// PHÍM TẮT
// ========================================
//
//   Space          Play / Pause
//   ← / →          Tua lùi / tới 5 giây
//   Ctrl + ← / →   Bài trước / bài sau
//   Ctrl + ↑ / ↓   Tăng / giảm âm lượng
//   M              Tắt / bật tiếng
//   S              Shuffle
//   R              Repeat (off → all → one)
//   Q              Mở / đóng hàng đợi
//   L              Thích / bỏ thích bài đang phát
//   N              Mở / đóng màn hình "Đang phát"
//   Ctrl + F       Tìm kiếm
//   Alt + ←        Quay lại (xử lý trong App)

// Danh sách hiện ở trang Cài đặt. `action` là khoá trong t.shortcuts.
// Ba mục cuối (chọn nhiều bài) do SongList xử lý, không nằm trong hook này.
export const SHORTCUTS: ReadonlyArray<{ keys: string; action: keyof Messages['shortcuts'] }> = [
  { keys: 'Space', action: 'playPause' },
  { keys: '← / →', action: 'seek' },
  { keys: 'Ctrl + ← / →', action: 'previousNext' },
  { keys: 'Ctrl + ↑ / ↓', action: 'volume' },
  { keys: 'M', action: 'mute' },
  { keys: 'S', action: 'shuffle' },
  { keys: 'R', action: 'repeat' },
  { keys: 'Q', action: 'queue' },
  { keys: 'N', action: 'nowPlaying' },
  { keys: 'L', action: 'like' },
  { keys: 'Ctrl + F', action: 'search' },
  { keys: 'Alt + ←', action: 'back' },
  { keys: 'Ctrl + A', action: 'selectAll' },
  { keys: 'Ctrl / Shift + click', action: 'selectMore' },
  { keys: 'Esc', action: 'clearSelection' }
]

const SEEK_STEP_SECONDS = 5
const VOLUME_STEP = 0.05

// Đang gõ / thao tác trong ô nhập, thanh trượt, hoặc trong hộp thoại → không bắt phím
function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false

  return (
    target.isContentEditable ||
    target.closest('input, textarea, select, [role="dialog"], [role="menu"]') !== null
  )
}

// Space trên nút / dòng bài đã có hành động riêng (bấm nút đó)
function isActivatable(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && target.closest('button, [role="button"], a') !== null
}

interface ShortcutActions {
  toggleQueue: () => void
  focusSearch: () => void
  toggleLikeCurrent: () => void
  toggleNowPlaying: () => void
}

export function useKeyboardShortcuts(player: Player, actions: ShortcutActions): void {
  const playerRef = useRef(player)
  const actionsRef = useRef(actions)

  useEffect(() => {
    playerRef.current = player
    actionsRef.current = actions
  }, [player, actions])

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.defaultPrevented || event.altKey || event.metaKey) {
        return
      }

      // Ctrl+F dùng được cả khi đang ở trong ô nhập
      if (event.ctrlKey && event.key.toLowerCase() === 'f') {
        event.preventDefault()
        actionsRef.current.focusSearch()
        return
      }

      if (isTypingTarget(event.target)) {
        return
      }

      const current = playerRef.current
      const ctrl = event.ctrlKey

      const run = (action: () => void): void => {
        event.preventDefault()
        action()
      }

      switch (event.key) {
        case ' ':
          if (!ctrl && !isActivatable(event.target)) run(() => void current.togglePlayback())
          break

        case 'ArrowLeft':
          run(() => (ctrl ? current.playPrevious() : audioService.seekBy(-SEEK_STEP_SECONDS)))
          break

        case 'ArrowRight':
          run(() => (ctrl ? current.playNext() : audioService.seekBy(SEEK_STEP_SECONDS)))
          break

        case 'ArrowUp':
          if (ctrl) run(() => audioService.setVolume(audioService.getSnapshot().volume + VOLUME_STEP))
          break

        case 'ArrowDown':
          if (ctrl) run(() => audioService.setVolume(audioService.getSnapshot().volume - VOLUME_STEP))
          break

        default:
          if (ctrl) break

          switch (event.key.toLowerCase()) {
            case 'm':
              run(() => audioService.toggleMute())
              break

            case 's':
              run(() => current.toggleShuffle())
              break

            case 'r':
              run(() => current.cycleRepeat())
              break

            case 'q':
              run(() => actionsRef.current.toggleQueue())
              break

            case 'n':
              run(() => actionsRef.current.toggleNowPlaying())
              break

            case 'l':
              run(() => actionsRef.current.toggleLikeCurrent())
              break
          }
      }
    }

    window.addEventListener('keydown', handleKeyDown)

    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [])
}
