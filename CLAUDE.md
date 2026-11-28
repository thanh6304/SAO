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

1. **Offline-first.** Nhạc luôn nằm trên máy người dùng. Internet chỉ dùng để _làm giàu_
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

|          |                                               |
| -------- | --------------------------------------------- |
| Runtime  | Electron 44, Node 24 types                    |
| UI       | React 19 + TypeScript 5.9                     |
| Build    | electron-vite 6 (Vite 8), electron-builder 26 |
| Metadata | `music-metadata` v13                          |

```bash
npm run dev          # chạy dev (hot reload renderer + restart main)
npm run typecheck    # BẮT BUỘC chạy trước khi báo task xong (node + web)
npm test             # unit test (Vitest, ~1 giây)
npm run test:e2e     # e2e trên app Electron thật (~2 phút) — xem tests/e2e/README.md
npm run lint         # eslint (gồm cả house style cho TS/TSX)
npm run lint:fix     # tự sửa lỗi style đơn giản (quote, semi, indent...)
npm run format       # prettier — CHỈ cho JSON / Markdown / YAML / CSS / HTML
npm run build:win    # installer Windows → dist/SAO-Music-Player-<version>-setup.exe
npm run build:unpack # bản chạy thử không cần cài → dist/win-unpacked/
node scripts/generate-icons.cjs  # sinh lại icon từ build/icon.svg
```

---

**Sao lưu mã nguồn:** remote `backup` = `D:/Backup/music-app.git` (ổ cứng khác với ổ chứa dự án). Sau khi
commit chạy `git push` (nhánh main đã theo dõi remote này). Khôi phục: `git clone D:/Backup/music-app.git`.
Bản ngoài máy: remote `origin` = https://github.com/thanh6304/SAO (kho CÔNG KHAI) — đẩy bằng
`git push origin main`. Không commit file bí mật, nhạc, hay dữ liệu cá nhân.

## 3. Cấu trúc source

```
src/
├── main/                        # Node process — toàn quyền hệ thống
│   ├── index.ts                 # window, custom protocol, toàn bộ ipcMain.handle
│   └── services/
│       ├── metadataService.ts         # đọc tag + ảnh nhúng qua music-metadata, từ chối file không phải âm thanh
│       ├── scanService.ts             # quét thư mục đệ quy, đọc metadata song song có giới hạn
│       ├── onlineArtworkService.ts    # MusicBrainz + Cover Art Archive: HTTP, rate limit, tải ảnh
│       ├── artworkMatchingService.ts  # chấm điểm & chọn candidate (pure functions)
│       ├── artworkLookupService.ts    # điều phối: tìm → chấm điểm → tải ảnh → ArtworkLookupResult
│       ├── libraryService.ts          # thư viện: library.json + cache ảnh, nguồn sự thật duy nhất
│       ├── playbackStateService.ts    # playback.json: bài đang nghe, vị trí, hàng đợi, chế độ
│       ├── taskbarService.ts          # nút Previous/Play/Next trên taskbar Windows + tiêu đề cửa sổ
│       ├── playlistService.ts         # playlists.json: playlist + Yêu thích
│       ├── statsService.ts            # stats.json: lịch sử nghe + số lần nghe
│       ├── m3uService.ts              # đọc / ghi playlist .m3u / .m3u8
│       ├── s3Client.ts                # GET / PUT object, ký SigV4 bằng node:crypto
│       ├── syncConfigService.ts       # sync.json: thông tin kho, khoá mã hoá bằng safeStorage
│       ├── syncService.ts             # một lượt đồng bộ (xem "Quy tắc đồng bộ")
│       ├── windowStateService.ts      # vị trí + kích thước cửa sổ (theo máy)
│       ├── youtubeService.ts          # oEmbed + trang trình phát sao-player:// (xem "Quy tắc YouTube")
│       ├── mediaStream.ts             # đọc file theo luồng + header Range cho sao-audio://
│       ├── dataLocationService.ts     # nơi lưu dữ liệu: file chỉ đường, chép an toàn — MỌI đường dẫn dữ liệu qua đây
│       ├── lyricsService.ts           # lời: file .lrc cạnh bài, hoặc lời nhúng
│       ├── notificationService.ts     # thông báo đổi bài (quyết định là hàm thuần)
│       ├── trayService.ts             # biểu tượng khay hệ thống
│       ├── foldersService.ts          # folders.json: thư mục theo dõi + bài đã xoá (không tự thêm lại)
│       ├── folderWatcher.ts           # fs.watch + gom sự kiện → "có thay đổi"
│       ├── librarySyncService.ts      # so thư mục theo dõi với thư viện: thêm / đổi tên / mất / có lại
│       ├── openFilesService.ts        # lấy file nhạc từ tham số dòng lệnh ("Open with")
│       ├── pathUtils.ts               # HÀM THUẦN: so đường dẫn, nhận ra file đổi tên, dời cả thư mục
│       ├── settingsService.ts         # settings.json: ngôn ngữ, bật / tắt tìm ảnh online (main THỰC THI)
│       └── jsonStore.ts               # helper: file JSON trong userData, ghi atomic — DÙNG cho service mới
├── shared/
│   ├── types.ts                 # type dùng chung main/preload/renderer — CHỈ type, không runtime
│   └── i18n/                    # en.ts (bản gốc, quyết định kiểu) · vi.ts · index.ts (resolveLanguage)
├── preload/
│   ├── index.ts                 # contextBridge: expose window.api
│   └── index.d.ts               # type của window.api (khai báo global)
└── renderer/
    ├── index.html               # chứa thẻ meta CSP — sửa cẩn thận, xem mục 4
    └── src/
        ├── App.tsx                  # CHỈ ghép layout + nối hook với component
        ├── types.ts                 # type riêng renderer (LibraryItem, Notify...)
        ├── hooks/
        │   ├── useLibrary.ts        # thư viện: load, import, remove, tìm / chọn ảnh bìa
        │   ├── useCollections.ts    # playlist, Yêu thích, lịch sử nghe (bản sao của dữ liệu ở main)
        │   ├── usePlayer.ts         # phát nhạc + hàng đợi + lưu / khôi phục trạng thái phát
        │   ├── useSystemMediaControls.ts # Media Session (phím media, SMTC) + nút taskbar
        │   ├── useOpenedFiles.ts    # phát file được mở bằng app (sau khi khôi phục trạng thái phát)
        │   ├── useFolders.ts        # danh sách thư mục theo dõi cho trang Cài đặt
        │   ├── useSettings.ts       # bản sao settings.json; đổi ngôn ngữ ngay khi cài đặt đổi
        │   ├── useT.ts              # useT() → chuỗi theo ngôn ngữ hiện hành (re-render khi đổi)
        │   ├── useKeyboardShortcuts.ts   # phím tắt trong app (danh sách trong file)
        │   ├── useAudioValue.ts     # đọc 1 giá trị từ audioService (useSyncExternalStore)
        │   └── useToasts.ts
        ├── views/                   # SongsView, AlbumsView, AlbumView, ArtistsView, ArtistView,
        │                            # PlaylistView, LikedView, RecentView, SettingsView
        ├── components/              # Sidebar, PageHeader, SearchBox, ImportButton, SongList, SongRow,
        │                            # AlbumCard, ArtistCard, DropOverlay, PlayerBar,
        │                            # ArtworkPicker, ArtworkThumb, ToastStack, icons,
        │                            # QueuePanel, ContextMenu
        ├── services/audioService.ts # HAI thẻ <audio> (đang phát + nạp sẵn), gapless / crossfade
        ├── services/lyrics.ts       # tìm dòng lời đang hát — HÀM THUẦN
        ├── services/gain.ts         # cân bằng ReplayGain + đường cong crossfade — HÀM THUẦN
        ├── services/libraryChanges.ts # áp thay đổi main đẩy sang vào danh sách bài — HÀM THUẦN
        ├── services/i18n.ts         # ngôn ngữ hiện hành: t() cho hook / tiện ích, setLanguage
        ├── services/queue.ts        # logic hàng đợi / shuffle / repeat — HÀM THUẦN, có test
        ├── services/selection.ts    # chọn nhiều bài (Ctrl / Shift + click) — HÀM THUẦN, có test
        ├── services/listening.ts    # khi nào tính là "một lần nghe" — HÀM THUẦN, có test
        ├── utils/format.ts
        ├── utils/library.ts         # tìm kiếm (bỏ dấu), sắp xếp, gom album / nghệ sĩ — HÀM THUẦN
        └── assets/main.css          # theme SAO — mọi màu là CSS variable trong :root

**Quy tắc hiệu năng (đã đo với 5.000 bài — giữ nguyên các điều này):**
- Ảnh bìa gửi sang giao diện bằng URL `sao-artwork://art/<sha1>.<ext>`, KHÔNG base64. Base64 làm
  `library:get` nặng 193 MB / 5.000 bài.
