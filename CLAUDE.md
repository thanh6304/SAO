# SAO Music Player — Project Prompt

> File này là prompt gốc của dự án. Mọi session (người hoặc AI agent) nên đọc file này
> trước khi viết dòng code đầu tiên. Khi hoàn thành một Phase, cập nhật lại mục
> "Trạng thái hiện tại" và tick vào checklist Roadmap.

---

## 1. Dự án là gì

Trình phát nhạc **offline cho desktop**, chủ đề giao diện lấy cảm hứng từ Sword Art Online
(bảng màu xanh neon trên nền navy đậm). Người dùng import file nhạc từ ổ cứng, app đọc
metadata, tự tìm ảnh bìa còn thiếu từ Internet, rồi phát nhạc.

**Nguyên tắc định hướng — đọc kỹ, đây là thứ quyết định mọi design decision:**

1. **Offline-first.** Nhạc luôn nằm trên máy người dùng. Internet chỉ dùng để *làm giàu*
   metadata (ảnh bìa, tên album), không bao giờ là điều kiện để phát nhạc được.
2. **Renderer không bao giờ thấy đường dẫn file thật.** Đây là ràng buộc bảo mật cốt lõi
   đã được implement, không được phá vỡ. Xem mục 4.
3. **Main process làm hết việc nặng.** Đọc tag, gọi API, tải ảnh, I/O đĩa — tất cả ở main.
   Renderer chỉ render và gửi IPC.
4. **Không thêm dependency khi chưa thật cần.** Dự án hiện chỉ có `music-metadata` và
   `electron-updater` làm runtime dependency. Giữ nó mỏng như vậy.
5. **Không scraping, không nguồn nhạc lậu.** Metadata lấy từ MusicBrainz / Cover Art
   Archive — API công khai, có rate limit, và app phải tôn trọng rate limit đó.

---

## 2. Stack & lệnh

| | |
|---|---|
| Runtime | Electron 44, Node 24 types |
| UI | React 19 + TypeScript 5.9 |
| Build | electron-vite 6 (Vite 8), electron-builder 26 |
| Metadata | `music-metadata` v13 |

```bash
npm run dev          # chạy dev (hot reload renderer + restart main)
npm run typecheck    # BẮT BUỘC chạy trước khi báo task xong (node + web)
npm run lint         # eslint
npm run format       # prettier
npm run build:win    # đóng gói Windows
```

---

## 3. Cấu trúc source

```
src/
├── main/                        # Node process — toàn quyền hệ thống
│   ├── index.ts                 # window, custom protocol, toàn bộ ipcMain.handle
│   └── services/
│       ├── metadataService.ts         # đọc tag + ảnh nhúng qua music-metadata
│       ├── onlineArtworkService.ts    # MusicBrainz + Cover Art Archive + rate limit
│       └── artworkMatchingService.ts  # chấm điểm & chọn candidate (pure functions)
├── preload/
│   ├── index.ts                 # contextBridge: expose window.api
│   └── index.d.ts               # type của window.api (khai báo global)
└── renderer/
    ├── index.html               # chứa thẻ meta CSP — sửa cẩn thận, xem mục 4
    └── src/
        ├── App.tsx
        ├── components/
        ├── services/audioService.ts   # bọc <audio>, tách khỏi React
        └── assets/
```

**Quy tắc đặt file:**
- Logic nghiệp vụ ở main → `src/main/services/<tên>Service.ts`.
- Logic nghiệp vụ ở renderer → `src/renderer/src/services/`. Không gọi API browser
  (Audio, localStorage…) trực tiếp trong component — bọc vào service trước.
- Thêm IPC mới = sửa **3 chỗ**: `ipcMain.handle` trong `main/index.ts`, hàm trong
  `preload/index.ts`, và type trong `preload/index.d.ts`. Thiếu bước 3 là mất type safety.
- Kênh IPC đặt tên `<domain>:<action>` dạng kebab: `music:get-metadata`, `system:ping`.

---

## 4. Kiến trúc bảo mật — KHÔNG được phá

Renderer **chỉ** nhận URL nội bộ dạng `sao-audio://<uuid>`, không bao giờ nhận
`file://` hay đường dẫn tuyệt đối.

Luồng hoạt động:

