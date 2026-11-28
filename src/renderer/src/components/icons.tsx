// ========================================
// ICONS
// SVG inline: app chạy offline, không tải icon font từ CDN.
// Mọi icon dùng currentColor nên đổi màu theo CSS `color`.
// ========================================

interface IconProps {
  size?: number
  className?: string
}

function Svg({
  size = 20,
  className,
  children
}: IconProps & { children: React.ReactNode }): React.JSX.Element {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      {children}
    </svg>
  )
}

export function PlayIcon(props: IconProps): React.JSX.Element {
  return <Svg {...props}><path d="M8 5.14v13.72a1 1 0 0 0 1.52.85l11.05-6.86a1 1 0 0 0 0-1.7L9.52 4.29A1 1 0 0 0 8 5.14Z" /></Svg>
}

export function PauseIcon(props: IconProps): React.JSX.Element {
  return <Svg {...props}><path d="M7 4h3.5v16H7zM13.5 4H17v16h-3.5z" /></Svg>
}

export function PreviousIcon(props: IconProps): React.JSX.Element {
  return <Svg {...props}><path d="M6 5h2.5v14H6zM20 5.6v12.8a.8.8 0 0 1-1.24.67L9.9 12.67a.8.8 0 0 1 0-1.34l8.86-6.4A.8.8 0 0 1 20 5.6Z" /></Svg>
}

export function NextIcon(props: IconProps): React.JSX.Element {
  return <Svg {...props}><path d="M15.5 5H18v14h-2.5zM4 5.6v12.8a.8.8 0 0 0 1.24.67l8.86-6.4a.8.8 0 0 0 0-1.34l-8.86-6.4A.8.8 0 0 0 4 5.6Z" /></Svg>
}

export function VolumeIcon(props: IconProps): React.JSX.Element {
  return (
    <Svg {...props}>
      <path d="M4 9h3.5L12 5v14l-4.5-4H4z" />
      <path d="M15.5 8.5a5 5 0 0 1 0 7l-1.06-1.06a3.5 3.5 0 0 0 0-4.88zM17.97 6.03a8.5 8.5 0 0 1 0 11.94l-1.06-1.06a7 7 0 0 0 0-9.82z" />
    </Svg>
  )
}

export function MutedIcon(props: IconProps): React.JSX.Element {
  return (
    <Svg {...props}>
      <path d="M4 9h3.5L12 5v14l-4.5-4H4z" />
      <path d="m15.2 9.26 1.06-1.06L18 9.94l1.74-1.74 1.06 1.06L19.06 11l1.74 1.74-1.06 1.06L18 12.06l-1.74 1.74-1.06-1.06L16.94 11z" />
    </Svg>
  )
}

export function PlusIcon(props: IconProps): React.JSX.Element {
  return <Svg {...props}><path d="M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z" /></Svg>
}

export function CloseIcon(props: IconProps): React.JSX.Element {
  return <Svg {...props}><path d="m6.4 5 5.6 5.6L17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6L6.4 19 5 17.6l5.6-5.6L5 6.4z" /></Svg>
}

export function MusicNoteIcon(props: IconProps): React.JSX.Element {
  return <Svg {...props}><path d="M19 3v12.5a3.5 3.5 0 1 1-2-3.16V7.3l-8 1.6v8.6a3.5 3.5 0 1 1-2-3.16V5.4z" /></Svg>
}

export function SongsIcon(props: IconProps): React.JSX.Element {
  return <Svg {...props}><path d="M4 6h11v2H4zM4 11h11v2H4zM4 16h7v2H4zM17 6h3v2h-1v8.5a2.5 2.5 0 1 1-2-2.45z" /></Svg>
}

export function WarningIcon(props: IconProps): React.JSX.Element {
  return <Svg {...props}><path d="M12 3 2 20h20zm-1 6h2v6h-2zm0 7.5h2v2h-2z" /></Svg>
}

export function ShuffleIcon(props: IconProps): React.JSX.Element {
  return (
    <Svg {...props}>
      <path d="M17 4.5 20.5 8 17 11.5V9h-1.6c-1.1 0-2 .5-2.66 1.4L8.94 15.6A5.3 5.3 0 0 1 4.6 18H3v-2h1.6c1.1 0 2-.5 2.66-1.4l3.8-5.2A5.3 5.3 0 0 1 15.4 7H17z" />
      <path d="M3 6h1.6c1.6 0 3.06.68 4.1 1.8L7.4 9.4A3.3 3.3 0 0 0 4.6 8H3zM17 12.5l3.5 3.5-3.5 3.5V17h-1.6a5.3 5.3 0 0 1-4.1-1.8l1.3-1.6c.66.86 1.66 1.4 2.8 1.4H17z" />
    </Svg>
  )
}