- `SongList` là danh sách ảo: chỉ vẽ dòng nhìn thấy. Dòng cao CỐ ĐỊNH 60px (`ROW_HEIGHT` trong
  SongList.tsx phải khớp `.song-row { height }` trong main.css).
- Tìm kiếm: chuỗi đã bỏ dấu được cache theo object bài (`searchTextOf`); ô tìm kiếm dùng
  `useDeferredValue`.
- Kiểm tra file thư viện: MỘT lần stat mỗi file (`checkLibraryFiles`), dùng chung cho cấp quyền phát
  và phát hiện file bị sửa. Không thêm realpath / stat lặp lại cho từng file.
- Đo lại sau khi sửa phần liên quan: `npx electron-vite build && node tests/perf/big-library.cjs 5000 500`
  (mốc hiện tại: thấy danh sách ~0,8 s, gõ tìm kiếm < 10 ms, cuộn ~60 fps, heap giao diện ~16 MB).

**Quy tắc phát nhạc (Phase 11):**
- `audioService` có hai "deck". Player gọi `prepare()` bài kế; hết bài (hoặc còn đúng số giây crossfade) deck
  kia phát ngay rồi báo `onAdvance`. Không nạp được → đi đường cũ `onEnded`.
- KHÔNG so `audio.src === url`: Chromium đổi `sao-audio://<token>` thành `.../<token>/` → luôn khác. Đã làm
  gapless hỏng lặng lẽ (chỉ e2e bắt được). Dùng `deck.source`.
- Main giữ **3 token** phát gần nhất (đang phát, đang fade ra, nạp sẵn). Giảm xuống là đứt tiếng.
- Âm lượng thật của thẻ = âm lượng người dùng × cân bằng × fade. State / UI chỉ hiện âm lượng người dùng.
- Cân bằng dùng `element.volume` (nền -6 dB), KHÔNG dùng Web Audio: nguồn `sao-audio://` khác origin, cấu hình
  CORS sai thì ra im lặng.
- Mọi thay đổi hàng đợi đi qua `setQueue` (nó huỷ bài nạp sẵn).

**Quy tắc đồng bộ (Phase 15) — app điện thoại phải theo đúng:**
- Kho: `sao-library.json` = `{ version: 1, songs: [{ id, fileName, size, title, artist, album, edited, addedAt }] }`;
  file ở `files/<sha256><đuôi>`. `id` = sha256 nội dung, hoặc `youtube:<videoId>`.
- Không xoá lan. `sync-index.json` nhớ các id máy này từng có (theo từng kho) → bài đã xoá không tải về lại.
- Danh sách trên kho KHÔNG tin cậy: `parseManifest` kiểm từng field, `safeFileName`, tải về phải khớp sha256 và
  đọc được như file nhạc. Không đọc được danh sách → dừng, KHÔNG coi là trống rồi ghi đè.
- Khoá bí mật: chỉ đi từ giao diện vào main, mã hoá `safeStorage`, không IPC nào trả lại, không ghi log, không
  bao giờ vào mã nguồn / test dùng khoá thật.
- Giới hạn đã biết: sửa tên SAU khi đã tải lên không cập nhật sang máy kia; file bị sửa tag đổi mã băm → thành
  bài mới trên kho; không đồng bộ playlist / yêu thích; chưa xoá được bài trên kho từ app.

**Quy tắc YouTube (Phase 14) — đọc trước khi sửa:**
- CHỈ dùng oEmbed và trình phát nhúng chính thức. KHÔNG tải video, tách tiếng, chặn / che quảng cáo, lách giới
  hạn nhúng / độ tuổi / khu vực. Người dùng đã đồng ý ranh giới này; link Facebook và trang khác không nhận.
- Không phủ gì lên trình phát (kể cả toast). Trình phát phải đang hiện mới được phát: đóng màn hình phát hoặc ẩn
  cửa sổ → tạm dừng. Đừng "sửa" cho phát nền.
- Bài link = bài thư viện có `filePath = "youtube:<id>"` (`src/shared/youtube.ts`). Mọi code đọc đĩa theo thư viện
  phải bỏ qua bằng `isYouTubeSong` (kiểm tra file, đồng bộ thư mục, M3U...), nếu không link bị coi là mất file.
- Trình phát nằm trong trang cách ly `sao-player://app` (CSP riêng); giao diện chính chỉ thêm `frame-src
  sao-player:`. Header `Referer: https://com.sao.musicplayer` là cách YouTube yêu cầu app desktop tự giới thiệu.
- Vì có nội dung bên thứ ba: cửa sổ chạy `sandbox: true`, mọi quyền bị từ chối trừ toàn màn hình, link mở ngoài
  chỉ `https`. KHÔNG nới ba điều này.
- Người dùng muốn video không dừng khi chuyển app → **cửa sổ mini** luôn nằm trên (`miniWindowService`): mất focus
  lúc link đang phát thì tự thu nhỏ CHỈ KHI người dùng bật `miniOnBlur` (mặc định tắt, theo yêu cầu người dùng). Đó là cách duy nhất; đừng bỏ việc tạm dừng khi bị ẩn.
  Đổi chế độ chỉ đổi kích thước cửa sổ + CSS (`.app.is-mini`), KHÔNG dựng lại iframe (sẽ nạp lại video).
- `audioService` coi trình phát là "nguồn ngoài" (`playExternal` / `attachExternal`); thanh phát, hàng đợi, đếm
  lượt nghe dùng chung. E2E giả lập YouTube (không phụ thuộc mạng) — sửa cầu nối thì thử thêm với mạng thật.

**Video (Phase 13):**
- Hai deck của `audioService` là thẻ `<video>` (phát được cả file chỉ có tiếng). Chúng nằm trong `.media-host` ẩn;
  màn hình đang phát MƯỢN deck đang phát bằng `mountVideo`. Thẻ rời khỏi trang sẽ bị tạm dừng → trả về chỗ cất
  trong `useLayoutEffect`, đừng đổi sang `useEffect` hay để React tạo thẻ video riêng.
