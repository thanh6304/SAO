# E2E tests

Chạy app Electron **thật** và điều khiển nó như người dùng: bấm nút, chuột phải, phím tắt,
tải lại cửa sổ.

```bash
npm run test:e2e                     # build rồi chạy mọi kịch bản (~2 phút)
npm run test:e2e -- playlists        # chỉ kịch bản có tên chứa "playlists"
npm run test:e2e -- --no-build       # dùng bản build có sẵn trong out/
npm run test:e2e -- --screenshots    # lưu ảnh chụp vào tests/e2e/.screenshots/
npm run test:e2e -- --keep           # giữ thư mục tạm để xem dữ liệu / file mẫu
```

## Cách hoạt động

- `run.mjs`: build app, rồi với mỗi kịch bản tạo một thư mục tạm chứa **nhạc mẫu tự sinh** và
  `userData` trống, rồi chạy `electron scenarios/<tên>.cjs`.
- `fixtures.cjs`: sinh file WAV có âm thanh thật + tag ID3 (album 2 đĩa, bài "feat.", tiếng
  Việt, thư mục lồng sâu, file rác). Không cần file nhạc nào của người dùng.
- `harness.cjs`: chạy trong main process — đặt `userData` vào thư mục tạm, **thay hộp thoại
  mở / lưu file bằng giá trị định sẵn**, cung cấp các hàm điều khiển giao diện cho kịch bản.

**Không bao giờ đụng tới thư viện thật của người dùng.**

## Viết kịch bản mới

```js
const { run } = require('../harness.cjs')

run(async (t) => {
  await t.importMusicFolder()

  t.section('Tên mục')
  await t.clickSong('Intro')
  t.ok((await t.player()).button === 'Pause', 'đang phát')
})
```

Hàm hay dùng: `titles()`, `heading()`, `player()`, `toasts()`, `clickText(selector, text)`,
`clickSong(title)`, `menuPick(rowIndex, label)`, `key(code, modifiers)`, `typeInto(selector, value)`,
`seekTo(seconds)`, `reload()`, `waitFor(jsCode)`, `nextOpenDialog(path)`, `shot(name)`.

## Lưu ý đã gặp

- `capturePage` trả khung hình cũ khi cửa sổ bị che → `shot()` tự đưa cửa sổ lên trên và ép vẽ lại.
- `scrollIntoView` bắn sự kiện scroll ở khung hình sau; nếu mở menu chuột phải ngay, scroll sẽ
  đóng nó → `rightClickRow()` đã chờ sẵn.
- Test lượt nghe tăng `playbackRate` lên 4: bộ đếm tính theo thời gian **bài**, không theo đồng hồ.
