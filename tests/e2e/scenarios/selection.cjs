// Chọn nhiều bài: Ctrl / Shift + click, Ctrl + A, Esc, thanh thao tác, menu cả nhóm, kéo vào playlist
const { run } = require('../harness.cjs')

run(async (t) => {
  await t.importMusicFolder()

  // Thứ tự cố định để kiểm tra dải: sắp theo tên
  await t.typeInto('.select select', 'title')
  await t.wait(300)
  t.ok((await t.titles()).join('|') === 'Bonus|Intro|Lạc Trôi|Loose Track|Nơi Này Có Anh|Outro', 'chuẩn bị: sắp theo tên')

  t.section('Ctrl + click / Shift + click')
  await t.clickRow(1, ['control'])
  await t.clickRow(3, ['control'])
  t.ok((await t.selectedTitles()).join('|') === 'Intro|Loose Track', 'Ctrl + click chọn 2 bài')
  t.ok((await t.player()).title === 'Nothing playing', 'Ctrl + click KHÔNG phát nhạc')
  t.ok(await t.js("document.querySelector('.selection-bar__count')?.textContent") === '2 selected', 'thanh thao tác: "2 selected"')
  await t.clickRow(1, ['control'])
  t.ok((await t.selectedTitles()).join('|') === 'Loose Track', 'Ctrl + click lần nữa → bỏ chọn')
  await t.clickRow(5, ['shift'])
  const range = await t.selectedTitles()
  t.ok(range.join('|') === 'Intro|Lạc Trôi|Loose Track|Nơi Này Có Anh|Outro', `Shift + click chọn dải từ mốc (Intro) tới Outro: ${range.join(', ')}`)
  await t.shot('selection.png')
  const overlap = await t.call(() => {
    const bar = document.querySelector('.selection-bar').getBoundingClientRect()
    return [...document.querySelectorAll('.toast')].some((toast) => {
      const r = toast.getBoundingClientRect()
      return r.left < bar.right && r.right > bar.left && r.top < bar.bottom && r.bottom > bar.top
    })
  })
  t.ok(!overlap, 'thông báo không che thanh thao tác')

  t.section('Ctrl + A / Esc')
  await t.js('document.activeElement?.blur()')
  await t.key('A', ['control'])
  t.ok((await t.selectedTitles()).length === 6, 'Ctrl + A chọn hết')
  await t.key('Escape')
  t.ok((await t.selectedTitles()).length === 0 && !(await t.exists('.selection-bar')), 'Esc bỏ chọn, thanh thao tác biến mất')

  t.section('Thao tác cả nhóm từ thanh thao tác')
  await t.clickRow(0, ['control'])
  await t.clickRow(2, ['shift']) // Bonus, Intro, Lạc Trôi
  await t.clickText('.selection-bar button', 'Like')
  await t.wait(500)
  t.ok((await t.sidebar()).includes('Liked Songs3'), `Like cả nhóm → Liked Songs 3 (đang chọn: ${(await t.selectedTitles()).join(', ')}; sidebar: ${(await t.sidebar()).join(', ')})`)
  t.ok(await t.js("[...document.querySelectorAll('.selection-bar button')].some((b) => b.textContent.includes('Unlike'))"), 'cả nhóm đã thích → nút thành "Unlike"')

  await t.clickText('.selection-bar button', 'Add to playlist')
  await t.wait(300)
  await t.typeInto('.new-playlist-row .field__input', 'Bulk')
  await t.click('.new-playlist-row button[type=submit]')
  await t.wait(500)

  await t.clickText('.selection-bar button', 'Play')
  await t.wait(1000)
  t.ok((await t.player()).title === 'Bonus', 'Play → phát bài đầu nhóm theo thứ tự hiển thị')
  await t.key('Right', ['control'])
  await t.wait(800)
  t.ok((await t.player()).title === 'Intro', `Next đi trong nhóm đã chọn: ${(await t.player()).title}`)

  t.section('Menu chuột phải')
  console.log('    trước menu: chọn =', (await t.selectedTitles()).join(', '), '| hàng 1 =', (await t.titles())[1])
  await t.rightClickRow(1) // Intro — đang trong nhóm
  const bulkMenu = await t.menuItems()
  t.ok(bulkMenu[0] === 'Play 3 songs' && bulkMenu.at(-1) === 'Remove 3 songs from library…', `menu cả nhóm: ${bulkMenu.join(' | ')}`)
  await t.clickText('.context-menu__item', 'Play next')
  await t.wait(300)
  await t.key('Q')
  const upNext = await t.js("[...document.querySelectorAll('.queue-panel section:nth-child(2) .queue-item__title')].map((e) => e.textContent)")
  t.ok(upNext.join('|') === 'Bonus|Intro|Lạc Trôi', `Play next giữ đúng thứ tự: ${upNext.join(', ')}`)
  await t.key('Q')
  await t.rightClickRow(5) // Outro — ngoài nhóm
  t.ok((await t.menuItems())[0] !== 'Play 3 songs' && (await t.selectedTitles()).length === 0, `chuột phải bài ngoài nhóm → bỏ chọn, menu một bài: ${(await t.menuItems()).join(' | ')}`)
  await t.key('Escape')

  t.section('Click thường khi đang chọn → bỏ chọn rồi phát')
  await t.clickRow(3, ['control'])
  await t.clickRow(4)
  t.ok((await t.selectedTitles()).length === 0 && (await t.player()).title === 'Nơi Này Có Anh', `bỏ chọn + phát bài vừa bấm: ${(await t.player()).title}, chọn: ${(await t.selectedTitles()).join(', ')}`)

  t.section('Kéo bài đang chọn thả vào playlist ở thanh bên trái')
  await t.clickRow(3, ['control'])
  await t.clickRow(5, ['control']) // Loose Track, Outro
  const dropped = await t.call(() => {
    const transfer = new DataTransfer()
    const row = document.querySelectorAll('.song-row')[3]
    const target = [...document.querySelectorAll('.sidebar__item')].find((e) => e.textContent.startsWith('Bulk'))

    row.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: transfer }))
    target.dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer: transfer }))
    const highlighted = target.classList.contains('is-drop-target')
    target.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: transfer }))
    row.dispatchEvent(new DragEvent('dragend', { bubbles: true, dataTransfer: transfer }))

    return { data: transfer.getData('application/x-sao-songs'), highlighted }
  })
  t.ok(JSON.parse(dropped.data || '[]').length === 2, 'kéo một bài trong nhóm → mang theo cả 2 bài')
  await t.wait(600)
  t.ok((await t.sidebar()).includes('Bulk5'), 'thả vào playlist "Bulk" → 5 bài')
  await t.clickText('.sidebar__item', 'Bulk')
  await t.wait(400)
  t.ok((await t.titles()).join('|') === 'Bonus|Intro|Lạc Trôi|Loose Track|Outro', `thứ tự trong playlist: ${(await t.titles()).join(', ')}`)
  t.ok((await t.selectedTitles()).length === 0, 'chuyển trang → bỏ chọn')

  t.section('Bỏ nhiều bài khỏi playlist')
  await t.clickRow(0, ['control'])
  await t.clickRow(1, ['control'])
  await t.clickText('.selection-bar button', 'Remove from playlist')
  await t.wait(500)
  t.ok((await t.titles()).join('|') === 'Lạc Trôi|Loose Track|Outro', 'bỏ 2 bài khỏi playlist')

  t.section('Xoá nhiều bài khỏi thư viện (có hỏi lại)')
  await t.clickText('.sidebar__item', 'Songs')
  await t.wait(300)
  await t.clickRow(0, ['control'])
  await t.clickRow(1, ['control'])
  await t.click('.selection-bar [aria-label="Remove selected songs from library"]')
  await t.wait(300)
  t.ok(await t.js("document.querySelector('.modal__title')?.textContent") === 'Remove 2 songs?', 'hỏi lại trước khi xoá')
  t.ok(await t.js('document.activeElement?.textContent') === 'Cancel', 'focus sẵn ở Cancel')
  await t.clickText('.modal button', 'Cancel')
  await t.wait(300)
  t.ok((await t.titles()).length === 6 && (await t.selectedTitles()).length === 2, 'Cancel → không xoá gì, vẫn giữ lựa chọn')
  await t.click('.selection-bar [aria-label="Remove selected songs from library"]')
  await t.wait(300)
  await t.clickText('.modal button', 'Remove')
  await t.wait(800)
  t.ok((await t.titles()).join('|') === 'Lạc Trôi|Loose Track|Nơi Này Có Anh|Outro', 'xoá 2 bài khỏi thư viện')
  t.ok(!(await t.exists('.selection-bar')), 'thanh thao tác biến mất')
  t.ok((await t.sidebar()).includes('Liked Songs1'), 'Liked Songs cập nhật theo (3 → 1)')
})
