import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { parseFile } from 'music-metadata';
import { COVERS_DIR, ensureDirs, store } from './store.js';
import { parseCueFile } from './cueParser.js';
import { resolveBinary } from './binaries.js';

const execFileAsync = promisify(execFile);

export const AUDIO_EXTENSIONS = new Set([
  '.mp3',
  '.flac',
  '.m4a',
  '.mp4',
  '.aac',
  '.ogg',
  '.oga',
  '.opus',
  '.wav',
  '.webm',
  '.aiff',
  '.aif',
  '.wma',
  '.alac',
  '.ape',
  '.wv',
  '.m4b',
]);

const COVER_FILENAMES = [
  'cover.jpg',
  'cover.jpeg',
  'cover.png',
  'cover.webp',
  'folder.jpg',
  'folder.jpeg',
  'folder.png',
  'front.jpg',
  'front.png',
  'album.jpg',
  'album.png',
  'artwork.jpg',
  'artwork.png',
];

function hashString(str) {
  return crypto.createHash('sha1').update(str).digest('hex').slice(0, 16);
}

function saveCoverBuffer(buf, mime = 'image/jpeg') {
  if (!buf || !buf.length) return null;
  const hash = crypto.createHash('sha1').update(buf).digest('hex').slice(0, 20);
  let ext = '.jpg';
  if (mime.includes('png')) ext = '.png';
  else if (mime.includes('webp')) ext = '.webp';
  const coverId = `${hash}${ext}`;
  const outPath = path.join(COVERS_DIR, coverId);
  if (!fs.existsSync(outPath)) {
    fs.writeFileSync(outPath, buf);
  }
  return coverId;
}

function findFolderCover(dir) {
  try {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    const filesLower = new Map();
    for (const e of entries) {
      if (e.isFile()) filesLower.set(e.name.toLowerCase(), path.join(dir, e.name));
    }

    for (const candidate of COVER_FILENAMES) {
      if (filesLower.has(candidate)) {
        const p = filesLower.get(candidate);
        const buf = fs.readFileSync(p);
        const ext = path.extname(p).toLowerCase();
        return saveCoverBuffer(buf, ext === '.png' ? 'image/png' : 'image/jpeg');
      }
    }

    // Check covers/ or artwork/ subfolder
    for (const sub of ['covers', 'artwork', 'scans']) {
      const subDir = entries.find((e) => e.isDirectory() && e.name.toLowerCase() === sub);
      if (subDir) {
        const subFiles = fs
          .readdirSync(path.join(dir, subDir.name))
          .filter((f) => /\.(jpe?g|png|webp)$/i.test(f))
          .sort((a, b) => {
            const af = /front|cover/i.test(a) ? 0 : 1;
            const bf = /front|cover/i.test(b) ? 0 : 1;
            return af - bf || a.localeCompare(b);
          });
        if (subFiles.length > 0) {
          const p = path.join(dir, subDir.name, subFiles[0]);
          const buf = fs.readFileSync(p);
          const ext = path.extname(p).toLowerCase();
          return saveCoverBuffer(buf, ext === '.png' ? 'image/png' : 'image/jpeg');
        }
      }
    }
  } catch {
    // ignore
  }
  return null;
}

async function probeFileWithFfprobe(filePath) {
  try {
    const { stdout } = await execFileAsync(resolveBinary('ffprobe'), [
      '-v',
      'quiet',
      '-print_format',
      'json',
      '-show_format',
      '-show_streams',
      filePath,
    ]);
    return JSON.parse(stdout);
  } catch {
    return null;
  }
}

async function extractVideoFrameCover(filePath, duration) {
  try {
    const seekSec = duration && duration > 4 ? Math.min(3, duration * 0.15) : 0;
    const tmpName = `frame_${hashString(filePath)}.jpg`;
    const outPath = path.join(COVERS_DIR, tmpName);
    if (fs.existsSync(outPath)) return tmpName;

    await execFileAsync(resolveBinary('ffmpeg'), [
      '-y',
      '-ss',
      String(seekSec.toFixed(2)),
      '-i',
      filePath,
      '-frames:v',
      '1',
      '-vf',
      'scale=640:-2:force_original_aspect_ratio=decrease',
      '-q:v',
      '3',
      outPath,
    ]);
    if (fs.existsSync(outPath) && fs.statSync(outPath).size > 0) {
      return tmpName;
    }
  } catch {
    // ignore if no video stream or ffmpeg fails
  }
  return null;
}

