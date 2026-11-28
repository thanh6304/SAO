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
npm run typecheck
npm run lint
```

## Đóng gói

```bash
npm run build:win     # Windows
npm run build:mac     # macOS
npm run build:linux   # Linux
```

## Phát triển

Kiến trúc, quy ước code, các ràng buộc bảo mật và roadmap nằm trong
[CLAUDE.md](CLAUDE.md). Đọc file đó trước khi đóng góp.
