
import { dirname, isAbsolute, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

// ========================================
// M3U PLAYLISTS
// Định dạng phổ biến nhất để mang playlist sang app khác (foobar2000, VLC, Winamp...).
// Ghi dạng UTF-8 (.m3u8) với đường dẫn tuyệt đối.
// ========================================

export interface M3uEntry {
  filePath: string
  title: string
  artist: string | null
  duration: number | null
}

// Giới hạn kích thước file .m3u đọc vào
export const MAX_M3U_BYTES = 5 * 1024 * 1024

// #EXTINF:<giây>,<nghệ sĩ> - <tên bài>
export function buildM3u(entries: M3uEntry[]): string {
  const lines = ['#EXTM3U']

  for (const entry of entries) {
    // Xuống dòng trong tên bài sẽ làm hỏng định dạng
    const clean = (value: string): string => value.replace(/[\r\n]+/g, ' ')
    const label = entry.artist ? `${clean(entry.artist)} - ${clean(entry.title)}` : clean(entry.title)
    const seconds = entry.duration !== null ? Math.round(entry.duration) : -1

    lines.push(`#EXTINF:${seconds},${label}`, entry.filePath)
  }

  return lines.join('\r\n') + '\r\n'
}

// BOM UTF-8 (Notepad hay thêm vào đầu file). Dùng mã ký tự thay vì viết ký tự trong regex
// để ký tự vô hình không lẫn vào mã nguồn.
const BOM = String.fromCharCode(0xfeff)

function stripBom(content: string): string {
  return content.startsWith(BOM) ? content.slice(1) : content
}

// Trả về đường dẫn tuyệt đối của các bài trong file M3U.
// - Đường dẫn tương đối: tính từ thư mục chứa file .m3u
// - file:///... : chuyển thành đường dẫn thường
// - http(s):// và giao thức khác: bỏ qua (đếm vào `skipped`) — app chỉ phát nhạc trên máy
export function parseM3u(content: string, m3uPath: string): { paths: string[]; skipped: number } {
  const baseDir = dirname(m3uPath)
  const paths: string[] = []
  let skipped = 0

  // Bỏ BOM UTF-8 ở đầu file (Notepad hay thêm vào)
  for (const rawLine of stripBom(content).split(/\r?\n/)) {
    const line = rawLine.trim()

    if (!line || line.startsWith('#')) continue

    if (/^file:\/\//i.test(line)) {
      try {
        paths.push(fileURLToPath(line))
      } catch {
        skipped++
      }
      continue
    }

    // Giao thức khác (http:, smb:...) → bỏ qua. Cần ≥ 2 ký tự trước ":" nên "C:\..." (ổ đĩa
    // Windows) không bị coi là giao thức; kiểm tra thêm ổ đĩa cho chắc.
    if (/^[a-z][a-z0-9+.-]+:/i.test(line) && !/^[a-z]:[\\/]/i.test(line)) {
      skipped++
      continue
    }

    paths.push(isAbsolute(line) ? line : resolve(baseDir, line))
  }

  return { paths, skipped }
}
