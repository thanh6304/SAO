// Phase 12: khởi động với yêu cầu chuyển dữ liệu đang chờ → chép xong rồi chạy ở nơi mới
const fs = require('node:fs')
const path = require('node:path')
const { run } = require('../harness.cjs')

const oldData = { dir: '', target: '' }

run(async (t) => {
  const { dir, target } = oldData
  const libraryAt = (folder) => JSON.parse(fs.readFileSync(path.join(folder, 'library.json'), 'utf8'))

  t.section('Sau khi khởi động lại')
  t.ok((await t.titles()).join() === 'Moved Song', 'thư viện đọc từ nơi mới')
  t.ok(libraryAt(target).songs.length === 1 && fs.existsSync(path.join(target, 'settings.json')), 'dữ liệu đã chép sang')
  t.ok(fs.existsSync(path.join(dir, 'library.json')), 'bản cũ còn nguyên')

  const before = fs.readFileSync(path.join(dir, 'library.json'), 'utf8')

  await t.click('.song-row .song-row__like')
  await t.wait(800)
  t.ok(fs.existsSync(path.join(target, 'playlists.json')), 'thay đổi mới ghi vào nơi mới')
  t.ok(!fs.existsSync(path.join(dir, 'playlists.json')) && fs.readFileSync(path.join(dir, 'library.json'), 'utf8') === before, 'nơi cũ không bị ghi thêm')

  await t.clickText('.sidebar__item', 'Settings')
  await t.wait(500)
  t.ok(await t.js("document.querySelector('.settings__path').textContent") === target, 'Cài đặt hiện nơi lưu mới')
  t.ok(await t.exists('.data-reset'), 'có nút chuyển về mặc định')
  await t.shot('data-location.png')
}, {
  beforeStart: ({ fixtures, userData, tmp }) => {
    oldData.dir = userData
    oldData.target = path.join(tmp, 'Moved')

    const song = {
      filePath: fs.realpathSync(fixtures.extraSong),
      fileName: 'Untagged Song.wav',
      title: 'Moved Song',
      artist: 'Unknown',
      album: 'Unknown',
      format: 'WAVE',
      trackGain: null,
      albumGain: null,
      fileSize: fs.statSync(fixtures.extraSong).size,
      fileModifiedAt: Math.round(fs.statSync(fixtures.extraSong).mtimeMs),
      artworkStatus: 'not-found',
      addedAt: 1
    }

    fs.writeFileSync(path.join(userData, 'library.json'), JSON.stringify({ version: 1, songs: [song] }))
    fs.writeFileSync(path.join(userData, 'data-location.json'), JSON.stringify({ pending: { to: oldData.target, mode: 'copy' } }))
  }
})
