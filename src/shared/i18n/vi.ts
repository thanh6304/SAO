import type { Messages } from './index'

// ========================================
// TIẾNG VIỆT
// Kiểu Messages lấy từ en.ts → thiếu / thừa khoá là typecheck báo lỗi.
// Tiếng Việt không có số nhiều: "1 bài", "5 bài".
// ========================================

export const vi: Messages = {
  language: {
    name: 'Tiếng Việt',
    code: 'vi'
  },

  common: {
    play: 'Phát',
    pause: 'Tạm dừng',
    shuffle: 'Trộn bài',
    cancel: 'Huỷ',
    create: 'Tạo',
    save: 'Lưu',
    delete: 'Xoá',
    remove: 'Xoá',
    clear: 'Xoá hết',
    back: 'Quay lại',
    backShortcut: 'Quay lại (Alt + ←)',
    dismiss: 'Đóng thông báo',
    clearSearch: 'Xoá nội dung tìm',
    unknownArtist: 'Không rõ nghệ sĩ',
    unknownAlbum: 'Không rõ album',
    unknownDuration: 'Không rõ',
    name: 'Tên'
  },

  count: {
    songs: (n) => `${n} bài`,
    albums: (n) => `${n} album`,
    artists: (n) => `${n} nghệ sĩ`,
    plays: (n) => `${n} lượt nghe`,
    totalDuration: (hours, minutes) =>
      hours === 0 ? `${minutes} phút` : minutes === 0 ? `${hours} giờ` : `${hours} giờ ${minutes} phút`
  },

  nav: {
    library: 'Thư viện',
    songs: 'Bài hát',
    albums: 'Album',
    artists: 'Nghệ sĩ',
    playlists: 'Playlist',
    likedSongs: 'Bài hát đã thích',
    recentlyPlayed: 'Nghe gần đây',
    settings: 'Cài đặt',
    newPlaylist: 'Playlist mới',
    newPlaylistMenu: 'Playlist mới…',
    importPlaylistMenu: 'Nhập playlist (.m3u)…',
    mainNavigation: 'Điều hướng chính',
    scanning: (found) => `Đang quét… đã thấy ${found} file`,
    importing: (done, total) => `Đang nhập ${done} / ${total}`
  },

  player: {
    label: 'Trình phát',
    nothingPlaying: 'Chưa phát bài nào',
    pickASong: 'Chọn một bài để bắt đầu nghe',
    seek: 'Tua',
    seekValue: (current, total) => `${current} / ${total}`,
    volume: 'Âm lượng',
    mute: 'Tắt tiếng',
    unmute: 'Bật tiếng',
    previous: 'Bài trước',
    previousTitle: 'Bài trước (Ctrl + ←)',
    next: 'Bài tiếp theo',
    nextTitle: 'Bài tiếp theo (Ctrl + →)',
    playTitle: 'Phát (Space)',
    pauseTitle: 'Tạm dừng (Space)',
    shuffleTitle: (on) => `Trộn bài: ${on ? 'bật' : 'tắt'} (S)`,
    repeatOff: 'Lặp lại: tắt',
    repeatAll: 'Lặp lại: tất cả',
    repeatOne: 'Lặp lại: một bài',
    queue: 'Hàng đợi',
    queueTitle: 'Hàng đợi (Q)',
    sleepTimer: 'Hẹn giờ tắt',
    sleepMinutesLeft: (n) => `Hẹn giờ tắt: còn ${n} phút`,
    sleepAtTrackEnd: 'Hẹn giờ tắt: khi hết bài này',
    sleepOff: 'Tắt hẹn giờ',
    sleepIn: (n) => `Dừng sau ${n} phút`,
    sleepAfterSong: 'Dừng khi hết bài này',
    like: 'Thêm vào Bài hát đã thích',
    unlike: 'Bỏ khỏi Bài hát đã thích',
    likeTitle: (liked) => `${liked ? 'Bỏ khỏi' : 'Thêm vào'} Bài hát đã thích (L)`
  },

  queue: {
    title: 'Hàng đợi',
    close: 'Đóng hàng đợi',
    closeTitle: 'Đóng (Q)',
    nowPlaying: 'Đang phát',
    nothingPlaying: 'Chưa phát bài nào',
    nextInQueue: 'Tiếp theo trong hàng đợi',
    emptyHint: 'Chuột phải vào một bài và chọn “Phát tiếp theo” hoặc “Thêm vào hàng đợi”.',
    nextFromLibrary: (shuffled) => `Tiếp theo từ thư viện${shuffled ? ' · đang trộn' : ''}`,
    endOfLibrary: 'Hết thư viện.',
    playToStart: 'Phát một bài để bắt đầu.',
    dragHint: 'Kéo để sắp xếp (hoặc Alt + ↑ / ↓)',
    removeFromQueue: 'Bỏ khỏi hàng đợi',
    removeSong: (title) => `Bỏ ${title} khỏi hàng đợi`,
    playSong: (title) => `Phát ${title}`
  },

  songList: {
    label: 'Bài hát',
    columnTitle: 'Tên bài',
    columnAlbum: 'Album',
    columnTime: 'Thời lượng',
    columnPlayed: 'Đã nghe',
    columnPlays: 'Lượt nghe',
    playSong: (title) => `Phát ${title}`,
    pauseSong: (title) => `Tạm dừng ${title}`,
    missingSong: (title) => `${title} — không tìm thấy file`,
    fileNotFound: 'Không tìm thấy file',
    video: 'Video bài hát',
    likeSong: (title) => `Thêm ${title} vào Bài hát đã thích`,
    unlikeSong: (title) => `Bỏ ${title} khỏi Bài hát đã thích`,
    moreOptions: 'Tuỳ chọn khác',
    moreOptionsFor: (title) => `Tuỳ chọn khác cho ${title}`,
    chooseArtwork: (count) => `Chọn ảnh bìa (${count})`,
    retryArtwork: 'Tìm lại ảnh bìa'
  },

  menu: {
    playNext: 'Phát tiếp theo',
    addToQueue: 'Thêm vào hàng đợi',
    addToLiked: 'Thêm vào Bài hát đã thích',
    removeFromLiked: 'Bỏ khỏi Bài hát đã thích',
    addToPlaylist: 'Thêm vào playlist…',
    removeFromThisPlaylist: 'Bỏ khỏi playlist này',
    changeArtwork: 'Đổi ảnh bìa…',
    goToAlbum: 'Đến album',
    goToArtist: 'Đến nghệ sĩ',
    removeFromLibrary: 'Xoá khỏi thư viện',
    locateFile: 'Tìm lại file…',
    playSongs: (n) => `Phát ${n} bài`,
    changeArtworkMany: (n) => `Đổi ảnh bìa cho ${n} bài…`,
    removeSongsFromLibrary: (n) => `Xoá ${n} bài khỏi thư viện…`
  },

  selection: {
    selected: (n) => `Đã chọn ${n}`,
    toolbar: (n) => `Đã chọn ${n} bài`,
    play: 'Phát',
    playNext: 'Phát tiếp theo',
    queue: 'Hàng đợi',
    addToPlaylist: 'Thêm vào playlist',
    like: 'Thích',
    unlike: 'Bỏ thích',
    removeFromPlaylist: 'Bỏ khỏi playlist',
    removeFromLibrary: 'Xoá khỏi thư viện',
    removeSelected: 'Xoá các bài đã chọn khỏi thư viện',
    clear: 'Bỏ chọn',
    clearTitle: 'Bỏ chọn (Esc)'
  },

  songs: {
    title: 'Bài hát',
    searchPlaceholder: 'Tìm bài hát, nghệ sĩ, album',
    filtered: (shown, total) => `${shown} / ${total} bài`,
    sortBy: 'Sắp xếp theo',
    ascending: 'Tăng dần',
    descending: 'Giảm dần',
    sortAscending: 'Sắp xếp tăng dần',
    sortDescending: 'Sắp xếp giảm dần',
    loading: 'Đang tải thư viện…',
    emptyTitle: 'Thư viện đang trống',
    emptyHint: 'Nhập file nhạc hoặc cả thư mục — hoặc kéo thả vào cửa sổ này. Nhạc phát thẳng từ ổ đĩa của bạn, không tải lên đâu cả.',
    importFiles: 'Nhập file',
    importFolder: 'Nhập thư mục',
    noMatch: (query) => `Không có bài nào khớp “${query}”.`
  },

  sort: {
    added: 'Ngày thêm',
    title: 'Tên bài',
    artist: 'Nghệ sĩ',
    album: 'Album',
    year: 'Năm',
    duration: 'Thời lượng'
  },

  youtube: {
    player: 'Trình phát YouTube',
    badge: 'Link YouTube (cần Internet)',
    addTitle: 'Thêm link YouTube',
    linkLabel: 'Link',
    save: 'Lưu',
    added: (title) => `Đã lưu “${title}”.`,
    exists: (title) => `“${title}” đã có trong thư viện.`,
    savedRestricted: 'Đã lưu, nhưng chủ video không cho phát ngoài YouTube. Hãy mở trên YouTube.',
    invalidLink: 'Đây không phải link video YouTube.',
    notFound: 'Video không tồn tại hoặc đang để riêng tư.',
    offline: 'Không kết nối được YouTube. Hãy kiểm tra mạng.',
    offlineRow: 'Đang offline',
    addFailed: 'Không lưu được link.',
    openOnYouTube: 'Mở trên YouTube',
    embedBlocked: 'Chủ video không cho phát ngoài YouTube.',
    notAvailable: 'Video này không còn nữa.',
    playerError: 'YouTube không phát được video này.'
  },

  edit: {
    menu: 'Sửa thông tin…',
    menuMany: (n) => `Sửa thông tin ${n} bài…`,
    title: 'Sửa thông tin bài',
    titleMany: (n) => `Sửa thông tin ${n} bài`,
    songName: 'Tên bài',
    artistName: 'Nghệ sĩ',
    albumName: 'Album',
    keep: 'Giữ nguyên',
    hint: 'Chỉ đổi trong thư viện của app, file không bị sửa.',
    failed: 'Không lưu được thông tin.'
  },

  kinds: {
    label: 'Loại bài',
    all: 'Tất cả',
    audio: 'Nhạc',
    video: 'MV',
    youtube: 'YouTube'
  },

  importButton: {
    link: 'Link YouTube…',
    import: 'Nhập',
    importing: 'Đang nhập…',
    files: 'Nhập file…',
    folder: 'Nhập thư mục…'
  },

  dropOverlay: {
    title: 'Thả để nhập',
    hint: 'File nhạc, video hoặc cả thư mục'
  },

  albums: {
    title: 'Album',
    search: 'Tìm album',
    empty: 'Chưa có album nào — hãy nhập nhạc trước.',
    noMatch: (query) => `Không có album nào khớp “${query}”.`,
    eyebrow: 'Album',
    notFound: 'Không tìm thấy album',
    notFoundHint: 'Album này không còn trong thư viện.',
    open: (name) => `Mở album ${name}`,
    play: (name) => `Phát album ${name}`
  },

  artists: {
    title: 'Nghệ sĩ',
    search: 'Tìm nghệ sĩ',
    empty: 'Chưa có nghệ sĩ nào — hãy nhập nhạc trước.',
    noMatch: (query) => `Không có nghệ sĩ nào khớp “${query}”.`,
    eyebrow: 'Nghệ sĩ',
    notFound: 'Không tìm thấy nghệ sĩ',
    notFoundHint: 'Nghệ sĩ này không còn trong thư viện.',
    open: (name) => `Mở nghệ sĩ ${name}`,
    albumsSection: 'Album',
    songsSection: 'Bài hát'
  },

  playlist: {
    eyebrow: 'Playlist',
    notFound: 'Không tìm thấy playlist',
    notFoundHint: 'Playlist này không còn tồn tại.',
    empty: 'Playlist trống',
    emptyHint: 'Chuột phải vào bài bất kỳ và chọn “Thêm vào playlist…” để thêm vào đây.',
    reorderHint: 'Kéo bài (hoặc Alt + ↑ / ↓) để sắp xếp',
    rename: 'Đổi tên playlist',
    renameTitle: 'Đổi tên',
    export: 'Xuất playlist ra M3U',
    exportTitle: 'Xuất ra .m3u8',
    delete: 'Xoá playlist',
    deleteTitle: 'Xoá',
    defaultName: (n) => `Playlist của tôi #${n}`
  },

  liked: {
    title: 'Bài hát đã thích',
    empty: 'Bài bạn thích sẽ hiện ở đây. Bấm ♥ cạnh bài bất kỳ, hoặc nhấn L khi đang phát.'
  },

  recent: {
    eyebrow: 'Lịch sử',
    title: 'Nghe gần đây',
    subtitle: (n) => `${n} bài đã nghe gần đây`,
    clear: 'Xoá lịch sử',
    empty: 'Bài bạn nghe ít nhất 30 giây sẽ hiện ở đây.',
    mostPlayed: 'Nghe nhiều nhất',
    justNow: 'Vừa xong',
    minutesAgo: (n) => `${n} phút trước`,
    hoursAgo: (n) => `${n} giờ trước`,
    yesterday: 'Hôm qua',
    daysAgo: (n) => `${n} ngày trước`
  },

  dialogs: {
    newPlaylist: 'Playlist mới',
    renamePlaylist: 'Đổi tên playlist',
    deletePlaylist: 'Xoá playlist?',
    deletePlaylistMessage: (name) => `“${name}” sẽ bị xoá. Các bài vẫn còn trong thư viện.`,
    removeSongs: (n) => `Xoá ${n} bài?`,
    removeSongsMessage: 'Các bài sẽ bị xoá khỏi thư viện, playlist và lịch sử nghe. File trên ổ đĩa vẫn giữ nguyên.',
    addToPlaylist: (n) => (n === 1 ? 'Thêm vào playlist' : `Thêm ${n} bài vào playlist`),
    newPlaylistName: 'Tên playlist mới',
    noPlaylists: 'Bạn chưa có playlist nào — hãy tạo ở trên.'
  },

  artwork: {
    chooseTitle: 'Chọn ảnh bìa album',
    chooseSubtitle: (title, artist) => `${title} — ${artist}. Có vài bản phát hành giống nhau; hãy chọn đúng bản.`,
    noneOfThese: 'Không phải bản nào',
    decideLater: 'Để sau',
    useFrom: (album, artist) => `Dùng ảnh bìa của ${album} — ${artist}`,
    high: 'Khớp cao',
    medium: 'Có thể khớp',
    low: 'Khớp thấp'
  },

  toast: {
    importRunning: 'Đang có một lượt nhập chạy rồi.',
    added: (n) => `Đã thêm ${n} bài vào thư viện.`,
    failed: (n, files) => `${n} file không nhập được: ${files}`,
    unsupported: (n, files) => `${n} file có định dạng trình phát chưa hỗ trợ: ${files}`,
    truncated: 'Thư mục có quá nhiều file — chỉ nhập 50.000 file đầu tiên.',
    alreadyInLibrary: 'Các bài này đã có trong thư viện.',
    importFailed: 'Nhập thất bại. Hãy thử lại.',
    andMore: (shown, rest) => `${shown} và ${rest} file khác`,
    libraryLoadFailed: 'Không tải được thư viện nhạc.',
    removed: (n) => `Đã xoá ${n} bài khỏi thư viện.`,
    removeFailed: () => 'Không xoá được bài.',
    artworkSaveFailed: 'Không lưu được ảnh bìa đã chọn.',
    artworkChanged: (n) => (n === 1 ? 'Đã đổi ảnh bìa.' : `Đã đổi ảnh bìa cho ${n} bài.`),
    artworkInvalid: 'Không dùng được ảnh này. Hãy chọn JPEG, PNG, WebP hoặc GIF, tối đa 5 MB.',
    cannotPlay: (title) => (title ? `Không phát được “${title}”.` : 'Không phát được bài này.'),
    willPlayNext: (what) => `${what} sẽ phát tiếp theo.`,
    addedToQueue: (what) => `Đã thêm ${what} vào hàng đợi.`,
    songName: (title) => `“${title}”`,
    playlistsLoadFailed: 'Không tải được playlist.',
    playlistCreateFailed: 'Không tạo được playlist.',
    playlistRenameFailed: 'Không đổi tên được playlist.',
    playlistDeleteFailed: 'Không xoá được playlist.',
    playlistAddFailed: 'Không thêm được vào playlist.',
    playlistRemoveFailed: 'Không bỏ được bài.',
    playlistReorderFailed: 'Không sắp xếp được playlist.',
    playlistExportFailed: 'Không xuất được playlist.',
    playlistExported: 'Đã xuất playlist.',
    playlistImportFailed: 'Không nhập được playlist.',
    playlistImported: (name, n) => `Đã nhập “${name}” gồm ${n} bài.`,
    playlistMissing: (n) => `${n} mục trong file playlist không có trên máy này.`,
    playlistFileEmpty: 'File playlist này trống.',
    playlistCreated: (name, n) => `Đã tạo “${name}” gồm ${n} bài.`,
    addedToPlaylist: (name, n) => (n === 1 ? `Đã thêm vào “${name}”.` : `Đã thêm ${n} bài vào “${name}”.`),
    addedSomeToPlaylist: (name, added, duplicates) =>
      `Đã thêm ${added} bài vào “${name}”; ${duplicates} bài đã có sẵn.`,
    alreadyInPlaylist: (name) => `Đã có trong “${name}”.`,
    likedUpdateFailed: 'Không cập nhật được Bài hát đã thích.',
    likedMany: (n) => `Đã thêm ${n} bài vào Bài hát đã thích.`,
    unlikedMany: (n) => `Đã bỏ ${n} bài khỏi Bài hát đã thích.`,
    historyClearFailed: 'Không xoá được lịch sử.',
    settingsSaveFailed: 'Không lưu được cài đặt.',
    located: (n) => (n === 1 ? 'Đã tìm lại file.' : `Đã tìm lại ${n} file.`),
    locateInvalid: 'Không dùng được file này. Hãy chọn một file nhạc phát được.',
    folderRemoveFailed: 'Không bỏ được thư mục.'
  },

  audioError: {
    cannotPlay: 'Không phát được file âm thanh này.',
    cannotResume: 'Không phát tiếp được file âm thanh này.',
    aborted: 'Đã huỷ phát âm thanh.',
    network: 'Không tải được file âm thanh.',
    decode: 'Định dạng hoặc codec âm thanh này không được hỗ trợ.',
    unsupportedSource: 'Không mở được nguồn âm thanh này.'
  },

  nowPlaying: {
    title: 'Đang phát',
    open: 'Mở màn hình đang phát',
    close: 'Đóng màn hình đang phát',
    closeTitle: 'Đóng (Esc)',
    fullScreen: 'Toàn màn hình',
    exitFullScreen: 'Thoát toàn màn hình',
    mini: 'Cửa sổ mini (luôn nằm trên)',
    leaveMini: 'Trở về cửa sổ đầy đủ',
    lyrics: 'Lời bài hát',
    noPicture: 'Không hiện được hình của video này (codec hình chưa hỗ trợ). Chỉ phát được tiếng.',
    noLyrics: 'Không tìm thấy lời.',
    noLyricsHint: 'Đặt file .lrc cùng tên cạnh file nhạc, hoặc dùng file có nhúng lời.',
    loadingLyrics: 'Đang tải lời…',
    seekToLine: (line) => `Tua tới: ${line}`
  },

  shortcuts: {
    nowPlaying: 'Màn hình đang phát',
    playPause: 'Phát / Tạm dừng',
    seek: 'Tua 5 giây',
    previousNext: 'Bài trước / bài tiếp theo',
    volume: 'Tăng / giảm âm lượng',
    mute: 'Tắt tiếng',
    shuffle: 'Trộn bài',
    repeat: 'Lặp lại',
    queue: 'Hiện hàng đợi',
    like: 'Thích bài đang phát',
    search: 'Tìm kiếm',
    back: 'Quay lại',
    selectAll: 'Chọn tất cả bài trong danh sách',
    selectMore: 'Chọn / thêm vào lựa chọn',
    clearSelection: 'Bỏ chọn'
  },

  settings: {
    title: 'Cài đặt',
    languageSection: 'Ngôn ngữ',
    languageLabel: 'Ngôn ngữ hiển thị',
    languageAuto: (system) => `Theo Windows (${system})`,
    artworkSection: 'Ảnh bìa album',
    onlineArtwork: 'Tìm ảnh bìa còn thiếu trên Internet',
    onlineArtworkHint: 'Bài không có ảnh nhúng sẽ được tìm trên MusicBrainz và Cover Art Archive. Chỉ gửi tên bài, nghệ sĩ, album và thời lượng. File nhạc không bao giờ rời khỏi máy.',
    onlineArtworkForcedOff: 'Đã tắt cho phiên này (SAO_DISABLE_ONLINE_ARTWORK).',
    customArtworkHint: 'Muốn dùng ảnh của bạn: chuột phải vào một bài (hoặc nhóm bài đã chọn) và chọn “Đổi ảnh bìa…”.',
    playbackSection: 'Phát nhạc',
    playbackHint: 'Bài kế tiếp được nạp sẵn nên các bài nối nhau gần như không có khoảng lặng.',
    normalization: 'Cân bằng âm lượng (ReplayGain)',
    normalizationHint: 'Dùng tag ReplayGain trong file để các bài to đều nhau. Âm lượng chung giảm nhẹ để chừa khoảng tăng; file không có tag thì không được chỉnh riêng.',
    normalizationOff: 'Tắt',
    normalizationTrack: 'Theo từng bài',
    normalizationAlbum: 'Theo album',
    crossfade: 'Chuyển bài chồng tiếng (crossfade)',
    crossfadeHint: 'Chồng đoạn cuối bài này lên đầu bài sau. Bấm Next vẫn chuyển ngay.',
    crossfadeValue: (n) => (n === 0 ? 'Tắt' : `${n} giây`),
    shortcutsSection: 'Phím tắt',
    shortcutKeys: 'Phím',
    shortcutAction: 'Chức năng',
    foldersSection: 'Thư mục nhạc theo dõi',
    foldersHint: 'Bài mới trong các thư mục này tự được thêm; file đổi tên hoặc di chuyển vẫn được nhận ra. Bài bị mất file chỉ được đánh dấu, không bị xoá.',
    foldersEmpty: 'Chưa theo dõi thư mục nào.',
    addFolder: 'Thêm thư mục…',
    rescan: 'Quét lại',
    stopWatching: 'Ngừng theo dõi',
    stopWatchingFolder: (path) => `Ngừng theo dõi ${path}`,
    folderUnavailable: 'Hiện không truy cập được',
    dataSection: 'Dữ liệu của bạn',
    dataHint: 'Thư viện, playlist, ảnh bìa và lịch sử nghe được lưu ở đây. Gỡ cài đặt app vẫn giữ lại.',
    openDataFolder: 'Mở thư mục dữ liệu',
    changeDataFolder: 'Đổi nơi lưu…',
    resetDataFolder: 'Chuyển về mặc định',
    dataLocationHint: 'Đổi nơi lưu sẽ khởi động lại app và chép dữ liệu sang. File nhạc vẫn ở nguyên chỗ.',
    dataMoveFailed: 'Lần trước không chuyển được dữ liệu. App vẫn dùng nơi lưu cũ.',
    dataSame: 'Dữ liệu đang nằm đúng ở đó rồi.',
    dataInvalid: 'Không dùng được thư mục này. Hãy chọn thư mục ghi được, nằm ngoài thư mục dữ liệu hiện tại.',
    windowSection: 'Cửa sổ và thông báo',
    notifications: 'Thông báo khi đổi bài',
    notificationsHint: 'Chỉ khi cửa sổ này không ở phía trước.',
    closeToTray: 'Đóng cửa sổ thì phát tiếp dưới khay hệ thống',
    closeToTrayHint: 'Thêm biểu tượng cạnh đồng hồ. Thoát app từ menu của biểu tượng đó.',
    miniOnBlur: 'Cửa sổ mini khi chuyển app',
    miniOnBlurHint: 'Đang phát link YouTube mà chuyển sang app khác thì cửa sổ thu thành khung nhỏ nằm trên cùng, để video vẫn phát.',
    aboutSection: 'Thông tin',
    version: (version) => `Phiên bản ${version}`
  },

  system: {
    selectMusicFiles: 'Chọn file nhạc',
    selectMusicFolders: 'Chọn thư mục nhạc',
    audioFiles: 'File nhạc và video',
    exportPlaylist: 'Xuất playlist',
    importPlaylist: 'Nhập playlist',
    m3uPlaylist: 'Playlist M3U',
    chooseArtwork: 'Chọn ảnh bìa',
    locateFile: 'Tìm lại file bị mất',
    showApp: 'Mở SAO Music Player',
    quit: 'Thoát',
    cancel: 'Huỷ',
    retry: 'Thử lại',
    chooseDataFolder: 'Chọn thư mục lưu dữ liệu',
    dataMoveMessage: 'Chuyển dữ liệu sang thư mục này?',
    dataMoveDetail: 'App sẽ khởi động lại và chép thư viện, playlist, ảnh bìa, lịch sử sang đó. Bản cũ được giữ lại; file nhạc không bị đụng tới.',
    moveAndRestart: 'Chuyển và khởi động lại',
    dataExistsMessage: 'Thư mục này đã có dữ liệu SAO Music Player.',
    dataExistsDetail: 'Dùng dữ liệu đó, hoặc thay bằng dữ liệu hiện tại (bản đó được sao lưu trước). App sẽ khởi động lại.',
    useThatData: 'Dùng dữ liệu đó',
    replaceData: 'Thay bằng dữ liệu hiện tại',
    dataMissingMessage: 'Không truy cập được thư mục dữ liệu.',
    dataMissingDetail: 'Cắm lại ổ đĩa rồi thử lại. Nếu dùng vị trí mặc định, app hiện dữ liệu đang có ở đó; dữ liệu trong thư mục này không bị thay đổi.',
    useDefaultLocation: 'Dùng vị trí mặc định',
    images: 'Ảnh',
    previous: 'Bài trước',
    play: 'Phát',
    pause: 'Tạm dừng',
    next: 'Bài tiếp theo'
  }
}