- Scheme `sao-audio` phải có `stream: true`; handler trả luồng (`createFileStream`), không đọc cả đoạn vào RAM.
- Không nạp sẵn (gapless / crossfade) khi bài hiện tại hoặc bài kế là video. Không tìm ảnh bìa online cho video.
- `SUPPORTED_MEDIA_EXTENSIONS` KHÔNG đồng bộ hết sang `fileAssociations`: cố ý không đăng ký .mp4 / .webm (tránh
  giành mở video mặc định của người dùng).

**Quy tắc renderer:**
- Component không gọi `window.api` trực tiếp — đi qua hook (`useLibrary`, `usePlayer`).
- **Ngữ cảnh phát**: view nào hiển thị danh sách thì truyền danh sách đó khi phát
  (`toggleSong(song, context)`, `playAll(songs)`) — "Next" đi theo đúng thứ tự đang thấy.
  `context = null` nghĩa là cả thư viện (Songs view, không lọc, sắp theo Date added).
- Tuỳ chọn giao diện (sắp xếp, view gốc) lưu bằng `usePersistentState` (localStorage).
  KHÔNG lưu dữ liệu thư viện / đường dẫn ở localStorage.
- Đọc trạng thái audio bằng `useAudioValue(selector)`, selector trả giá trị **nguyên thuỷ**.
  **Chỉ `PlaybackProgress` được đọc `currentTime`** — nó đổi ~4 lần/giây; đọc ở chỗ khác
  sẽ kéo cả danh sách bài re-render theo (đã đo: hiện SongList render 0 lần khi đang phát).
- Callback truyền xuống `SongRow` (memo) phải ổn định (`useCallback`).
- **Chọn nhiều bài**: click thường = PHÁT (giữ thói quen), Ctrl / Shift + click = chọn. State lựa chọn ở
  App, cùng thứ tự hiển thị lúc chọn (`selectionState.list`) — thao tác nhóm theo đúng thứ tự người dùng
  thấy. Chuyển màn hình → bỏ chọn. Bài bị xoá tự rời khỏi lựa chọn (`pruneSelection`, tính khi render).
- ContextMenu đóng khi người dùng cuộn bằng con lăn (`wheel`), KHÔNG nghe `scroll`: trang tự đổi vị trí
  cuộn (vd. thanh thao tác biến mất làm nội dung ngắn lại) cũng bắn scroll → menu vừa mở đã đóng.
- Style viết trong `main.css` bằng class + CSS variable, không inline style
  (ngoại lệ: giá trị động như `--fill` của slider, kích thước ảnh).
- Lỗi người dùng cần biết → `notify()` (toast), không chỉ `console.error`.
- **Không viết chuỗi giao diện cứng.** Thêm khoá vào `src/shared/i18n/en.ts` rồi `vi.ts` (thiếu khoá →
  typecheck báo). Component: `const t = useT()`. Hook / tiện ích: `t()` từ `services/i18n`, gọi LÚC CẦN chuỗi
  (đừng lưu lại). Chuỗi có tham số / số nhiều viết thành hàm: `t.count.songs(n)`. Tiếng Việt không có số nhiều.
- E2E chạy giao diện **tiếng Anh** (harness ghi sẵn `settings.json`): kịch bản tìm phần tử theo nhãn tiếng Anh.
  Đổi chữ tiếng Anh của một nhãn → tìm trong `tests/e2e/` trước.
```

Test: `tests/unit/` (Vitest, hàm thuần + service của main với electron được mock),
`tests/e2e/` (app Electron thật + nhạc mẫu tự sinh — xem tests/e2e/README.md),
`tests/perf/big-library.cjs` (đo hiệu năng với thư viện lớn giả lập).

Type dùng ở nhiều process (vd. `SongMetadata`, `ArtworkLookupResult`) **phải** nằm ở
`src/shared/types.ts`. Trước đây `SongMetadata` bị khai báo lặp 3 nơi và đã lệch nhau.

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
- Phát nhạc chỉ qua whitelist `authorizedAudioFiles`. Chỉ hai nguồn được phép đưa path vào
  whitelist (`authorizeAudioFile`): dialog chọn file, và `library.json` do **main tự ghi**.
- **Không expose `ipcRenderer` chung cho trang** (`window.electron` của @electron-toolkit đã bị
  gỡ — nó cho trang gọi MỌI kênh IPC). Trang chỉ gọi được các hàm trong `window.api`.
- **Kéo thả**: preload nhận object `File` thật và tự lấy đường dẫn bằng `webUtils.getPathForFile`.
  Trang không tự tạo được `File` trỏ tới ổ đĩa → đường dẫn vẫn là lựa chọn thật của người dùng.
  Đừng đổi API này sang nhận chuỗi đường dẫn từ trang.
- Protocol `sao-artwork://` chỉ phục vụ file đúng dạng `<sha1>.<ext>` trong `userData/artwork`
  (`resolveArtworkRequest`, có test path traversal). CSP chỉ thêm scheme nội bộ này, không mở https.
- `will-navigate` bị chặn: thả file vào cửa sổ / trang tự đổi `location` không rời được app.
- **Thư mục dữ liệu cố định** `%APPDATA%/music-app` (đặt trong main/index.ts), KHÔNG theo tên app —
  nếu theo tên, bản cài đặt ("SAO Music Player") sẽ không thấy thư viện của bản dev. Test / đo hiệu
  năng chỉ định thư mục tạm qua biến `SAO_USER_DATA_DIR` (harness đặt sẵn). KHÔNG dùng
  `app.setPath('userData')` trong script test: main sẽ đè lên → ghi vào thư viện thật.
- **Main sở hữu thư viện.** Renderer không bao giờ gửi danh sách bài / đường dẫn mới lên để
  lưu — chỉ gọi `library:import` (main mở dialog) hoặc thao tác trên bài đã có
  (`assertLibraryPath`). Nếu renderer ghi được vào `library.json`, nó có thể chèn đường dẫn
  tuỳ ý để lần khởi động sau được tự cấp quyền.
- **Playlist / Yêu thích / lượt nghe chỉ chứa bài CÓ TRONG THƯ VIỆN** (`libraryPathList`,
  `assertLibraryPath` ở main). Chúng không bao giờ là nguồn cấp quyền phát. Xoá bài khỏi
  thư viện → main tự dọn khỏi playlist / Yêu thích / lịch sử (`library:remove`).
- **Cài đặt** (`settings:set`): main kiểm tra từng field (`applySettingsPatch`), bỏ field lạ. Tắt tìm ảnh online
  → main từ chối `music:match-artwork` (không chỉ trông vào giao diện không gọi).
- **Ảnh bìa tự chọn** (`library:choose-artwork`): renderer chỉ gửi danh sách bài (phải có trong thư viện);
  MAIN mở hộp thoại chọn ảnh, kiểm tra kích thước trước khi đọc (≤ 5 MB), nhận dạng theo magic bytes
  (`detectImageType` — không tin đuôi file, không nhận SVG). Renderer không bao giờ gửi đường dẫn ảnh.
- **Nơi lưu dữ liệu**: service dùng `getDataDir()`, KHÔNG dùng `app.getPath('userData')`. userData vẫn giữ
  `data-location.json`, cache Chromium và khoá một-bản-app. Thư mục mới CHỈ đến từ hộp thoại của main
  (`data:choose`). Chép chạy lúc khởi động (`initDataLocation`), trước mọi service. Không bao giờ xoá bản cũ;
  nơi lưu không truy cập được thì HỎI, không tự mở thư viện trống. Thêm file dữ liệu mới → thêm vào `DATA_ITEMS`.
- **Lời bài hát** (`lyrics:get`): renderer chỉ gửi bài trong thư viện; main tự suy ra đường dẫn `.lrc` và
  không đi theo symlink.
