import { useEffect, useRef } from 'react'

import { useT } from '../hooks/useT'
import { CloseIcon, SearchIcon } from './icons'

// Sự kiện toàn cục: phím tắt Ctrl+F gửi, SearchBox đang hiển thị nhận và tự focus
export const FOCUS_SEARCH_EVENT = 'sao:focus-search'

interface SearchBoxProps {
  value: string
  onChange: (value: string) => void
  placeholder: string
}

function SearchBox({ value, onChange, placeholder }: SearchBoxProps): React.JSX.Element {
  const t = useT()
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    const focus = (): void => {
      inputRef.current?.focus()
      inputRef.current?.select()
    }

    window.addEventListener(FOCUS_SEARCH_EVENT, focus)

    return () => window.removeEventListener(FOCUS_SEARCH_EVENT, focus)
  }, [])

  return (
    <div className="search-box">
      <SearchIcon size={16} className="search-box__icon" />

      <input
        ref={inputRef}
        type="search"
        className="search-box__input"
        value={value}
        placeholder={placeholder}
        aria-label={placeholder}
        spellCheck={false}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          // Esc: xoá nội dung, lần nữa thì bỏ focus
          if (event.key === 'Escape') {
            event.preventDefault()

            if (value) onChange('')
            else inputRef.current?.blur()
          }
        }}
      />

      {value && (
        <button
          type="button"
          className="icon-button search-box__clear"
          onClick={() => {
            onChange('')
            inputRef.current?.focus()
          }}
          aria-label={t.common.clearSearch}
        >
          <CloseIcon size={14} />
        </button>
      )}
    </div>
  )
}

export default SearchBox
