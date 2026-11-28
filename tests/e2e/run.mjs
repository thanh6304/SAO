// ========================================
// E2E RUNNER
//   npm run test:e2e                      build rồi chạy mọi kịch bản
//   npm run test:e2e -- playlists         chỉ chạy kịch bản có tên chứa "playlists"
//   npm run test:e2e -- --no-build        dùng bản build có sẵn trong out/
//   npm run test:e2e -- --screenshots     lưu ảnh chụp vào tests/e2e/.screenshots/
//   npm run test:e2e -- --keep            giữ lại thư mục tạm (dữ liệu, file mẫu) để xem
//
// Mỗi kịch bản chạy trong một thư mục tạm riêng: nhạc mẫu tự sinh + userData trống.
// ========================================

import { spawn, spawnSync } from 'node:child_process'
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const { createFixtures } = require('./fixtures.cjs')

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '..', '..')
const SCENARIOS_DIR = join(HERE, 'scenarios')
const TIMEOUT_MS = 240_000

// Log thường của app (bỏ qua cùng stack trace đi kèm): request âm thanh, MusicBrainz,
// file rác cố ý trong bộ mẫu, main từ chối đúng như mong đợi ở bước kiểm tra bảo mật
const EXPECTED_NOISE = new RegExp(
  '^(' + ['Audio protocol', 'Renderer console', 'MusicBrainz', 'Cannot read metadata', 'Artwork', 'Error occurred in handler'].join('|') + ')'
)

const args = process.argv.slice(2)
const flags = new Set(args.filter((arg) => arg.startsWith('--')))
const filters = args.filter((arg) => !arg.startsWith('--'))

// 1. Build
if (!flags.has('--no-build')) {
  console.log('Building app…')

  const build = spawnSync('npx', ['electron-vite', 'build'], { cwd: ROOT, stdio: 'ignore', shell: true })

  if (build.status !== 0) {
    console.error('Build failed. Run `npx electron-vite build` to see the error.')
    process.exit(1)
  }
}

// 2. Chọn kịch bản
const scenarios = readdirSync(SCENARIOS_DIR)
  .filter((file) => file.endsWith('.cjs'))
  .filter((file) => filters.length === 0 || filters.some((filter) => file.includes(filter)))
  .sort()

if (scenarios.length === 0) {
  console.error('No matching scenarios.')
  process.exit(1)
}

// require('electron') trong Node trả về đường dẫn file chạy Electron
const electronPath = require('electron')
const appMain = join(ROOT, 'out', 'main', 'index.js')

function runScenario(file) {
  return new Promise((resolvePromise) => {
    const tmp = mkdtempSync(join(tmpdir(), 'sao-e2e-'))
    const fixtures = createFixtures(tmp)

    writeFileSync(join(tmp, 'fixtures.json'), JSON.stringify(fixtures))

    const child = spawn(electronPath, [join(SCENARIOS_DIR, file)], {
      cwd: ROOT,
      env: {
        ...process.env,
        E2E_TMP: tmp,
        E2E_APP_MAIN: appMain,
        ...(flags.has('--screenshots') ? { E2E_SCREENSHOTS: join(HERE, '.screenshots', file.replace('.cjs', '')) } : {})
      }
    })

    let summary = 'no result'

    // Chỉ in tên mục, PASS / FAIL, lỗi renderer. Log thường của app (request âm thanh,
    // MusicBrainz, "Cannot read metadata" + stack cho file rác cố ý) bị bỏ qua.
    let inExpectedStack = false

    const onOutput = (data) => {
      for (const line of data.toString().split(/\r?\n/)) {
        if (!line.trim()) continue

        if (line.startsWith('RESULT ')) {
          summary = line.slice(7)
          continue
        }

        if (EXPECTED_NOISE.test(line)) {
          inExpectedStack = true
          continue
        }

        if (inExpectedStack && line.startsWith('    at ')) continue

        inExpectedStack = false

        // Tên mục (không thụt lề), "  PASS / FAIL / [renderer error]", chi tiết thụt 4 khoảng
        if (/^(\S| {2}(PASS|FAIL|\[renderer error\])| {4})/.test(line)) console.log(line)
      }
    }

    child.stdout.on('data', onOutput)
    child.stderr.on('data', onOutput)

    const timer = setTimeout(() => {
      summary = `timed out after ${TIMEOUT_MS / 1000}s`
      child.kill()
    }, TIMEOUT_MS)

    child.on('exit', (code) => {
      clearTimeout(timer)

      if (flags.has('--keep')) console.log(`  (kept temp dir: ${tmp})`)
      else rmSync(tmp, { recursive: true, force: true })

      resolvePromise({ file, ok: code === 0, summary })
    })
  })
}

// 3. Chạy lần lượt (mỗi kịch bản một cửa sổ Electron)
const results = []

for (const file of scenarios) {
  console.log(`\n=== ${file} ===`)
  results.push(await runScenario(file))
}

console.log('\n=== Summary ===')

for (const result of results) {
  console.log(`${result.ok ? 'PASS' : 'FAIL'}  ${result.file.padEnd(20)} ${result.summary}`)
}

process.exit(results.every((result) => result.ok) ? 0 : 1)