- **Thư mục theo dõi** (`folders.json`): mọi file bên trong được tự cấp quyền phát, nên thư mục CHỈ vào qua
  hộp thoại do main mở (`folders:add`). KHÔNG đưa danh sách này vào `settings.json` hay nhận đường dẫn mới
  từ renderer.
- **Mở file bằng app**: đường dẫn lấy từ tham số dòng lệnh do hệ điều hành truyền (khởi động /
  `second-instance`) → được import và cấp quyền như khi chọn qua dialog. Renderer chỉ "lấy" danh sách main giữ.
- **Tìm lại file** (`library:locate`): renderer chỉ gửi bài đang có; main mở hộp thoại chọn file mới.
- Mọi thao tác ghi thư viện (import, đồng bộ, xoá, tìm lại) chạy qua `withLibraryLock`. Thêm thao tác mới
  cũng phải qua khoá, và KHÔNG gọi lồng nhau (sẽ treo).
- So đường dẫn bằng `pathKey` / `findSongPath` (Windows không phân biệt hoa / thường), đừng so chuỗi trực tiếp.
- Import M3U: người dùng chọn file .m3u qua dialog → các bài liệt kê trong đó được coi là lựa
  chọn của người dùng và được import (chỉ file nhạc; không cho M3U kéo theo cả thư mục).
- `playback.json` chứa đường dẫn do **renderer** gửi lên → main chỉ lưu / trả lại, **không bao
  giờ** dùng nó để cấp quyền phát. Khôi phục bài vẫn đi qua `music:get-audio-source`.
- Dữ liệu đọc từ `library.json` coi như không tin cậy (file có thể bị sửa tay):
  `parseStoredSong` kiểm tra từng field, `artworkFile` phải khớp `<sha1>.<ext>`.
- `webContents.setWindowOpenHandler` chặn mọi cửa sổ mới, link ngoài mở bằng
  `shell.openExternal`.