function formatTimestampLrc(ms) {
  const totalSecs = Math.max(0, ms / 1000);
  const mins = Math.floor(totalSecs / 60);
  const secs = totalSecs % 60;
  return `[${String(mins).padStart(2, '0')}:${secs.toFixed(2).padStart(5, '0')}]`;
}

function extractEmbeddedLyrics(meta) {
  if (!meta) return null;
  const commonLyrics = meta.common?.lyrics;
  if (Array.isArray(commonLyrics) && commonLyrics.length > 0) {
    for (const item of commonLyrics) {
      if (typeof item === 'string' && item.trim()) return item.trim();
      if (item && typeof item === 'object') {
        if (Array.isArray(item.syncText) && item.syncText.length > 0) {
          const lines = item.syncText
            .filter((s) => s.text)
            .map((s) => `${formatTimestampLrc(s.timestamp || 0)}${s.text.trim()}`);
          if (lines.length) return lines.join('\n');
        }
        if (typeof item.text === 'string' && item.text.trim()) {
          return item.text.trim();
        }
      }
    }
  }

  // Fallback: inspect native tags
  if (meta.native) {
    for (const tagList of Object.values(meta.native)) {
      if (!Array.isArray(tagList)) continue;
      for (const tag of tagList) {
        const id = String(tag.id || '').toUpperCase();
        if (['USLT', 'LYRICS', 'UNSYNCEDLYRICS', '©LYR', 'ULT'].includes(id)) {
          if (typeof tag.value === 'string' && tag.value.trim()) {
            return tag.value.trim();
          }
          if (tag.value && typeof tag.value.text === 'string' && tag.value.text.trim()) {
            return tag.value.text.trim();
          }
        }
      }
    }
  }
  return null;
}

function findSidecarLyrics(filePath, trackTitle = '', trackNumber = null) {
  const dir = path.dirname(filePath);
  const stem = path.parse(filePath).name;
  const candidates = [
    path.join(dir, `${stem}.lrc`),
    path.join(dir, `${stem}.txt`),
  ];

  if (trackTitle) {
    const safeTitle = trackTitle.replace(/[\\/:*?"<>|]/g, '').trim();
    if (safeTitle) {
      candidates.push(path.join(dir, `${safeTitle}.lrc`));
      candidates.push(path.join(dir, 'lyrics', `${safeTitle}.lrc`));
      if (trackNumber != null) {
        const pad = String(trackNumber).padStart(2, '0');
        candidates.push(path.join(dir, `${pad} - ${safeTitle}.lrc`));
        candidates.push(path.join(dir, `${pad}. ${safeTitle}.lrc`));
      }
    }
  }

  for (const p of candidates) {
    if (fs.existsSync(p) && fs.statSync(p).isFile()) {
      return p;
    }
  }
  return null;
}

function cleanFallbackTitle(filename) {
  const stem = path.parse(filename).name;
  // Keep UUIDs or normal punctuation intact; prettify snake_case filenames
  const looksLikeUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(stem);
  if (!looksLikeUuid && stem.includes('_') && !stem.includes(' ')) {
    return stem.replace(/_/g, ' ').trim();
  }
  return stem.trim();
}

function cleanCodecName(codec, ext) {
  if (codec) {
    const up = codec.toUpperCase();
    if (up.includes('FLAC')) return 'FLAC';
    if (up.includes('ALAC')) return 'ALAC';
    if (up.includes('AAC') || up.includes('MPEG-4')) return 'AAC';
    if (up.includes('MP3') || up.includes('LAYER 3') || up === 'MPEG') return 'MP3';
    if (up.includes('OPUS')) return 'OPUS';
    if (up.includes('VORBIS')) return 'OGG';
    if (up.includes('PCM')) return 'WAV';
    return up;
  }
  return ext.replace('.', '').toUpperCase() || 'AUDIO';
}

function walkDirectory(dir, audioFiles, cueFiles) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }

  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkDirectory(full, audioFiles, cueFiles);
    } else if (entry.isFile()) {
      const ext = path.extname(entry.name).toLowerCase();
      if (ext === '.cue') {
        cueFiles.push(full);
      } else if (AUDIO_EXTENSIONS.has(ext)) {
        audioFiles.push(full);
      }
    }
  }
}

