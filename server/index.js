import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import express from 'express';
import { fileURLToPath } from 'node:url';
import { COVERS_DIR, ensureDirs, store } from './store.js';
import { AUDIO_EXTENSIONS, scanLibrary } from './scanner.js';
import { streamTrackAudio } from './stream.js';
import { resolveTrackLyrics } from './lyrics.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, '..', 'dist');

function makeArtistId(name) {
  return `art_${Buffer.from((name || 'Unknown Artist').trim().toLowerCase())
    .toString('base64url')
    .slice(0, 24)}`;
}

function buildAlbums(tracks) {
  const map = new Map();
  for (const t of tracks) {
    const dir = t.filePath ? path.dirname(t.filePath) : '';
    const key = `${(t.album || 'Unknown Album').toLowerCase()}::${(t.albumArtist || dir).toLowerCase()}`;
    if (!map.has(key)) {
      const artistName = t.albumArtist || t.artist || 'Unknown Artist';
      map.set(key, {
        id: Buffer.from(key).toString('base64url').slice(0, 24),
        title: t.album || 'Unknown Album',
        artist: artistName,
        artistId: makeArtistId(artistName),
        year: t.year || null,
        genre: t.genre || null,
        coverId: t.coverId || null,
        trackIds: [],
        duration: 0,
        codec: t.codec,
        sampleRate: t.sampleRate,
        bitDepth: t.bitDepth,
      });
    }
    const alb = map.get(key);
    alb.trackIds.push(t.id);
    alb.duration += t.duration || 0;
    if (!alb.coverId && t.coverId) alb.coverId = t.coverId;
    if (!alb.year && t.year) alb.year = t.year;
    if (alb.artist === 'Local Artist' && t.artist && t.artist !== 'Local Artist') {
      alb.artist = t.artist;
      alb.artistId = makeArtistId(t.artist);
    }
  }
  return Array.from(map.values()).sort((a, b) => a.title.localeCompare(b.title));
}

