// ========================================
// SINH ICON TỪ build/icon.svg
//   node scripts/generate-icons.cjs
//
// Dùng Electron (Chromium) để render SVG → PNG, không cần cài thêm công cụ:
//   build/icon.png       1024×1024 — electron-builder dùng cho Linux / macOS (tự chuyển .icns trên Mac)
//   build/icon.ico       16…256 px nhiều kích thước — icon file .exe và installer Windows
//   resources/icon.png   512×512   — icon cửa sổ lúc chạy (Windows / Linux)
// ========================================

const { spawnSync } = require('node:child_process')
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.resolve(__dirname, '..')

// Chạy bằng Node → tự khởi động lại bằng Electron
if (!process.versions.electron) {
  const result = spawnSync(require('electron'), [__filename], { cwd: ROOT, stdio: 'inherit' })
  process.exit(result.status ?? 1)
}

const { app, BrowserWindow, nativeImage } = require('electron')

const ICO_SIZES = [16, 24, 32, 48, 64, 128, 256]

// Render SVG ở đúng kích thước (nét nhỏ ở 16px sắc hơn so với thu nhỏ ảnh 1024)
async function render(win, svg, size) {
  const html = `<!doctype html><html><body style="margin:0;background:transparent">
    <img src="data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}" width="${size}" height="${size}"
      style="display:block"></body></html>`

  await win.loadURL('data:text/html;base64,' + Buffer.from(html).toString('base64'))
  await win.webContents.executeJavaScript('document.images[0].decode()')
  await new Promise((resolve) => setTimeout(resolve, 100))

  const image = await win.webContents.capturePage({ x: 0, y: 0, width: size, height: size })

  return image.resize({ width: size, height: size, quality: 'best' }).toPNG()
}

// Ảnh dạng DIB (bitmap) 32-bit BGRA cho ICO: BITMAPINFOHEADER + pixel từ DƯỚI lên + mặt nạ AND.
// Chiều cao ghi gấp đôi (quy ước ICO: nửa trên là ảnh màu, nửa dưới là mặt nạ).
function dibEntry(png, size) {
  const bgra = nativeImage.createFromBuffer(png).toBitmap() // BGRA, từ trên xuống
  const header = Buffer.alloc(40)

  header.writeUInt32LE(40, 0) // kích thước header
  header.writeInt32LE(size, 4)
  header.writeInt32LE(size * 2, 8)
  header.writeUInt16LE(1, 12) // planes
  header.writeUInt16LE(32, 14) // bit mỗi pixel
  header.writeUInt32LE(0, 16) // BI_RGB, không nén

  const rowBytes = size * 4
  const pixels = Buffer.alloc(rowBytes * size)

  for (let y = 0; y < size; y++) {
    bgra.copy(pixels, (size - 1 - y) * rowBytes, y * rowBytes, (y + 1) * rowBytes)
  }

  // Mặt nạ AND 1 bit / pixel, mỗi dòng làm tròn lên bội số 4 byte. Toàn 0: kênh alpha đã đủ.
  const maskRow = Math.ceil(size / 32) * 4

  return Buffer.concat([header, pixels, Buffer.alloc(maskRow * size)])
}

// File ICO cho Windows. Ảnh 256px lưu PNG (chuẩn từ Vista); ảnh NHỎ HƠN phải là DIB —
// ICO toàn PNG thì Windows hiện icon mặc định chung chung cho file .exe (đã gặp khi build).
function buildIco(images) {
  const pngs = images.map(({ size, data }) => ({ size, data: size >= 256 ? data : dibEntry(data, size) }))
  const header = Buffer.alloc(6)

  header.writeUInt16LE(0, 0) // reserved
  header.writeUInt16LE(1, 2) // type: icon
  header.writeUInt16LE(pngs.length, 4)

  let offset = 6 + 16 * pngs.length
  const entries = []

  for (const { size, data } of pngs) {
    const entry = Buffer.alloc(16)

    entry.writeUInt8(size >= 256 ? 0 : size, 0) // 0 nghĩa là 256
    entry.writeUInt8(size >= 256 ? 0 : size, 1)
    entry.writeUInt8(0, 2) // số màu (0 = không dùng bảng màu)
    entry.writeUInt8(0, 3)
    entry.writeUInt16LE(1, 4) // color planes
    entry.writeUInt16LE(32, 6) // bit mỗi pixel
    entry.writeUInt32LE(data.length, 8)
    entry.writeUInt32LE(offset, 12)

    offset += data.length
    entries.push(entry)
  }

  return Buffer.concat([header, ...entries, ...pngs.map((png) => png.data)])
}

app.whenReady().then(async () => {
  const svg = fs.readFileSync(path.join(ROOT, 'build', 'icon.svg'), 'utf8')

  // Cửa sổ ẩn, nền trong suốt. KHÔNG dùng offscreen: capturePage trên cửa sổ offscreen lỗi
  // "UnknownVizError" (đã thử trên Electron 44).
  const win = new BrowserWindow({
    show: false,
    width: 1024,
    height: 1024,
    transparent: true,
    frame: false,
    useContentSize: true,
    webPreferences: { zoomFactor: 1 }
  })

  // Không bao giờ treo im lặng
  setTimeout(() => {
    console.error('Icon generation timed out')
    app.exit(1)
  }, 60_000)

  const big = await render(win, svg, 1024)
  fs.writeFileSync(path.join(ROOT, 'build', 'icon.png'), big)

  const medium = await render(win, svg, 512)
  fs.writeFileSync(path.join(ROOT, 'resources', 'icon.png'), medium)

  const icoImages = []

  for (const size of ICO_SIZES) {
    icoImages.push({ size, data: await render(win, svg, size) })
  }

  fs.writeFileSync(path.join(ROOT, 'build', 'icon.ico'), buildIco(icoImages))

  console.log('Icons written: build/icon.png (1024), resources/icon.png (512), build/icon.ico (' + ICO_SIZES.join(', ') + ')')
  app.exit(0)
})
