import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';

export const DATA_DIR =
  process.env.LARPIFY_DATA_DIR || path.join(os.homedir(), '.config', 'larpify');
export const COVERS_DIR = path.join(DATA_DIR, 'covers');
export const TRANSCODES_DIR = path.join(DATA_DIR, 'transcodes');
const DB_PATH = path.join(DATA_DIR, 'library.json');

export function ensureDirs() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(COVERS_DIR, { recursive: true });
  fs.mkdirSync(TRANSCODES_DIR, { recursive: true });
}

function defaultState() {
  const now = Date.now();
  const musicDir = path.join(os.homedir(), 'Music');
  const initialFolders = fs.existsSync(musicDir) ? [musicDir] : [];
  return {
    version: 1,
    initialized: true,
    folders: initialFolders,
    files: [],
    tracks: [],
    playlists: [
      {
        id: 'liked',
        name: 'Liked Songs',
        description: 'Your favorite tracks from local files',
        isSystem: true,
        trackIds: [],
        createdAt: now,
        updatedAt: now,
      },
    ],
    customLyrics: {},
    recentlyPlayed: [],
    lastScanAt: null,
  };
}

function normalizeState(raw) {
  const base = defaultState();
  const state = {
    ...base,
    ...raw,
    folders: Array.isArray(raw?.folders) ? raw.folders : base.folders,
    files: Array.isArray(raw?.files) ? raw.files : [],
    tracks: Array.isArray(raw?.tracks) ? raw.tracks : [],
    playlists: Array.isArray(raw?.playlists) ? raw.playlists : base.playlists,
    customLyrics: raw?.customLyrics && typeof raw.customLyrics === 'object' ? raw.customLyrics : {},
    recentlyPlayed: Array.isArray(raw?.recentlyPlayed) ? raw.recentlyPlayed : [],
  };

  const hasLiked = state.playlists.some((p) => p.id === 'liked');
  if (!hasLiked) {
    state.playlists.unshift(base.playlists[0]);
  } else {
    state.playlists = state.playlists.map((p) =>
      p.id === 'liked' ? { ...p, isSystem: true, name: 'Liked Songs' } : p
    );
  }
  return state;
}

class LibraryStore {
  constructor() {
    ensureDirs();
    this.state = this.load();
  }

  load() {
    try {
      if (fs.existsSync(DB_PATH)) {
        const raw = JSON.parse(fs.readFileSync(DB_PATH, 'utf8'));
        return normalizeState(raw);
      }
    } catch (err) {
      console.error('[larpify] Failed to load library.json, resetting:', err.message);
    }
    const fresh = defaultState();
    this.writeFileAtomic(fresh);
    return fresh;
  }

  writeFileAtomic(data) {
    ensureDirs();
    const tmp = `${DB_PATH}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
    fs.renameSync(tmp, DB_PATH);
  }

  save() {
    this.writeFileAtomic(this.state);
  }

  getSnapshot() {
    return this.state;
  }

  addFolder(folderPath) {
    const resolved = path.resolve(folderPath);
    if (!fs.existsSync(resolved) || !fs.statSync(resolved).isDirectory()) {
      throw new Error(`Directory not found: ${resolved}`);
    }
    if (!this.state.folders.includes(resolved)) {
      this.state.folders.push(resolved);
      this.save();
    }
    return this.state.folders;
  }

  removeFolder(folderPath) {
    const resolved = path.resolve(folderPath);
    this.state.folders = this.state.folders.filter((f) => f !== resolved);
    this.save();
    return this.state.folders;
  }

  addFiles(filePaths) {
    let changed = false;
    for (const p of filePaths) {
      const resolved = path.resolve(p);
      if (fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
        if (!this.state.files.includes(resolved)) {
          this.state.files.push(resolved);
          changed = true;
        }
      }
    }
    if (changed) this.save();
    return this.state.files;
  }

  setTracks(tracks) {
    this.state.tracks = tracks;
    this.state.lastScanAt = Date.now();
    // Prune orphan custom lyrics only? No, keep customLyrics keyed by deterministic track id so rescans preserve them!
    this.save();
  }

  toggleLike(trackId) {
    const liked = this.state.playlists.find((p) => p.id === 'liked');
    if (!liked) return { liked: false, playlist: null };
    const idx = liked.trackIds.indexOf(trackId);
    let isLiked;
    if (idx >= 0) {
      liked.trackIds.splice(idx, 1);
      isLiked = false;
    } else {
      liked.trackIds.unshift(trackId);
      isLiked = true;
    }
    liked.updatedAt = Date.now();
    this.save();
    return { isLiked, playlist: liked };
  }

  createPlaylist({ name, description = '', trackIds = [] }) {
    const cleanName = (name || '').trim();
    if (!cleanName) throw new Error('Playlist name is required');
    const now = Date.now();
    const playlist = {
      id: `pl_${crypto.randomUUID().slice(0, 10)}`,
      name: cleanName,
      description: (description || '').trim(),
      isSystem: false,
      trackIds: [...new Set(trackIds)],
      createdAt: now,
      updatedAt: now,
    };
    this.state.playlists.push(playlist);
    this.save();
    return playlist;
  }

  updatePlaylist(id, patch) {
    const pl = this.state.playlists.find((p) => p.id === id);
    if (!pl) throw new Error('Playlist not found');
    if (pl.isSystem && patch.name !== undefined) {
      throw new Error('Cannot rename Liked Songs');
    }
    if (typeof patch.name === 'string') {
      const trimmed = patch.name.trim();
      if (!trimmed) throw new Error('Playlist name cannot be empty');
      pl.name = trimmed;
    }
    if (typeof patch.description === 'string') {
      pl.description = patch.description.trim();
    }
    if (Array.isArray(patch.trackIds)) {
      pl.trackIds = patch.trackIds;
    }
    pl.updatedAt = Date.now();
    this.save();
    return pl;
  }

  deletePlaylist(id) {
    const pl = this.state.playlists.find((p) => p.id === id);
    if (!pl) throw new Error('Playlist not found');
    if (pl.isSystem) throw new Error('Cannot delete Liked Songs');
    this.state.playlists = this.state.playlists.filter((p) => p.id !== id);
    this.save();
    return true;
  }

  addTracksToPlaylist(id, trackIds) {
    const pl = this.state.playlists.find((p) => p.id === id);
    if (!pl) throw new Error('Playlist not found');
    const existing = new Set(pl.trackIds);
    for (const tid of trackIds) {
      if (!existing.has(tid)) {
        pl.trackIds.push(tid);
        existing.add(tid);
      }
    }
    pl.updatedAt = Date.now();
    this.save();
    return pl;
  }

  removeTrackFromPlaylist(id, trackId) {
    const pl = this.state.playlists.find((p) => p.id === id);
    if (!pl) throw new Error('Playlist not found');
    pl.trackIds = pl.trackIds.filter((tid) => tid !== trackId);
    pl.updatedAt = Date.now();
    this.save();
    return pl;
  }

  setCustomLyrics(trackId, lyricsText) {
    if (!lyricsText || !lyricsText.trim()) {
      delete this.state.customLyrics[trackId];
    } else {
      this.state.customLyrics[trackId] = lyricsText;
    }
    this.save();
  }

  recordPlay(trackId) {
    const filtered = this.state.recentlyPlayed.filter((r) => r.trackId !== trackId);
    filtered.unshift({ trackId, playedAt: Date.now() });
    this.state.recentlyPlayed = filtered.slice(0, 40);
    this.save();
    return this.state.recentlyPlayed;
  }
}

export const store = new LibraryStore();
