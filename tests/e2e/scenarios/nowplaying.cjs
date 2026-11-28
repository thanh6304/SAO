// Phase 12: màn hình đang phát + lời bài hát, thông báo, khay hệ thống, nút đổi nơi lưu dữ liệu
const fs = require('node:fs')
const path = require('node:path')
const { app, dialog, Notification } = require('electron')
const { run } = require('../harness.cjs')
const { wav } = require('../fixtures.cjs')

// Ghi lại thay vì hiện thông báo thật
const notified = []
Notification.prototype.show = function () {
  notified.push(this.title)
}

run(async (t) => {
  const folder = path.join(t.tmp, 'Lyrics')
  const NL = String.fromCharCode(10)

  fs.mkdirSync(folder)
  fs.writeFileSync(path.join(folder, 'a.wav'), wav(12, 300, { TIT2: 'Alpha', TPE1: 'Singer' }))
  fs.writeFileSync(path.join(folder, 'a.lrc'), ['[00:00.50]first line', '[00:03.00]second line', '[00:08.00]third line'].join(NL))
  fs.writeFileSync(path.join(folder, 'b.wav'), wav(12, 400, { TIT2: 'Beta', USLT: ['plain one', 'plain two'].join(NL) }))
  fs.writeFileSync(path.join(folder, 'c.wav'), wav(12, 500, { TIT2: 'Gamma' }))

  t.nextOpenDialog(folder)
  await t.clickText('.page-header__actions button', 'Import')
  await t.wait(300)
  if (!(await t.clickText('.context-menu__item', 'Import folder'))) throw new Error('"Import folder" menu item not found')
  if (!(await t.waitFor("document.querySelectorAll('.song-row').length === 3"))) throw new Error('Import did not finish')

  const waitActive = (text) => t.waitFor(`document.querySelector('.lyrics__line.is-active')?.textContent === '${text}'`)

  t.section('Màn hình đang phát + lời đồng bộ')
  await t.clickSong('Alpha')
  await t.wait(500)
  t.ok(await t.click('.player-bar__art'), 'bấm ảnh bìa trên thanh phát')
  t.ok(await t.waitFor("document.querySelectorAll('.lyrics__line').length === 3"), 'đọc file .lrc cạnh file nhạc')
  t.ok(await waitActive('first line'), 'dòng đầu sáng lên')
  t.ok(await waitActive('second line'), 'lời chạy theo thời gian')
  await t.shot('now-playing.png')
  await t.clickText('.lyrics__line', 'third line')
  t.ok(await waitActive('third line'), 'bấm dòng → tua tới')
  const time = await t.js("document.querySelector('.progress__time').textContent")
  t.ok(['0:08', '0:09'].includes(time), `thời gian phát nhảy theo (${time})`)

  await t.js('document.activeElement.blur(); document.querySelector(".now-playing").focus()')
  await t.key('Space')
  t.ok((await t.player()).button === 'Play' && await t.exists('.now-playing'), 'Space tạm dừng, màn hình vẫn mở')

  t.section('Lời nhúng / không có lời')
  await t.click('[aria-label="Next song"]')
  t.ok(await t.waitFor("document.querySelector('.lyrics__lines--plain')?.textContent === 'plain oneplain two'"), 'bài kế: lời nhúng dạng chữ')
  await t.click('[aria-label="Next song"]')
  t.ok(await t.waitFor("document.querySelector('.lyrics__empty')?.textContent.includes('No lyrics found')"), 'không có lời → báo cách thêm')
  await t.key('Escape')
  t.ok(!(await t.exists('.now-playing')), 'Esc đóng')
  await t.key('N')
  t.ok(await t.exists('.now-playing'), 'phím N mở lại')
  await t.key('N')
  t.ok(!(await t.exists('.now-playing')), 'phím N đóng')

  t.section('Thông báo đổi bài')
  t.win.isFocused = () => true
  notified.length = 0
  await t.clickSong('Alpha')
  await t.wait(1000)
  t.ok(notified.length === 0, 'cửa sổ đang focus → không thông báo')
  t.win.isFocused = () => false
  await t.click('[aria-label="Next song"]')
  await t.wait(1000)
  t.ok(notified.join('|') === 'Beta', `ở nền → thông báo đúng một lần: ${notified.join(', ')}`)

  const toggle = async (selector) => {
    await t.clickText('.sidebar__item', 'Settings')
    await t.wait(400)
    await t.click(selector)
    await t.wait(500)
  }

  await toggle('.settings__notifications')
  notified.length = 0
  await t.click('[aria-label="Next song"]')
  await t.wait(1000)
  t.ok(notified.length === 0, 'tắt trong Cài đặt → không thông báo')

  t.section('Khay hệ thống')
  await t.click('.settings__closeToTray')
  await t.wait(500)
  const button = (await t.player()).button
  t.win.close()
  await t.wait(1000)
  t.ok(!t.win.isDestroyed() && !t.win.isVisible(), 'đóng cửa sổ → ẩn, không thoát')
  t.ok((await t.player()).button === button && button === 'Pause', 'nhạc vẫn phát')
  await t.openWithSecondInstance(path.join(folder, 'a.wav'))
  await t.wait(1000)
  t.ok(t.win.isVisible(), 'mở app lần nữa → cửa sổ hiện lại')
  await t.click('.settings__closeToTray')
  await t.wait(500)

  t.section('Đổi nơi lưu dữ liệu')
  const target = path.join(t.tmp, 'NewHome')
  const calls = []
  const realQuit = app.quit.bind(app)

  fs.mkdirSync(target)
  app.relaunch = () => calls.push('relaunch')
  app.quit = () => calls.push('quit')
  t.ok(!(await t.exists('.data-reset')), 'đang ở mặc định → không có nút chuyển về')

  dialog.showMessageBox = async () => ({ response: 1 })
  t.nextOpenDialog(target)
  await t.click('.data-change')
  await t.wait(800)
  t.ok(calls.length === 0 && !fs.existsSync(path.join(t.tmp, 'userData', 'data-location.json')), 'huỷ ở hộp xác nhận → không đổi gì')

  dialog.showMessageBox = async () => ({ response: 0 })
  t.nextOpenDialog(target)
  await t.click('.data-change')
  await t.wait(800)
  const pointer = JSON.parse(fs.readFileSync(path.join(t.tmp, 'userData', 'data-location.json'), 'utf8'))
  t.ok(pointer.pending?.mode === 'copy' && pointer.pending.to === target, 'ghi yêu cầu chuyển')
  t.ok(calls.join() === 'relaunch,quit', 'khởi động lại app')
  t.ok(!fs.existsSync(path.join(target, 'library.json')), 'chưa chép gì khi app đang chạy')

  t.nextOpenDialog(path.join(t.tmp, 'userData', 'artwork'))
  fs.mkdirSync(path.join(t.tmp, 'userData', 'artwork'), { recursive: true })
  await t.click('.data-change')
  t.ok(await t.waitFor("[...document.querySelectorAll('.toast span')].some((e) => e.textContent.includes('cannot be used'))"), 'chọn thư mục bên trong kho hiện tại → từ chối')

  app.quit = realQuit
})
