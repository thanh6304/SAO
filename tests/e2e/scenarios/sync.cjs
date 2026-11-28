// Phase 15: đồng bộ online với một kho S3 GIẢ trên máy (không gọi dịch vụ thật)
const fs = require('node:fs')
const path = require('node:path')
const http = require('node:http')
const crypto = require('node:crypto')
const { run } = require('../harness.cjs')
const { wav } = require('../fixtures.cjs')

const objects = new Map()
const remoteData = wav(2, 500, { TIT2: 'From Phone', TPE1: 'Phone Artist' })
const remoteHash = crypto.createHash('sha256').update(remoteData).digest('hex')

// "Điện thoại" đã tải sẵn một bài lên kho
objects.set(`/music/files/${remoteHash}.wav`, remoteData)
objects.set('/music/sao-library.json', Buffer.from(JSON.stringify({
  version: 1,
  songs: [{ id: remoteHash, fileName: 'from phone.wav', size: remoteData.length, title: 'From Phone', artist: 'Phone Artist' }]
})))

const server = http.createServer((request, response) => {
  const chunks = []
  request.on('data', (chunk) => chunks.push(chunk))
  request.on('end', () => {
    if (!String(request.headers.authorization).includes('Credential=testkeyid0001/')) {
      response.writeHead(403).end('<Error><Code>AccessDenied</Code></Error>')
    } else if (request.method === 'PUT') {
      objects.set(request.url, Buffer.concat(chunks))
      response.writeHead(200).end()
    } else if (!request.url.startsWith('/music/')) {
      response.writeHead(404).end('<Error><Code>NoSuchBucket</Code></Error>')
    } else if (objects.has(request.url)) {
      response.writeHead(200).end(objects.get(request.url))
    } else {
      response.writeHead(404).end('<Error><Code>NoSuchKey</Code></Error>')
    }
  })
})

run(async (t) => {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const endpoint = `http://127.0.0.1:${server.address().port}`
  const secret = 'e2e-secret-key-123'
  const toast = (text) => t.waitFor(`[...document.querySelectorAll('.toast span')].some((e) => e.textContent.includes(${JSON.stringify(text)}))`)
  const connect = async (bucket) => {
    await t.typeInto('.sync__endpoint', endpoint)
    await t.typeInto('.sync__bucket', bucket)
    await t.typeInto('.sync__keyId', 'testkeyid0001')
    await t.typeInto('.sync__secretKey', secret)
    await t.click('.sync__connect')
  }

  await t.importMusicFolder()
  const count = (await t.titles()).length

  await t.clickText('.sidebar__item', 'Settings')
  await t.wait(500)

  t.section('Kết nối')
  t.ok(await t.js("document.querySelector('.sync__secretKey').type") === 'password', 'ô khoá là ô mật khẩu')
  await connect('wrongbucket')
  t.ok(await toast('no bucket with that name'), 'sai tên kho → báo rõ, không lưu')
  t.ok(!fs.existsSync(path.join(t.tmp, 'userData', 'sync.json')), 'chưa lưu gì')
  await connect('music')
  t.ok(await t.waitFor("!!document.querySelector('.sync__run')"), 'kết nối được')
  const stored = fs.readFileSync(path.join(t.tmp, 'userData', 'sync.json'), 'utf8')
  t.ok(!stored.includes(secret) && !stored.includes(Buffer.from(secret).toString('base64')), 'khoá trên đĩa đã mã hoá (safeStorage thật)')
  t.ok(!(await t.js("document.body.innerHTML.includes('e2e-secret')")), 'giao diện không giữ / hiện khoá')
  t.ok(!(await t.js('window.api.sync.getConfig().then((c) => JSON.stringify(c))')).includes(secret), 'IPC không trả khoá')

  t.section('Đồng bộ')
  await t.click('.sync__run')
  t.ok(await toast(`${count} uploaded, 1 downloaded`), `tải lên ${count}, tải về 1`)
  await t.shot('sync.png')
  t.ok((await t.js("document.querySelector('.sync__summary')?.textContent ?? ''")).includes(`${count + 1} songs`), 'hiện tổng trên kho')
  const downloaded = path.join(t.tmp, 'MusicHome', 'SAO Sync', 'from phone.wav')
  t.ok(fs.existsSync(downloaded) && fs.readFileSync(downloaded).equals(remoteData), 'file tải về đúng nội dung, trong thư mục Music (giả)')
  t.ok(JSON.parse(objects.get('/music/sao-library.json')).songs.length === count + 1, 'danh sách trên kho gộp cả hai máy')

  await t.clickText('.sidebar__item', 'Songs')
  await t.wait(800)
  t.ok((await t.titles()).includes('From Phone'), 'bài từ máy kia hiện trong thư viện')
  await t.clickSong('From Phone')
  t.ok(await t.waitFor("document.querySelector('.play-button').getAttribute('aria-label') === 'Pause'"), 'phát được')

  await t.clickText('.sidebar__item', 'Settings')
  await t.wait(500)
  await t.click('.sync__run')
  t.ok(await toast('0 uploaded, 0 downloaded'), 'chạy lại: không có gì để chuyển')

  t.section('Ngắt kết nối')
  await t.click('.sync__disconnect')
  t.ok(await t.waitFor("!!document.querySelector('.sync__connect')"), 'về lại form')
  t.ok(!JSON.parse(fs.readFileSync(path.join(t.tmp, 'userData', 'sync.json'), 'utf8')).secret, 'khoá bị xoá khỏi máy')
  server.close()
})
