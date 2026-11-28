import { useCallback, useEffect, useRef, useState } from 'react'

import type { WatchedFolder } from '../../../shared/types'
import { t } from '../services/i18n'
import type { Notify } from '../types'

// ========================================
// WATCHED FOLDERS (bản sao danh sách ở main, cho trang Cài đặt)
// ========================================

export interface Folders {
  folders: WatchedFolder[]
  reload: () => void
  remove: (folder: string) => void
}

// `version` đổi (vd. số bài trong thư viện) → đọc lại danh sách
export function useFolders(version: number, notify: Notify): Folders {
  const [folders, setFolders] = useState<WatchedFolder[]>([])

  const notifyRef = useRef(notify)

  useEffect(() => {
    notifyRef.current = notify
  }, [notify])

  const reload = useCallback((): void => {
    window.api.folders
      .get()
      .then(setFolders)
      .catch((error) => console.error('Cannot load watched folders:', error))
  }, [])

  useEffect(reload, [reload, version])

  const remove = useCallback((folder: string): void => {
    window.api.folders
      .remove(folder)
      .then(setFolders)
      .catch((error) => {
        console.error('Cannot remove watched folder:', error)
        notifyRef.current(t().toast.folderRemoveFailed)
      })
  }, [])

  return { folders, reload, remove }
}
