import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { TRANSCODES_DIR, ensureDirs } from './store.js';
import { resolveBinary } from './binaries.js';

const execFileAsync = promisify(execFile);

const MIME_BY_EXT = {
  '.mp3': 'audio/mpeg',
  '.flac': 'audio/flac',
  '.m4a': 'audio/mp4',
  '.mp4': 'audio/mp4',
  '.m4b': 'audio/mp4',
  '.aac': 'audio/aac',
  '.ogg': 'audio/ogg',
  '.oga': 'audio/ogg',
  '.opus': 'audio/opus',
  '.wav': 'audio/wav',
  '.webm': 'audio/webm',
};

const TRANSCODE_EXTENSIONS = new Set(['.wma', '.ape', '.wv', '.alac', '.aiff', '.aif']);

const inFlightTranscodes = new Map();

async function ensurePlayableFile(track) {
  const ext = (track.ext || path.extname(track.filePath)).toLowerCase();
  const isAlacCodec = (track.codec || '').toUpperCase() === 'ALAC';

  if (!TRANSCODE_EXTENSIONS.has(ext) && !isAlacCodec) {
    return {
      filePath: track.filePath,
      mime: MIME_BY_EXT[ext] || 'application/octet-stream',
    };
  }

  ensureDirs();
  const key = crypto
    .createHash('sha1')
    .update(`${track.filePath}:${track.mtimeMs || 0}`)
    .digest('hex')
    .slice(0, 16);
  const cachedOut = path.join(TRANSCODES_DIR, `${key}.flac`);

  if (fs.existsSync(cachedOut) && fs.statSync(cachedOut).size > 0) {
    return { filePath: cachedOut, mime: 'audio/flac' };
  }

  if (!inFlightTranscodes.has(key)) {
    const job = execFileAsync(resolveBinary('ffmpeg'), [
      '-y',
      '-i',
      track.filePath,
      '-vn',
      '-c:a',
      'flac',
      cachedOut,
    ]).finally(() => inFlightTranscodes.delete(key));
    inFlightTranscodes.set(key, job);
  }

  await inFlightTranscodes.get(key);
  return { filePath: cachedOut, mime: 'audio/flac' };
}

export async function streamTrackAudio(req, res, track) {
  if (!track || !fs.existsSync(track.filePath)) {
    res.status(404).json({ error: 'Audio file not found on disk' });
    return;
  }

  const { filePath, mime } = await ensurePlayableFile(track);
  const stat = fs.statSync(filePath);
  const total = stat.size;
  const range = req.headers.range;

  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Type', mime);
  res.setHeader('Cache-Control', 'no-cache');

  if (range) {
    const parts = range.replace(/bytes=/, '').split('-');
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? Math.min(parseInt(parts[1], 10), total - 1) : total - 1;

    if (Number.isNaN(start) || start >= total || end < start) {
      res.status(416).setHeader('Content-Range', `bytes */${total}`).end();
      return;
    }

    const chunkSize = end - start + 1;
    res.status(206);
    res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
    res.setHeader('Content-Length', chunkSize);
    fs.createReadStream(filePath, { start, end }).pipe(res);
  } else {
    res.status(200);
    res.setHeader('Content-Length', total);
    fs.createReadStream(filePath).pipe(res);
  }
}
