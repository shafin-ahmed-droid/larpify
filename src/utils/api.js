import {
  getLarpifyMediaPlugin,
  isAndroidNative,
  setMediaBaseUrl,
} from './platform';

async function request(url, options = {}) {
  const res = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

async function callNative(method, args = {}) {
  const plugin = getLarpifyMediaPlugin();
  const res = await plugin[method](args);
  if (res?.baseUrl) {
    setMediaBaseUrl(res.baseUrl);
  }
  return res;
}

export const api = {
  bootstrap: async () => {
    if (isAndroidNative()) {
      await callNative('getServerInfo');
      return callNative('bootstrap');
    }
    return request('/api/bootstrap');
  },
  requestAudioPermission: () =>
    isAndroidNative() ? callNative('requestAudioPermission') : Promise.resolve(null),
  pickAndroidFiles: () =>
    isAndroidNative() ? callNative('pickAudioFiles') : Promise.resolve(null),
  pickAndroidFolder: () =>
    isAndroidNative() ? callNative('pickFolder') : Promise.resolve(null),
  scan: (force = false) =>
    isAndroidNative()
      ? callNative('scan', { force })
      : request('/api/scan', { method: 'POST', body: JSON.stringify({ force }) }),
  addFolder: (folderPath) =>
    isAndroidNative()
      ? callNative('pickFolder')
      : request('/api/folders', {
          method: 'POST',
          body: JSON.stringify({ path: folderPath }),
        }),
  removeFolder: (folderPath) =>
    isAndroidNative()
      ? callNative('removeFolder', { path: folderPath })
      : request('/api/folders', {
          method: 'DELETE',
          body: JSON.stringify({ path: folderPath }),
        }),
  addFiles: (paths) =>
    isAndroidNative()
      ? callNative('pickAudioFiles')
      : request('/api/files', {
          method: 'POST',
          body: JSON.stringify({ paths }),
        }),
  browseFs: (dirPath = '') =>
    request(`/api/fs/browse${dirPath ? `?path=${encodeURIComponent(dirPath)}` : ''}`),
  toggleLike: (trackId) =>
    isAndroidNative()
      ? callNative('toggleLike', { trackId })
      : request('/api/likes/toggle', {
          method: 'POST',
          body: JSON.stringify({ trackId }),
        }),
  createPlaylist: (payload) =>
    isAndroidNative()
      ? callNative('createPlaylist', payload)
      : request('/api/playlists', {
          method: 'POST',
          body: JSON.stringify(payload),
        }),
  updatePlaylist: (id, payload) =>
    isAndroidNative()
      ? callNative('updatePlaylist', { id, ...payload })
      : request(`/api/playlists/${encodeURIComponent(id)}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        }),
  deletePlaylist: (id) =>
    isAndroidNative()
      ? callNative('deletePlaylist', { id })
      : request(`/api/playlists/${encodeURIComponent(id)}`, {
          method: 'DELETE',
        }),
  addTracksToPlaylist: (id, trackIds) =>
    isAndroidNative()
      ? callNative('addTracksToPlaylist', { id, trackIds })
      : request(`/api/playlists/${encodeURIComponent(id)}/tracks`, {
          method: 'POST',
          body: JSON.stringify({ trackIds }),
        }),
  removeTrackFromPlaylist: (id, trackId) =>
    isAndroidNative()
      ? callNative('removeTrackFromPlaylist', { id, trackId })
      : request(
          `/api/playlists/${encodeURIComponent(id)}/tracks/${encodeURIComponent(trackId)}`,
          { method: 'DELETE' }
        ),
  getLyrics: (trackId) =>
    isAndroidNative()
      ? callNative('getLyrics', { trackId })
      : request(`/api/lyrics/${encodeURIComponent(trackId)}`),
  saveLyrics: (trackId, text) =>
    isAndroidNative()
      ? callNative('saveLyrics', { trackId, text })
      : request(`/api/lyrics/${encodeURIComponent(trackId)}`, {
          method: 'PUT',
          body: JSON.stringify({ text }),
        }),
  recordPlay: (trackId) =>
    isAndroidNative()
      ? callNative('recordPlay', { trackId })
      : request('/api/history/play', {
          method: 'POST',
          body: JSON.stringify({ trackId }),
        }),
};
