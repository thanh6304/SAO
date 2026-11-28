import { useState } from 'react'

import type { SongEdit } from '../../../shared/types'
import { useT } from '../hooks/useT'
import type { LibraryItem } from '../types'
import { isUnknown } from '../utils/library'
import { Modal } from './Dialog'

// ========================================
// SỬA THÔNG TIN BÀI (tên, nghệ sĩ, album)
// Một bài: sửa cả ba. Nhiều bài: nghệ sĩ + album, ô để trống = giữ nguyên.
// Chỉ lưu trong thư viện của app, không ghi vào file.
// ========================================

interface EditSongsDialogProps {
  songs: LibraryItem[]
  onSave: (changes: SongEdit) => void
  onClose: () => void
}

function EditSongsDialog({ songs, onSave, onClose }: EditSongsDialogProps): React.JSX.Element {
  const t = useT()
  const single = songs.length === 1 ? songs[0] : null
  const known = (value: string | undefined): string => (value && !isUnknown(value) ? value : '')

  const initial = { title: single?.title ?? '', artist: known(single?.artist), album: known(single?.album) }

  const [title, setTitle] = useState(initial.title)
  const [artist, setArtist] = useState(initial.artist)
  const [album, setAlbum] = useState(initial.album)

  const fields = [
    ...(single ? [{ key: 'title', label: t.edit.songName, value: title, set: setTitle }] : []),
    { key: 'artist', label: t.edit.artistName, value: artist, set: setArtist },
    { key: 'album', label: t.edit.albumName, value: album, set: setAlbum }
  ]

  const submit = (event: React.FormEvent): void => {
    event.preventDefault()

    // Chỉ gửi field người dùng thật sự đổi
    const changes: SongEdit = {}

    if (single && title.trim() && title.trim() !== initial.title) changes.title = title.trim()
    if (artist.trim() !== initial.artist) changes.artist = artist.trim()
    if (album.trim() !== initial.album) changes.album = album.trim()

    if (Object.keys(changes).length > 0) onSave(changes)

    onClose()
  }

  return (
    <Modal title={single ? t.edit.title : t.edit.titleMany(songs.length)} onClose={onClose}>
      <form className="edit-songs" onSubmit={submit}>
        {fields.map((field) => (
          <label key={field.key} className="field">
            <span className="field__label">{field.label}</span>
            <input
              className={`field__input edit-songs__${field.key}`}
              value={field.value}
              maxLength={300}
              placeholder={single ? '' : t.edit.keep}
              onChange={(event) => field.set(event.target.value)}
            />
          </label>
        ))}

        <p className="modal__subtitle">{t.edit.hint}</p>

        <div className="modal__actions">
          <button type="button" className="button button--ghost" onClick={onClose}>{t.common.cancel}</button>
          <button type="submit" className="button button--primary">{t.common.save}</button>
        </div>
      </form>
    </Modal>
  )
}

export default EditSongsDialog
