// ========================================
// E2E FIXTURES
// Sinh file nhạc mẫu TỰ CHỨA (không cần file của người dùng): WAV PCM có âm sine thật,
// tag ID3v2.3 nằm trong chunk "id3 " (music-metadata đọc được). Thời lượng là thật —
// khác với việc cắt ngắn một MP3 có sẵn (header vẫn ghi thời lượng cũ → tua quá là lỗi).
// ========================================

const fs = require('node:fs')
const path = require('node:path')
const zlib = require('node:zlib')

const SAMPLE_RATE = 8000

// ---------- ID3v2.3 ----------

function id3Frame(id, text) {
  // Mã hoá 1 = UTF-16 có BOM (FF FE) → giữ được tiếng Việt / tiếng Nhật
  const body = Buffer.concat([Buffer.from([0x01, 0xff, 0xfe]), Buffer.from(String(text), 'utf16le')])
  const header = Buffer.alloc(10)

  header.write(id, 0, 'ascii')
  header.writeUInt32BE(body.length, 4)

  return Buffer.concat([header, body])
}

// Ảnh PNG một màu, tạo bằng code (CRC đúng chuẩn) — dùng làm ảnh bìa nhúng
function solidPng(size, [r, g, b]) {
  const pngChunk = (type, data) => {
    const length = Buffer.alloc(4)
    const crc = Buffer.alloc(4)
    const typed = Buffer.concat([Buffer.from(type, 'ascii'), data])

    length.writeUInt32BE(data.length)
    crc.writeUInt32BE(zlib.crc32(typed))

    return Buffer.concat([length, typed, crc])
  }

  const header = Buffer.alloc(13)

  header.writeUInt32BE(size, 0)
  header.writeUInt32BE(size, 4)
  header[8] = 8 // 8 bit mỗi kênh
  header[9] = 2 // RGB

  // Mỗi dòng: byte filter 0 + các pixel RGB
  const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: size }, () => [r, g, b]).flat())])
  const pixels = Buffer.concat(Array.from({ length: size }, () => row))

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', header),
    pngChunk('IDAT', zlib.deflateSync(pixels)),
    pngChunk('IEND', Buffer.alloc(0))
  ])
}

// Ảnh bìa nhúng cho album "Hope": 64×64 màu cyan
const COVER_PNG = solidPng(64, [85, 207, 255])

function apicFrame(png) {
  // mã hoá 0 (Latin-1) + MIME + NUL + loại ảnh 3 (bìa trước) + mô tả rỗng + NUL + dữ liệu
  const body = Buffer.concat([
    Buffer.from([0x00]),
    Buffer.from('image/png', 'latin1'),
    Buffer.from([0x00, 0x03, 0x00]),
    png
  ])
  const header = Buffer.alloc(10)

  header.write('APIC', 0, 'ascii')
  header.writeUInt32BE(body.length, 4)

  return Buffer.concat([header, body])
}

// Frame TXXX (tag tự do, vd. ReplayGain): mã hoá 0 = Latin-1, "tên NUL giá trị"
function userFrame(name, value) {
  const body = Buffer.concat([
    Buffer.from([0]),
    Buffer.from(name, 'latin1'),
    Buffer.from([0]),
    Buffer.from(value, 'latin1')
  ])
  const header = Buffer.alloc(10)

  header.write('TXXX', 0, 'ascii')
  header.writeUInt32BE(body.length, 4)

  return Buffer.concat([header, body])
}

// Frame USLT (lời bài hát): mã hoá 0, ngôn ngữ 3 chữ, mô tả rỗng, rồi lời
function lyricsFrame(text) {
  const body = Buffer.concat([Buffer.from([0]), Buffer.from('eng'), Buffer.from([0]), Buffer.from(text, 'latin1')])
  const header = Buffer.alloc(10)

  header.write('USLT', 0, 'ascii')
  header.writeUInt32BE(body.length, 4)

  return Buffer.concat([header, body])
}

function id3Tag(tags) {
  const frames = Buffer.concat(
    Object.entries(tags)
      .filter(([, value]) => value !== undefined && value !== null)
      .map(([id, value]) => {
        if (id === 'APIC') return apicFrame(value)
        if (id === 'USLT') return lyricsFrame(value)
        if (id === 'TXXX') return Buffer.concat(Object.entries(value).map(([name, text]) => userFrame(name, text)))

        return id3Frame(id, value)
      })
  )
  const size = frames.length
  const header = Buffer.from([0x49, 0x44, 0x33, 3, 0, 0, 0, 0, 0, 0]) // "ID3" v2.3

  // Kích thước dạng synchsafe (7 bit mỗi byte)
  header[6] = (size >> 21) & 0x7f
  header[7] = (size >> 14) & 0x7f
  header[8] = (size >> 7) & 0x7f
  header[9] = size & 0x7f

  return Buffer.concat([header, frames])
}

// ---------- WAV ----------

