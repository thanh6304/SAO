
import { randomUUID } from 'node:crypto'

import type { AddToPlaylistResult, Playlist, PlaylistsState } from '../../shared/types'
import { createJsonStore, pathList } from './jsonStore'

// ========================================
// 1. STORAGE
// ========================================
//
// userData/playlists.json — playlist người dùng + danh sách Yêu thích.
//
// BẢO MẬT: playlist CHỈ chứa bài đã có trong thư viện (kiểm tra bằng `isInLibrary` mỗi lần
// thêm). Playlist không bao giờ là nguồn cấp quyền phát — quyền phát chỉ đến từ thư viện.

export const MAX_PLAYLIST_NAME = 100

let state: PlaylistsState = { playlists: [], liked: [] }

// Trả về id hợp lệ (UUID) hoặc null
function playlistId(value: unknown): string | null {
  return typeof value === 'string' && /^[0-9a-f-]{36}$/i.test(value) ? value : null
}

// Tên playlist: bỏ khoảng trắng thừa, 1–100 ký tự
export function cleanPlaylistName(value: unknown): string | null {
  if (typeof value !== 'string') return null

  const name = value.replace(/\s+/g, ' ').trim()

  return name.length > 0 && name.length <= MAX_PLAYLIST_NAME ? name : null
}

function parsePlaylist(value: unknown): Playlist | null {
  if (!value || typeof value !== 'object') return null

  const data = value as Record<string, unknown>
  const id = playlistId(data.id)
  const name = cleanPlaylistName(data.name)

  if (!id || !name) return null

  return {
    id,
    name,
    songs: [...new Set(pathList(data.songs))],
    createdAt: typeof data.createdAt === 'number' ? data.createdAt : Date.now(),
    updatedAt: typeof data.updatedAt === 'number' ? data.updatedAt : Date.now()
  }
}

function parseState(value: unknown): PlaylistsState {
  const data = (value ?? {}) as Record<string, unknown>
  const playlists = Array.isArray(data.playlists)
    ? data.playlists.map(parsePlaylist).filter((item): item is Playlist => item !== null)
    : []

  return {
    // Bỏ id trùng (file bị sửa tay)
    playlists: playlists.filter(
      (playlist, index) => playlists.findIndex((other) => other.id === playlist.id) === index
    ),
    liked: [...new Set(pathList(data.liked))]
  }
}

const store = createJsonStore<PlaylistsState>('playlists.json', parseState, () => ({ playlists: [], liked: [] }))

// Đọc khi khởi động. Gọi SAU initLibrary: bài không còn trong thư viện bị bỏ.
export async function initPlaylists(isInLibrary: (filePath: string) => boolean): Promise<void> {
  state = await store.load()

  const before = JSON.stringify(state)

  state = prune(state, isInLibrary)

  if (JSON.stringify(state) !== before) await store.save(state)
}

function prune(current: PlaylistsState, keep: (filePath: string) => boolean): PlaylistsState {
  return {
    playlists: current.playlists.map((playlist) => ({ ...playlist, songs: playlist.songs.filter(keep) })),
    liked: current.liked.filter(keep)
  }
}

function persist(): Promise<void> {
  return store.save(state)
}

function findPlaylist(id: unknown): Playlist {
  const playlist = state.playlists.find((item) => item.id === playlistId(id))

  if (!playlist) throw new Error('Playlist not found')

  return playlist
}

// Thay một playlist trong state (giữ state bất biến để không lộ object nội bộ ra ngoài)
function replacePlaylist(updated: Playlist): Playlist {
  state = {
    ...state,
    playlists: state.playlists.map((item) => (item.id === updated.id ? updated : item))
  }

  return updated
}

// ========================================
// 2. QUERIES
// ========================================

export function getPlaylistsState(): PlaylistsState {
  return state
}

export function getPlaylist(id: unknown): Playlist {
  return findPlaylist(id)
}

// ========================================
// 3. PLAYLIST MUTATIONS
// ========================================

export async function createPlaylist(
  name: unknown,
  songs: string[],
  isInLibrary: (filePath: string) => boolean
): Promise<Playlist> {

  const cleanName = cleanPlaylistName(name)

  if (!cleanName) throw new Error('Invalid playlist name')

  const now = Date.now()
  const playlist: Playlist = {
    id: randomUUID(),
    name: cleanName,
    songs: [...new Set(songs.filter(isInLibrary))],
    createdAt: now,
    updatedAt: now
  }

  state = { ...state, playlists: [...state.playlists, playlist] }
  await persist()

  return playlist
}

export async function renamePlaylist(id: unknown, name: unknown): Promise<Playlist> {
  const cleanName = cleanPlaylistName(name)

  if (!cleanName) throw new Error('Invalid playlist name')

  const updated = replacePlaylist({ ...findPlaylist(id), name: cleanName, updatedAt: Date.now() })

  await persist()

  return updated
}