export function RepeatIcon(props: IconProps): React.JSX.Element {
  return (
    <Svg {...props}>
      <path d="M17 3.5 20.5 7 17 10.5V8H7a2 2 0 0 0-2 2v2H3v-2a4 4 0 0 1 4-4h10zM7 20.5 3.5 17 7 13.5V16h10a2 2 0 0 0 2-2v-2h2v2a4 4 0 0 1-4 4H7z" />
    </Svg>
  )
}

export function RepeatOneIcon(props: IconProps): React.JSX.Element {
  return (
    <Svg {...props}>
      <path d="M17 3.5 20.5 7 17 10.5V8H7a2 2 0 0 0-2 2v2H3v-2a4 4 0 0 1 4-4h10zM7 20.5 3.5 17 7 13.5V16h10a2 2 0 0 0 2-2v-2h2v2a4 4 0 0 1-4 4H7z" />
      <path d="M11.2 10.2 13 9.5h.6v5h-1.4v-3.3l-1 .35z" />
    </Svg>
  )
}

export function QueueIcon(props: IconProps): React.JSX.Element {
  return <Svg {...props}><path d="M3 5h14v2H3zM3 10h14v2H3zM3 15h8v2H3zM14 14.5v6l5-3z" /></Svg>
}

export function MoreIcon(props: IconProps): React.JSX.Element {
  return (
    <Svg {...props}>
      <circle cx="5.5" cy="12" r="1.8" />
      <circle cx="12" cy="12" r="1.8" />
      <circle cx="18.5" cy="12" r="1.8" />
    </Svg>
  )
}

export function DragHandleIcon(props: IconProps): React.JSX.Element {
  return (
    <Svg {...props}>
      <circle cx="9" cy="6" r="1.5" /><circle cx="15" cy="6" r="1.5" />
      <circle cx="9" cy="12" r="1.5" /><circle cx="15" cy="12" r="1.5" />
      <circle cx="9" cy="18" r="1.5" /><circle cx="15" cy="18" r="1.5" />
    </Svg>
  )
}

export function AlbumIcon(props: IconProps): React.JSX.Element {
  return (
    <Svg {...props}>
      <path d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm0 2a7 7 0 1 1 0 14 7 7 0 0 1 0-14Zm0 4.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5Z" />
    </Svg>
  )
}

export function ArtistIcon(props: IconProps): React.JSX.Element {
  return (
    <Svg {...props}>
      <path d="M12 3a4.5 4.5 0 1 1 0 9 4.5 4.5 0 0 1 0-9Zm0 2a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5ZM4 20c0-3.6 3.6-6 8-6s8 2.4 8 6v1h-2v-1c0-2.2-2.6-4-6-4s-6 1.8-6 4v1H4Z" />
    </Svg>
  )
}

export function SearchIcon(props: IconProps): React.JSX.Element {
  return <Svg {...props}><path d="M10.5 3a7.5 7.5 0 0 1 5.96 12.05l4.25 4.24-1.42 1.42-4.24-4.25A7.5 7.5 0 1 1 10.5 3Zm0 2a5.5 5.5 0 1 0 0 11 5.5 5.5 0 0 0 0-11Z" /></Svg>
}

export function BackIcon(props: IconProps): React.JSX.Element {
  return <Svg {...props}><path d="M15.4 4.6 16.8 6l-6 6 6 6-1.4 1.4L8 12z" /></Svg>
}

export function ChevronDownIcon(props: IconProps): React.JSX.Element {
  return <Svg {...props}><path d="m6 9.4 1.4-1.4 4.6 4.6 4.6-4.6L18 9.4l-6 6z" /></Svg>
}

export function SortAscendingIcon(props: IconProps): React.JSX.Element {
  return <Svg {...props}><path d="M7 4 3 8.5h3V20h2V8.5h3zM13 6h8v2h-8zM13 11h6v2h-6zM13 16h4v2h-4z" /></Svg>
}

export function SortDescendingIcon(props: IconProps): React.JSX.Element {
  return <Svg {...props}><path d="m7 20-4-4.5h3V4h2v11.5h3zM13 6h4v2h-4zM13 11h6v2h-6zM13 16h8v2h-8z" /></Svg>
}

export function FolderIcon(props: IconProps): React.JSX.Element {
  return <Svg {...props}><path d="M3 5h6.6l2 2H21v12H3zm2 2v10h14V9h-8.2l-2-2z" /></Svg>
}

