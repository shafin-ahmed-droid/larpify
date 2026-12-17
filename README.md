# larpify

A minimal, dark-and-light local music player for Desktop (Linux & Windows) and Android, inspired by Apple Music, Tidal, and Spotify. Plays music directly from your local files with no cloud account required.

## Features
- **Local Music Library**:
  - **Desktop**: Scans local folders and files (`.flac`, `.mp3`, `.m4a`, `.mp4`, `.aac`, `.ogg`, `.opus`, `.wav`, `.webm`, `.aiff`, `.wma`, `.alac`, `.ape`, `.wv`, plus `.cue` album sheet splitting).
  - **Android**: Scans device audio via `MediaStore` (`READ_MEDIA_AUDIO` / `READ_EXTERNAL_STORAGE`) plus Storage Access Framework folder/file pickers, and streams locally via HTTP 206 byte-range support.
- **Browse Views**: Home, live Search (`⌘K` / `/`), Songs, Albums, Artists, Folders, and Playlists (with a pinned **Liked Songs** playlist and custom playlist creation/editing).
- **Now Playing, Queue & Lyrics**: Persistent player bar (plus mobile mini-player on phones) showing album art, track title, artist, clickable album, scrubbable timeline, Up Next queue management, synced `.lrc` & plain lyrics with inline editing/import, and an expandable fullscreen Now Playing view.
- **Themes & Keyboard Controls**: Persistent Dark and Light themes, keyboard-operable seek/volume sliders, and media key integration.

## Development

```bash
npm install
npm start       # build UI and launch Electron desktop app
npm run web     # serve locally on http://127.0.0.1:3477
npm run cap:sync # build UI and sync Capacitor Android project
```

## Windows & Android Builds (GitHub Actions)
- [build-windows.yml](.github/workflows/build-windows.yml) packages the Windows NSIS installer and portable `.exe` on `windows-latest`.
- [build-android.yml](.github/workflows/build-android.yml) builds `larpify-android.apk` on `ubuntu-latest`.
