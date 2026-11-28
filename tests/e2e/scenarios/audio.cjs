// Phase 11: chuyển bài liền mạch (đo khoảng hở thật), cân bằng âm lượng, crossfade, hẹn giờ tắt
const fs = require('node:fs')
const path = require('node:path')
const { run } = require('../harness.cjs')
const { wav } = require('../fixtures.cjs')

run(async (t) => {
  const folder = path.join(t.tmp, 'Audio')

  fs.mkdirSync(folder)
  fs.writeFileSync(path.join(folder, '1.wav'), wav(6, 300, { TIT2: 'One', TRCK: '1', TXXX: { replaygain_track_gain: '-3.00 dB' } }))
  fs.writeFileSync(path.join(folder, '2.wav'), wav(6, 400, { TIT2: 'Two', TRCK: '2', TXXX: { replaygain_track_gain: '+3.00 dB' } }))
  fs.writeFileSync(path.join(folder, '3.wav'), wav(6, 500, { TIT2: 'Three', TRCK: '3' }))

  // Ghi lại mọi thẻ <audio> được phát và thời điểm bắt đầu / kết thúc của chúng
  await t.js(`(() => {
    const play = HTMLMediaElement.prototype.play
    window.__media = []
    window.__events = []
    HTMLMediaElement.prototype.play = function () {
      if (!window.__media.includes(this)) {
        window.__media.push(this)
        for (const type of ['playing', 'ended']) {
          this.addEventListener(type, (e) => window.__events.push({ type, deck: window.__media.indexOf(this), at: e.timeStamp }))
        }
      }
      return play.call(this)
    }
  })()`)

  t.nextOpenDialog(folder)
  await t.clickText('.page-header__actions button', 'Import')
  await t.wait(300)
  if (!(await t.clickText('.context-menu__item', 'Import folder'))) {
    throw new Error('"Import folder" menu item not found: ' + JSON.stringify(await t.menuItems()))
  }

  if (!(await t.waitFor("document.querySelectorAll('.song-row').length === 3"))) {
    throw new Error('Import did not finish within 10s')
  }
  await t.typeInto('.select select', 'title')
  await t.wait(300)

  const title = (name) => `document.querySelector('.player-bar__title').textContent === '${name}'`
  const playingCount = () => t.js('window.__media.filter((m) => !m.paused && !m.ended).length')
  const volume = () => t.js('Math.round((window.__media.find((m) => !m.paused)?.volume ?? -1) * 1000) / 1000')
  const choose = async (selector, value) => {
    await t.clickText('.sidebar__item', 'Settings')
    await t.wait(300)
    await t.js(`document.querySelector('${selector}').closest('section').scrollIntoView()`)
    await t.shot('playback-settings.png')
    await t.typeInto(selector, value)
    await t.wait(400)
    await t.clickText('.sidebar__item', 'Songs')
    await t.wait(400)
  }
  // Thư viện sắp theo tên: One, Three, Two → phát cả thư viện theo thứ tự đang thấy
  const start = async (name) => {
    await t.clickSong(name)
    await t.waitFor(`${title(name)} && window.__media.some((m) => !m.paused && m.currentTime > 0)`)
  }
  const sleepPick = async (label) => {
    await t.click('.sleep-button')
    await t.wait(300)
    return t.clickText('.context-menu__item', label)
  }

  t.section('Chuyển bài liền mạch')
  await start('One')
  await t.wait(1500)
  await t.js('window.__events.length = 0')
  t.ok(await t.waitFor(title('Three'), 12000), 'hết bài → sang bài kế trong ngữ cảnh')
  await t.wait(500)
  const events = await t.js('window.__events')
  const ended = events.find((e) => e.type === 'ended')
  const next = ended && events.find((e) => e.type === 'playing' && e.deck !== ended.deck)
  const gap = ended && next ? Math.round(next.at - ended.at) : null
  console.log('    khoảng hở đo được:', gap, 'ms')
  t.ok(gap !== null, 'bài kế phát trên deck nạp sẵn')
  t.ok(gap !== null && gap < 150, `khoảng hở < 150 ms (${gap} ms)`)
  t.ok(await playingCount() === 1, 'chỉ một bài đang phát')
  t.ok(await t.waitFor(title('Two'), 12000), 'chuyển liền mạch lần thứ hai (deck được dùng lại)')

  t.section('Cân bằng âm lượng')
  await choose('.settings__normalization', 'track')
  await start('One')
  t.ok(Math.abs(await volume() - 0.355) < 0.01, `One (-3 dB) → ${await volume()} (mong 0.355)`)
  t.ok(await t.js("document.querySelector('[aria-label=\"Volume\"]').value") === '1', 'thanh âm lượng của người dùng không đổi')
  await t.click('[aria-label="Next song"]')
  await t.waitFor(title('Three'))
  await t.wait(500)
  t.ok(Math.abs(await volume() - 0.501) < 0.01, `Three (không tag) → ${await volume()} (mong 0.501)`)
  await t.waitFor(title('Two'), 12000)
  await t.wait(500)
  t.ok(Math.abs(await volume() - 0.708) < 0.01, `Two (+3 dB, chuyển tự động) → ${await volume()} (mong 0.708)`)
  await choose('.settings__normalization', 'off')
  await start('One')
  t.ok(await volume() === 1, 'tắt → âm lượng đầy')

  t.section('Crossfade')
  await choose('.settings__crossfade', '2')
  await start('Three')
  await start('One')
  t.ok(await t.waitFor('window.__media.filter((m) => !m.paused && !m.ended).length === 2', 12000), 'hai bài chồng nhau gần cuối bài')
  await t.wait(800)
  const mid = await t.js('window.__media.filter((m) => !m.paused).map((m) => Math.round(m.volume * 100) / 100)')
  t.ok(await t.waitFor(title('Three'), 3000), 'giao diện đã chuyển sang bài mới trong lúc chồng')
  t.ok(mid.length === 2 && mid.every((v) => v > 0 && v < 1), `âm lượng đang được trộn: ${mid.join(' / ')}`)
  t.ok(await t.waitFor('window.__media.filter((m) => !m.paused && !m.ended).length === 1', 5000), 'bài cũ dừng sau khi fade xong')
  t.ok(await volume() === 1, 'bài mới về âm lượng đầy')

  t.section('Bấm Next / Pause trong lúc crossfade')
  await t.waitFor('window.__media.filter((m) => !m.paused && !m.ended).length === 2', 12000)
  await t.click('.play-button')
  await t.wait(500)
  t.ok(await playingCount() === 0, 'Pause dừng cả hai bài')
  await t.click('.play-button')
  await t.wait(500)
  t.ok(await playingCount() === 1, 'phát tiếp chỉ còn bài mới')
  await choose('.settings__crossfade', '0')

  t.section('Hẹn giờ: hết bài này')
  await start('One')
  t.ok(await sleepPick('Stop after this song'), 'menu hẹn giờ')
  await t.wait(8000)
  const after = await t.player()
  t.ok(after.title === 'One' && after.button === 'Play' && await playingCount() === 0, `dừng sau bài này: ${after.title} / ${after.button}`)
  t.ok(!(await t.exists('.sleep-button.is-active')), 'hẹn giờ tự tắt')

  t.section('Hẹn giờ: sau 15 phút')
  await start('Three')
  await sleepPick('Stop in 15 minutes')
  t.ok(await t.exists('.sleep-button.is-active'), 'nút sáng khi đang hẹn')
  await t.js('(() => { window.__now = Date.now; Date.now = () => window.__now() + 16 * 60000 })()')
  await t.wait(2000)
  await t.js('Date.now = window.__now; 0')
  t.ok(await playingCount() === 0 && (await t.player()).button === 'Play', 'tới giờ → tạm dừng')

  t.section('Repeat one lặp liền mạch nhiều lần')
  await t.click('.toggle-button[aria-label^="Repeat"]')
  await t.click('.toggle-button[aria-label^="Repeat"]')
  await start('One')
  await t.js('window.__events.length = 0')
  await t.wait(14000)
  const loops = await t.js("window.__events.filter((e) => e.type === 'ended').length")
  t.ok(loops >= 2 && (await t.player()).title === 'One' && await playingCount() === 1, `lặp ${loops} lần, vẫn đang phát`)
})
