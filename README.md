# larpify

A minimal, dark-and-light local music player desktop app inspired by Apple Music, Tidal, and Spotify. Plays music directly from your local PC files with no cloud account required.

## Features
- **Local Music Library**: Scans local folders and files (`.flac`, `.mp3`, `.m4a`, `.mp4`, `.aac`, `.ogg`, `.opus`, `.wav`, `.webm`, `.aiff`, `.wma`, `.alac`, `.ape`, `.wv`, plus `.cue` album sheet splitting).
- **Browse Views**: Home, live Search (`⌘K` / `/`), Songs, Albums, Artists, Folders, and Playlists (with a pinned **Liked Songs** playlist and custom playlist creation/editing).
- **Now Playing, Queue & Lyrics**: Persistent player bar showing album art, track title, artist, clickable album, scrubbable timeline, Up Next queue management, synced `.lrc` & plain lyrics with inline editing/import, and an expandable fullscreen Now Playing view.
- **Themes & Keyboard Controls**: Persistent Dark and Light themes, keyboard-operable seek/volume sliders, and media key integration.

## Development

```bash
npm install
npm start       # build UI and launch Electron desktop app
npm run web     # serve locally on http://127.0.0.1:3477
```

## Windows Build (GitHub Actions)
Pushing to `main` or a `v*` tag runs [build-windows.yml](.github/workflows/build-windows.yml) on `windows-latest` to package the Windows installer and portable `.exe`.
