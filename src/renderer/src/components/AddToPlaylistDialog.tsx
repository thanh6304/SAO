import { useState } from 'react'

import type { Playlist } from '../../../shared/types'
import { useT } from '../hooks/useT'
import { Modal } from './Dialog'
import { PlaylistIcon, PlusIcon } from './icons'

// ========================================
// ADD TO PLAYLIST
// Chọn playlist có sẵn, hoặc tạo playlist mới chứa các bài đang chọn
// ========================================

interface AddToPlaylistDialogProps {
  songCount: number
  playlists: Playlist[]
  onAdd: (playlistId: string) => void
  onCreate: (name: string) => void
  onClose: () => void
}

function AddToPlaylistDialog({
  songCount,
  playlists,
  onAdd,
  onCreate,
  onClose
}: AddToPlaylistDialogProps): React.JSX.Element {
  const t = useT()
  const [newName, setNewName] = useState('')
  const trimmed = newName.trim()

  return (
    <Modal title={t.dialogs.addToPlaylist(songCount)} onClose={onClose}>
      <form
        className="new-playlist-row"
        onSubmit={(event) => {
          event.preventDefault()

          if (!trimmed) return

          onCreate(trimmed)
          onClose()
        }}
      >
        <input
          className="field__input"
          value={newName}
          maxLength={100}
          placeholder={t.dialogs.newPlaylistName}
          aria-label={t.dialogs.newPlaylistName}
          onChange={(event) => setNewName(event.target.value)}
        />
        <button type="submit" className="button button--primary" disabled={!trimmed}>
          <PlusIcon size={16} />
          {t.common.create}
        </button>
      </form>

      {playlists.length > 0 ? (
        <ul className="playlist-picker">
          {playlists.map((playlist) => (
            <li key={playlist.id}>
              <button
                type="button"
                className="playlist-picker__item"
                onClick={() => {
                  onAdd(playlist.id)
                  onClose()
                }}
              >
                <PlaylistIcon size={18} />
                <span className="playlist-picker__name">{playlist.name}</span>
                <span className="text-muted">{t.count.songs(playlist.songs.length)}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="modal__subtitle">{t.dialogs.noPlaylists}</p>
      )}
    </Modal>
  )
}

export default AddToPlaylistDialog
