import fs from 'node:fs';
import path from 'node:path';

/**
 * Resolve bundled ffmpeg/ffprobe binary when packaged via Electron extraResources,
 * falling back to system PATH during local development.
 */
export function resolveBinary(name) {
  const envKey = `LARPIFY_${name.toUpperCase()}_PATH`;
  if (process.env[envKey] && fs.existsSync(process.env[envKey])) {
    return process.env[envKey];
  }

  const fileName = process.platform === 'win32' ? `${name}.exe` : name;
  if (process.resourcesPath) {
    const bundled = path.join(process.resourcesPath, 'bin', fileName);
    if (fs.existsSync(bundled)) return bundled;
  }

  return name;
}
