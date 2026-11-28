// Chạy Vitest với thư mục làm việc có chữ ổ đĩa VIẾT HOA.
//
// Trên Windows, cùng một thư mục có thể đến dưới dạng "e:\..." (VS Code, Git Bash) hoặc
// "E:\..." (PowerShell). Vitest khi đó nạp module `vitest` hai lần (khác chữ hoa ổ đĩa) và mọi
// test lỗi "Cannot read properties of undefined (reading 'config')". Phải chuẩn hoá TRƯỚC khi
// Vitest khởi động — đổi trong vitest.config.ts là quá muộn.
import { spawnSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { dirname, join } from 'node:path'


const upperDrive = (path) => (/^[a-z]:/.test(path) ? path[0].toUpperCase() + path.slice(1) : path)

// Cả thư mục làm việc LẪN đường dẫn tới vitest đều phải cùng kiểu chữ hoa
const require = createRequire(import.meta.url)
const vitestBin = upperDrive(join(dirname(require.resolve('vitest/package.json')), 'vitest.mjs'))
const normalizedCwd = upperDrive(process.cwd())

const result = spawnSync(process.execPath, [vitestBin, ...process.argv.slice(2)], {
  cwd: normalizedCwd,
  stdio: 'inherit'
})

process.exit(result.status ?? 1)
