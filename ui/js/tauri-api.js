(() => {
  const { invoke } = window.__TAURI__.core;
  const appWindow = window.__TAURI__.window.getCurrentWindow();

  window.onyxAPI = {
    getVideoInfo: (input) => invoke('get_video_info', { input }),
    getProxyUrl: (url) => invoke('get_proxy_url', { url }),
    getSettings: () => invoke('get_settings'),
    saveSettings: (settings) => invoke('save_settings', { settings }),
    resizeWindow: (arg) => invoke('resize_window', { arg }),
    getPlaylists: () => invoke('get_playlists'),
    savePlaylist: (playlist) => invoke('save_playlist', { playlist }),
    deletePlaylist: (name) => invoke('delete_playlist', { name }),
    downloadSong: (url, title) => invoke('download_song', { url, title }),
    changeLayout: (mode) => invoke('change_layout', { mode }),
    hideWindow: () => invoke('hide_window'),
    logToTerminal: (...args) => invoke('log_to_terminal', { args: args.map(String) }),
  };

  document.addEventListener('mousedown', (e) => {
    if (e.button !== 0) return;
    if (!e.target.closest('.drag-region')) return;
    if (e.target.closest('.interactive-element, button, input, a')) return;
    appWindow.startDragging();
  });
})();
