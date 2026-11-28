// Phase 10: mở file bằng app — lúc khởi động và khi app đang chạy (tiến trình thứ hai thật)
const fs = require('node:fs')
const path = require('node:path')
const { run } = require('../harness.cjs')

run(async (t) => {
  const libraryPaths = () =>
    JSON.parse(fs.readFileSync(path.join(t.tmp, 'userData', 'library.json'), 'utf8')).songs.map((s) => s.filePath)
  const playing = (title) => t.waitFor(
    `document.querySelector('.player-bar__title').textContent === ${JSON.stringify(title)} && document.querySelector('.play-button').getAttribute('aria-label') === 'Pause'`
  )

  t.section('Mở file khi app chưa chạy')
  t.ok(await playing('Untagged Song'), 'file được import và phát luôn')
  t.ok(libraryPaths().length === 1, 'có trong thư viện')

  t.section('Mở thêm file khi app đang chạy')
  const second = path.join(t.fixtures.musicDir, 'Vpop', 'Lạc Trôi.wav')
  t.ok(await t.openWithSecondInstance(second) === 0, 'bản thứ hai tự thoát')
  t.ok(await playing('Lạc Trôi'), 'bản đang chạy phát file mới')
  t.ok(libraryPaths().length === 2, 'thư viện có 2 bài')

  t.section('Mở lại file đã có')
  await t.openWithSecondInstance(t.fixtures.extraSong)
  t.ok(await playing('Untagged Song'), 'phát bài đã có')
  t.ok(libraryPaths().length === 2, 'không thêm trùng')

  t.section('File không phải nhạc')
  await t.openWithSecondInstance(path.join(t.fixtures.musicDir, 'readme.txt'))
  await t.wait(1000)
  t.ok(libraryPaths().length === 2 && (await t.player()).title === 'Untagged Song', 'bị bỏ qua')
}, { startupFiles: (fixtures) => [fixtures.extraSong] })
