import { buildCoverUrl } from './platform';

export function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const whole = Math.floor(seconds);
  const hrs = Math.floor(whole / 3600);
  const mins = Math.floor((whole % 3600) / 60);
  const secs = whole % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function formatTotalDuration(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0 min';
  const totalMins = Math.round(seconds / 60);
  if (totalMins < 60) return `${Math.max(1, totalMins)} min`;
  const hrs = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  return mins > 0 ? `${hrs} hr ${mins} min` : `${hrs} hr`;
}

export function formatAudioSpec(track) {
  if (!track) return '';
  const parts = [];
  if (track.codec) parts.push(track.codec);
  if (track.bitDepth && track.sampleRate) {
    parts.push(`${track.bitDepth}-bit / ${(track.sampleRate / 1000).toFixed(1)} kHz`);
  } else if (track.sampleRate) {
    parts.push(`${(track.sampleRate / 1000).toFixed(1)} kHz`);
  } else if (track.bitrate) {
    parts.push(`${track.bitrate} kbps`);
  }
  return parts.join(' · ');
}

export function coverUrl(coverId) {
  return buildCoverUrl(coverId);
}

export function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

const colorCache = new Map();

export function extractAccentColor(url) {
  if (!url) return Promise.resolve('250, 45, 72');
  if (colorCache.has(url)) return Promise.resolve(colorCache.get(url));

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 16;
        canvas.height = 16;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, 16, 16);
        const data = ctx.getImageData(0, 0, 16, 16).data;
        let rSum = 0;
        let gSum = 0;
        let bSum = 0;
        let weightSum = 0;

        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const max = Math.max(r, g, b);
          const min = Math.min(r, g, b);
          const sat = max === 0 ? 0 : (max - min) / max;
          const lum = (r + g + b) / 3;
          // Prefer vibrant mid-tone pixels over pure black/white
          if (lum < 25 || lum > 235) continue;
          const weight = 0.4 + sat * 2.0;
          rSum += r * weight;
          gSum += g * weight;
          bSum += b * weight;
          weightSum += weight;
        }

        if (weightSum > 0) {
          const rgb = `${Math.round(rSum / weightSum)}, ${Math.round(
            gSum / weightSum
          )}, ${Math.round(bSum / weightSum)}`;
          colorCache.set(url, rgb);
          resolve(rgb);
          return;
        }
      } catch {
        // ignore canvas errors
      }
      resolve('120, 130, 165');
    };
    img.onerror = () => resolve('120, 130, 165');
    img.src = url;
  });
}

export function pathDirname(p) {
  if (!p) return '';
  const norm = p.replace(/\\/g, '/').replace(/\/+$/, '');
  const idx = norm.lastIndexOf('/');
  if (idx <= 0) return idx === 0 ? '/' : '';
  return norm.slice(0, idx);
}

export function pathBasename(p) {
  if (!p) return '';
  const norm = p.replace(/\\/g, '/').replace(/\/+$/, '');
  const idx = norm.lastIndexOf('/');
  return idx >= 0 ? norm.slice(idx + 1) || '/' : norm;
}

export function normalizePath(p) {
  if (!p) return '';
  const norm = p.replace(/\\/g, '/').replace(/\/+$/, '');
  return norm || '/';
}

