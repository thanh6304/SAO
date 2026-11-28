import { useDeferredValue, useMemo, useState } from 'react'

import AlbumCard from '../components/AlbumCard'
import PageHeader from '../components/PageHeader'
import SearchBox from '../components/SearchBox'
import type { Album } from '../utils/library'
import { useT } from '../hooks/useT'
import { matchesText } from '../utils/library'

// ========================================
// ALBUMS VIEW — lưới ảnh bìa
// ========================================

interface AlbumsViewProps {
  albums: Album[]
  onOpenAlbum: (album: Album) => void
  onPlayAlbum: (album: Album) => void
}

function AlbumsView({ albums, onOpenAlbum, onPlayAlbum }: AlbumsViewProps): React.JSX.Element {
  const t = useT()

  const [query, setQuery] = useState('')

  // Ô nhập cập nhật ngay; việc lọc (nặng với thư viện lớn) chạy sau, không chặn gõ phím
  const deferredQuery = useDeferredValue(query)

  const visible = useMemo(
    () => albums.filter((album) =>
      matchesText(deferredQuery, album.title, album.artist, album.year?.toString() ?? null)
    ),
    [albums, deferredQuery]
  )

  return (
    <>
      <PageHeader title={t.albums.title} subtitle={albums.length > 0 ? t.count.albums(albums.length) : null} />

      {albums.length > 0 && (
        <div className="view-toolbar">
          <div />
          <div className="view-toolbar__right">
            <SearchBox value={query} onChange={setQuery} placeholder={t.albums.search} />
          </div>
        </div>
      )}

      {visible.length > 0 ? (
        <div className="card-grid">
          {visible.map((album) => (
            <AlbumCard key={album.key} album={album} onOpen={onOpenAlbum} onPlay={onPlayAlbum} />
          ))}
        </div>
      ) : (
        <div className="empty-state text-muted">
          {albums.length === 0 ? t.albums.empty : t.albums.noMatch(query)}
        </div>
      )}
    </>
  )
}

export default AlbumsView