```
dialog.showOpenDialog
  → realpath + kiểm tra đuôi file
  → thêm vào Set authorizedAudioFiles           (whitelist)
  → renderer xin phát bài: music:get-audio-source
  → getAuthorizedAudioPath() kiểm tra lại whitelist
  → sinh randomUUID, map token → đường dẫn thật trong Map audioSources
  → trả 'sao-audio://<uuid>' cho renderer
  → protocol.handle('sao-audio') đọc file, hỗ trợ HTTP Range (206) để seek
```

Các bất biến (invariant) phải giữ:
- `contextIsolation: true`, `nodeIntegration` tắt (mặc định).
- Mọi IPC handler **phải validate input** trước khi dùng. Không tin renderer.
- Phát nhạc chỉ qua whitelist `authorizedAudioFiles`. Muốn restore library sau khi khởi
  động lại app thì phải **chủ động add lại** path đã lưu vào whitelist — không được bỏ
  bước kiểm tra.
- `webContents.setWindowOpenHandler` chặn mọi cửa sổ mới, link ngoài mở bằng
  `shell.openExternal`.
- Giữ CSP chặt trong [src/renderer/index.html](src/renderer/index.html):
  `img-src 'self' data:` và `media-src 'self' sao-audio:`.
  **Không nới CSP để hiện ảnh online.** Thay vào đó tải ảnh ở main process rồi trả về
  data URL. (Đây chính là Bug #2 ở mục 6.)

---

## 5. Code style

Prettier: không semicolon, single quote, print width 100, no trailing comma.
Indent 2 space, LF, UTF-8.

Ngoài Prettier, dự án có **house style riêng** — code hiện tại viết rất thưa và có nhịp,
hãy viết tiếp theo đúng nhịp đó:

- Chia file bằng banner comment viết hoa:
  ```ts
  // ========================================
  // 3. TITLE NORMALIZATION
  // ========================================
  ```
- Comment giải thích **bằng tiếng Việt**, đánh số theo bước khi mô tả một luồng.
- Tên biến / hàm / type / string IPC: **tiếng Anh**.
- Argument list dài thì break xuống dòng, mỗi arg một dòng.
- Dùng dòng trống để tách các bước logic trong một hàm — không nhồi khối code dày đặc.
- Type cho mọi hàm export, kể cả return type. Không `any`.
- Hàm chấm điểm / so sánh / chuẩn hoá phải là **pure function** để test được
  (`artworkMatchingService.ts` là mẫu tốt, cứ theo nó).

---

## 6. Trạng thái hiện tại (cập nhật 2026-11-28)

### Đã xong và chạy được
- Custom protocol `sao-audio://` + token + HTTP Range → seek được trên file lớn.
- Import nhiều file qua dialog, đọc metadata + ảnh nhúng.
- MusicBrainz client có rate limit nghiêm túc (queue nối tiếp, tối thiểu 1100ms/request).
- `audioService` singleton: play / pause / resume / seek / volume / mute, pub-sub state.
- `App.tsx`: list bài, click để play-pause, seek bar, volume, prev/next, tự sang bài kế
  khi hết bài.
- `npm run typecheck` sạch.

### Đang làm dở
- **`artworkMatchingService.ts` viết xong 283 dòng nhưng CHƯA ĐƯỢC GỌI Ở ĐÂU.**
  Đã có đầy đủ: chấm điểm (title 40đ / artist 30đ / album 20đ / duration 10đ, chuẩn hoá
  theo số điểm khả dụng), xếp confidence `high|medium|low`, và `selectArtworkMatch` trả
  `matched | multiple | not-found`. Flow import hiện tại vẫn đi đường cũ
  (`searchOnlineArtwork`, chỉ tra release-group, không chấm điểm).
  → Đây là việc cần làm tiếp đầu tiên. Xem Phase 1.
- `findArtworkCandidates` trả candidate với `artworkUrl: null` — chưa có bước lấy ảnh.

### Bug / nợ kỹ thuật đã xác định
1. **Test hardcode chạy mỗi lần `npm run dev`** — `findArtworkCandidates('Lilac', 'Unknown')`
   trong block `if (is.dev)` của `app.whenReady`, tại [src/main/index.ts](src/main/index.ts).
   Phải xoá.
2. **Ảnh online bị CSP chặn.** `searchOnlineArtwork` trả URL `https://` của Cover Art
   Archive rồi gán vào field tên `artworkDataUrl`; CSP chỉ cho `img-src 'self' data:`
   nên ảnh không hiện. Sửa bằng cách fetch ảnh ở main → base64 → data URL.
   Không nới CSP.
3. **Rò rỉ bộ nhớ:** `audioSources` sinh UUID mới mỗi lần phát và không bao giờ xoá;
   `authorizedAudioFiles` cũng chỉ phình lên. Cần revoke token khi đổi bài.
4. **Không có persistence.** Đóng app là mất toàn bộ library, phải import lại từ đầu.
5. `App.tsx` 408 dòng, 100% inline style, chưa tách component.
6. `components/Versions.tsx` là file toàn comment — xoá.
7. `<title>` trong index.html vẫn là "Electron".
8. Chưa có test. Chưa phải git repo. README vẫn là README mặc định của scaffold.

---

## 7. Roadmap

### Phase 0 — Dọn nền
- [ ] `git init`, commit baseline
- [ ] Xoá block test MusicBrainz trong `app.whenReady` (Bug #1)
- [ ] Xoá `components/Versions.tsx`, sửa `<title>` thành "SAO Music Player"
- [ ] Viết lại README theo đúng dự án

### Phase 1 — Hoàn thiện artwork matching (ưu tiên cao nhất)
- [ ] `fetchArtworkAsDataUrl()` trong `onlineArtworkService` — tải ảnh ở main, trả data
      URL → **fix Bug #2**
- [ ] Bổ sung bước lấy `artworkUrl` cho từng candidate trong `findArtworkCandidates`
- [ ] IPC `music:match-artwork(filePath)`: metadata → `findArtworkCandidates` →
      `selectArtworkMatch`
      - `matched` → trả luôn data URL
      - `multiple` → trả danh sách candidate kèm score + confidence để UI chọn
      - `not-found` → giữ placeholder ♪
- [ ] UI modal "Chọn ảnh bìa": hiện ảnh, title, artist, album, duration, % khớp
- [ ] Bỏ `searchOnlineArtwork` cũ sau khi flow mới chạy ổn

### Phase 2 — Persistence
- [ ] Lưu library vào `app.getPath('userData')/library.json`
- [ ] Khi khởi động: load lại, kiểm tra file còn tồn tại, add path vào
      `authorizedAudioFiles` (xem mục 4 — bắt buộc, nếu không sẽ không phát được)
- [ ] Cache ảnh bìa ra file riêng trong userData, **không** nhét base64 vào JSON
- [ ] Xoá bài khỏi library; dọn cache ảnh mồ côi

### Phase 3 — Refactor UI
- [ ] Tách `App.tsx` thành `PlayerBar`, `SongList`, `SongRow`, `ArtworkPicker`,
      `LibraryToolbar`
- [ ] Inline style → CSS file / CSS modules theo theme SAO (đã có `wavy-lines.svg`)
- [ ] Fix re-render: `timeupdate` đang bắn state ~4 lần/giây làm re-render cả cây —
      tách `currentTime` ra hook riêng
- [ ] Now-playing bar cố định dưới cùng, thay vì control nhúng trong từng row

### Phase 4 — Tính năng nghe nhạc
- [ ] Queue thật (hiện prev/next chỉ là index trong mảng `songs`)
- [ ] Shuffle, repeat one / repeat all
- [ ] Search + sort theo title / artist / album / duration
- [ ] Media key hệ thống + SMTC trên Windows (thumbar buttons)
- [ ] Drag & drop file vào cửa sổ; import cả folder (quét đệ quy)

### Phase 5 — Chất lượng & phát hành
- [ ] Vitest cho `artworkMatchingService` (pure function, chỗ đáng test nhất)
- [ ] Fix revoke `audioSources` khi đổi bài (Bug #3)
- [ ] Icon + branding thật, sửa `appId` / `productName` trong `electron-builder.yml`
      (đang là `com.electron.app` / `music-app` mặc định)
- [ ] Test `npm run build:win` ra installer chạy được
- [ ] Quyết định có dùng `electron-updater` hay không — `publish.url` hiện trỏ
      `https://example.com/auto-updates`, là placeholder

---

## 8. Definition of done cho mỗi task

1. `npm run typecheck` sạch.
2. `npm run lint` sạch.
3. Chạy `npm run dev` và thao tác thật trên UI — không chỉ dựa vào typecheck.
4. Không phá bất kỳ invariant nào ở mục 4.
5. Nếu đụng tới một Phase trong Roadmap, tick checklist và cập nhật mục 6.
