import { useEffect, useRef } from 'react'

import { audioService } from '../services/audioService'
import type { Player } from './usePlayer'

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
//   Ctrl + F       Tìm kiếm
//   Alt + ←        Quay lại (xử lý trong App)

export const SHORTCUTS: Array<{ keys: string; action: string }> = [
  { keys: 'Space', action: 'Play / Pause' },
  { keys: '← / →', action: 'Seek 5 seconds' },
  { keys: 'Ctrl + ← / →', action: 'Previous / next song' },
  { keys: 'Ctrl + ↑ / ↓', action: 'Volume up / down' },
  { keys: 'M', action: 'Mute' },
  { keys: 'S', action: 'Shuffle' },
  { keys: 'R', action: 'Repeat' },
  { keys: 'Q', action: 'Show queue' },
  { keys: 'L', action: 'Like current song' },
  { keys: 'Ctrl + F', action: 'Search' },
  { keys: 'Alt + ←', action: 'Back' }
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
