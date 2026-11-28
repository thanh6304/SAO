// ========================================
// E2E HARNESS
// Chạy TRONG main process của Electron (được run.mjs khởi động). Kịch bản chỉ cần:
//
//   const { run } = require('../harness.cjs')
//   run(async (t) => { t.section('...'); t.ok(điều kiện, 'mô tả') })
//
// - userData là thư mục tạm (KHÔNG đụng thư viện thật của người dùng)
// - Hộp thoại mở / lưu file được thay bằng giá trị định sẵn (không điều khiển được dialog thật)
// - Thoát với mã 1 nếu có kiểm tra thất bại
// ========================================

const { app, dialog } = require('electron')
const fs = require('node:fs')
const path = require('node:path')
const { spawn } = require('node:child_process')

const TMP = process.env.E2E_TMP
const APP_MAIN = process.env.E2E_APP_MAIN
const SCREENSHOTS = process.env.E2E_SCREENSHOTS || null

if (!TMP || !APP_MAIN) {
  throw new Error('Run E2E scenarios through tests/e2e/run.mjs')
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

// options.startupFiles(fixtures): đường dẫn truyền như khi double-click file lúc app chưa mở
function run(scenario, options = {}) {
  const fixtures = JSON.parse(fs.readFileSync(path.join(TMP, 'fixtures.json'), 'utf8'))

  // Main đọc biến này để đặt thư mục dữ liệu → test KHÔNG đụng thư viện thật
  process.env.SAO_USER_DATA_DIR = path.join(TMP, 'userData')

  // Không gọi MusicBrainz: test không được phụ thuộc mạng (kết quả tìm ảnh về lúc nào là ngẫu
  // nhiên → nút "Choose artwork" hiện ra giữa chừng, click trượt vào nó — đã gặp ở Phase 8)
  process.env.SAO_DISABLE_ONLINE_ARTWORK = '1'

  // Giao diện tiếng Anh: kịch bản tìm phần tử theo nhãn tiếng Anh, còn máy chạy test có thể là
  // Windows tiếng Việt (ngôn ngữ mặc định 'auto' sẽ theo hệ điều hành). Chỉ ghi khi chưa có file:
  // kịch bản settings.cjs tự đổi ngôn ngữ rồi tải lại trang.
  const settingsFile = path.join(process.env.SAO_USER_DATA_DIR, 'settings.json')

  if (!fs.existsSync(settingsFile)) {
    fs.mkdirSync(path.dirname(settingsFile), { recursive: true })
    fs.writeFileSync(settingsFile, JSON.stringify({ language: 'en', onlineArtwork: true }))
  }

  // ---- Hộp thoại giả lập ----
  const openQueue = []
  let savePath = path.join(TMP, 'saved.m3u8')

  dialog.showOpenDialog = async () => ({
    canceled: false,
    filePaths: openQueue.length ? openQueue.shift() : [fixtures.musicDir]
  })
  dialog.showSaveDialog = async () => ({ canceled: false, filePath: savePath })

  if (options.startupFiles) process.argv.push(...options.startupFiles(fixtures))

  // Chuẩn bị thư mục dữ liệu trước khi app đọc nó
  options.beforeStart?.({ fixtures, userData: process.env.SAO_USER_DATA_DIR, tmp: TMP })

  // Bài tải về khi đồng bộ mặc định vào thư mục Music của máy — test KHÔNG được ghi vào đó
  fs.mkdirSync(path.join(TMP, 'MusicHome'), { recursive: true })
  app.setPath('music', path.join(TMP, 'MusicHome'))

  require(APP_MAIN)

  // Mở file bằng một TIẾN TRÌNH THỨ HAI thật (như Explorer). Nó không giành được khoá → tự thoát.
  const openWithSecondInstance = (filePath) => new Promise((resolve) => {
    const child = spawn(process.execPath, [APP_MAIN, filePath], { env: process.env, stdio: 'ignore' })
    const timer = setTimeout(() => {
      child.kill()
      resolve('timeout')
    }, 15_000)

    child.on('exit', (code) => {
      clearTimeout(timer)
      resolve(code)
    })
  })

  let fails = 0
  let passes = 0

  app.on('browser-window-created', (_, win) => {
    const wc = win.webContents

    wc.setAudioMuted(true)
    wc.setBackgroundThrottling(false)
    wc.on('console-message', (event) => {
      // Lỗi tìm ảnh online là chuyện mạng, không phải lỗi app
      if (event.level === 'error' && !/artwork|MusicBrainz/i.test(event.message)) {
        console.log('  [renderer error]', event.message.slice(0, 240))
      }
    })

    // ---- Công cụ cho kịch bản ----
    const js = (code) => wc.executeJavaScript(code)

    // Chạy hàm trong renderer với tham số (tránh tự ghép chuỗi + escape)
    const call = (fn, ...args) => js(`(${fn.toString()})(...${JSON.stringify(args)})`)

    const t = {
      fixtures,
      openWithSecondInstance,
      tmp: TMP,
      win,
      wc,
      wait,
      js,
      call,

      section: (name) => console.log(name),
      ok: (condition, message) => {
        if (condition) passes++
        else fails++
        console.log(condition ? '  PASS' : '  FAIL', message)
      },

      // Hộp thoại mở file tiếp theo trả về các đường dẫn này
      nextOpenDialog: (...paths) => openQueue.push(paths),
      setSavePath: (filePath) => {
        savePath = filePath
      },

      key: async (keyCode, modifiers = []) => {
        wc.sendInputEvent({ type: 'keyDown', keyCode, modifiers })
        wc.sendInputEvent({ type: 'char', keyCode, modifiers })
        wc.sendInputEvent({ type: 'keyUp', keyCode, modifiers })
        await wait(300)
      },

      // ---- Đọc giao diện ----
      titles: () => js("[...document.querySelectorAll('.song-row__title')].map((e) => e.textContent)"),
      heading: () => js("document.querySelector('.page-header__title')?.textContent"),
      toasts: () => js("[...document.querySelectorAll('.toast span')].map((e) => e.textContent)"),
      sidebar: () => js("[...document.querySelectorAll('.sidebar__item')].map((e) => e.textContent)"),
      player: () => call(() => ({
        title: document.querySelector('.player-bar__title').textContent,
        button: document.querySelector('.play-button').getAttribute('aria-label'),
        time: document.querySelector('.progress__time').textContent,
        hasNext: !document.querySelector('[aria-label="Next song"]').disabled
      })),
      exists: (selector) => call((sel) => !!document.querySelector(sel), selector),

      // ---- Thao tác ----
      clickText: (selector, text) => call((sel, txt) => {
        const element = [...document.querySelectorAll(sel)].find((e) => e.textContent.includes(txt))
        if (!element) return false
        element.click()
        return true
      }, selector, text),

      click: (selector) => call((sel) => {
        const element = document.querySelector(sel)
        if (!element) return false
        element.click()
        return true
      }, selector),

      clickSong: (title) => call((txt) => {
        const row = [...document.querySelectorAll('.song-row')].find((r) => r.querySelector('.song-row__title').textContent === txt)
        if (!row) return false
        row.click()
        return true
      }, title),

      typeInto: (selector, value) => call((sel, text) => {
        const input = document.querySelector(sel)
        const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input), 'value').set
        setter.call(input, text)
        input.dispatchEvent(new Event(input.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true }))
      }, selector, value),

      seekTo: (seconds) => call((value) => {
        const input = document.querySelector('[aria-label="Seek"]')
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, String(value))
        input.dispatchEvent(new Event('input', { bubbles: true }))
      }, seconds),

      rowIndexOf: (title) => call((txt) =>
        [...document.querySelectorAll('.song-row__title')].findIndex((e) => e.textContent === txt), title),

      // Chuột phải thật (sendInputEvent) vào một dòng bài
      rightClickRow: async (index) => {
        const [x, y] = await call((i) => {
          const row = document.querySelectorAll('.song-row')[i]
          row.scrollIntoView({ block: 'center' })
          // Bấm vào CHỮ tên bài — tránh nút ♥, chip, nút ⋯ nằm trên cùng dòng
          const rect = row.querySelector('.song-row__title').getBoundingClientRect()
          return [Math.round(rect.left + Math.min(20, rect.width / 2)), Math.round(rect.top + rect.height / 2)]
        }, index)

        // scrollIntoView bắn "scroll" ở khung hình sau → nếu mở menu ngay, scroll sẽ đóng nó
        await wait(400)
        wc.sendInputEvent({ type: 'mouseDown', x, y, button: 'right', clickCount: 1 })
        wc.sendInputEvent({ type: 'mouseUp', x, y, button: 'right', clickCount: 1 })
        await wait(300)
      },

      // Click chuột trái thật vào một dòng bài, có thể kèm phím: ['control'], ['shift']
      clickRow: async (index, modifiers = []) => {
        const [x, y] = await call((i) => {
          const row = document.querySelectorAll('.song-row')[i]
          row.scrollIntoView({ block: 'center' })
          // Bấm vào CHỮ tên bài — tránh nút ♥, chip, nút ⋯ nằm trên cùng dòng
          const rect = row.querySelector('.song-row__title').getBoundingClientRect()
          return [Math.round(rect.left + Math.min(20, rect.width / 2)), Math.round(rect.top + rect.height / 2)]
        }, index)

        await wait(400)

        // Ngay trước khi click: phần tử dưới con trỏ PHẢI thuộc đúng dòng. Bố cục có thể đổi trong lúc
        // chờ (thanh thao tác hiện ra, cuộn...) — click trượt thì báo rõ thay vì hỏng âm thầm ở bước sau.
        const hit = await call((i, px, py) => {
          const row = document.querySelectorAll('.song-row')[i]
          const element = document.elementFromPoint(px, py)
          return row.contains(element) ? null : (element?.className || element?.tagName || 'nothing')
        }, index, x, y)

        if (hit) throw new Error(`clickRow(${index}): point (${x}, ${y}) is covered by "${hit}"`)

        wc.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 1, modifiers })
        wc.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: 1, modifiers })
        await wait(250)
      },

      selectedTitles: () => js("[...document.querySelectorAll('.song-row[aria-selected=\"true\"] .song-row__title')].map((e) => e.textContent)"),

      menuItems: () => js("[...document.querySelectorAll('.context-menu__item')].map((b) => b.textContent + (b.disabled ? ' (disabled)' : ''))"),

      menuPick: async (rowIndex, label) => {
        await t.rightClickRow(rowIndex)
        return t.clickText('.context-menu__item', label)
      },

      // Chờ đến khi điều kiện (chạy trong renderer) đúng
      waitFor: async (code, timeout = 10_000) => {
        const start = Date.now()

        while (Date.now() - start < timeout) {
          if (await js(code)) return true
          await wait(200)
        }

        return false
      },

      // Import cả thư mục mẫu qua nút Import → Import folder
      importMusicFolder: async () => {
        // Bắt buộc thành công — kịch bản phía sau đều cần thư viện
        if (!(await t.clickText('.page-header__actions button', 'Import'))) {
          throw new Error('Import button not found (page: ' + (await t.heading()) + ')')
        }

        await wait(300)

        if (!(await t.clickText('.context-menu__item', 'Import folder'))) {
          throw new Error('"Import folder" menu item not found: ' + JSON.stringify(await t.menuItems()))
        }

        const done = await t.waitFor("document.querySelectorAll('.song-row').length > 0 && !document.querySelector('.import-status')")

        if (!done) throw new Error('Import did not finish within 10s')

        await wait(500)
      },

      // Tải lại cửa sổ (mô phỏng đóng / mở lại app) và chờ giao diện sẵn sàng
      reload: async () => {
        const loaded = new Promise((resolve) => wc.once('did-finish-load', resolve))
        wc.reload()
        await loaded
        await wait(2500)
      },

      // Chụp màn hình (chỉ khi chạy với --screenshots). Ép vẽ lại: cửa sổ bị che thì
      // capturePage trả khung hình cũ.
      shot: async (name) => {
        if (!SCREENSHOTS) return

        win.setAlwaysOnTop(true)
        wc.invalidate()
        await wait(500)
        fs.mkdirSync(SCREENSHOTS, { recursive: true })
        fs.writeFileSync(path.join(SCREENSHOTS, name), (await wc.capturePage()).toPNG())
      }
    }

    wc.once('did-finish-load', async () => {
      try {
        await wait(2500)
        await scenario(t)
      } catch (error) {
        fails++
        console.log('  FAIL scenario crashed:', error && error.stack ? error.stack : error)
      }

      console.log(`RESULT ${passes} passed, ${fails} failed`)
      app.exit(fails > 0 ? 1 : 0)
    })
  })
}

module.exports = { run }