function buildArtists(tracks, albums) {
  const map = new Map();
  const ensureArtist = (name) => {
    const clean = (name || 'Unknown Artist').trim() || 'Unknown Artist';
    const key = clean.toLowerCase();
    if (!map.has(key)) {
      map.set(key, {
        id: makeArtistId(clean),
        name: clean,
        coverId: null,
        trackIds: [],
        albumIdSet: new Set(),
        duration: 0,
      });
    }
    return map.get(key);
  };

  for (const t of tracks) {
    const entry = ensureArtist(t.artist || t.albumArtist || 'Unknown Artist');
    entry.trackIds.push(t.id);
    entry.duration += t.duration || 0;
    if (t.albumId) entry.albumIdSet.add(t.albumId);
    if (!entry.coverId && t.coverId) entry.coverId = t.coverId;
  }

  for (const alb of albums) {
    const key = (alb.artist || '').trim().toLowerCase();
    if (map.has(key)) {
      const entry = map.get(key);
      entry.albumIdSet.add(alb.id);
      if (!entry.coverId && alb.coverId) entry.coverId = alb.coverId;
    }
  }

  return Array.from(map.values())
    .map(({ albumIdSet, ...rest }) => ({
      ...rest,
      albumIds: Array.from(albumIdSet),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));
}

function buildPayload() {
  const snap = store.getSnapshot();
  const albums = buildAlbums(snap.tracks);
  const albumIdByTrack = new Map();
  for (const alb of albums) {
    for (const tid of alb.trackIds) albumIdByTrack.set(tid, alb.id);
  }

  const tracks = snap.tracks.map((t) => ({
    ...t,
    albumId: albumIdByTrack.get(t.id) || null,
    artistId: makeArtistId(t.artist || t.albumArtist || 'Unknown Artist'),
    hasLyrics: Boolean(
      snap.customLyrics?.[t.id] || t.embeddedLyrics || t.sidecarLyricsPath
    ),
  }));

  const artists = buildArtists(tracks, albums);

  return {
    tracks,
    albums,
    artists,
    playlists: snap.playlists,
    folders: snap.folders,
    files: snap.files,
    recentlyPlayed: snap.recentlyPlayed,
    lastScanAt: snap.lastScanAt,
  };
}

export async function createLarpifyServer({ port = 0, serveStatic = true } = {}) {
  ensureDirs();
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  let scanningPromise = null;
  async function runScan(force = false) {
    if (scanningPromise) return scanningPromise;
    scanningPromise = scanLibrary({ force }).finally(() => {
      scanningPromise = null;
    });
    return scanningPromise;
  }

  // Initial scan on startup if empty, or quick incremental refresh
  if (store.getSnapshot().tracks.length === 0) {
    await runScan(false);
  }

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, app: 'larpify' });
  });

  app.get('/api/bootstrap', (_req, res) => {
    res.json(buildPayload());
  });

  app.post('/api/scan', async (req, res) => {
    try {
      const force = Boolean(req.body?.force);
      await runScan(force);
      res.json(buildPayload());
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/folders', async (req, res) => {
    try {
      const folderPath = req.body?.path;
      if (!folderPath) return res.status(400).json({ error: 'Folder path is required' });
      store.addFolder(folderPath);
      await runScan(false);
      res.json(buildPayload());
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.delete('/api/folders', async (req, res) => {
    try {
      const folderPath = req.body?.path;
      if (!folderPath) return res.status(400).json({ error: 'Folder path is required' });
      store.removeFolder(folderPath);
      await runScan(false);
      res.json(buildPayload());
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.post('/api/files', async (req, res) => {
    try {
      const paths = Array.isArray(req.body?.paths) ? req.body.paths : [];
      if (!paths.length) return res.status(400).json({ error: 'File paths required' });
      store.addFiles(paths);
      await runScan(false);
      res.json(buildPayload());
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  // Safe local filesystem browser for selecting music folders without Electron dialog fallback
  app.get('/api/fs/browse', (req, res) => {
    try {
      const home = os.homedir();
      const target = req.query.path ? path.resolve(String(req.query.path)) : home;
      if (!fs.existsSync(target) || !fs.statSync(target).isDirectory()) {
        return res.status(400).json({ error: 'Invalid directory' });
      }
      const entries = fs.readdirSync(target, { withFileTypes: true });
      const dirs = [];
      let audioCount = 0;
      for (const e of entries) {
        if (e.name.startsWith('.')) continue;
        if (e.isDirectory()) {
          dirs.push({ name: e.name, path: path.join(target, e.name) });
        } else if (e.isFile()) {
          const ext = path.extname(e.name).toLowerCase();
          if (AUDIO_EXTENSIONS.has(ext) || ext === '.cue') audioCount++;
        }
      }
      dirs.sort((a, b) => a.name.localeCompare(b.name));
      const parent = path.dirname(target) !== target ? path.dirname(target) : null;
      res.json({
        currentPath: target,
        parentPath: parent,
        homePath: home,
        musicPath: fs.existsSync(path.join(home, 'Music')) ? path.join(home, 'Music') : home,
        directories: dirs,
        audioCount,
      });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  app.post('/api/likes/toggle', (req, res) => {
    const trackId = req.body?.trackId;
    if (!trackId) return res.status(400).json({ error: 'trackId required' });
    const result = store.toggleLike(trackId);
    res.json({ ...result, playlists: store.getSnapshot().playlists });
  });

  app.post('/api/playlists', (req, res) => {
    try {
      const pl = store.createPlaylist(req.body || {});
      res.status(201).json({ playlist: pl, playlists: store.getSnapshot().playlists });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.patch('/api/playlists/:id', (req, res) => {
    try {
      const pl = store.updatePlaylist(req.params.id, req.body || {});
      res.json({ playlist: pl, playlists: store.getSnapshot().playlists });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.delete('/api/playlists/:id', (req, res) => {
    try {
      store.deletePlaylist(req.params.id);
      res.json({ ok: true, playlists: store.getSnapshot().playlists });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.post('/api/playlists/:id/tracks', (req, res) => {
    try {
      const trackIds = Array.isArray(req.body?.trackIds)
        ? req.body.trackIds
        : req.body?.trackId
        ? [req.body.trackId]
        : [];
      const pl = store.addTracksToPlaylist(req.params.id, trackIds);
      res.json({ playlist: pl, playlists: store.getSnapshot().playlists });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.delete('/api/playlists/:id/tracks/:trackId', (req, res) => {
    try {
      const pl = store.removeTrackFromPlaylist(req.params.id, req.params.trackId);
      res.json({ playlist: pl, playlists: store.getSnapshot().playlists });
    } catch (err) {
      res.status(400).json({ error: err.message });
    }
  });

  app.get('/api/lyrics/:trackId', (req, res) => {
    const track = store.getSnapshot().tracks.find((t) => t.id === req.params.trackId);
    if (!track) return res.status(404).json({ error: 'Track not found' });
    res.json(resolveTrackLyrics(track));
  });

  app.put('/api/lyrics/:trackId', (req, res) => {
    const track = store.getSnapshot().tracks.find((t) => t.id === req.params.trackId);
    if (!track) return res.status(404).json({ error: 'Track not found' });
    const text = typeof req.body?.text === 'string' ? req.body.text : '';
    store.setCustomLyrics(track.id, text);
    res.json(resolveTrackLyrics(track));
  });

  app.post('/api/history/play', (req, res) => {
    const trackId = req.body?.trackId;
    if (!trackId) return res.status(400).json({ error: 'trackId required' });
    const recentlyPlayed = store.recordPlay(trackId);
    res.json({ recentlyPlayed });
  });

  app.get('/api/cover/:coverId', (req, res) => {
    const safeName = path.basename(req.params.coverId);
    const full = path.join(COVERS_DIR, safeName);
    if (!fs.existsSync(full)) return res.status(404).end();
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.sendFile(full);
  });

  app.get('/api/stream/:trackId', async (req, res) => {
    try {
      const track = store.getSnapshot().tracks.find((t) => t.id === req.params.trackId);
      await streamTrackAudio(req, res, track);
    } catch (err) {
      console.error('[larpify] Stream error:', err);
      if (!res.headersSent) res.status(500).json({ error: 'Failed to stream audio' });
    }
  });

  if (serveStatic && fs.existsSync(DIST_DIR)) {
    app.use(express.static(DIST_DIR));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      res.sendFile(path.join(DIST_DIR, 'index.html'));
    });
  }

  return new Promise((resolve) => {
    const server = app.listen(port, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ app, server, port: addr.port, runScan });
    });
  });
}
