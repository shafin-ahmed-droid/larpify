import fs from 'node:fs';
import path from 'node:path';
import { store } from './store.js';

const LRC_TIME_RE = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
const LRC_META_RE = /^\[(ti|ar|al|au|length|by|offset|re|ve):(.*)\]$/i;

export function parseLyricsText(rawText) {
  if (!rawText || !rawText.trim()) {
    return { synced: false, rawText: '', lines: [] };
  }

  const rawLines = rawText.replace(/^\uFEFF/, '').split(/\r?\n/);
  let offsetMs = 0;
  const timedLines = [];
  const plainLines = [];

  for (const line of rawLines) {
    const trimmed = line.trim();
    const metaMatch = LRC_META_RE.exec(trimmed);
    if (metaMatch) {
      if (metaMatch[1].toLowerCase() === 'offset') {
        const parsed = parseInt(metaMatch[2].trim(), 10);
        if (!Number.isNaN(parsed)) offsetMs = parsed;
      }
      continue;
    }

    const timestamps = [];
    let match;
    LRC_TIME_RE.lastIndex = 0;
    while ((match = LRC_TIME_RE.exec(trimmed)) !== null) {
      const mins = parseInt(match[1], 10);
      const secs = parseInt(match[2], 10);
      const fracStr = match[3] || '0';
      const frac =
        fracStr.length === 3
          ? parseInt(fracStr, 10) / 1000
          : parseInt(fracStr, 10) / Math.pow(10, fracStr.length);
      timestamps.push(mins * 60 + secs + frac);
    }

    const cleanText = trimmed.replace(LRC_TIME_RE, '').trim();
    if (timestamps.length > 0) {
      for (const t of timestamps) {
        timedLines.push({
          time: Math.max(0, t + offsetMs / 1000),
          text: cleanText || '♪',
        });
      }
    } else if (trimmed.length > 0) {
      plainLines.push({ time: null, text: trimmed });
    } else {
      plainLines.push({ time: null, text: '' });
    }
  }

  if (timedLines.length >= 2) {
    timedLines.sort((a, b) => a.time - b.time);
    return {
      synced: true,
      rawText,
      lines: timedLines,
    };
  }

  // Collapse leading/trailing empty lines for plain lyrics
  while (plainLines.length && plainLines[0].text === '') plainLines.shift();
  while (plainLines.length && plainLines[plainLines.length - 1].text === '') plainLines.pop();

  return {
    synced: false,
    rawText,
    lines: plainLines,
  };
}

function findSidecarDynamic(track) {
  if (track.sidecarLyricsPath && fs.existsSync(track.sidecarLyricsPath)) {
    return track.sidecarLyricsPath;
  }
  if (!track.filePath || !fs.existsSync(track.filePath)) return null;
  const dir = path.dirname(track.filePath);
  const stem = path.parse(track.filePath).name;
  const candidates = [path.join(dir, `${stem}.lrc`), path.join(dir, `${stem}.txt`)];
  if (track.title) {
    const safeTitle = track.title.replace(/[\\/:*?"<>|]/g, '').trim();
    if (safeTitle) {
      candidates.push(path.join(dir, `${safeTitle}.lrc`));
      candidates.push(path.join(dir, 'lyrics', `${safeTitle}.lrc`));
      if (track.trackNumber != null) {
        const pad = String(track.trackNumber).padStart(2, '0');
        candidates.push(path.join(dir, `${pad} - ${safeTitle}.lrc`));
      }
    }
  }
  return candidates.find((p) => fs.existsSync(p) && fs.statSync(p).isFile()) || null;
}

export function resolveTrackLyrics(track) {
  if (!track) return { synced: false, rawText: '', lines: [], source: 'none' };

  const snapshot = store.getSnapshot();
  const custom = snapshot.customLyrics?.[track.id];
  if (custom && custom.trim()) {
    return { ...parseLyricsText(custom), source: 'custom' };
  }

  const sidecarPath = findSidecarDynamic(track);
  if (sidecarPath) {
    try {
      const content = fs.readFileSync(sidecarPath, 'utf8');
      if (content.trim()) {
        return { ...parseLyricsText(content), source: 'sidecar' };
      }
    } catch {
      // ignore
    }
  }

  if (track.embeddedLyrics && track.embeddedLyrics.trim()) {
    return { ...parseLyricsText(track.embeddedLyrics), source: 'embedded' };
  }

  return { synced: false, rawText: '', lines: [], source: 'none' };
}