export function HeartIcon(props: IconProps): React.JSX.Element {
  return (
    <Svg {...props}>
      <path d="M12 20.5 10.6 19.2C5.6 14.7 2.5 11.9 2.5 8.4A4.9 4.9 0 0 1 7.4 3.5c1.7 0 3.4.8 4.6 2.1a6.2 6.2 0 0 1 4.6-2.1 4.9 4.9 0 0 1 4.9 4.9c0 3.5-3.1 6.3-8.1 10.8Zm-4.6-15a2.9 2.9 0 0 0-2.9 2.9c0 2.5 2.6 4.9 7.5 9.3 4.9-4.4 7.5-6.8 7.5-9.3a2.9 2.9 0 0 0-2.9-2.9c-1.2 0-2.5.8-3.2 1.9L12 9l-1.4-1.6c-.7-1.1-2-1.9-3.2-1.9Z" />
    </Svg>
  )
}

export function HeartFilledIcon(props: IconProps): React.JSX.Element {
  return (
    <Svg {...props}>
      <path d="M12 20.5 10.6 19.2C5.6 14.7 2.5 11.9 2.5 8.4A4.9 4.9 0 0 1 7.4 3.5c1.7 0 3.4.8 4.6 2.1a6.2 6.2 0 0 1 4.6-2.1 4.9 4.9 0 0 1 4.9 4.9c0 3.5-3.1 6.3-8.1 10.8Z" />
    </Svg>
  )
}

export function HistoryIcon(props: IconProps): React.JSX.Element {
  return (
    <Svg {...props}>
      <path d="M13 3a9 9 0 1 1-8.95 10h2.02A7 7 0 1 0 8.1 7.1L10 9H4V3l2.68 2.68A8.97 8.97 0 0 1 13 3Zm-1 5h2v4.6l3.2 1.9-1 1.7L12 13.7z" />
    </Svg>
  )
}

export function PlaylistIcon(props: IconProps): React.JSX.Element {
  return <Svg {...props}><path d="M3 5h12v2H3zM3 10h12v2H3zM3 15h8v2H3zM17 10h2v6.5a2.5 2.5 0 1 1-2-2.45z" /></Svg>
}

export function PencilIcon(props: IconProps): React.JSX.Element {
  return <Svg {...props}><path d="M15.6 3.6a2 2 0 0 1 2.8 0l2 2a2 2 0 0 1 0 2.8L8.8 20H4v-4.8zM14.5 7.5 6 16v2h2l8.5-8.5z" /></Svg>
}

export function TrashIcon(props: IconProps): React.JSX.Element {
  return <Svg {...props}><path d="M9 3h6l1 2h4v2H4V5h4zM6 9h12l-1 12H7zm2.2 2 .6 8h6.4l.6-8z" /></Svg>
}

export function ExportIcon(props: IconProps): React.JSX.Element {
  return <Svg {...props}><path d="M12 3 7.5 7.5 8.9 8.9 11 6.8V15h2V6.8l2.1 2.1 1.4-1.4zM4 14h2v5h12v-5h2v7H4z" /></Svg>
}

export function MoonIcon(props: IconProps): React.JSX.Element {
  return <Svg {...props}><path d="M12 3a9 9 0 1 0 9 9c0-.5 0-.9-.1-1.4a5.4 5.4 0 0 1-9.5-3.5c0-1.4.5-2.7 1.4-3.7A9 9 0 0 0 12 3" /></Svg>
}

export function SettingsIcon(props: IconProps): React.JSX.Element {
  return (
    <Svg {...props}>
      <path d="M19.14 12.94c.04-.3.06-.61.06-.94s-.02-.64-.07-.94l2.03-1.58a.49.49 0 0 0 .12-.61l-1.92-3.32a.49.49 0 0 0-.59-.22l-2.39.96a7 7 0 0 0-1.62-.94l-.36-2.54a.48.48 0 0 0-.48-.41h-3.84a.47.47 0 0 0-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96a.48.48 0 0 0-.59.22L2.74 8.87a.47.47 0 0 0 .12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58a.49.49 0 0 0-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32a.47.47 0 0 0-.12-.61zM12 15.6a3.6 3.6 0 1 1 0-7.2 3.6 3.6 0 0 1 0 7.2" />
    </Svg>
  )
}

export function ImageIcon(props: IconProps): React.JSX.Element {
  return <Svg {...props}><path d="M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2m0 2v10.6l3.5-3.5 3 3 4-4.5L19 14V5zm3.5 1.5a2 2 0 1 1 0 4 2 2 0 0 1 0-4" /></Svg>
}

export function ExpandIcon(props: IconProps): React.JSX.Element {
  return <Svg {...props}><path d="M4 4h6v2H6v4H4zm10 0h6v6h-2V6h-4zM4 14h2v4h4v2H4zm14 0h2v6h-6v-2h4z" /></Svg>
}

export function MiniWindowIcon(props: IconProps): React.JSX.Element {
  return <Svg {...props}><path d="M3 5h18v14H3zm2 2v10h14V7zm6 4h7v5h-7z" /></Svg>
}
