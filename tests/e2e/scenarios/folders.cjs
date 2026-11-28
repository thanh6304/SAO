// Phase 10: thư mục nhạc theo dõi — file mới, đổi tên, mất file, tìm lại, bài đã xoá không quay lại
const fs = require('node:fs')
const path = require('node:path')
const { run } = require('../harness.cjs')

run(async (t) => {
  const watched = path.join(t.tmp, 'Watched')
  const parked = path.join(t.tmp, 'Parked')
  const source = (name) => path.join(t.fixtures.musicDir, 'Vpop', name)
  const lac = path.join(watched, 'Lạc Trôi.wav')
  const renamed = path.join(watched, 'sub', 'doi-ten.wav')
  const loose = path.join(watched, 'Loose.wav')

  fs.mkdirSync(path.join(watched, 'sub'), { recursive: true })
  fs.mkdirSync(parked)
  fs.copyFileSync(source('Lạc Trôi.wav'), lac)
  fs.copyFileSync(source('Nơi Này Có Anh.wav'), path.join(watched, 'Noi.wav'))

  const libraryPaths = () =>
    JSON.parse(fs.readFileSync(path.join(t.tmp, 'userData', 'library.json'), 'utf8')).songs.map((s) => s.filePath)
  const row = (title) => t.call((txt) => {
    const element = [...document.querySelectorAll('.song-row')].find((r) => r.querySelector('.song-row__title').textContent === txt)
    if (!element) return null
    return { missing: element.textContent.includes('File not found'), liked: !!element.querySelector('.song-row__like.is-active') }
  }, title)
  const until = async (check) => {
    for (let i = 0; i < 60; i++) {
      if (await check()) return true
      await t.wait(200)
    }
    return false
  }

  t.section('Thêm thư mục theo dõi')
  await t.clickText('.sidebar__item', 'Settings')
  await t.wait(300)
  t.nextOpenDialog(watched)
  t.ok(await t.click('.folder-add'), 'nút "Add folder…"')
  t.ok(await t.waitFor("document.querySelectorAll('.folder-list li').length === 1"), 'thư mục hiện trong danh sách')
  await t.shot('folders.png')
  await t.clickText('.sidebar__item', 'Songs')
  await t.wait(500)
  t.ok((await t.titles()).sort().join('|') === 'Lạc Trôi|Nơi Này Có Anh', 'nội dung thư mục được import ngay')

  await t.click('.song-row .song-row__like')
  await t.wait(500)
  const likedTitle = (await t.titles())[0]

  t.section('File mới trong thư mục')
  fs.copyFileSync(path.join(t.fixtures.musicDir, 'a', 'b', 'c', 'Loose.wav'), loose)
  t.ok(await until(async () => !!(await row('Loose Track'))), 'bài mới tự xuất hiện')

  t.section('Đổi tên / dời file')
  const likedFile = libraryPaths().find((p) => p.endsWith(likedTitle === 'Lạc Trôi' ? 'Lạc Trôi.wav' : 'Noi.wav'))
  fs.renameSync(likedFile, renamed)
  t.ok(await until(() => libraryPaths().some((p) => p.endsWith('doi-ten.wav'))), 'thư viện trỏ sang tên mới')
  await t.wait(500)
  t.ok(libraryPaths().length === 3, 'không thêm bài trùng, không mất bài')
  const moved = await row(likedTitle)
  t.ok(moved && !moved.missing && moved.liked, `bài đổi tên vẫn phát được và vẫn được thích: ${JSON.stringify(moved)}`)

  t.section('File biến mất')
  fs.renameSync(loose, path.join(parked, 'Loose.wav'))
  t.ok(await until(async () => (await row('Loose Track'))?.missing), 'bài hiện "File not found"')
  t.ok(libraryPaths().length === 3, 'bài KHÔNG bị xoá khỏi thư viện')

  t.section('Tìm lại file')
  t.nextOpenDialog(path.join(parked, 'Loose.wav'))
  t.ok(await t.menuPick(await t.rowIndexOf('Loose Track'), 'Locate file…'), 'menu có "Locate file…"')
  t.ok(await until(async () => (await row('Loose Track'))?.missing === false), 'bài phát được trở lại')
  t.ok(libraryPaths().some((p) => p.endsWith(path.join('Parked', 'Loose.wav'))), 'thư viện lưu đường dẫn mới')

  t.section('Bài đã xoá khỏi thư viện không tự quay lại')
  const other = (await t.titles()).find((title) => title !== likedTitle && title !== 'Loose Track')
  await t.menuPick(await t.rowIndexOf(other), 'Remove from library')
  t.ok(await until(async () => !(await row(other))), 'đã xoá')
  await t.reload()
  await t.wait(2000)
  t.ok(!(await row(other)) && libraryPaths().length === 2, 'mở lại app (quét lại thư mục) vẫn không thêm lại')
  t.ok((await row(likedTitle))?.liked, 'bài thích vẫn còn sau khi mở lại')

  t.section('Ngừng theo dõi')
  await t.clickText('.sidebar__item', 'Settings')
  await t.wait(500)
  await t.click('.folder-list__remove')
  t.ok(await t.waitFor("document.querySelectorAll('.folder-list li').length === 0"), 'danh sách trống')
  t.ok(libraryPaths().length === 2, 'bài đã import vẫn ở lại thư viện')
  t.ok(await t.js("window.api.folders.remove('C:/Windows').then(() => 'ok', () => 'rejected')") === 'rejected', 'không bỏ được thư mục lạ')
})
