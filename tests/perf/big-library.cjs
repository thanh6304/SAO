// ========================================
// ĐO HIỆU NĂNG VỚI THƯ VIỆN LỚN
//   npx electron-vite build
//   node tests/perf/big-library.cjs [số bài=5000] [số ảnh bìa khác nhau=500]
//
// Tạo library.json giả (bài trỏ tới 1 file WAV thật, ảnh bìa ~30KB mỗi album) trong thư mục tạm,
// mở app và đo: thời gian tới khi danh sách hiện ra, số phần tử DOM, kích thước dữ liệu gửi
// sang renderer, độ trễ khi gõ tìm kiếm và khi cuộn.
// ========================================

const { spawnSync } = require('node:child_process')
const crypto = require('node:crypto')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const { wav } = require('../e2e/fixtures.cjs')

const SONGS = Number(process.argv[2] || 5000)
const ARTWORKS = Number(process.argv[3] || 500)
const ROOT = path.resolve(__dirname, '..', '..')

// ---- Nếu đang chạy bằng Node: tạo dữ liệu rồi khởi động Electron chạy lại chính file này ----
if (!process.versions.electron) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sao-perf-'))
  const userData = path.join(tmp, 'userData')
  const artworkDir = path.join(userData, 'artwork')

  fs.mkdirSync(artworkDir, { recursive: true })

  const audio = path.join(tmp, 'tone.wav')
  fs.writeFileSync(audio, wav(30, 440, null))

  // Ảnh bìa ~30KB (kích thước ảnh 500px thật hay gặp): dữ liệu ngẫu nhiên bọc trong header JPEG
  const artworkFiles = []

  for (let i = 0; i < ARTWORKS; i++) {
    const data = Buffer.concat([
      Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
      crypto.randomBytes(30_000),
      Buffer.from([0xff, 0xd9])
    ])
    const name = crypto.createHash('sha1').update(data).digest('hex') + '.jpg'

    fs.writeFileSync(path.join(artworkDir, name), data)
    artworkFiles.push(name)
  }

  const songs = []

  for (let i = 0; i < SONGS; i++) {
    // Mỗi bài một đường dẫn riêng (giống thật), là hard link tới file WAV gốc.
    // NTFS giới hạn 1023 link / file → mỗi 1000 bài dùng một file gốc riêng.
    const filePath = path.join(tmp, 'music', `song-${i}.wav`)
    const source = path.join(tmp, `tone-${Math.floor(i / 1000)}.wav`)

    if (!fs.existsSync(source)) fs.copyFileSync(audio, source)

    fs.mkdirSync(path.dirname(filePath), { recursive: true })
    fs.linkSync(source, filePath)

    const album = Math.floor(i / (SONGS / ARTWORKS))
    const stat = fs.statSync(filePath)

    songs.push({
      filePath,
      fileName: `song-${i}.wav`,
      title: `Song ${i} ${['Lạc Trôi', 'Hope', 'Intro', 'Night'][i % 4]}`,
      artist: `Artist ${album % 300}`,
      album: `Album ${album}`,
      duration: 30,
      format: 'WAVE',
      albumArtist: null,
      trackNumber: (i % 12) + 1,
      discNumber: 1,
      year: 1990 + (album % 30),
      genre: 'Pop',
      artworkSource: 'embedded',
      artworkFile: artworkFiles[album % ARTWORKS],
      artworkStatus: 'done',
      fileSize: stat.size,
      fileModifiedAt: Math.round(stat.mtimeMs),
      addedAt: i
    })
  }

  fs.writeFileSync(path.join(userData, 'library.json'), JSON.stringify({ version: 1, songs }))

  const result = spawnSync(require('electron'), [__filename], {
    cwd: ROOT,
    env: { ...process.env, PERF_USER_DATA: userData, PERF_SONGS: String(SONGS) },
    encoding: 'utf8'
  })

  const lines = (result.stdout + result.stderr).split(/\r?\n/).filter((line) => line.startsWith('PERF'))

  console.log(lines.join('\n') || result.stdout + result.stderr)
  fs.rmSync(tmp, { recursive: true, force: true })
  process.exit(result.status ?? 1)
}