async function readAudioTechnicals(filePath, { needCoverExtraction = true } = {}) {
  let meta = null;
  try {
    meta = await parseFile(filePath, { duration: true, skipCovers: !needCoverExtraction });
  } catch {
    meta = null;
  }

  let duration = meta?.format?.duration || 0;
  let codec = meta?.format?.codec || '';
  let sampleRate = meta?.format?.sampleRate || null;
  let bitDepth = meta?.format?.bitsPerSample || null;
  let bitrate = meta?.format?.bitrate ? Math.round(meta.format.bitrate / 1000) : null;
  let hasVideoStream = false;

  // Fallback to ffprobe when duration/codec missing or for mp4 video detection
  const ext = path.extname(filePath).toLowerCase();
  if (!duration || !codec || ext === '.mp4' || ext === '.webm') {
    const probe = await probeFileWithFfprobe(filePath);
    if (probe) {
      if (!duration && probe.format?.duration) {
        duration = parseFloat(probe.format.duration) || 0;
      }
      const audioStream = (probe.streams || []).find((s) => s.codec_type === 'audio');
      const videoStream = (probe.streams || []).find(
        (s) => s.codec_type === 'video' && s.disposition?.attached_pic !== 1
      );
      hasVideoStream = Boolean(videoStream);
      if (audioStream) {
        if (!codec) codec = audioStream.codec_name;
        if (!sampleRate && audioStream.sample_rate) {
          sampleRate = parseInt(audioStream.sample_rate, 10) || null;
        }
        if (!bitDepth && audioStream.bits_per_raw_sample) {
          bitDepth = parseInt(audioStream.bits_per_raw_sample, 10) || null;
        }
        if (!bitrate && (audioStream.bit_rate || probe.format?.bit_rate)) {
          bitrate = Math.round(
            parseInt(audioStream.bit_rate || probe.format.bit_rate, 10) / 1000
          );
        }
      }
    }
  }

  let coverId = null;
  if (needCoverExtraction) {
    const pic = meta?.common?.picture?.[0];
    if (pic?.data) {
      coverId = saveCoverBuffer(pic.data, pic.format || 'image/jpeg');
    }
    if (!coverId) {
      coverId = findFolderCover(path.dirname(filePath));
    }
    if (!coverId && hasVideoStream) {
      coverId = await extractVideoFrameCover(filePath, duration);
    }
  }

  return {
    meta,
    duration,
    codec: cleanCodecName(codec, ext),
    sampleRate,
    bitDepth,
    bitrate,
    coverId,
  };
}

