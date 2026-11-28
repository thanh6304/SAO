import { useState } from 'react'

import { useT } from '../hooks/useT'
import type { LibraryItem } from '../types'
import { isUnknown } from '../utils/library'
import { Modal } from './Dialog'

// ========================================
// SỬA TÊN BÀI TỪ LINK (tên bài + nghệ sĩ)
// ========================================

interface RenameLinkDialogProps {
  song: LibraryItem
  onSave: (title: string, artist: string) => void
  onClose: () => void
}

function RenameLinkDialog({ song, onSave, onClose }: RenameLinkDialogProps): React.JSX.Element {
  const t = useT()
  const [title, setTitle] = useState(song.title)
  const [artist, setArtist] = useState(isUnknown(song.artist) ? '' : song.artist)
  const trimmed = title.trim()

  return (
    <Modal title={t.youtube.renameTitle} onClose={onClose}>
      <form
        className="rename-link"
        onSubmit={(event) => {
          event.preventDefault()

          if (!trimmed) return

          onSave(trimmed, artist.trim())
          onClose()
        }}
      >
        <label className="field">
          <span className="field__label">{t.youtube.songName}</span>
          <input className="field__input" value={title} maxLength={300} onChange={(e) => setTitle(e.target.value)} />
        </label>

        <label className="field">
          <span className="field__label">{t.youtube.artistName}</span>
          <input className="field__input" value={artist} maxLength={300} onChange={(e) => setArtist(e.target.value)} />
        </label>

        <div className="modal__actions">
          <button type="button" className="button button--ghost" onClick={onClose}>{t.common.cancel}</button>
          <button type="submit" className="button button--primary" disabled={!trimmed}>{t.common.save}</button>
        </div>
      </form>
    </Modal>
  )
}

export default RenameLinkDialog
