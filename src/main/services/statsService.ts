
import type { ListeningStats, PlayRecord } from '../../shared/types'
import { createJsonStore, isPath } from './jsonStore'

// ========================================
// LISTENING STATS
// userData/stats.json — lịch sử nghe gần đây + số lần nghe mỗi bài.
// Tách khỏi playlists.json vì ghi sau MỖI bài nghe; không muốn ghi lại cả playlist.
// "Một lần nghe" do renderer quyết định (nghe đủ lâu — xem usePlayer).
// ========================================

// Số lần nghe gần nhất được giữ lại
const MAX_RECENT = 200

let stats: ListeningStats = { recent: [], playCounts: {} }

function parseStats(value: unknown): ListeningStats {
  const data = (value ?? {}) as Record<string, unknown>

  const recent = Array.isArray(data.recent)
    ? data.recent
      .filter((item): item is PlayRecord =>
        !!item && typeof item === 'object' &&
        isPath((item as PlayRecord).filePath) &&
        typeof (item as PlayRecord).playedAt === 'number'
      )
      .map(({ filePath, playedAt }) => ({ filePath, playedAt }))
      .slice(0, MAX_RECENT)
    : []

  const playCounts: Record<string, number> = {}

  if (data.playCounts && typeof data.playCounts === 'object') {
    for (const [filePath, count] of Object.entries(data.playCounts as Record<string, unknown>)) {
      if (isPath(filePath) && Number.isInteger(count) && (count as number) > 0) {
        playCounts[filePath] = count as number
      }
    }
  }

  return { recent, playCounts }
}

const store = createJsonStore<ListeningStats>('stats.json', parseStats, () => ({ recent: [], playCounts: {} }))

// Gọi SAU initLibrary: bài không còn trong thư viện bị bỏ
export async function initStats(isInLibrary: (filePath: string) => boolean): Promise<void> {
  stats = await store.load()

  const before = JSON.stringify(stats)

  stats = prune(stats, isInLibrary)

  if (JSON.stringify(stats) !== before) await store.save(stats)
}

function prune(current: ListeningStats, keep: (filePath: string) => boolean): ListeningStats {
  return {
    recent: current.recent.filter((record) => keep(record.filePath)),
    playCounts: Object.fromEntries(Object.entries(current.playCounts).filter(([filePath]) => keep(filePath)))
  }
}

export function getStats(): ListeningStats {
  return stats
}

export async function recordPlay(filePath: string): Promise<ListeningStats> {
  stats = {
    recent: [{ filePath, playedAt: Date.now() }, ...stats.recent].slice(0, MAX_RECENT),
    playCounts: { ...stats.playCounts, [filePath]: (stats.playCounts[filePath] ?? 0) + 1 }
  }

  await store.save(stats)

  return stats
}

export async function forgetSongsInStats(filePaths: string[]): Promise<void> {
  const removed = new Set(filePaths)

  const inRecent = stats.recent.some((record) => removed.has(record.filePath))
  const inCounts = filePaths.some((filePath) => Object.hasOwn(stats.playCounts, filePath))

  if (!inRecent && !inCounts) return

  stats = prune(stats, (filePath) => !removed.has(filePath))
  await store.save(stats)
}

// Bài đổi đường dẫn → lịch sử và số lần nghe đi theo (cộng dồn nếu đích đã có)
export async function remapSongsInStats(moves: Map<string, string>): Promise<void> {
  const playCounts: Record<string, number> = {}

  for (const [filePath, count] of Object.entries(stats.playCounts)) {
    const target = moves.get(filePath) ?? filePath

    playCounts[target] = (playCounts[target] ?? 0) + count
  }

  const next: ListeningStats = {
    recent: stats.recent.map((record) => ({ ...record, filePath: moves.get(record.filePath) ?? record.filePath })),
    playCounts
  }

  if (JSON.stringify(next) === JSON.stringify(stats)) return

  stats = next
  await store.save(stats)
}

export async function clearRecent(): Promise<ListeningStats> {
  stats = { ...stats, recent: [] }
  await store.save(stats)

  return stats
}
