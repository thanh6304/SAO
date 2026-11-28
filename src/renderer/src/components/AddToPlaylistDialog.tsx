import { useState } from 'react'

import type { Playlist } from '../../../shared/types'
import { pluralize } from '../utils/library'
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
  const [newName, setNewName] = useState('')
  const trimmed = newName.trim()

  return (
    <Modal title={songCount === 1 ? 'Add to playlist' : `Add ${songCount} songs to playlist`} onClose={onClose}>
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
          placeholder="New playlist name"
          aria-label="New playlist name"
          onChange={(event) => setNewName(event.target.value)}
        />
        <button type="submit" className="button button--primary" disabled={!trimmed}>
          <PlusIcon size={16} />
          Create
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
                <span className="text-muted">{pluralize(playlist.songs.length, 'song')}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="modal__subtitle">You don&rsquo;t have any playlists yet — create one above.</p>
      )}
    </Modal>
  )
}

export default AddToPlaylistDialog
