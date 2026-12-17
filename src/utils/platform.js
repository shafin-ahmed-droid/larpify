import { Capacitor, registerPlugin } from '@capacitor/core';

const LarpifyMedia = registerPlugin('LarpifyMedia');

let mediaBaseUrl = '';

export function isAndroidNative() {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

export function getLarpifyMediaPlugin() {
  return LarpifyMedia;
}

export function setMediaBaseUrl(url) {
  if (url) mediaBaseUrl = url.replace(/\/+$/, '');
}

export function getMediaBaseUrl() {
  return mediaBaseUrl;
}

export function buildCoverUrl(coverId) {
  if (!coverId) return null;
  if (isAndroidNative()) {
    return mediaBaseUrl ? `${mediaBaseUrl}/cover/${encodeURIComponent(coverId)}` : null;
  }
  return `/api/cover/${encodeURIComponent(coverId)}`;
}

export function buildStreamUrl(trackId) {
  if (isAndroidNative()) {
    return mediaBaseUrl
      ? `${mediaBaseUrl}/stream/${encodeURIComponent(trackId)}`
      : '';
  }
  return `/api/stream/${encodeURIComponent(trackId)}`;
}
