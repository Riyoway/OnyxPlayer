# OnyxPlayer

OnyxPlayer is a compact Windows audio player with an always-on-top window. Search for tracks on YouTube or open a media URL supported by yt-dlp, then queue tracks, save playlists, and adjust playback with Web Audio effects.

## Features

- Horizontal and vertical layouts, with controls in a floating window.
- Playback queue, repeat controls, volume, and locally saved playlists.
- Audio effects including bass boost, echo, stereo panning, and playback-speed presets.
- System tray controls and a configurable shortcut. The Windows default is **Ctrl+Q**.
- Audio export for supported tracks using yt-dlp and FFmpeg.

## Build and run

Use Windows with Node.js, npm, stable Rust, Microsoft C++ Build Tools, and WebView2. See the [Tauri Windows prerequisites](https://v2.tauri.app/start/prerequisites/#windows) for setup. Install [FFmpeg](https://ffmpeg.org/download.html) and add it to `PATH` for audio export and HLS playback. OnyxPlayer fetches the Windows yt-dlp executable on first use.

```powershell
npm ci
npm run dev
```

Run `npm run build` to create Windows installers. Run `npm run build -- --no-bundle` to build the executable alone.

## Project layout

- `ui/` contains the HTML, CSS, and JavaScript interface.
- `src-tauri/` contains the Rust application, native window and tray controls, local storage, and loopback audio streaming.

Settings, playlists, and the window position are stored in the app's per-user data directory. Playback of remote sources depends on network access and the availability of the source service.