- Giữ CSP chặt trong [src/renderer/index.html](src/renderer/index.html):
  `img-src 'self' data:` và `media-src 'self' sao-audio:`.
  **Không nới CSP để hiện ảnh online.** Thay vào đó tải ảnh ở main process rồi trả về
  data URL. (Đây chính là Bug #2 ở mục 6.)

---

## 5. Code style

**Code TS/TSX không dùng Prettier.** Prettier luôn tự gộp / tách tham số theo `printWidth`,
không giữ được kiểu "mỗi tham số một dòng" bên dưới. Style được kiểm tra bằng
**ESLint Stylistic** trong [eslint.config.mjs](eslint.config.mjs) (khối `houseStyle`):
không semicolon, single quote, indent 2, không trailing comma, dòng tối đa 120 ký tự,
tối đa 2 dòng trống liên tiếp. Xuống dòng tham số: một dòng hay mỗi tham số một dòng
đều được, miễn **nhất quán trong một lời gọi**. Prettier chỉ còn format JSON / Markdown /
YAML (xem `.prettierignore`). LF, UTF-8.

Dự án có **house style riêng** — code viết thưa và có nhịp, hãy viết tiếp đúng nhịp đó:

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

## 6. Trạng thái hiện tại (cập nhật 2026-11-29, sau Phase 15)

### Đã xong và chạy được

- Custom protocol `sao-audio://` + token + HTTP Range → seek được trên file lớn.
- Import nhiều file qua dialog, đọc metadata + ảnh nhúng. Một file hỏng không làm hỏng
  cả lượt import (`Promise.allSettled`).
- **Tìm ảnh bìa online có chấm điểm** (Phase 1): IPC `music:match-artwork` →
  `artworkLookupService` → trả `matched | multiple | not-found`. Bài hiện ngay khi import,
  ảnh tìm ở nền. `multiple` → nút "Choose artwork" mở `ArtworkPicker`. Lỗi mạng → "Retry".
- Ảnh online được tải ở main và trả về dạng data URL — CSP giữ nguyên.
- MusicBrainz client: rate limit 1100ms/request, retry 503 theo `Retry-After`, timeout.
- `audioService` singleton: play / pause / resume / seek / volume / mute, pub-sub state,
  `onEnded()` cho auto-next.
- Mọi IPC nhận `filePath` đều đi qua whitelist (`music:get-metadata` trước đây thì không).
- `npm run typecheck` sạch, `npm run lint` 0 error.

- **Thư viện được lưu** (Phase 2): `userData/library.json` + `userData/artwork/<sha1>.<ext>`.
  Mở app là thấy lại thư viện; bài có file bị mất hiện mờ + "File not found", bị bỏ qua khi
  next/prev/auto-next. Nút "Remove" xoá khỏi thư viện (không xoá file trên ổ đĩa).
  Kết quả tìm ảnh (`matched`, `not-found`, người dùng chọn / từ chối) được lưu lại — bài
  `pending` hoặc lỗi mạng sẽ được tìm tiếp ở lần mở app sau.
- **Phát nhạc đầy đủ** (Phase 4): hàng đợi kiểu Spotify (`upNext` của người dùng phát trước,
  sau đó tới ngữ cảnh thư viện), shuffle, repeat off/all/one, Previous > 3 giây về đầu bài,
  menu chuột phải (Play / Play next / Add to queue / Remove), panel hàng đợi (kéo thả hoặc
  Alt+↑/↓ để sắp xếp), phím tắt, Media Session (phím media + SMTC), nút taskbar Windows,
  tiêu đề cửa sổ theo bài. Mở lại app: khôi phục bài, vị trí, âm lượng, hàng đợi, chế độ —
  **không tự phát**.
- **Duyệt & import** (Phase 5): view Songs / Albums / Artists + trang chi tiết album, nghệ sĩ;
  tìm kiếm bỏ dấu tiếng Việt (Ctrl+F); sắp xếp (nhớ lựa chọn); đọc track / disc / năm /
  thể loại / album artist; import file, thư mục (đệ quy) hoặc kéo thả, có thanh tiến độ;
  tự đọc lại file bị sửa tag (so kích thước + thời điểm sửa) mỗi lần mở app;
  menu chuột phải có Go to album / Go to artist; quay lại bằng Alt+← hoặc nút Back chuột.
- **Playlist** (Phase 6): tạo / đổi tên / xoá, thêm bài (menu chuột phải → hộp thoại chọn hoặc
  tạo playlist), không thêm trùng, sắp xếp bằng kéo thả hoặc Alt+↑/↓, "Remove from this
  playlist", xuất / nhập .m3u8. **Liked Songs** (nút ♥ trên dòng, player bar, phím L).
  **Recently played + Most played**: một lượt nghe = nghe thật ≥ 30 giây (hoặc nửa bài ngắn),
  tua qua không tính. Mọi lượt import (kể cả M3U) đều kết thúc bằng tín hiệu "xong" từ main.
- **Tiếng Việt + Cài đặt** (Phase 9): toàn bộ giao diện, toast, hộp thoại hệ thống và nút taskbar có
  tiếng Việt / English; mặc định theo Windows (`app.getPreferredSystemLanguages`), đổi trong Cài đặt có hiệu
  lực ngay, nhớ trong `settings.json`. Trang Cài đặt: ngôn ngữ, bật / tắt tìm ảnh online (tắt → bài thiếu ảnh
  giữ `pending`, bật lại thì tìm tiếp), bảng phím tắt, thư mục dữ liệu, phiên bản. **Đổi ảnh bìa bằng file
  ảnh trên máy** (menu chuột phải, cả nhóm bài): nguồn `custom`, không bị ảnh nhúng / tìm online ghi đè.
- **Mở file + theo dõi thư mục** (Phase 10): double-click / "Open with" file nhạc → import vào thư viện và phát;
  chỉ chạy MỘT bản app. Thư mục theo dõi (Cài đặt): file mới tự thêm; đổi tên / dời được nhận ra bằng
  kích thước + thời điểm sửa (giữ playlist, lượt nghe, ảnh bìa); file biến mất chỉ ĐÁNH DẤU mất, không xoá
  (có thể ổ đĩa chưa cắm); bài người dùng đã xoá không tự quay lại. "Locate file…" cho bài mất — các bài dời
  cùng thư mục được tìm lại luôn.
- **Âm thanh** (Phase 11): chuyển bài gần như liền mạch (đo bằng sự kiện trình duyệt: khoảng 1 ms giữa `ended` và
  `playing`; CHƯA đo âm thanh thực ra loa, và MP3 vẫn còn khoảng đệm của bộ mã hoá). Cân bằng ReplayGain
  (tắt / theo bài / theo album), crossfade 0–12 giây, hẹn giờ tắt (15–60 phút hoặc hết bài này).
  Bài import trước Phase 11 được đọc lại tag một lần ở lần mở đầu tiên.
- **Đồng bộ online** (Phase 15): Cài đặt → Đồng bộ online (Backblaze B2 / S3). Bấm "Đồng bộ ngay" mới chạy; có
  tiến độ, dừng giữa chừng được. Bài tải về vào `Music/SAO Sync` (đổi được).
- **Sửa thông tin bài** (một / nhiều bài, chỉ trong thư viện, đọc lại tag không ghi đè), **lọc Nhạc / MV /
  YouTube**, **nhớ vị trí cửa sổ** (cả cửa sổ mini).
- **Link YouTube** (Phase 14): Import → "YouTube link…"; thành bài mang tên video (kênh = nghệ sĩ, ảnh thu nhỏ =
  ảnh bìa), nhãn YT, đổi tên / mở trên YouTube bằng chuột phải. Offline thì mờ và bị bỏ qua. Không gapless /
  crossfade / cân bằng, không xuất M3U. Không lấy được video cấm nhúng → lưu link, mở trên YouTube.
- **Video MV** (Phase 13): MP4 (H.264 / AAC) và WebM nằm chung thư viện, có nhãn MV; bấm phát thì mở màn hình
  đang phát; bấm hình = phát / tạm dừng, bấm đúp = toàn màn hình. MKV / AVI / WMV / MOV / FLV được báo chưa hỗ
  trợ lúc import. Codec hình không giải mã được → vẫn phát tiếng và có dòng cảnh báo.
- **Màn hình đang phát + lời** (Phase 12): bấm ảnh bìa hoặc phím N; lời đồng bộ chạy theo nhạc, bấm dòng để
  tua; nút toàn màn hình. Màn hình này là `role="region"`: `role="dialog"` làm mọi phím tắt bị tắt.
- **Thông báo + khay**: thông báo khi đổi bài chỉ lúc cửa sổ không focus (mặc định bật); thu xuống khay khi
  đóng (mặc định tắt).
- **Đổi nơi lưu dữ liệu** (Cài đặt → Dữ liệu): app khởi động lại rồi chép; chọn thư mục đã có đồ thì tạo thư
  mục con `SAO Music Data`; gỡ cài đặt không đụng tới. Ở `npm run dev`, khởi động lại làm dev server thoát →
  tự chạy lại `npm run dev`.
- Lưu ý khi dev: bản dev và bản cài đặt dùng chung userData → **chung khoá một-bản-app**. Đang mở bản cài
  đặt thì `npm run dev` sẽ thoát ngay.
- IPC: `library:get | import | import-folder | import-dropped | refresh | remove | set-artwork |
reject-artwork | choose-artwork`, `library:import-progress` (main → renderer),
  `settings:get | set`, `system:open-data-folder`, `library:sync | locate`, `folders:get | add | remove`,
  `files:take-opened`, `library:changed` + `files:opened` (main → renderer), `lyrics:get`, `data:choose | reset`,
  `links:add | set-duration | open`, `library:edit-songs`, `window:set-mini`, `sync:get-config | connect |
disconnect | choose-folder | run | cancel` + `sync:progress`,
  `playlists:get | create | rename | delete | add-songs | remove-song | move-song | export-m3u |
import-m3u`, `liked:set`, `stats:get | record-play | clear-recent`,
  `music:get-audio-source | match-artwork`, `playback:get | save` (invoke),
  `playback:save-on-exit`, `player:status` (renderer → main, send),
  `player:command` (main → renderer), `system:ping`.

### Bug / nợ kỹ thuật còn lại

1. ~~Rò rỉ `audioSources`~~ — đã sửa: cấp token mới thì xoá token cũ; xoá bài thì thu hồi
   quyền + token.
2. libraryService / playbackStateService có code ghi file riêng, viết trước `jsonStore` — nên
   chuyển sang `jsonStore` khi đụng tới.
3. ~~Ảnh bìa gửi dạng base64~~ — đã chuyển sang `sao-artwork://` (Phase 7).
4. ~~`App.tsx` 600 dòng inline style~~ — đã tách ở Phase 3.
5. Bài đã import trước Phase 3 vẫn giữ title có đuôi file (vd. `Lilac.mp3`) khi file không có
   tag title. Bài import mới thì đã bỏ đuôi. Sẽ hết khi có "làm mới metadata" (Phase 5).
6. (Phần ảnh bìa — đang tạm dừng) Picker có thể hiện "Possible match · 100%" cạnh
   "High match · 94%": `score` là % trên các trường _so được_, còn `high` cần ≥ 2 trường khớp.
   Bài không có artist/album chỉ khớp title vẫn ra 100%. Gây khó hiểu cho người dùng.
7. ~~Chưa có test tự động~~ — có unit + e2e từ Phase 7.
8. ```420 warning Prettier~~ — đã giải quyết: Prettier bỏ khỏi code TS/TSX, thay bằng
   rule ESLint Stylistic khớp house style. Lint hiện 0 warning.
   ```
9. Bài không có tag artist gần như luôn ra `multiple` — đúng theo thiết kế (không đủ thông
   tin để tự quyết), nhưng với thư viện tag kém thì người dùng phải chọn tay nhiều.
10. Cùng một tên bài import nhiều file sẽ gọi MusicBrainz nhiều lần — chưa cache theo query.

### ⚠ Chuỗi escape bị biến đổi khi ghi file (đã gặp ở Phase 6)

Khi ghi code qua công cụ (heredoc, sed, node -e, kể cả Edit tool), chuỗi escape nằm TRONG nội dung
gửi đi có thể bị diễn giải trước khi tới file: dấu gạch ngược + "u" + 4 chữ số hex trở thành ký
tự thật (vd. BOM vô hình), hai dấu gạch ngược bị gộp thành một, gạch ngược + "r" trong sed trở
thành ký tự xuống dòng. Hậu quả: regex sai lặng lẽ, ký tự vô hình lẫn vào code.

- Ký tự đặc biệt trong code: dùng `String.fromCharCode(0xfeff)` thay vì viết escape (xem m3uService).
- Sau khi ghi file có nhiều dấu gạch ngược: kiểm tra lại bằng Grep, đừng tin nội dung đã gửi.
- `npm run lint` bắt được ký tự lạ (no-irregular-whitespace) — luôn chạy.
- Script dài: viết ra file bằng Write tool rồi chạy, thay vì nhồi vào `node -e`.

### Windows: chữ hoa / thường của ổ đĩa (đã gặp ở Phase 7)

VS Code và Git Bash báo thư mục là `e:` (thường), PowerShell báo `E:`. Vitest khi đó nạp chính nó HAI
lần và mọi test lỗi "Cannot read properties of undefined (reading 'config')". `npm test` chạy qua
`scripts/vitest.mjs` để chuẩn hoá — đừng gọi thẳng `vitest`.

- NTFS giới hạn 1023 hard link mỗi file (đã vấp khi tạo thư viện giả lập 5.000 bài).

### Đóng gói / icon (đã gặp ở Phase 7)

- File .ico: ảnh 256px lưu PNG, các cỡ NHỎ HƠN phải là DIB (bitmap). ICO toàn PNG → Windows hiện icon
  mặc định chung chung cho .exe. `scripts/generate-icons.cjs` đã xử lý.
- `capturePage` trên cửa sổ `offscreen: true` lỗi "UnknownVizError" → dùng cửa sổ ẩn thường.
- Kiểm tra icon thật của file .exe: `app.getFileIcon(đường dẫn tuyệt đối)`.
- Chromium (Electron 44) KHÔNG phát được ALAC, AC-3, E-AC-3, DTS → `unsupportedCodecName` từ chối lúc
  import. Chưa thử với file ALAC thật (máy không có encoder).
- Installer chưa ký số → Windows SmartScreen cảnh báo lần đầu chạy.

### Kiểm thử tự động UI (đã dùng ở Phase 3–6)

- Build (`npx electron-vite build`) rồi chạy `electron <script>.cjs`: script gọi
  `app.setPath('userData', <bản sao>)` rồi `require('out/main/index.js')`, sau đó điều khiển
  cửa sổ qua `webContents.executeJavaScript` / `sendInputEvent` (phím, chuột phải thật).
  **Luôn dùng BẢN SAO userData** — không ghi vào thư viện thật của người dùng.
- Harness đặt `SAO_DISABLE_ONLINE_ARTWORK=1`: e2e KHÔNG gọi MusicBrainz. Trước đây kết quả tìm ảnh về
  ngẫu nhiên → nút "Choose artwork" hiện giữa chừng → click trượt vào nó, mở hộp chọn ảnh (Phase 8).
- `clickRow` / `rightClickRow` bấm vào chữ tên bài và kiểm tra phần tử dưới con trỏ trước khi bấm —
  click trượt sẽ báo rõ bị che bởi phần tử nào.
- `capturePage` trả về **khung hình cũ** khi cửa sổ bị che → gọi `setBackgroundThrottling(false)`,
  `setAlwaysOnTop(true)`, `focus()`, `invalidate()` rồi chờ ~500ms trước khi chụp.
- `focus()` cửa sổ làm ContextMenu đóng (đóng khi `blur` là thiết kế có chủ đích).
- Dữ liệu test có tag thật: lấy phần âm thanh của một MP3 có sẵn, bỏ tag cũ, ghi ID3v2.3 tự tạo
  (frame TIT2 / TPE1 / TPE2 / TALB / TRCK / TPOS / TYER / TCON, UTF-16 + BOM). Hộp thoại chọn
  file / thư mục: thay `dialog.showOpenDialog` trong script test (không điều khiển được dialog thật).
- `scrollIntoView` phát sự kiện scroll ở khung hình sau → nếu click chuột phải ngay, ContextMenu
  mở rồi bị scroll đóng. Chờ ~400ms sau khi cuộn.
- Test lượt nghe: tăng playbackRate lên 4 (patch `HTMLMediaElement.prototype.play`) — bộ đếm
  tính theo thời gian BÀI nên 30 giây bài ≈ 8 giây thật.
- File mẫu cắt ngắn giữ header thời lượng của file gốc (292 giây cho ~25 giây âm thanh): tua quá
  phần dữ liệu thật → lỗi code=2. Đó là lỗi của dữ liệu mẫu, không phải của app (đã kiểm chứng).
- Hiện có: 188 unit test (`npm test`), 300 kiểm tra e2e trong 14 kịch bản (`npm run test:e2e`).
- Harness đặt thư mục `music` vào thư mục tạm: test không được ghi vào Music thật.
- `npm run dev` chỉ nạp lại giao diện: sửa `src/main` hoặc preload thì phải TẮT và chạy lại (người dùng từng gặp
  "Không lưu được link" vì phiên dev cũ chưa có IPC mới).
- E2E chạy cửa sổ THẬT: đã gặp vài lần menu tự đóng / kịch bản lỗi ngẫu nhiên, chạy lại thì qua. Chưa tái hiện
  được khi gắn đầu dò; nghi do chuột / bàn phím đang dùng trên máy lọt vào cửa sổ test → nên để máy yên khi chạy.
- `options.startupFiles` (harness) giả lập double-click lúc app chưa mở; `t.openWithSecondInstance` chạy tiến
  trình Electron thứ hai thật.
  hiện nằm ngoài repo — chuyển thành Vitest / Playwright ở Phase 7.

### Kiến thức về music-metadata v13 (đã kiểm chứng)

- Field đổi tên so với tài liệu cũ: `common.trackNumber`, `common.discNumber`, `common.albumArtist`,
  `common.genres` (mảng) — không còn `track.no` / `disk.no` / `albumartist` / `genre`.
- File có đuôi .mp3 nhưng nội dung rác: `parseFile` **không ném lỗi**, trả `format: {}`.
  `metadataService` tự từ chối khi không có codec / sampleRate / duration.
- File không phải âm thanh hẳn (vd. .jpg): ném "Failed to determine audio format".
- Script Node ngoài repo import được bằng đường dẫn tuyệt đối `node_modules/music-metadata/lib/index.js`.

### Kiến thức về MusicBrainz / Cover Art Archive (đã kiểm chứng, đừng học lại)

- Search recording **đã trả kèm** `releases[]` cùng `release-group.id`, `primary-type`,
  `secondary-types` → không cần gọi lookup từng recording.
- Bài nổi tiếng có **hàng trăm recording cùng score 100** (live, remaster…), và tập kết quả
  trả về **thay đổi giữa các lần gọi**. Vì vậy query dùng `+field:` cho điều kiện bắt buộc
  và `release:"…"` / `dur:[a TO b]` (mili-giây) không dấu `+` để **boost**. Bỏ boost là bản
  studio thường không lọt vào top 25.
- Lucene xếp "Yesterday Yesterday" cao hơn "Yesterday" → không được cắt top-N theo score MB
  trước khi chấm điểm bằng `artworkMatchingService`.
- Nhiều recording cùng trỏ về một release-group = cùng ảnh bìa. Khi xét "người thắng rõ
  ràng" và khi hiện picker, gộp theo release-group (`isSameReleaseGroup`).
- MusicBrainz trả **503 kèm `Retry-After: 1`** khá thường xuyên dù đã giữ 1 req/giây.
- Cover Art Archive: `/release/{id}/front-500` hoặc `/release-group/{id}/front-500`;
  `fetch` tự follow redirect; 404 = không có ảnh (không phải lỗi); ảnh ~20–60KB; 1.5–3s.

---

## 7. Roadmap

### Phase 0 — Dọn nền ✅

- [x] `git init`, commit baseline (+ `.gitattributes` giữ LF)
- [x] Xoá block test MusicBrainz trong `app.whenReady`
- [x] Xoá `components/Versions.tsx`, sửa `<title>` thành "SAO Music Player"
- [x] Viết lại README theo đúng dự án

### Phase 1 — Hoàn thiện artwork matching ✅ (TẠM DỪNG phát triển thêm — 2026-11-28)

> Theo yêu cầu: không phát triển thêm tính năng tìm ảnh online cho tới khi được mở lại.
> Chỉ được sửa phần này khi cần tích hợp với tính năng khác (vd. lưu kết quả vào library).

- [x] `fetchCoverArt()` — tải ảnh ở main, trả data URL (release → fallback release-group)
- [x] Candidate lấy `releaseId` + `releaseGroupId` thẳng từ search result
- [x] IPC `music:match-artwork(filePath)` → `artworkLookupService.lookupArtwork()`
- [x] UI `ArtworkPicker`: ảnh, album, artist, duration, % khớp, confidence
- [x] Bỏ `searchOnlineArtwork` / `music:search-online-artwork` cũ
- [x] Retry 503, timeout, escape `"` trong query, boost album + duration
- [x] **Kiểm tra tay trên UI** với thư viện nhạc thật (picker, retry, chọn / từ chối) — người dùng xác nhận đạt 2026-11-28

### Phase 2 — Persistence ✅

- [x] Lưu library vào `app.getPath('userData')/library.json` (ghi atomic: file tạm → rename,
      hàng đợi ghi nối tiếp; file hỏng được đổi tên `.corrupt-<ts>` rồi bắt đầu trống)
- [x] Khi khởi động: load lại, kiểm tra file còn tồn tại, add path vào `authorizedAudioFiles`
- [x] Cache ảnh bìa ra file riêng theo hash nội dung, **không** nhét base64 vào JSON
- [x] Xoá bài khỏi library; dọn cache ảnh mồ côi
- [x] Lưu kết quả tìm ảnh online / lựa chọn của người dùng
- [x] **Kiểm tra tay trên UI**: import → đóng app → mở lại; đổi tên 1 file rồi mở lại — người dùng xác nhận đạt 2026-11-28

### Phase 3 — Refactor UI + layout mới ✅

Nền móng cho mọi phase sau: các view Album / Artist / Playlist cần có chỗ đặt.

- [x] Layout 3 vùng: sidebar điều hướng · nội dung chính · now-playing bar cố định dưới cùng
- [x] Tách `App.tsx` thành component: `Sidebar`, `SongList`, `SongRow`, `PlayerBar`,
      `LibraryToolbar`, `ArtworkPicker`
- [x] Tách state ra hook: `useLibrary` (thư viện + tìm ảnh), `usePlayer` (phát nhạc)
- [x] Inline style → CSS theo theme SAO, dùng CSS variables cho bảng màu
- [x] Fix re-render: `timeupdate` bắn state ~4 lần/giây làm re-render cả danh sách —
      chỉ `PlayerBar` được subscribe thời gian phát
- [x] Danh sách bài dạng bảng gọn (ảnh nhỏ · title · artist · album · thời lượng)
      thay cho card lớn
- [x] Hiện lỗi cho người dùng (toast) thay vì chỉ `console.error`
- [x] **Kiểm tra tay trên UI** — người dùng xác nhận đạt 2026-11-28

### Phase 4 — Phát nhạc đầy đủ ✅

- [x] Hàng đợi thật: "Play next", "Add to queue", xem / sắp xếp lại hàng đợi
- [x] Shuffle, repeat one / repeat all
- [x] "Previous" quay về đầu bài nếu đã phát > 3 giây
- [x] Nhớ trạng thái khi mở lại app: bài đang phát, vị trí, âm lượng, hàng đợi, shuffle/repeat
- [x] Phím tắt trong app (Space, ←/→ tua, Ctrl+←/→ đổi bài…)
- [x] Phím media hệ thống + SMTC trên Windows + nút thumbar trên taskbar
- [x] **Kiểm tra tay** (người dùng xác nhận đạt 2026-11-29): phím media thật trên bàn phím / tai nghe, bảng media của Windows (SMTC),
      nút trên taskbar — tự động chỉ kiểm được là code chạy không lỗi, chưa nhìn thấy tận mắt

### Phase 5 — Duyệt & import ✅

- [x] Đọc thêm tag: track number, disc number, year, genre, album artist
- [x] Tìm kiếm (title / artist / album) + sắp xếp
- [x] View Albums (lưới ảnh bìa → danh sách bài theo thứ tự track) và Artists
- [x] Import cả thư mục (quét đệ quy) + kéo thả file / thư mục vào cửa sổ
- [x] Làm mới metadata khi file nhạc bị sửa tag bên ngoài
- [x] **Kiểm tra tay** (người dùng xác nhận đạt 2026-11-29): kéo thả thật từ File Explorer, hộp thoại chọn thư mục thật, import thư
      mục lớn (vài nghìn bài) — tự động chỉ thử được với 6 bài mẫu và dialog giả lập

### Phase 6 — Playlist ✅

- [x] Tạo / đổi tên / xoá playlist; thêm / bỏ / sắp xếp lại bài
- [x] Yêu thích (Liked songs)
- [x] Nghe gần đây + đếm số lần phát
- [x] Lưu playlist trong userData (main sở hữu, giống library — xem mục 4)
- [x] Import / export M3U (.m3u8, UTF-8, đường dẫn tuyệt đối)
- [x] **Kiểm tra tay** (người dùng xác nhận đạt 2026-11-28): hộp thoại lưu / mở file M3U thật; mở file .m3u8 đã xuất bằng VLC hoặc
      foobar2000 — tự động chỉ kiểm được nội dung file

### Phase 7 — Chất lượng & phát hành ✅

- [x] Vitest: 105 unit test (`npm test`) — queue, tìm kiếm / sắp xếp, lượt nghe, M3U, libraryService,
      playlist / stats, chấm điểm ảnh bìa, quét thư mục, trạng thái phát, protocol ảnh
- [x] E2E trong repo: 68 kiểm tra trên app thật, nhạc mẫu tự sinh (`npm run test:e2e`)
- [x] Fix revoke `audioSources` khi đổi bài
- [x] Hiệu năng thư viện lớn: danh sách ảo, ảnh bìa qua `sao-artwork://`, cache tìm kiếm, một lần
      stat mỗi file (5.000 bài: 3,9 s → 0,8 s; 193 MB → 2,2 MB; cuộn 35 → 60 fps)
- [x] Kiểm chứng codec: ALAC / AC-3 / E-AC-3 / DTS bị từ chối lúc import kèm lý do (chưa thử file ALAC
      thật); file rác có đuôi nhạc bị từ chối từ Phase 5
- [x] Icon + branding: `build/icon.svg` → PNG / ICO; appId `com.sao.musicplayer`, productName
      "SAO Music Player", thư mục dữ liệu cố định
- [x] `npm run build:win` ra installer (~116 MB, app.asar 2 MB) — bản đóng gói chạy thử OK, icon đúng
- [x] Bỏ `electron-updater`: không dùng trong code, không có máy chủ cập nhật (URL example.com).
      Muốn tự cập nhật sau này: cần máy chủ phát hành + ký số code.
- [ ] **Quyết định của người dùng**: `author` trong package.json (đang là "example.com") — Windows hiện
      làm "Publisher" trong Programs. Ký số code (bỏ cảnh báo SmartScreen) cần chứng chỉ trả phí.
- [x] **Kiểm tra tay** (người dùng xác nhận đạt 2026-11-29): cài installer thật, mở app từ Start menu, gỡ cài đặt (thư viện phải còn)

### Phase 8 — Chọn nhiều bài ✅

Thiếu tính năng này thì mọi thao tác trên thư viện lớn phải lặp lại từng bài.

- [x] Ctrl + click chọn / bỏ chọn, Shift + click chọn một dải, Ctrl + A chọn hết, Esc bỏ chọn
      (click thường vẫn là phát — giữ thói quen đã có)
- [x] Thanh thao tác khi đang chọn: Play, Play next, Add to queue, Add to playlist, Like, Remove
- [x] Menu chuột phải áp dụng cho cả nhóm đang chọn
- [x] Kéo các bài đang chọn thả vào playlist ở thanh bên trái
- [x] Xoá nhiều bài khỏi thư viện có hộp xác nhận
- [x] **Kiểm tra tay** (người dùng xác nhận đạt 2026-11-29): kéo thả THẬT bằng chuột vào playlist ở thanh bên trái (e2e chỉ giả lập được
      sự kiện kéo thả, không kéo bằng chuột thật được)

### Phase 9 — Giao diện tiếng Việt + Cài đặt ✅

- [x] Đa ngôn ngữ (Tiếng Việt / English), mặc định theo ngôn ngữ hệ điều hành
- [x] Trang Cài đặt: ngôn ngữ, bật / tắt tìm ảnh bìa online, phím tắt, thư mục dữ liệu
      ("thư mục nhạc theo dõi" chuyển sang Phase 10 — cùng tính năng theo dõi thư mục)
- [x] Tự đặt ảnh bìa từ file ảnh trên máy (một bài hoặc cả nhóm đang chọn)
- [x] **Kiểm tra tay** (người dùng xác nhận đạt 2026-11-29): Windows đặt tiếng Việt → app mở bằng tiếng Việt; hộp thoại chọn ảnh thật; tooltip
      nút taskbar đổi theo ngôn ngữ; đọc lại toàn bộ câu chữ tiếng Việt (giọng văn, chỗ bị cắt chữ)

### Phase 10 — Mở file bằng app + theo dõi thư mục nhạc ✅

- [x] Đăng ký mở file nhạc (double-click / "Open with") — `fileAssociations` trong electron-builder.yml;
      chỉ chạy một bản app, file mở thêm được chuyển vào bản đang chạy
- [x] Theo dõi thư mục nhạc: bài mới tự vào thư viện, đổi tên / dời tự cập nhật, file mất được đánh dấu
      (+ mục "Thư mục nhạc theo dõi" trong trang Cài đặt)
- [x] Tìm lại file bị mất (chỉ đường dẫn mới, giữ playlist / lượt nghe / ảnh bìa)
- [x] **Kiểm tra tay** (người dùng xác nhận đạt 2026-11-29): cài installer MỚI rồi double-click / "Open with" file nhạc trong Explorer; gỡ cài đặt
      xem liên kết file được trả lại. (Tài liệu electron-builder ghi liên kết file cần `perMachine`; template
      NSIS cho thấy cài theo người dùng vẫn đăng ký được — CHƯA kiểm chứng.) Thêm: theo dõi thư mục trên ổ
      USB rồi rút ra / cắm lại

### Phase 11 — Âm thanh: gapless + cân bằng âm lượng ✅

- [x] Phát liền mạch giữa các bài (gần như liền mạch — hai thẻ `<audio>`, không chính xác tới từng mẫu)
- [x] Cân bằng âm lượng theo tag ReplayGain (trong Cài đặt)
- [x] Crossfade tuỳ chọn, hẹn giờ tắt
- [x] **Kiểm tra tay** (người dùng xác nhận đạt 2026-11-29) bằng TAI: album nối liền (live / concept album) với file MP3 và FLAC thật; crossfade nghe
      mượt; bật cân bằng với thư viện có tag ReplayGain; hẹn giờ tắt khi cửa sổ thu nhỏ lâu

### Phase 12 — Lời bài hát + màn hình đang phát ✅

- [x] Lời bài hát nhúng trong file và file `.lrc` cạnh file nhạc; lời đồng bộ chạy theo thời gian
- [x] Màn hình "đang phát" toàn màn hình (ảnh bìa lớn, lời bài hát)
- [x] Thông báo Windows khi đổi bài, thu nhỏ xuống khay hệ thống
- [x] Đổi nơi lưu dữ liệu trong Cài đặt
- [x] **Kiểm tra tay** (người dùng xác nhận đạt 2026-11-29, bản cài đặt): thông báo Windows hiện thật; biểu tượng và menu khay; toàn màn hình;
      lời với file nhạc thật; đổi nơi lưu sang ổ khác rồi mở lại; rút ổ đó và mở app (phải hỏi)

### Phase 13 — Phát video MV (desktop) ✅

- [x] Import MP4 / WebM vào chung thư viện; định dạng video khác được báo lúc import
- [x] Video hiện ở màn hình "Đang phát", có toàn màn hình; gapless / crossfade chỉ áp cho file âm thanh
- [x] `sao-audio://` đọc theo luồng (đã thử phát + tua file 300 MB)
- [ ] **Kiểm tra tay** với MV THẬT: tiếng hình khớp, tua file lớn, bấm đúp ra toàn màn hình, MV H.265 (nếu có)
      thì hiện hình hoặc cảnh báo; thu xuống khay khi đang phát MV

### Phase 14 — Link YouTube thành bài trong thư viện ✅

- [x] Dán link → bài mang tên video, nằm chung thư viện / playlist / hàng đợi
- [x] Phát bằng trình phát chính thức (đã thử với YouTube thật: video công khai phát được)
- [x] Cửa sổ mini: chuyển sang app khác video vẫn phát
- [ ] **Kiểm tra tay**: bấm sang VS Code THẬT khi link đang phát; MV hay nghe (video nào bị cấm nhúng thì phải thấy thông báo và nút mở YouTube);
      quảng cáo hiển thị bình thường; nghe được tiếng; thu nhỏ cửa sổ thì tạm dừng; bản cài đặt chạy được

### Phase 15 — Đồng bộ online (desktop) ✅ (B2 thật: đã tải LÊN được; chiều tải VỀ chưa thử)

- [x] Tải lên / tải về, danh sách bài là một file trong kho; xoá ở một máy KHÔNG xoá máy kia
- [x] Online là phần thêm; khoá mã hoá bằng `safeStorage`; chỉ kho riêng
- [x] Sửa thông tin file, lọc theo loại, nhớ vị trí cửa sổ (làm cùng đợt)
- [x] Backblaze B2 thật: kết nối bằng khoá một kho, tải lên, thấy file trong kho (người dùng xác nhận 2026-11-29)
- [ ] **Kiểm tra tay**: đồng bộ
      hai máy hoặc hai thư mục dữ liệu; file MV lớn; mất mạng giữa chừng

### Phase 16 — App điện thoại Android

- [ ] Tách phần dùng chung (type, i18n, hàng đợi, tìm kiếm, giao thức đồng bộ) khỏi code Electron
- [ ] App Android (điện thoại của người dùng là Android): phát nhạc / video, phát nền, đồng bộ, tuỳ chọn chỉ Wi-Fi

### Để sau (chưa xếp phase)

Equalizer, tốc độ phát, smart playlist, chấm sao, sửa tag trong app, tìm bài trùng, xem theo
thể loại / năm, Last.fm scrobble, Discord Rich Presence, chế độ sáng / tối, tự khởi động cùng Windows,
tự cập nhật, mini player.

## 8. Definition of done cho mỗi task

1. `npm run typecheck` sạch.
2. `npm run lint` **0 error, 0 warning**.
3. Chạy `npm run dev` và thao tác thật trên UI — không chỉ dựa vào typecheck.
4. Không phá bất kỳ invariant nào ở mục 4.
5. Nếu đụng tới một Phase trong Roadmap, tick checklist và cập nhật mục 6.
