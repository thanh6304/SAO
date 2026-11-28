// ========================================
// ENGLISH — bản gốc. Kiểu của mọi ngôn ngữ khác được suy ra từ object này
// (xem index.ts): thiếu một câu dịch là typecheck báo lỗi.
//
// Chuỗi có tham số / số nhiều viết thành HÀM: (n) => ...
// ========================================

const plural = (count: number, one: string, many: string): string => `${count} ${count === 1 ? one : many}`

export const en = {
  language: {
    name: 'English',
    code: 'en'
  },

  common: {
    play: 'Play',
    pause: 'Pause',
    shuffle: 'Shuffle',
    cancel: 'Cancel',
    create: 'Create',
    save: 'Save',
    delete: 'Delete',
    remove: 'Remove',
    clear: 'Clear',
    back: 'Back',
    backShortcut: 'Back (Alt + ←)',
    dismiss: 'Dismiss notification',
    clearSearch: 'Clear search',
    unknownArtist: 'Unknown artist',
    unknownAlbum: 'Unknown album',
    unknownDuration: 'Unknown',
    name: 'Name'
  },

  count: {
    songs: (n: number) => plural(n, 'song', 'songs'),
    albums: (n: number) => plural(n, 'album', 'albums'),
    artists: (n: number) => plural(n, 'artist', 'artists'),
    plays: (n: number) => plural(n, 'play', 'plays'),
    // "2 hr 15 min" / "42 min"
    totalDuration: (hours: number, minutes: number) =>
      hours === 0 ? `${minutes} min` : minutes === 0 ? `${hours} hr` : `${hours} hr ${minutes} min`
  },

  nav: {
    library: 'Library',
    songs: 'Songs',
    albums: 'Albums',
    artists: 'Artists',
    playlists: 'Playlists',
    likedSongs: 'Liked Songs',
    recentlyPlayed: 'Recently played',
    settings: 'Settings',
    newPlaylist: 'New playlist',
    newPlaylistMenu: 'New playlist…',
    importPlaylistMenu: 'Import playlist (.m3u)…',
    mainNavigation: 'Main navigation',
    scanning: (found: number) => `Scanning… ${found} files found`,
    importing: (done: number, total: number) => `Importing ${done} / ${total}`
  },

  player: {
    label: 'Player',
    nothingPlaying: 'Nothing playing',
    pickASong: 'Pick a song to start listening',
    seek: 'Seek',
    seekValue: (current: string, total: string) => `${current} of ${total}`,
    volume: 'Volume',
    mute: 'Mute',
    unmute: 'Unmute',
    previous: 'Previous song',
    previousTitle: 'Previous (Ctrl + ←)',
    next: 'Next song',
    nextTitle: 'Next (Ctrl + →)',
    playTitle: 'Play (Space)',
    pauseTitle: 'Pause (Space)',
    shuffleTitle: (on: boolean) => `Shuffle: ${on ? 'on' : 'off'} (S)`,
    repeatOff: 'Repeat: off',
    repeatAll: 'Repeat: all',
    repeatOne: 'Repeat: one song',
    queue: 'Queue',
    queueTitle: 'Queue (Q)',
    sleepTimer: 'Sleep timer',
    sleepMinutesLeft: (n: number) => `Sleep timer: ${n} min left`,
    sleepAtTrackEnd: 'Sleep timer: end of this song',
    sleepOff: 'Turn off sleep timer',
    sleepIn: (n: number) => `Stop in ${n} minutes`,
    sleepAfterSong: 'Stop after this song',
    like: 'Add to Liked Songs',
    unlike: 'Remove from Liked Songs',
    likeTitle: (liked: boolean) => `${liked ? 'Remove from' : 'Add to'} Liked Songs (L)`
  },

  queue: {
    title: 'Queue',
    close: 'Close queue',
    closeTitle: 'Close (Q)',
    nowPlaying: 'Now playing',
    nothingPlaying: 'Nothing playing',
    nextInQueue: 'Next in queue',
    emptyHint: 'Right-click a song and choose “Play next” or “Add to queue”.',
    nextFromLibrary: (shuffled: boolean) => `Next from library${shuffled ? ' · shuffled' : ''}`,
    endOfLibrary: 'End of library.',
    playToStart: 'Play a song to start.',
    dragHint: 'Drag to reorder (or Alt + ↑ / ↓)',
    removeFromQueue: 'Remove from queue',
    removeSong: (title: string) => `Remove ${title} from queue`,
    playSong: (title: string) => `Play ${title}`
  },

  songList: {
    label: 'Songs',
    columnTitle: 'Title',
    columnAlbum: 'Album',
    columnTime: 'Time',
    columnPlayed: 'Played',
    columnPlays: 'Plays',
    playSong: (title: string) => `Play ${title}`,
    pauseSong: (title: string) => `Pause ${title}`,
    missingSong: (title: string) => `${title} — file missing`,
    fileNotFound: 'File not found',
    video: 'Music video',
    likeSong: (title: string) => `Add ${title} to Liked Songs`,
    unlikeSong: (title: string) => `Remove ${title} from Liked Songs`,
    moreOptions: 'More options',
    moreOptionsFor: (title: string) => `More options for ${title}`,
    chooseArtwork: (count: number) => `Choose artwork (${count})`,
    retryArtwork: 'Retry artwork'
  },

  menu: {
    playNext: 'Play next',
    addToQueue: 'Add to queue',
    addToLiked: 'Add to Liked Songs',
    removeFromLiked: 'Remove from Liked Songs',
    addToPlaylist: 'Add to playlist…',
    removeFromThisPlaylist: 'Remove from this playlist',
    changeArtwork: 'Change artwork…',
    goToAlbum: 'Go to album',
    goToArtist: 'Go to artist',
    removeFromLibrary: 'Remove from library',
    locateFile: 'Locate file…',
    playSongs: (n: number) => `Play ${n} songs`,
    changeArtworkMany: (n: number) => `Change artwork for ${n} songs…`,
    removeSongsFromLibrary: (n: number) => `Remove ${n} songs from library…`
  },

  selection: {
    selected: (n: number) => `${n} selected`,
    toolbar: (n: number) => `${n} songs selected`,
    play: 'Play',
    playNext: 'Play next',
    queue: 'Queue',
    addToPlaylist: 'Add to playlist',
    like: 'Like',
    unlike: 'Unlike',
    removeFromPlaylist: 'Remove from playlist',
    removeFromLibrary: 'Remove from library',
    removeSelected: 'Remove selected songs from library',
    clear: 'Clear selection',
    clearTitle: 'Clear selection (Esc)'
  },

  songs: {
    title: 'Songs',
    searchPlaceholder: 'Search songs, artists, albums',
    filtered: (shown: number, total: number) => `${shown} of ${plural(total, 'song', 'songs')}`,
    sortBy: 'Sort by',
    ascending: 'Ascending',
    descending: 'Descending',
    sortAscending: 'Sort ascending',
    sortDescending: 'Sort descending',
    loading: 'Loading library…',
    emptyTitle: 'Your library is empty',
    emptyHint: 'Import music files or a whole folder — or just drag them into this window. Songs play straight from your disk; nothing is uploaded.',
    importFiles: 'Import files',
    importFolder: 'Import folder',
    noMatch: (query: string) => `No songs match “${query}”.`
  },

  sort: {
    added: 'Date added',
    title: 'Title',
    artist: 'Artist',
    album: 'Album',
    year: 'Year',
    duration: 'Duration'
  },

  youtube: {
    player: 'YouTube player',
    badge: 'YouTube link (needs Internet)',
    addTitle: 'Add a YouTube link',
    linkLabel: 'Link',
    save: 'Save',
    added: (title: string) => `Saved “${title}”.`,
    exists: (title: string) => `“${title}” is already in your library.`,
    savedRestricted: 'Saved, but the owner does not allow this video to play outside YouTube. Open it on YouTube instead.',
    invalidLink: 'That is not a YouTube video link.',
    notFound: 'That video does not exist or is private.',
    offline: 'YouTube cannot be reached. Check your Internet connection.',
    offlineRow: 'Offline',
    addFailed: 'The link could not be saved.',
    openOnYouTube: 'Open on YouTube',
    embedBlocked: 'The owner does not allow this video to play outside YouTube.',
    notAvailable: 'This video is no longer available.',
    playerError: 'YouTube could not play this video.'
  },

  edit: {
    menu: 'Edit info…',
    menuMany: (n: number) => `Edit info of ${n} songs…`,
    title: 'Edit song info',
    titleMany: (n: number) => `Edit ${n} songs`,
    songName: 'Song name',
    artistName: 'Artist',
    albumName: 'Album',
    keep: 'Keep as is',
    hint: 'Changes are kept in this app only; your files are not modified.',
    failed: 'The changes could not be saved.'
  },

  kinds: {
    label: 'Song type',
    all: 'All',
    audio: 'Music',
    video: 'MV',
    youtube: 'YouTube'
  },

  importButton: {
    link: 'YouTube link…',
    import: 'Import',
    importing: 'Importing…',
    files: 'Import files…',
    folder: 'Import folder…'
  },

  dropOverlay: {
    title: 'Drop to import',
    hint: 'Music or video files, or whole folders'
  },

  albums: {
    title: 'Albums',
    search: 'Search albums',
    empty: 'No albums yet — import some music first.',
    noMatch: (query: string) => `No albums match “${query}”.`,
    eyebrow: 'Album',
    notFound: 'Album not found',
    notFoundHint: 'This album is no longer in your library.',
    open: (name: string) => `Open album ${name}`,
    play: (name: string) => `Play album ${name}`
  },

  artists: {
    title: 'Artists',
    search: 'Search artists',
    empty: 'No artists yet — import some music first.',
    noMatch: (query: string) => `No artists match “${query}”.`,
    eyebrow: 'Artist',
    notFound: 'Artist not found',
    notFoundHint: 'This artist is no longer in your library.',
    open: (name: string) => `Open artist ${name}`,
    albumsSection: 'Albums',
    songsSection: 'Songs'
  },

  playlist: {
    eyebrow: 'Playlist',
    notFound: 'Playlist not found',
    notFoundHint: 'This playlist no longer exists.',
    empty: 'Empty playlist',
    emptyHint: 'Right-click any song and choose “Add to playlist…” to add it here.',
    reorderHint: 'Drag songs (or Alt + ↑ / ↓) to reorder',
    rename: 'Rename playlist',
    renameTitle: 'Rename',
    export: 'Export playlist as M3U',
    exportTitle: 'Export as .m3u8',
    delete: 'Delete playlist',
    deleteTitle: 'Delete',
    defaultName: (n: number) => `My Playlist #${n}`
  },

  liked: {
    title: 'Liked Songs',
    empty: 'Songs you like will appear here. Click the ♥ next to any song, or press L while it plays.'
  },

  recent: {
    eyebrow: 'History',
    title: 'Recently played',
    subtitle: (n: number) => `${plural(n, 'song', 'songs')} played recently`,
    clear: 'Clear history',
    empty: 'Songs you listen to for at least 30 seconds will show up here.',
    mostPlayed: 'Most played',
    justNow: 'Just now',
    minutesAgo: (n: number) => `${n} min ago`,
    hoursAgo: (n: number) => `${n} hr ago`,
    yesterday: 'Yesterday',
    daysAgo: (n: number) => `${n} days ago`
  },

  dialogs: {
    newPlaylist: 'New playlist',
    renamePlaylist: 'Rename playlist',
    deletePlaylist: 'Delete playlist?',
    deletePlaylistMessage: (name: string) => `“${name}” will be deleted. The songs stay in your library.`,
    removeSongs: (n: number) => `Remove ${n} songs?`,
    removeSongsMessage: 'They will be removed from your library, playlists and listening history. The files stay on your disk.',
    addToPlaylist: (n: number) => (n === 1 ? 'Add to playlist' : `Add ${n} songs to playlist`),
    newPlaylistName: 'New playlist name',
    noPlaylists: 'You don’t have any playlists yet — create one above.'
  },

  artwork: {
    chooseTitle: 'Choose album artwork',
    chooseSubtitle: (title: string, artist: string) => `${title} — ${artist}. Several releases look similar; pick the right one.`,
    noneOfThese: 'None of these',
    decideLater: 'Decide later',
    useFrom: (album: string, artist: string) => `Use artwork from ${album} by ${artist}`,
    high: 'High match',
    medium: 'Possible match',
    low: 'Weak match'
  },

  toast: {
    importRunning: 'An import is already running.',
    added: (n: number) => `Added ${n} songs to your library.`,
    failed: (n: number, files: string) => `${n} file(s) could not be imported: ${files}`,
    unsupported: (n: number, files: string) => `${n} file(s) use a format this player can’t play yet: ${files}`,
    truncated: 'That folder has too many files — only the first 50,000 were imported.',
    alreadyInLibrary: 'Those songs are already in your library.',
    importFailed: 'Import failed. Please try again.',
    andMore: (shown: string, rest: number) => `${shown} and ${rest} more`,
    libraryLoadFailed: 'Your music library could not be loaded.',
    removed: (n: number) => `Removed ${n} songs from your library.`,
    removeFailed: (n: number): string => (n === 1 ? 'The song could not be removed.' : 'The songs could not be removed.'),
    artworkSaveFailed: 'The selected artwork could not be saved.',
    artworkChanged: (n: number) => (n === 1 ? 'Artwork changed.' : `Artwork changed for ${n} songs.`),
    artworkInvalid: 'That image could not be used. Choose a JPEG, PNG, WebP or GIF up to 5 MB.',
    cannotPlay: (title: string | null): string => (title ? `“${title}” could not be played.` : 'This song could not be played.'),
    willPlayNext: (what: string) => `${what} will play next.`,
    addedToQueue: (what: string) => `${what} added to queue.`,
    songName: (title: string) => `“${title}”`,
    playlistsLoadFailed: 'Your playlists could not be loaded.',
    playlistCreateFailed: 'The playlist could not be created.',
    playlistRenameFailed: 'The playlist could not be renamed.',
    playlistDeleteFailed: 'The playlist could not be deleted.',
    playlistAddFailed: 'Could not add to the playlist.',
    playlistRemoveFailed: 'Could not remove the song.',
    playlistReorderFailed: 'Could not reorder the playlist.',
    playlistExportFailed: 'The playlist could not be exported.',
    playlistExported: 'Playlist exported.',
    playlistImportFailed: 'The playlist could not be imported.',
    playlistImported: (name: string, n: number) => `Imported “${name}” with ${plural(n, 'song', 'songs')}.`,
    playlistMissing: (n: number) => `${n} entries in the playlist file could not be found on this computer.`,
    playlistFileEmpty: 'That playlist file is empty.',
    playlistCreated: (name: string, n: number) => `Created “${name}” with ${plural(n, 'song', 'songs')}.`,
    addedToPlaylist: (name: string, n: number) => (n === 1 ? `Added to “${name}”.` : `Added ${n} songs to “${name}”.`),
    addedSomeToPlaylist: (name: string, added: number, duplicates: number) =>
      `Added ${added} to “${name}”; ${duplicates} already there.`,
    alreadyInPlaylist: (name: string) => `Already in “${name}”.`,
    likedUpdateFailed: 'Could not update Liked Songs.',
    likedMany: (n: number) => `Added ${plural(n, 'song', 'songs')} to Liked Songs.`,
    unlikedMany: (n: number) => `Removed ${plural(n, 'song', 'songs')} from Liked Songs.`,
    historyClearFailed: 'Could not clear the history.',
    settingsSaveFailed: 'Settings could not be saved.',
    located: (n: number) => (n === 1 ? 'File found.' : `Found ${n} files.`),
    locateInvalid: 'That file could not be used. Choose a playable audio file.',
    folderRemoveFailed: 'The folder could not be removed.'
  },

  audioError: {
    cannotPlay: 'This audio file could not be played.',
    cannotResume: 'This audio file could not be resumed.',
    aborted: 'Audio playback was cancelled.',
    network: 'The audio file could not be loaded.',
    decode: 'This audio format or codec is not supported.',
    unsupportedSource: 'This audio source could not be opened.'
  },

  nowPlaying: {
    title: 'Now playing',
    open: 'Open now playing',
    close: 'Close now playing',
    closeTitle: 'Close (Esc)',
    fullScreen: 'Full screen',
    exitFullScreen: 'Exit full screen',
    mini: 'Mini window (stays on top)',
    leaveMini: 'Back to full window',
    lyrics: 'Lyrics',
    noPicture: 'The picture of this video cannot be shown (unsupported video codec). Only the sound plays.',
    noLyrics: 'No lyrics found.',
    noLyricsHint: 'Put a .lrc file with the same name next to the music file, or use a file with embedded lyrics.',
    loadingLyrics: 'Loading lyrics…',
    seekToLine: (line: string) => `Jump to: ${line}`
  },

  shortcuts: {
    nowPlaying: 'Now playing screen',
    playPause: 'Play / Pause',
    seek: 'Seek 5 seconds',
    previousNext: 'Previous / next song',
    volume: 'Volume up / down',
    mute: 'Mute',
    shuffle: 'Shuffle',
    repeat: 'Repeat',
    queue: 'Show queue',
    like: 'Like current song',
    search: 'Search',
    back: 'Back',
    selectAll: 'Select all songs in the list',
    selectMore: 'Select / add to selection',
    clearSelection: 'Clear selection'
  },

  settings: {
    title: 'Settings',
    languageSection: 'Language',
    languageLabel: 'Display language',
    languageAuto: (system: string) => `Same as Windows (${system})`,
    artworkSection: 'Album artwork',
    onlineArtwork: 'Find missing artwork online',
    onlineArtworkHint: 'Looks up songs without embedded artwork on MusicBrainz and the Cover Art Archive. Only the song title, artist, album and length are sent. Your music files never leave this computer.',
    onlineArtworkForcedOff: 'Turned off for this session (SAO_DISABLE_ONLINE_ARTWORK).',
    customArtworkHint: 'To use your own image, right-click a song (or a selection) and choose “Change artwork…”.',
    playbackSection: 'Playback',
    playbackHint: 'The next song is loaded in advance, so songs follow each other with almost no gap.',
    normalization: 'Volume leveling (ReplayGain)',
    normalizationHint: 'Uses the ReplayGain tags in your files so songs sound equally loud. Overall volume is lowered a little to leave headroom; files without tags are not adjusted individually.',
    normalizationOff: 'Off',
    normalizationTrack: 'Per song',
    normalizationAlbum: 'Per album',
    crossfade: 'Crossfade',
    crossfadeHint: 'Overlaps the end of a song with the start of the next one. Pressing Next switches immediately.',
    crossfadeValue: (n: number) => (n === 0 ? 'Off' : `${n} s`),
    shortcutsSection: 'Keyboard shortcuts',
    shortcutKeys: 'Keys',
    shortcutAction: 'Action',
    foldersSection: 'Watched folders',
    foldersHint: 'New songs in these folders are added automatically; renamed or moved files are followed. Songs whose file disappears are marked as missing, not deleted.',
    foldersEmpty: 'No folders are being watched.',
    addFolder: 'Add folder…',
    rescan: 'Rescan now',
    stopWatching: 'Stop watching',
    stopWatchingFolder: (path: string) => `Stop watching ${path}`,
    folderUnavailable: 'Not available right now',
    dataSection: 'Your data',
    dataHint: 'Your library, playlists, artwork cache and listening history are stored here. Removing the app keeps them.',
    openDataFolder: 'Open data folder',
    changeDataFolder: 'Change location…',
    resetDataFolder: 'Move back to default',
    dataLocationHint: 'Changing the location restarts the app and copies your data. Music files stay where they are.',
    dataMoveFailed: 'The data could not be moved last time. The previous location is still in use.',
    dataSame: 'That is already where your data is.',
    dataInvalid: 'That folder cannot be used. Choose a folder you can write to, outside the current data folder.',
    windowSection: 'Window and notifications',
    notifications: 'Notify when the song changes',
    notificationsHint: 'Only while this window is not in front.',
    closeToTray: 'Keep playing in the tray when the window is closed',
    closeToTrayHint: 'Adds an icon next to the clock. Quit from its menu.',
    miniOnBlur: 'Mini window when switching apps',
    miniOnBlurHint: 'While a YouTube link plays, switching to another app turns this window into a small player that stays on top, so the video keeps playing.',
    aboutSection: 'About',
    version: (version: string) => `Version ${version}`
  },

  // Chuỗi main process dùng (hộp thoại hệ thống, nút taskbar)
  system: {
    selectMusicFiles: 'Select Music Files',
    selectMusicFolders: 'Select Music Folders',
    audioFiles: 'Music and Video Files',
    exportPlaylist: 'Export Playlist',
    importPlaylist: 'Import Playlist',
    m3uPlaylist: 'M3U Playlist',
    chooseArtwork: 'Choose Artwork',
    locateFile: 'Locate Missing File',
    showApp: 'Show SAO Music Player',
    quit: 'Quit',
    cancel: 'Cancel',
    retry: 'Retry',
    chooseDataFolder: 'Choose a Folder for Your Data',
    dataMoveMessage: 'Move your data to this folder?',
    dataMoveDetail: 'The app will restart and copy your library, playlists, artwork and history there. The old copy is kept; music files are not touched.',
    moveAndRestart: 'Move and restart',
    dataExistsMessage: 'This folder already contains SAO Music Player data.',
    dataExistsDetail: 'Use that data, or replace it with your current data (it will be backed up first). The app will restart.',
    useThatData: 'Use that data',
    replaceData: 'Replace with current data',
    dataMissingMessage: 'Your data folder is not available.',
    dataMissingDetail: 'Reconnect the drive and retry. Using the default location shows whatever data is there; the data in this folder is not changed.',
    useDefaultLocation: 'Use default location',
    images: 'Images',
    previous: 'Previous',
    play: 'Play',
    pause: 'Pause',
    next: 'Next'
  }
}
