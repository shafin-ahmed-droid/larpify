import fs from 'node:fs';
import path from 'node:path';

/**
 * Convert CUE timestamp MM:SS:FF (75 CD frames per second) to seconds.
 */
function cueTimeToSeconds(timeStr) {
  const match = /^(\d+):(\d{1,2}):(\d{1,2})$/.exec(timeStr.trim());
  if (!match) return 0;
  const mins = Number(match[1]);
  const secs = Number(match[2]);
  const frames = Number(match[3]);
  return mins * 60 + secs + frames / 75;
}

function unquote(val) {
  const s = val.trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    return s.slice(1, -1);
  }
  return s;
}

/**
 * Parse a .cue sheet file into album metadata + track entries with start/end offsets.
 */
export function parseCueFile(cuePath) {
  const raw = fs.readFileSync(cuePath, 'utf8').replace(/^\uFEFF/, '');
  const lines = raw.split(/\r?\n/);
  const dir = path.dirname(cuePath);

  const albumMeta = {
    album: '',
    albumArtist: '',
    genre: '',
    year: null,
  };

  let currentFile = null;
  let currentTrack = null;
  const tracks = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (line.startsWith('REM ')) {
      const rem = line.slice(4).trim();
      const dateMatch = /^DATE\s+(.+)$/i.exec(rem);
      if (dateMatch && !currentTrack) {
        const y = parseInt(unquote(dateMatch[1]), 10);
        if (!Number.isNaN(y)) albumMeta.year = y;
      }
      const genreMatch = /^GENRE\s+(.+)$/i.exec(rem);
      if (genreMatch && !currentTrack) {
        albumMeta.genre = unquote(genreMatch[1]);
      }
      continue;
    }

    const fileMatch = /^FILE\s+(".*?"|\S+)\s+\S+$/i.exec(line);
    if (fileMatch) {
      const declared = unquote(fileMatch[1]);
      let resolved = path.resolve(dir, declared);
      if (!fs.existsSync(resolved)) {
        // Try matching stem in same folder
        const stem = path.parse(declared).name.toLowerCase();
        const candidates = fs.readdirSync(dir);
        const found = candidates.find((c) => {
          const parsed = path.parse(c);
          return (
            parsed.name.toLowerCase() === stem &&
            ['.flac', '.wav', '.ape', '.wv', '.mp3', '.m4a'].includes(parsed.ext.toLowerCase())
          );
        });
        if (found) resolved = path.join(dir, found);
      }
      currentFile = resolved;
      continue;
    }

    const trackMatch = /^TRACK\s+(\d+)\s+(\S+)$/i.exec(line);
    if (trackMatch) {
      if (currentTrack) tracks.push(currentTrack);
      const trackType = trackMatch[2].toUpperCase();
      currentTrack =
        trackType === 'AUDIO'
          ? {
              trackNumber: parseInt(trackMatch[1], 10),
              title: '',
              artist: '',
              filePath: currentFile,
              index00: null,
              index01: null,
            }
          : null;
      continue;
    }

    const titleMatch = /^TITLE\s+(.+)$/i.exec(line);
    if (titleMatch) {
      const val = unquote(titleMatch[1]);
      if (currentTrack) currentTrack.title = val;
      else albumMeta.album = val;
      continue;
    }

    const perfMatch = /^PERFORMER\s+(.+)$/i.exec(line);
    if (perfMatch) {
      const val = unquote(perfMatch[1]);
      if (currentTrack) currentTrack.artist = val;
      else albumMeta.albumArtist = val;
      continue;
    }

    const indexMatch = /^INDEX\s+(\d+)\s+(\d+:\d{1,2}:\d{1,2})$/i.exec(line);
    if (indexMatch && currentTrack) {
      const idxNum = indexMatch[1];
      const secs = cueTimeToSeconds(indexMatch[2]);
      if (idxNum === '00') currentTrack.index00 = secs;
      if (idxNum === '01') currentTrack.index01 = secs;
    }
  }

  if (currentTrack) tracks.push(currentTrack);

  // Compute cueStart / cueEnd per file
  const validTracks = tracks.filter(
    (t) => t.filePath && fs.existsSync(t.filePath) && t.index01 !== null
  );

  for (let i = 0; i < validTracks.length; i++) {
    const t = validTracks[i];
    const next = validTracks[i + 1];
    t.cueStart = t.index01;
    if (next && next.filePath === t.filePath) {
      t.cueEnd = next.index01;
    } else {
      t.cueEnd = null;
    }
  }

  return {
    albumMeta,
    tracks: validTracks,
  };
}
