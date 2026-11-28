import { createJsonStore, pathList } from './jsonStore'
import { isInside, pathKey } from './pathUtils'

// ========================================
// WATCHED FOLDERS
// userData/folders.json
// - folders: thư mục nhạc được theo dõi
// - ignored: file trong các thư mục đó mà người dùng ĐÃ XOÁ khỏi thư viện (không tự thêm lại)
//
// BẢO MẬT: mọi file trong thư mục theo dõi được tự cấp quyền phát. Vì vậy thư mục CHỈ vào đây qua
// hộp thoại do main mở — không có IPC nào nhận đường dẫn thư mục mới từ renderer. Cố ý tách khỏi
// settings.json (renderer ghi được qua settings:set).
// ========================================

interface FolderState {
  folders: string[]
  ignored: string[]
}

const empty = (): FolderState => ({ folders: [], ignored: [] })

function parseState(value: unknown): FolderState {
  const data = (value ?? {}) as Record<string, unknown>

  return { folders: pathList(data.folders, 100), ignored: pathList(data.ignored) }
}

const store = createJsonStore<FolderState>('folders.json', parseState, empty)

let state = empty()
let ignoredKeys = new Set<string>()

function apply(next: FolderState): void {
  state = next
  ignoredKeys = new Set(next.ignored.map(pathKey))
}

async function commit(next: FolderState): Promise<void> {
  apply(next)
  await store.save(state)
}

export async function initFolders(): Promise<void> {
  apply(await store.load())
}

export function getWatchedFolders(): string[] {
  return state.folders
}

export function isIgnored(filePath: string): boolean {
  return ignoredKeys.has(pathKey(filePath))
}

// Thư mục đã nằm trong thư mục đang theo dõi → bỏ qua. Thư mục CHA của thư mục đang theo dõi → thay thế.
export async function addWatchedFolders(folders: string[]): Promise<void> {
  let next = state.folders

  for (const folder of folders) {
    const covered = next.some((existing) => pathKey(existing) === pathKey(folder) || isInside(existing, folder))

    if (!covered) {
      next = [...next.filter((existing) => !isInside(folder, existing)), folder]
    }
  }

  if (next !== state.folders) {
    await commit({ ...state, folders: next })
  }
}

// Ngừng theo dõi. Bài đã nhập vẫn ở lại thư viện.
export async function removeWatchedFolder(folder: unknown): Promise<void> {
  if (typeof folder !== 'string' || !state.folders.includes(folder)) {
    throw new Error('Folder is not watched')
  }

  await commit({
    folders: state.folders.filter((item) => item !== folder),
    // Thêm lại thư mục này sau → mọi bài trong đó được nhập lại
    ignored: state.ignored.filter((filePath) => !isInside(folder, filePath))
  })
}

// Người dùng xoá bài khỏi thư viện → nhớ lại nếu bài nằm trong thư mục theo dõi
export async function ignorePaths(filePaths: string[]): Promise<void> {
  const added = filePaths.filter((filePath) =>
    !isIgnored(filePath) && state.folders.some((folder) => isInside(folder, filePath))
  )

  if (added.length > 0) {
    await commit({ ...state, ignored: [...state.ignored, ...added] })
  }
}

// Người dùng tự import lại → hết bị bỏ qua
export async function unignorePaths(filePaths: string[]): Promise<void> {
  const keys = new Set(filePaths.map(pathKey))
  const ignored = state.ignored.filter((filePath) => !keys.has(pathKey(filePath)))

  if (ignored.length !== state.ignored.length) {
    await commit({ ...state, ignored })
  }
}
