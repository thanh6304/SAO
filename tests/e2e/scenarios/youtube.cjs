// Phase 14: link YouTube thành bài trong thư viện. YouTube được GIẢ LẬP (oEmbed + script trình phát),
// còn lại là thật: trang sao-player://, cầu nối postMessage, hàng đợi, thanh phát.
const fs = require('node:fs')
const path = require('node:path')
const { session, shell, BrowserWindow } = require('electron')
const { run } = require('../harness.cjs')
const { wav } = require('../fixtures.cjs')

const A = 'AAAAAAAAAAA'
const B = 'BBBBBBBBBBB'
const BLOCKED = 'CCCCCCCCCCC'
const TITLES = { [A]: 'Fake Song A', [B]: 'Fake Song B' }

// Ảnh PNG 1×1
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')

// oEmbed + ảnh thu nhỏ (main gọi bằng fetch)
const realFetch = globalThis.fetch
globalThis.fetch = async (input, init) => {
  const url = String(input)
  if (url.startsWith('https://www.youtube.com/oembed')) {
    const id = decodeURIComponent(url).split('watch?v=')[1]
    if (id === BLOCKED) return new Response('Unauthorized', { status: 401 })
    return Response.json({ title: TITLES[id], author_name: 'Fake Channel', thumbnail_url: 'https://i.ytimg.com/vi/x/hq.png' })
  }
  if (url.startsWith('https://i.ytimg.com/')) return new Response(PNG)
  return realFetch(input, init)
}

// Trình phát giả: cùng giao diện với YT.Player, trạng thái xem được qua window.__fake
const FAKE_API = `
window.YT = { Player: function (id, options) {
  var fake = window.__fake = { video: null, state: -1, time: 0, duration: 0, volume: 100, muted: false, loads: 0 }
  var set = function (state) { fake.state = state; options.events.onStateChange({ data: state }) }
  setInterval(function () {
    if (fake.state !== 1) return
    fake.time += 0.25
    if (fake.time >= fake.duration) set(0)
  }, 250)
  var open = function (o) {
    fake.loads++; fake.video = o.videoId; fake.time = o.startSeconds || 0
    fake.duration = o.videoId === '${B}' ? 4 : 30
    if (o.videoId === '${BLOCKED}') { options.events.onError({ data: 101 }); return false }
    return true
  }
  this.loadVideoById = function (o) { if (open(o)) set(1) }
  this.cueVideoById = function (o) { if (open(o)) set(5) }
  this.playVideo = function () { set(1) }
  this.pauseVideo = function () { if (fake.state === 1) set(2) }
  this.seekTo = function (t) { fake.time = t }
  this.setVolume = function (v) { fake.volume = v }
  this.mute = function () { fake.muted = true }
  this.unMute = function () { fake.muted = false }
  this.getCurrentTime = function () { return fake.time }
  this.getDuration = function () { return fake.duration }
  document.getElementById(id).textContent = 'fake player'
  setTimeout(options.events.onReady, 50)
} }
window.onYouTubeIframeAPIReady()
`

const opened = []
shell.openExternal = async (url) => { opened.push(url) }

