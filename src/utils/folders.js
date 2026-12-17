import { normalizePath, pathBasename, pathDirname } from './format';

/**
 * Check whether `targetDir` is equal to or nested inside `rootDir`.
 */
export function isPathInside(targetPath, rootPath) {
  const t = normalizePath(targetPath);
  const r = normalizePath(rootPath);
  if (!t || !r) return false;
  if (r === '/') return t.startsWith('/');
  return t === r || t.startsWith(`${r}/`);
}

/**
 * Compute folder tree details for a selected folder path (or top-level roots when `currentFolder` is null).
 */
export function buildFolderViewData(folders, files, tracks, currentFolder) {
  const normalizedRoots = folders.map(normalizePath);

  // Build stats for watched root folders
  const watchedSummaries = normalizedRoots.map((root) => {
    const insideTracks = tracks.filter((t) => isPathInside(t.filePath, root));
    const coverTrack = insideTracks.find((t) => t.coverId);
    const codecs = [...new Set(insideTracks.map((t) => t.codec).filter(Boolean))];
    return {
      path: root,
      name: pathBasename(root),
      trackCount: insideTracks.length,
      duration: insideTracks.reduce((acc, t) => acc + (t.duration || 0), 0),
      coverId: coverTrack?.coverId || null,
      codecs,
      tracks: insideTracks,
      isWatchedRoot: true,
    };
  });

  // Tracks added individually outside any watched folder
  const standaloneTracks = tracks.filter(
    (t) => !normalizedRoots.some((root) => isPathInside(t.filePath, root))
  );

  // All unique directories containing tracks
  const trackDirs = new Map();
  for (const t of tracks) {
    const dir = pathDirname(t.filePath);
    if (!dir) continue;
    if (!trackDirs.has(dir)) trackDirs.set(dir, []);
    trackDirs.get(dir).push(t);
  }

  if (!currentFolder) {
    // Also surface leaf album/track folders for instant one-click browsing at root level
    const folderCards = [];
    for (const [dirPath, dirTracks] of trackDirs.entries()) {
      const coverTrack = dirTracks.find((t) => t.coverId);
      const codecs = [...new Set(dirTracks.map((t) => t.codec).filter(Boolean))];
      folderCards.push({
        path: dirPath,
        name: pathBasename(dirPath),
        parentPath: pathDirname(dirPath),
        trackCount: dirTracks.length,
        duration: dirTracks.reduce((acc, t) => acc + (t.duration || 0), 0),
        coverId: coverTrack?.coverId || null,
        codecs,
        tracks: dirTracks,
      });
    }
    folderCards.sort((a, b) => a.path.localeCompare(b.path));

    return {
      mode: 'root',
      watchedSummaries,
      standaloneTracks,
      folderCards,
      subfolders: [],
      directTracks: [],
      recursiveTracks: tracks,
      breadcrumbs: [],
    };
  }

  const current = normalizePath(currentFolder);
  const recursiveTracks = tracks.filter((t) => isPathInside(t.filePath, current));
  const directTracks = recursiveTracks.filter(
    (t) => pathDirname(t.filePath) === current
  );

  // Discover immediate child folders of `current` that contain at least one track
  const childMap = new Map();
  for (const t of recursiveTracks) {
    const dir = pathDirname(t.filePath);
    if (dir === current) continue;
    const rel = current === '/' ? dir.slice(1) : dir.slice(current.length + 1);
    const firstSeg = rel.split('/')[0];
    if (!firstSeg) continue;
    const childPath = current === '/' ? `/${firstSeg}` : `${current}/${firstSeg}`;
    if (!childMap.has(childPath)) {
      childMap.set(childPath, {
        path: childPath,
        name: firstSeg,
        tracks: [],
      });
    }
    childMap.get(childPath).tracks.push(t);
  }

  const subfolders = Array.from(childMap.values())
    .map((entry) => {
      const coverTrack = entry.tracks.find((t) => t.coverId);
      const codecs = [...new Set(entry.tracks.map((t) => t.codec).filter(Boolean))];
      return {
        path: entry.path,
        name: entry.name,
        trackCount: entry.tracks.length,
        duration: entry.tracks.reduce((acc, t) => acc + (t.duration || 0), 0),
        coverId: coverTrack?.coverId || null,
        codecs,
        tracks: entry.tracks,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  // Build breadcrumbs from matching watched root (or filesystem segments) down to `current`
  const matchingRoot = normalizedRoots
    .filter((r) => isPathInside(current, r))
    .sort((a, b) => b.length - a.length)[0];

  const breadcrumbs = [];
  if (matchingRoot) {
    breadcrumbs.push({ path: matchingRoot, name: pathBasename(matchingRoot) });
    if (current !== matchingRoot) {
      const rel =
        matchingRoot === '/' ? current.slice(1) : current.slice(matchingRoot.length + 1);
      let accum = matchingRoot;
      for (const seg of rel.split('/').filter(Boolean)) {
        accum = accum === '/' ? `/${seg}` : `${accum}/${seg}`;
        breadcrumbs.push({ path: accum, name: seg });
      }
    }
  } else {
    breadcrumbs.push({ path: current, name: pathBasename(current) });
  }

  return {
    mode: 'folder',
    currentPath: current,
    watchedSummaries,
    standaloneTracks,
    folderCards: [],
    subfolders,
    directTracks,
    recursiveTracks,
    breadcrumbs,
  };
}