export async function deletePlaylist(id: unknown): Promise<void> {
  const playlist = findPlaylist(id)

  state = { ...state, playlists: state.playlists.filter((item) => item.id !== playlist.id) }
  await persist()
}

// Thêm bài vào cuối playlist. Bài đã có thì bỏ qua (không thêm trùng).
export async function addSongsToPlaylist(
  id: unknown,
  songs: string[],
  isInLibrary: (filePath: string) => boolean
): Promise<AddToPlaylistResult> {

  const playlist = findPlaylist(id)
  const existing = new Set(playlist.songs)
  const toAdd: string[] = []
  let duplicates = 0

  for (const filePath of songs) {
    if (!isInLibrary(filePath)) continue

    if (existing.has(filePath)) {
      duplicates++
    } else {
      existing.add(filePath)
      toAdd.push(filePath)
    }
  }

  if (toAdd.length === 0) {
    return { playlist, added: 0, duplicates }
  }

  const updated = replacePlaylist({ ...playlist, songs: [...playlist.songs, ...toAdd], updatedAt: Date.now() })

  await persist()

  return { playlist: updated, added: toAdd.length, duplicates }
}

// Bỏ một hoặc nhiều bài khỏi playlist (một lần ghi file)
export async function removeSongFromPlaylist(id: unknown, filePaths: unknown): Promise<Playlist> {
  const playlist = findPlaylist(id)
  const removed = new Set((Array.isArray(filePaths) ? filePaths : [filePaths]).filter((item) => typeof item === 'string'))
  const updated = replacePlaylist({
    ...playlist,
    songs: playlist.songs.filter((item) => !removed.has(item)),
    updatedAt: Date.now()
  })

  await persist()

  return updated
}

export async function movePlaylistSong(id: unknown, from: unknown, to: unknown): Promise<Playlist> {
  const playlist = findPlaylist(id)
  const length = playlist.songs.length

  if (
    !Number.isInteger(from) || !Number.isInteger(to) ||
    (from as number) < 0 || (from as number) >= length ||
    (to as number) < 0 || (to as number) >= length
  ) {
    throw new Error('Invalid position')
  }

  const songs = [...playlist.songs]
  const [song] = songs.splice(from as number, 1)

  songs.splice(to as number, 0, song)

  const updated = replacePlaylist({ ...playlist, songs, updatedAt: Date.now() })

  await persist()

  return updated
}

// ========================================
// 4. LIKED SONGS
// ========================================

export async function setLiked(filePath: string, liked: boolean): Promise<string[]> {
  const isLiked = state.liked.includes(filePath)

  if (liked === isLiked) return state.liked

  state = {
    ...state,
    liked: liked ? [...state.liked, filePath] : state.liked.filter((item) => item !== filePath)
  }

  await persist()

  return state.liked
}

// Thích / bỏ thích nhiều bài trong MỘT lần ghi file. Giữ thứ tự truyền vào cho bài mới thích.
export async function setLikedMany(filePaths: string[], liked: boolean): Promise<string[]> {
  const current = new Set(state.liked)
  const changed = liked
    ? filePaths.filter((filePath) => !current.has(filePath))
    : filePaths.filter((filePath) => current.has(filePath))

  if (changed.length === 0) return state.liked

  const removed = new Set(changed)

  state = {
    ...state,
    liked: liked ? [...state.liked, ...new Set(changed)] : state.liked.filter((filePath) => !removed.has(filePath))
  }

  await persist()

  return state.liked
}

// ========================================
// 5. LIBRARY CHANGES
// ========================================

// Bài đổi đường dẫn → playlist và Yêu thích trỏ theo (gộp nếu đích đã có sẵn trong danh sách)
export async function remapSongsInPlaylists(moves: Map<string, string>): Promise<void> {
  const remap = (songs: string[]): string[] => [...new Set(songs.map((filePath) => moves.get(filePath) ?? filePath))]
  const next: PlaylistsState = {
    playlists: state.playlists.map((playlist) => ({ ...playlist, songs: remap(playlist.songs) })),
    liked: remap(state.liked)
  }

  if (JSON.stringify(next) === JSON.stringify(state)) return

  state = next
  await persist()
}

// Bài bị xoá khỏi thư viện → bỏ khỏi mọi playlist và Yêu thích
export async function forgetSongsInPlaylists(filePaths: string[]): Promise<void> {
  const removed = new Set(filePaths)
  const next = prune(state, (filePath) => !removed.has(filePath))

  if (JSON.stringify(next) === JSON.stringify(state)) return

  state = next
  await persist()
}
