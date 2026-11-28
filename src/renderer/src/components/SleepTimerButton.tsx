import { useState } from 'react'

import type { SleepTimer } from '../hooks/usePlayer'
import { useT } from '../hooks/useT'
import ContextMenu, { type MenuItem } from './ContextMenu'
import { MoonIcon } from './icons'

// ========================================
// HẸN GIỜ TẮT (thanh phát nhạc)
// ========================================

const MINUTE_CHOICES = [15, 30, 45, 60]

interface SleepTimerButtonProps {
  timer: SleepTimer
  onSelect: (value: number | 'track' | null) => void
}

function SleepTimerButton({ timer, onSelect }: SleepTimerButtonProps): React.JSX.Element {
  const t = useT()

  // `label` tính lúc mở menu (đọc đồng hồ trong lúc render là không thuần)
  const [menu, setMenu] = useState<{ x: number; y: number; items: MenuItem[] } | null>(null)

  const open = (event: React.MouseEvent<HTMLButtonElement>): void => {
    const rect = event.currentTarget.getBoundingClientRect()

    const off: MenuItem[] = timer
      ? [{
        label: timer.kind === 'time'
          ? `${t.player.sleepOff} (${t.player.sleepMinutesLeft(Math.ceil((timer.endsAt - Date.now()) / 60_000))})`
          : t.player.sleepOff,
        onSelect: () => onSelect(null)
      }]
      : []

    setMenu({
      x: rect.left,
      y: rect.top,
      items: [
        ...off,
        ...MINUTE_CHOICES.map((minutes) => ({
          label: t.player.sleepIn(minutes),
          onSelect: () => onSelect(minutes)
        })),
        { label: t.player.sleepAfterSong, onSelect: () => onSelect('track') }
      ]
    })
  }

  const label = timer?.kind === 'track' ? t.player.sleepAtTrackEnd : t.player.sleepTimer

  return (
    <>
      <button
        type="button"
        className={`icon-button toggle-button sleep-button${timer ? ' is-active' : ''}`}
        onClick={open}
        aria-haspopup="menu"
        aria-pressed={timer !== null}
        aria-label={label}
        title={label}
      >
        <MoonIcon size={18} />
      </button>

      {menu && <ContextMenu x={menu.x} y={menu.y} items={menu.items} onClose={() => setMenu(null)} />}
    </>
  )
}

export default SleepTimerButton