run(async (t) => {
  session.defaultSession.protocol.handle('https', () => new Response(FAKE_API, { headers: { 'Content-Type': 'text/javascript' } }))

  const folder = path.join(t.tmp, 'Mix')
  fs.mkdirSync(folder)
  fs.writeFileSync(path.join(folder, 'local.wav'), wav(5, 300, { TIT2: 'Local Song' }))

  const toast = (text) => t.waitFor(`[...document.querySelectorAll('.toast span')].some((e) => e.textContent.includes(${JSON.stringify(text)}))`)
  const addLink = async (link) => {
    await t.clickText('.page-header__actions button, .play-buttons button, .empty-state button', 'Import')
    await t.wait(300)
    if (!(await t.clickText('.context-menu__item', 'YouTube link'))) throw new Error('"YouTube link" menu item not found: ' + JSON.stringify(await t.menuItems()))
    await t.wait(300)
    await t.typeInto('.modal input', link)
    await t.clickText('.modal button', 'Save')
    await t.wait(800)
  }
  const fake = () => t.wc.mainFrame.frames.find((f) => f.url.startsWith('sao-player:'))?.executeJavaScript('window.__fake && ({ ...window.__fake })')
  const until = async (check) => {
    for (let i = 0; i < 40; i++) {
      if (await check()) return true
      await t.wait(200)
    }
    return false
  }
  const title = () => t.js("document.querySelector('.player-bar__title').textContent")
  const button = async () => (await t.player()).button

  t.section('Thêm link')
  await addLink(`https://youtu.be/${A}`)
  t.ok((await t.titles()).includes('Fake Song A'), 'link thành một bài mang tên video')
  t.ok(await t.js("document.querySelector('.video-badge--link')?.textContent") === 'YT', 'có nhãn YT')
  t.ok(await t.js("document.querySelector('.song-row img')?.naturalWidth") === 1, 'ảnh thu nhỏ làm ảnh bìa (qua sao-artwork://)')
  await addLink('https://www.facebook.com/reel/2245610115908495')
  t.ok(await toast('not a YouTube video link'), 'link Facebook bị từ chối')
  await addLink(`https://www.youtube.com/watch?v=${A}`)
  t.ok(await toast('already in your library') && (await t.titles()).filter((x) => x === 'Fake Song A').length === 1, 'không thêm trùng')
  await addLink(`https://www.youtube.com/shorts/${B}`)
  t.nextOpenDialog(folder)
  await t.clickText('.page-header__actions button', 'Import')
  await t.wait(300)
  await t.clickText('.context-menu__item', 'Import folder')
  if (!(await t.waitFor("document.body.textContent.includes('Local Song')"))) throw new Error('Import did not finish')
  await addLink(`https://youtu.be/${BLOCKED}`)
  t.ok(await toast('does not allow'), 'video cấm nhúng: vẫn lưu và báo rõ')
  t.ok((await t.titles()).length === 4, `thư viện: ${(await t.titles()).join(', ')}`)

  t.section('Phát')
  await t.clickSong('Fake Song A')
  t.ok(await until(async () => (await fake())?.state === 1), 'mở màn hình phát và trình phát chạy')
  t.ok(await t.exists('iframe.youtube-view__frame') && await button() === 'Pause', 'thanh phát nhận trạng thái đang phát')
  await t.wait(1200)
  t.ok((await t.js("document.querySelector('.progress__time').textContent")) !== '0:00', 'thời gian chạy')
  t.ok(await until(() => t.js("[...document.querySelectorAll('.song-row')].some((r) => r.textContent.includes('Fake Song A') && r.textContent.includes('0:30'))")), 'thời lượng được ghi vào bài')
  await t.shot('youtube.png')

  await t.click('.play-button')
  t.ok(await until(async () => (await fake()).state === 2) && await button() === 'Play', 'nút tạm dừng')
  await t.click('.play-button')
  t.ok(await until(async () => (await fake()).state === 1), 'nút phát')
  await t.seekTo(20)
  t.ok(await until(async () => (await fake()).time >= 20), 'thanh tua')
  await t.typeInto('[aria-label="Volume"]', '0.4')
  t.ok(await until(async () => (await fake()).volume === 40), 'thanh âm lượng')

  t.section('Cách ly')
  const frame = t.wc.mainFrame.frames.find((f) => f.url.startsWith('sao-player:'))
  t.ok(await frame.executeJavaScript("typeof window.api === 'undefined' && typeof require === 'undefined'"), 'khung phát không có window.api / require')
  t.ok(await t.js("typeof require === 'undefined' && typeof process === 'undefined'"), 'giao diện chạy trong sandbox, không có Node')

  t.section('Chuyển sang app khác → cửa sổ mini, video không dừng')
  const full = t.win.getBounds()

  // Mặc định TẮT: mất focus không được tự thu nhỏ cửa sổ
  t.win.isFocused = () => false
  t.win.emit('blur')
  await t.wait(800)
  t.ok(!t.win.isAlwaysOnTop() && t.win.getBounds().width === full.width, 'mặc định: chuyển app KHÔNG tự thu nhỏ')
  delete t.win.isFocused

  // Bật trong Cài đặt
  await t.js('window.api.settings.set({ miniOnBlur: true })')
  const loads = (await fake()).loads
  t.wc.setBackgroundThrottling(true)

  // "App khác": một cửa sổ lớn phủ kín. Phát sự kiện blur như khi người dùng bấm sang nó
  const other = new BrowserWindow({ show: false })
  other.maximize()
  other.show()
  other.focus()
  t.win.isFocused = () => false
  t.win.emit('blur')
  await t.wait(3500)
  const mini = t.win.getBounds()
  t.ok(t.win.isAlwaysOnTop() && mini.width <= 520 && mini.height <= 400, `thành cửa sổ nhỏ nằm trên cùng (${mini.width}×${mini.height})`)
  t.ok((await fake()).state === 1 && await button() === 'Pause', 'video vẫn phát khi app khác phủ màn hình')
  t.ok((await fake()).loads === loads, 'trình phát không bị nạp lại')
  t.ok(await t.exists('.mini-controls') && await t.exists('iframe'), 'còn video và nút điều khiển')
  const size = await t.js("(() => { const r = document.querySelector('iframe').getBoundingClientRect(); return [r.width, r.height, r.bottom <= innerHeight] })()")
  t.ok(size[0] >= 200 && size[1] >= 200 && size[2], `trình phát ≥ 200×200 và nằm trọn trong cửa sổ (${size[0]}×${size[1]})`)
  await t.shot('mini.png')
  other.destroy()
  delete t.win.isFocused
  await t.click('.mini-controls__expand')
  await t.wait(800)
  const back = t.win.getBounds()
  t.ok(!t.win.isAlwaysOnTop() && back.width === full.width && back.height === full.height, 'trở về cửa sổ cũ')
  t.ok(!(await t.exists('.mini-controls')) && (await fake()).state === 1, 'vẫn đang phát')
  await t.click('.now-playing__mini')
  await t.wait(800)
  t.ok(t.win.isAlwaysOnTop(), 'nút cửa sổ mini bật tay')
  await t.key('Escape')
  await t.wait(800)
  t.ok(!t.win.isAlwaysOnTop() && !(await t.exists('.now-playing')), 'Esc: đóng và rời chế độ mini')
  await t.click('.play-button')
  await until(async () => (await fake())?.state === 1)
  t.wc.setBackgroundThrottling(false)

  t.section('Đóng khung / ẩn cửa sổ → tạm dừng')
  await t.key('Escape')
  await t.wait(500)
  t.ok(!(await t.exists('iframe')) && await button() === 'Play', 'đóng màn hình phát → tạm dừng')
  const at = await t.js("document.querySelector('.progress__time').textContent")
  await t.click('.play-button')
  t.ok(await until(async () => (await fake())?.state === 1 && (await fake()).time >= 20), `bấm phát: mở lại và phát tiếp từ chỗ cũ (${at})`)
  // Harness tắt backgroundThrottling, khi đó Electron không báo trang bị ẩn — bật lại như app thật
  t.wc.setBackgroundThrottling(true)
  t.win.hide()
  t.ok(await until(async () => (await button()) === 'Play'), 'ẩn cửa sổ → tạm dừng')
  t.win.show()
  t.wc.setBackgroundThrottling(false)

  t.section('Hàng đợi trộn link và file')
  await t.key('Escape')
  await t.clickSong('Fake Song B')
  t.ok(await until(async () => (await title()) === 'Local Song'), 'link hết → tự sang file trong máy')
  await t.wait(1000)
  t.ok(await button() === 'Pause' && !(await t.exists('iframe')), 'file phát bình thường, khung YouTube đã đóng')
  await t.key('Escape')
  await t.click('[aria-label="Previous song"]')
  t.ok(await until(async () => (await title()) === 'Fake Song B' && (await fake())?.state === 1), 'quay lại link: tự mở khung và phát')

  t.section('Video cấm nhúng')
  await t.key('Escape')
  await t.clickSong(`YouTube ${BLOCKED}`)
  t.ok(await t.waitFor("document.querySelector('.youtube-view__error')?.textContent.includes('does not allow')"), 'báo chủ video không cho phát ngoài YouTube')
  await t.click('.youtube-view__open')
  await t.wait(300)
  t.ok(opened.join() === `https://www.youtube.com/watch?v=${BLOCKED}`, 'nút mở trên YouTube')

  t.section('Đổi tên, offline, mở lại app')
  await t.key('Escape')
  await t.menuPick(await t.rowIndexOf('Fake Song A'), 'Edit info…')
  await t.wait(300)
  await t.typeInto('.edit-songs__title', 'Renamed Link')
  await t.clickText('.modal button', 'Save')
  t.ok(await t.waitFor("document.body.textContent.includes('Renamed Link')"), 'đổi tên bài từ link')

  await t.js("Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false }); dispatchEvent(new Event('offline')); 0")
  t.ok(await t.waitFor("document.body.textContent.includes('Offline')", 4000), 'mất mạng → link hiện "Offline"')
  await t.js("delete navigator.onLine; dispatchEvent(new Event('online')); 0")

  await t.clickSong('Renamed Link')
  await until(async () => (await fake())?.state === 1)
  await t.wait(2000)
  await t.reload()
  t.ok((await title()) === 'Renamed Link' && await button() === 'Play' && !(await t.exists('iframe')), 'mở lại: nhớ bài link, KHÔNG tự phát, không mở khung')
  t.ok((await t.titles()).length === 4, 'link còn trong thư viện')

  await t.menuPick(await t.rowIndexOf('Fake Song B'), 'Remove from library')
  t.ok(await t.waitFor("document.querySelectorAll('.song-row').length === 3"), 'xoá link như bài thường')
})