function chunk(id, data) {
  const header = Buffer.alloc(8)

  header.write(id, 0, 'ascii')
  header.writeUInt32LE(data.length, 4)

  // Chunk RIFF phải có độ dài chẵn
  return Buffer.concat([header, data, data.length % 2 ? Buffer.alloc(1) : Buffer.alloc(0)])
}

// WAV mono 16-bit, âm sine nhỏ. `seconds` là thời lượng THẬT.
function wav(seconds, frequency, tags) {
  const samples = Math.round(seconds * SAMPLE_RATE)
  const pcm = Buffer.alloc(samples * 2)

  for (let i = 0; i < samples; i++) {
    pcm.writeInt16LE(Math.round(Math.sin((2 * Math.PI * frequency * i) / SAMPLE_RATE) * 3000), i * 2)
  }

  const fmt = Buffer.alloc(16)

  fmt.writeUInt16LE(1, 0) // PCM
  fmt.writeUInt16LE(1, 2) // mono
  fmt.writeUInt32LE(SAMPLE_RATE, 4)
  fmt.writeUInt32LE(SAMPLE_RATE * 2, 8) // byte rate
  fmt.writeUInt16LE(2, 12) // block align
  fmt.writeUInt16LE(16, 14) // bits per sample

  const body = Buffer.concat([
    Buffer.from('WAVE', 'ascii'),
    chunk('fmt ', fmt),
    chunk('data', pcm),
    ...(tags ? [chunk('id3 ', id3Tag(tags))] : [])
  ])

  const riff = Buffer.alloc(8)

  riff.write('RIFF', 0, 'ascii')
  riff.writeUInt32LE(body.length, 4)

  return Buffer.concat([riff, body])
}

// ---------- Bộ nhạc mẫu ----------

// Đủ tình huống: album 2 đĩa, "feat." + album artist, tiếng Việt, thư mục lồng sâu,
// bài không có tag, file rác có đuôi nhạc, file không phải nhạc.
const SONGS = [
  ['Music/Hope Album/01 Intro.wav', 40, { TIT2: 'Intro', TPE1: 'Aurora', TPE2: 'Aurora', TALB: 'Hope', TRCK: '1/3', TPOS: '1/2', TYER: '2021', TCON: 'Pop', APIC: COVER_PNG }],
  ['Music/Hope Album/03 Outro.wav', 42, { TIT2: 'Outro', TPE1: 'Aurora feat. Nova', TPE2: 'Aurora', TALB: 'Hope', TRCK: '3/3', TPOS: '1/2', TYER: '2021', TCON: 'Pop', APIC: COVER_PNG }],
  ['Music/Hope Album/CD2/01 Bonus.wav', 44, { TIT2: 'Bonus', TPE1: 'Aurora', TPE2: 'Aurora', TALB: 'Hope', TRCK: '1', TPOS: '2/2', TYER: '2021', TCON: 'Pop', APIC: COVER_PNG }],
  ['Music/Vpop/Lạc Trôi.wav', 46, { TIT2: 'Lạc Trôi', TPE1: 'Sơn Tùng M-TP', TALB: 'Đi Để Trở Về', TRCK: '2', TYER: '2017', TCON: 'V-Pop' }],
  ['Music/Vpop/Nơi Này Có Anh.wav', 48, { TIT2: 'Nơi Này Có Anh', TPE1: 'Sơn Tùng M-TP', TALB: 'Đi Để Trở Về', TRCK: '1', TYER: '2017', TCON: 'V-Pop' }],
  ['Music/a/b/c/Loose.wav', 36, { TIT2: 'Loose Track', TPE1: 'Zed' }]
]

// Bài nằm NGOÀI thư mục Music (dùng cho import M3U), không có tag
const EXTRA = ['Extra/Untagged Song.wav', 50, null]

function createFixtures(root) {
  for (const [relative, seconds, tags] of [...SONGS, EXTRA]) {
    const file = path.join(root, relative)

    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, wav(seconds, 220 + seconds * 5, tags))
  }

  fs.writeFileSync(path.join(root, 'Music', 'cover.jpg'), 'not audio')
  fs.writeFileSync(path.join(root, 'Music', 'readme.txt'), 'hello')
  fs.writeFileSync(path.join(root, 'Music', 'broken.mp3'), 'this is not an mp3 file at all')

  // Ảnh bìa tự chọn (Phase 9): một PNG thật, và một file văn bản giả đuôi .png
  fs.mkdirSync(path.join(root, 'Pictures'), { recursive: true })
  fs.writeFileSync(path.join(root, 'Pictures', 'custom.png'), solidPng(32, [255, 80, 120]))
  fs.writeFileSync(path.join(root, 'Pictures', 'fake.png'), 'definitely not an image')

  return {
    musicDir: path.join(root, 'Music'),
    extraSong: path.join(root, EXTRA[0]),
    customImage: path.join(root, 'Pictures', 'custom.png'),
    fakeImage: path.join(root, 'Pictures', 'fake.png'),
    songCount: SONGS.length
  }
}

module.exports = { createFixtures, id3Tag, wav, SONGS }
