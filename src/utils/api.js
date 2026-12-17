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

export const api = {
  bootstrap: () => request('/api/bootstrap'),
  scan: (force = false) =>
    request('/api/scan', { method: 'POST', body: JSON.stringify({ force }) }),
  addFolder: (folderPath) =>
    request('/api/folders', { method: 'POST', body: JSON.stringify({ path: folderPath }) }),
  removeFolder: (folderPath) =>
    request('/api/folders', { method: 'DELETE', body: JSON.stringify({ path: folderPath }) }),
  addFiles: (paths) =>
    request('/api/files', { method: 'POST', body: JSON.stringify({ paths }) }),
  browseFs: (dirPath = '') =>
    request(`/api/fs/browse${dirPath ? `?path=${encodeURIComponent(dirPath)}` : ''}`),
  toggleLike: (trackId) =>
    request('/api/likes/toggle', { method: 'POST', body: JSON.stringify({ trackId }) }),
  createPlaylist: (payload) =>
    request('/api/playlists', { method: 'POST', body: JSON.stringify(payload) }),
  updatePlaylist: (id, payload) =>
    request(`/api/playlists/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deletePlaylist: (id) =>
    request(`/api/playlists/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  addTracksToPlaylist: (id, trackIds) =>
    request(`/api/playlists/${encodeURIComponent(id)}/tracks`, {
      method: 'POST',
      body: JSON.stringify({ trackIds }),
    }),
  removeTrackFromPlaylist: (id, trackId) =>
    request(
      `/api/playlists/${encodeURIComponent(id)}/tracks/${encodeURIComponent(trackId)}`,
      { method: 'DELETE' }
    ),
  getLyrics: (trackId) => request(`/api/lyrics/${encodeURIComponent(trackId)}`),
  saveLyrics: (trackId, text) =>
    request(`/api/lyrics/${encodeURIComponent(trackId)}`, {
      method: 'PUT',
      body: JSON.stringify({ text }),
    }),
  recordPlay: (trackId) =>
    request('/api/history/play', { method: 'POST', body: JSON.stringify({ trackId }) }),
};
