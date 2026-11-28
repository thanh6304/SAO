import { useDeferredValue, useMemo, useState } from 'react'

import ArtistCard from '../components/ArtistCard'
import PageHeader from '../components/PageHeader'
import SearchBox from '../components/SearchBox'
import type { Artist } from '../utils/library'
import { useT } from '../hooks/useT'
import { matchesText } from '../utils/library'

// ========================================
// ARTISTS VIEW
// ========================================

interface ArtistsViewProps {
  artists: Artist[]
  onOpenArtist: (artist: Artist) => void
}

function ArtistsView({ artists, onOpenArtist }: ArtistsViewProps): React.JSX.Element {
  const t = useT()

  const [query, setQuery] = useState('')

  // Ô nhập cập nhật ngay; việc lọc (nặng với thư viện lớn) chạy sau, không chặn gõ phím
  const deferredQuery = useDeferredValue(query)

  const visible = useMemo(
    () => artists.filter((artist) => matchesText(deferredQuery, artist.name)),
    [artists, deferredQuery]
  )

  return (
    <>
      <PageHeader title={t.artists.title} subtitle={artists.length > 0 ? t.count.artists(artists.length) : null} />

      {artists.length > 0 && (
        <div className="view-toolbar">
          <div />
          <div className="view-toolbar__right">
            <SearchBox value={query} onChange={setQuery} placeholder={t.artists.search} />
          </div>
        </div>
      )}

      {visible.length > 0 ? (
        <div className="card-grid">
          {visible.map((artist) => (
            <ArtistCard key={artist.name} artist={artist} onOpen={onOpenArtist} />
          ))}
        </div>
      ) : (
        <div className="empty-state text-muted">
          {artists.length === 0 ? t.artists.empty : t.artists.noMatch(query)}
        </div>
      )}
    </>
  )
}

export default ArtistsView
