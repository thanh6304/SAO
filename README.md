# SAO Music Player

Trình phát nhạc offline cho desktop, giao diện lấy cảm hứng từ Sword Art Online.
Import nhạc từ máy, app đọc metadata và tự tìm ảnh bìa còn thiếu qua MusicBrainz /
Cover Art Archive.

Xây bằng Electron + React + TypeScript (electron-vite).

## Tính năng

- Import nhiều file: `mp3`, `wav`, `flac`, `aac`, `m4a`, `ogg`
- Đọc tag (title, artist, album, duration) và ảnh bìa nhúng
- Tự tìm ảnh bìa online khi file không có ảnh nhúng; khi có nhiều kết quả gần giống nhau,
  cho người dùng tự chọn
- Phát / tạm dừng, tua, âm lượng, bài trước / bài kế, tự chuyển bài

Nhạc luôn được phát từ ổ cứng. Internet chỉ dùng để bổ sung ảnh bìa.

## Cài đặt & chạy

```bash
npm install
npm run dev
```

## Kiểm tra

```bash
npm run typecheck   # TypeScript (main, renderer, test)
npm run lint        # ESLint + house style
npm test            # unit test (Vitest, ~1 giây)
npm run test:e2e    # e2e trên app thật với nhạc mẫu tự sinh (~2 phút) — xem tests/e2e/README.md
```

## Đóng gói

```bash
npm run build:win     # Windows → dist/SAO-Music-Player-<version>-setup.exe
npm run build:mac     # macOS
npm run build:linux   # Linux
```

Installer chưa ký số nên Windows SmartScreen sẽ cảnh báo lần đầu chạy (chọn _More info → Run anyway_).
Thư viện, playlist và lịch sử nghe lưu ở `%APPDATA%/music-app` (thư mục `music-app` trong AppData\Roaming) và được giữ lại khi gỡ cài đặt.

## Phát triển

Kiến trúc, quy ước code, các ràng buộc bảo mật và roadmap nằm trong
[CLAUDE.md](CLAUDE.md). Đọc file đó trước khi đóng góp.