// ---- Đang chạy trong Electron ----
const { app, ipcMain } = require('electron')

// Main đọc biến này để đặt thư mục dữ liệu (không đụng thư viện thật)
process.env.SAO_USER_DATA_DIR = process.env.PERF_USER_DATA

// Đo kích thước dữ liệu library:get gửi sang renderer
const originalHandle = ipcMain.handle.bind(ipcMain)

ipcMain.handle = (channel, handler) => originalHandle(channel, async (...args) => {
  const started = performance.now()
  const value = await handler(...args)

  if (channel === 'library:get') {
    console.log(`PERF library:get main time        ${Math.round(performance.now() - started)} ms`)
    console.log(`PERF library:get payload          ${(JSON.stringify(value).length / 1024 / 1024).toFixed(1)} MB`)
  }

  return value
})

const appStarted = performance.now()

require(path.join(ROOT, 'out', 'main', 'index.js'))

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

app.on('browser-window-created', (_, win) => {
  const wc = win.webContents
  const js = (code) => wc.executeJavaScript(code)

  wc.setBackgroundThrottling(false)

  wc.once('did-finish-load', async () => {
    // 1. Tới khi danh sách hiện ra
    while (!(await js("document.querySelectorAll('.song-row').length > 0"))) await wait(20)

    console.log(`PERF songs visible after start    ${Math.round(performance.now() - appStarted)} ms`)
    console.log(`PERF song rows in DOM             ${await js("document.querySelectorAll('.song-row').length")}`)
    console.log(`PERF total DOM elements           ${await js("document.getElementsByTagName('*').length")}`)

    await wait(1500)

    // 2. Gõ tìm kiếm: thời gian từ lúc đổi ô tìm kiếm tới khung hình tiếp theo
    const searchMs = await js(`new Promise((resolve) => {
      const input = document.querySelector('.search-box__input')
      const start = performance.now()
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, 'lac troi')
      input.dispatchEvent(new Event('input', { bubbles: true }))
      requestAnimationFrame(() => setTimeout(() => resolve(Math.round(performance.now() - start)), 0))
    })`)

    console.log(`PERF search keystroke → paint     ${searchMs} ms`)

    await js(`(() => {
      const input = document.querySelector('.search-box__input')
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, '')
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })()`)
    await wait(1500)

    // 3. Cuộn: khung hình chậm nhất khi cuộn từ đầu tới cuối danh sách
    const scroll = await js(`new Promise((resolve) => {
      const content = document.querySelector('.content')
      const frames = []
      let last = performance.now()
      let step = 0
      const tick = () => {
        const now = performance.now()
        frames.push(now - last)
        last = now
        content.scrollTop = (content.scrollHeight / 60) * step++
        if (step <= 60) requestAnimationFrame(tick)
        else resolve({ worst: Math.round(Math.max(...frames.slice(1))), avg: Math.round(frames.slice(1).reduce((a, b) => a + b, 0) / (frames.length - 1)) })
      }
      requestAnimationFrame(tick)
    })`)

    console.log(`PERF scroll frame avg / worst     ${scroll.avg} / ${scroll.worst} ms`)

    // Danh sách ảo vẽ đúng: cuộn tới cuối phải thấy bài cuối cùng, ở đúng vị trí trên màn hình
    await wait(300)

    const last = await js(`(() => {
      const content = document.querySelector('.content')
      const rows = [...document.querySelectorAll('.song-row')]
      const lastRow = rows[rows.length - 1]
      const box = lastRow.getBoundingClientRect()
      const view = content.getBoundingClientRect()
      return {
        number: lastRow.querySelector('.song-row__number')?.textContent,
        visible: box.bottom <= view.bottom + 1 && box.top >= view.top,
        atBottom: Math.abs(content.scrollHeight - content.clientHeight - content.scrollTop) < 2
      }
    })()`)

    console.log(`PERF virtual list end check       #${last.number} visible=${last.visible} atBottom=${last.atBottom}`)

    const memory = await js('performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1024 / 1024) : -1')

    console.log(`PERF renderer JS heap             ${memory} MB`)

    app.exit(0)
  })
})