export async function scanLibrary({ force = false } = {}) {
  ensureDirs();
  const snapshot = store.getSnapshot();
  const existingById = new Map((snapshot.tracks || []).map((t) => [t.id, t]));

  const audioFileSet = new Set();
  const cueFileSet = new Set();

  for (const folder of snapshot.folders) {
    if (!fs.existsSync(folder)) continue;
    const foundAudio = [];
    const foundCues = [];
    walkDirectory(folder, foundAudio, foundCues);
    foundAudio.forEach((f) => audioFileSet.add(path.resolve(f)));
    foundCues.forEach((f) => cueFileSet.add(path.resolve(f)));
  }

  for (const file of snapshot.files) {
    const resolved = path.resolve(file);
    if (!fs.existsSync(resolved)) continue;
    const ext = path.extname(resolved).toLowerCase();
    if (ext === '.cue') cueFileSet.add(resolved);
    else if (AUDIO_EXTENSIONS.has(ext)) audioFileSet.add(resolved);
  }

  const cueClaimedFiles = new Set();
  const newTracks = [];

  // 1. Process CUE sheets first
  for (const cuePath of cueFileSet) {
    try {
      const parsed = parseCueFile(cuePath);
      if (!parsed.tracks.length) continue;

      // Group tracks by referenced audio file so we inspect each backing file once
      const byFile = new Map();
      for (const ct of parsed.tracks) {
        const resolvedAudio = path.resolve(ct.filePath);
        cueClaimedFiles.add(resolvedAudio);
        if (!byFile.has(resolvedAudio)) byFile.set(resolvedAudio, []);
        byFile.get(resolvedAudio).push(ct);
      }

      for (const [audioPath, cueTracks] of byFile.entries()) {
        const stat = fs.statSync(audioPath);
        const cueStat = fs.statSync(cuePath);
        const tech = await readAudioTechnicals(audioPath);
        const totalDuration = tech.duration || 0;
        const folderAlbum = path.basename(path.dirname(audioPath));

        for (const ct of cueTracks) {
          const id = hashString(`${cuePath}#${ct.trackNumber}`);
          const cueStart = ct.cueStart;
          const cueEnd = ct.cueEnd !== null ? ct.cueEnd : totalDuration;
          const dur = Math.max(0, cueEnd - cueStart);
          const title = ct.title || `Track ${ct.trackNumber}`;
          const artist =
            ct.artist ||
            parsed.albumMeta.albumArtist ||
            tech.meta?.common?.artist ||
            'Unknown Artist';
          const album =
            parsed.albumMeta.album ||
            tech.meta?.common?.album ||
            folderAlbum ||
            'Unknown Album';
          const sidecarLyricsPath = findSidecarLyrics(audioPath, title, ct.trackNumber);
          const cached = existingById.get(id);

          newTracks.push({
            id,
            title,
            artist,
            album,
            albumArtist: parsed.albumMeta.albumArtist || artist,
            year: parsed.albumMeta.year || tech.meta?.common?.year || null,
            genre: parsed.albumMeta.genre || tech.meta?.common?.genre?.[0] || null,
            trackNumber: ct.trackNumber,
            discNumber: 1,
            duration: dur,
            filePath: audioPath,
            ext: path.extname(audioPath).toLowerCase(),
            codec: tech.codec,
            sampleRate: tech.sampleRate,
            bitDepth: tech.bitDepth,
            bitrate: tech.bitrate,
            coverId: tech.coverId,
            cueFile: cuePath,
            cueStart,
            cueEnd,
            embeddedLyrics: null,
            sidecarLyricsPath,
            mtimeMs: Math.max(stat.mtimeMs, cueStat.mtimeMs),
            size: stat.size,
            addedAt: cached?.addedAt || Date.now(),
          });
        }
      }
    } catch (err) {
      console.error(`[larpify] Failed to parse CUE ${cuePath}:`, err.message);
    }
  }

  // 2. Process standalone audio files not claimed by a CUE sheet
  for (const audioPath of audioFileSet) {
    if (cueClaimedFiles.has(audioPath)) continue;
    try {
      const stat = fs.statSync(audioPath);
      const id = hashString(audioPath);
      const cached = existingById.get(id);

      const coverExists =
        !cached?.coverId || fs.existsSync(path.join(COVERS_DIR, cached.coverId));

      if (
        !force &&
        cached &&
        cached.mtimeMs === stat.mtimeMs &&
        cached.size === stat.size &&
        coverExists
      ) {
        newTracks.push(cached);
        continue;
      }

      const tech = await readAudioTechnicals(audioPath);
      const common = tech.meta?.common || {};
      const parentDirName = path.basename(path.dirname(audioPath));

      let title = common.title ? String(common.title).trim() : '';
      let artist = common.artist ? String(common.artist).trim() : '';

      if (!title) {
        const cleaned = cleanFallbackTitle(path.basename(audioPath));
        // If filename looks like "Artist - Title"
        const dashSplit = cleaned.split(' - ');
        if (!artist && dashSplit.length === 2 && dashSplit[0].trim() && dashSplit[1].trim()) {
          artist = dashSplit[0].trim();
          title = dashSplit[1].trim();
        } else {
          title = cleaned;
        }
      }

      const album = common.album
        ? String(common.album).trim()
        : parentDirName || 'Local Singles';
      const finalArtist = artist || common.albumartist || 'Local Artist';
      const embeddedLyrics = extractEmbeddedLyrics(tech.meta);
      const sidecarLyricsPath = findSidecarLyrics(audioPath, title, common.track?.no);

      newTracks.push({
        id,
        title,
        artist: finalArtist,
        album,
        albumArtist: common.albumartist ? String(common.albumartist).trim() : finalArtist,
        year: common.year || null,
        genre: common.genre?.[0] || null,
        trackNumber: common.track?.no || null,
        discNumber: common.disk?.no || 1,
        duration: tech.duration || 0,
        filePath: audioPath,
        ext: path.extname(audioPath).toLowerCase(),
        codec: tech.codec,
        sampleRate: tech.sampleRate,
        bitDepth: tech.bitDepth,
        bitrate: tech.bitrate,
        coverId: tech.coverId,
        cueFile: null,
        cueStart: null,
        cueEnd: null,
        embeddedLyrics,
        sidecarLyricsPath,
        mtimeMs: stat.mtimeMs,
        size: stat.size,
        addedAt: cached?.addedAt || Math.round(stat.birthtimeMs || stat.mtimeMs || Date.now()),
      });
    } catch (err) {
      console.error(`[larpify] Failed to scan ${audioPath}:`, err.message);
    }
  }

  // Sort nicely: Album, Disc, Track #, Title
  newTracks.sort((a, b) => {
    const alb = (a.album || '').localeCompare(b.album || '');
    if (alb !== 0) return alb;
    const disc = (a.discNumber || 1) - (b.discNumber || 1);
    if (disc !== 0) return disc;
    const trk = (a.trackNumber ?? 9999) - (b.trackNumber ?? 9999);
    if (trk !== 0) return trk;
    return (a.title || '').localeCompare(b.title || '');
  });

  store.setTracks(newTracks);
  return newTracks;
}
