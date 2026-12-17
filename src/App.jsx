import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { Sidebar } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { HomeView } from './components/HomeView';
import { SearchView } from './components/SearchView';
import { AlbumView } from './components/AlbumView';
import { AlbumsGridView } from './components/AlbumsGridView';
import { ArtistsGridView } from './components/ArtistsGridView';
import { ArtistView } from './components/ArtistView';
import { FoldersView } from './components/FoldersView';
import { SongsView } from './components/SongsView';
import { PlaylistView } from './components/PlaylistView';
import { PlayerBar } from './components/PlayerBar';
import { SidePanel } from './components/SidePanel';
import { NowPlayingOverlay } from './components/NowPlayingOverlay';
import {
  AddSongsModal,
  ConfirmDeleteModal,
  LocalSourcesModal,
  PlaylistFormModal,
} from './components/Modals';
import { useAudioPlayer } from './hooks/useAudioPlayer';
import { api } from './utils/api';
import { coverUrl, extractAccentColor, pathBasename } from './utils/format';
import { isAndroidNative } from './utils/platform';

function LoadingSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading local music library"
      className="px-6 sm:px-7 py-8 max-w-[1600px] mx-auto space-y-8 animate-pulse"
    >
      <div className="space-y-2">
        <div className="h-3 w-24 rounded bg-[var(--bg-surface-hover)]" />
        <div className="h-8 w-52 rounded-lg bg-[var(--bg-surface-hover)]" />
      </div>
      <div className="h-48 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]" />
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4">
        {Array.from({ length: 5 }).map((_, i) => (
          <div
            key={i}
            className="p-3 rounded-2xl bg-[var(--bg-surface-subtle)] border border-[var(--border-subtle)] space-y-3"
          >
            <div className="aspect-square rounded-xl bg-[var(--bg-surface-hover)]" />
            <div className="h-3.5 w-3/4 rounded bg-[var(--bg-surface-hover)]" />
            <div className="h-3 w-1/2 rounded bg-[var(--bg-surface)]" />
          </div>
        ))}
      </div>
    </div>
  );
}

export default function App() {
  const [tracks, setTracks] = useState([]);
  const [albums, setAlbums] = useState([]);
  const [artists, setArtists] = useState([]);
  const [playlists, setPlaylists] = useState([]);
  const [folders, setFolders] = useState([]);
  const [files, setFiles] = useState([]);
  const [recentlyPlayed, setRecentlyPlayed] = useState([]);
  const [loading, setLoading] = useState(true);
  const [scanning, setScanning] = useState(false);
  const [libraryError, setLibraryError] = useState(null);
  const [hasAudioPermission, setHasAudioPermission] = useState(true);

  // Theme state ('dark' | 'light')
  const [theme, setTheme] = useState(() => {
    try {
      return localStorage.getItem('larpify_theme') === 'light' ? 'light' : 'dark';
    } catch {
      return 'dark';
    }
  });

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem('larpify_theme', theme);
    } catch {
      // ignore storage failure
    }
  }, [theme]);

  // Navigation stack
  const [history, setHistory] = useState([{ type: 'home' }]);
  const [historyIndex, setHistoryIndex] = useState(0);
  const activeRoute = history[historyIndex] || { type: 'home' };
  const routeViewKey =
    activeRoute.type === 'search'
      ? 'search'
      : activeRoute.type === 'folders'
      ? `folders:${activeRoute.path || ''}`
      : activeRoute.id
      ? `${activeRoute.type}:${activeRoute.id}`
      : activeRoute.type;

  // UI states
  const [searchQuery, setSearchQuery] = useState('');
  const [rightPanel, setRightPanel] = useState(null); // null | 'queue' | 'lyrics'
  const [expandedPlayer, setExpandedPlayer] = useState(false);
  const [expandedClosing, setExpandedClosing] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accentRgb, setAccentRgb] = useState('250, 45, 72');
  const [toast, setToast] = useState(null);
  const mainScrollRef = useRef(null);
  const closeExpandedTimerRef = useRef(null);

  const openExpandedPlayer = useCallback(() => {
    if (closeExpandedTimerRef.current) {
      clearTimeout(closeExpandedTimerRef.current);
      closeExpandedTimerRef.current = null;
    }
    setExpandedClosing(false);
    setExpandedPlayer(true);
  }, []);

  const closeExpandedPlayer = useCallback(() => {
    if (!expandedPlayer || expandedClosing) return;
    setExpandedClosing(true);
    closeExpandedTimerRef.current = setTimeout(() => {
      closeExpandedTimerRef.current = null;
      setExpandedPlayer(false);
      setExpandedClosing(false);
    }, 190);
  }, [expandedPlayer, expandedClosing]);

  useEffect(() => {
    return () => {
      if (closeExpandedTimerRef.current) {
        clearTimeout(closeExpandedTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    mainScrollRef.current?.scrollTo({ top: 0 });
  }, [routeViewKey]);

  // Modals
  const [playlistModal, setPlaylistModal] = useState({
    open: false,
    playlist: null,
    initialTrackIds: [],
  });
  const [addSongsModal, setAddSongsModal] = useState({
    open: false,
    playlist: null,
  });
  const [sourcesModalOpen, setSourcesModalOpen] = useState(false);
  const [deleteTargetPlaylist, setDeleteTargetPlaylist] = useState(null);

  const showToast = useCallback((msg) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(id);
  }, [toast]);

  const applyLibraryPayload = useCallback((data) => {
    setTracks(data.tracks || []);
    setAlbums(data.albums || []);
    setArtists(data.artists || []);
    setPlaylists(data.playlists || []);
    setFolders(data.folders || []);
    setFiles(data.files || []);
    setRecentlyPlayed(data.recentlyPlayed || []);
    if (typeof data.hasAudioPermission === 'boolean') {
      setHasAudioPermission(data.hasAudioPermission);
    }
  }, []);

  const loadBootstrap = useCallback(() => {
    setLoading(true);
    setLibraryError(null);
    api
      .bootstrap()
      .then((data) => {
        applyLibraryPayload(data);
        if (!isAndroidNative()) {
          api
            .scan(false)
            .then(applyLibraryPayload)
            .catch(() => {});
        }
      })
      .catch((err) => {
        setLibraryError(err.message || 'Could not load local music library.');
      })
      .finally(() => setLoading(false));
  }, [applyLibraryPayload]);

  useEffect(() => {
    loadBootstrap();
  }, [loadBootstrap]);

  const trackMap = useMemo(() => {
    const m = new Map();
    for (const t of tracks) m.set(t.id, t);
    return m;
  }, [tracks]);

  const albumMap = useMemo(() => {
    const m = new Map();
    for (const a of albums) m.set(a.id, a);
    return m;
  }, [albums]);

  const artistMap = useMemo(() => {
    const m = new Map();
    for (const art of artists) m.set(art.id, art);
    return m;
  }, [artists]);

  const likedPlaylist = useMemo(
    () => playlists.find((p) => p.id === 'liked'),
    [playlists]
  );

  const likedSet = useMemo(
    () => new Set(likedPlaylist?.trackIds || []),
    [likedPlaylist]
  );

  const player = useAudioPlayer({
    trackMap,
    onPlayed: (recent) => {
      if (recent) setRecentlyPlayed(recent);
    },
  });

  // Extract dynamic ambient accent color from current track or featured album
  useEffect(() => {
    const activeCover =
      player.currentTrack?.coverId ||
      albums.find((a) => a.coverId)?.coverId ||
      null;
    const url = coverUrl(activeCover);
    if (url) {
      extractAccentColor(url).then(setAccentRgb);
    }
  }, [player.currentTrack?.coverId, albums]);

  // Navigation helpers
  const navigate = useCallback(
    (route) => {
      setHistory((prev) => {
        const current = prev[historyIndex];
        if (
          current &&
          current.type === route.type &&
          current.id === route.id &&
          current.path === route.path
        ) {
          return prev;
        }
        const nextStack = prev.slice(0, historyIndex + 1);
        nextStack.push(route);
        setHistoryIndex(nextStack.length - 1);
        return nextStack;
      });
    },
    [historyIndex]
  );

  const goBack = useCallback(() => {
    setHistoryIndex((i) => Math.max(0, i - 1));
  }, []);

  const goForward = useCallback(() => {
    setHistoryIndex((i) => Math.min(history.length - 1, i + 1));
  }, [history.length]);

  const handleSearchChange = useCallback(
    (val) => {
      setSearchQuery(val);
      if (activeRoute.type !== 'search') {
        navigate({ type: 'search' });
      }
    },
    [activeRoute.type, navigate]
  );

  const openFolderRoute = useCallback(
    (folderPath = null) => {
      navigate({ type: 'folders', path: folderPath || null });
    },
    [navigate]
  );

  // Playback shortcuts
  const playAlbum = useCallback(
    (albumId, forceShuffle = false) => {
      const alb = albumMap.get(albumId);
      if (!alb) return;
      const albTracks = alb.trackIds
        .map((id) => trackMap.get(id))
        .filter(Boolean);
      player.playTracks(albTracks, 0, alb.title, { forceShuffle });
    },
    [albumMap, trackMap, player]
  );

  const playArtist = useCallback(
    (artistId, forceShuffle = false) => {
      const art = artistMap.get(artistId);
      if (!art) return;
      const artTracks = art.trackIds
        .map((id) => trackMap.get(id))
        .filter(Boolean);
      player.playTracks(artTracks, 0, art.name, { forceShuffle });
    },
    [artistMap, trackMap, player]
  );

  const playPlaylist = useCallback(
    (playlistId, forceShuffle = false) => {
      const pl = playlists.find((p) => p.id === playlistId);
      if (!pl) return;
      const plTracks = pl.trackIds
        .map((id) => trackMap.get(id))
        .filter(Boolean);
      player.playTracks(plTracks, 0, pl.name, { forceShuffle });
    },
    [playlists, trackMap, player]
  );

  const togglePanel = useCallback((mode) => {
    setRightPanel((prev) => (prev === mode ? null : mode));
  }, []);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e) => {
      const tag = document.activeElement?.tagName?.toLowerCase();
      const role = document.activeElement?.getAttribute?.('role');
      const isInput = tag === 'input' || tag === 'textarea' || tag === 'select';

      if (e.key === 'Escape') {
        closeExpandedPlayer();
        setMobileMenuOpen(false);
        setPlaylistModal((m) => ({ ...m, open: false }));
        setAddSongsModal((m) => ({ ...m, open: false }));
        setSourcesModalOpen(false);
        setDeleteTargetPlaylist(null);
        return;
      }

      if (isInput) return;

      if (e.code === 'Space' && tag !== 'button' && role !== 'slider') {
        e.preventDefault();
        player.togglePlay();
      } else if (e.key.toLowerCase() === 'l') {
        togglePanel('lyrics');
      } else if (e.key.toLowerCase() === 'q') {
        togglePanel('queue');
      } else if (e.key.toLowerCase() === 'm') {
        player.toggleMute();
      } else if (role !== 'slider' && e.key === 'ArrowRight') {
        player.seek(player.timeStore.get() + 5);
      } else if (role !== 'slider' && e.key === 'ArrowLeft') {
        player.seek(player.timeStore.get() - 5);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [player, togglePanel, closeExpandedPlayer]);

  // Library Actions
  const handleRescan = async (force = false) => {
    setScanning(true);
    setLibraryError(null);
    try {
      const data = await api.scan(force);
      applyLibraryPayload(data);
      showToast(`Library synced · ${data.tracks.length} songs`);
    } catch (err) {
      setLibraryError(err.message || 'Library scan failed.');
      showToast(err.message);
    } finally {
      setScanning(false);
    }
  };

  const handleAddFolder = async (folderPath) => {
    setScanning(true);
    setLibraryError(null);
    try {
      const data = await api.addFolder(folderPath);
      applyLibraryPayload(data);
      showToast('Folder added to library');
    } finally {
      setScanning(false);
    }
  };

  const handleRemoveFolder = async (folderPath) => {
    setScanning(true);
    try {
      await api.removeFolder(folderPath);
      const data = await api.scan(false);
      applyLibraryPayload(data);
      if (activeRoute.type === 'folders' && activeRoute.path === folderPath) {
        openFolderRoute(null);
      }
      showToast('Folder removed');
    } finally {
      setScanning(false);
    }
  };

  const handleAddFiles = async (paths) => {
    setScanning(true);
    try {
      const data = await api.addFiles(paths);
      applyLibraryPayload(data);
      showToast(`Added ${paths.length} audio file(s)`);
    } finally {
      setScanning(false);
    }
  };

  const handleRequestAndroidPermission = async () => {
    setScanning(true);
    try {
      const data = await api.requestAudioPermission();
      if (data) {
        applyLibraryPayload(data);
        if (data.hasAudioPermission) {
          showToast(`Found ${data.tracks?.length || 0} audio tracks`);
        } else {
          showToast('Audio permission denied. You can still pick files manually.');
        }
      }
    } finally {
      setScanning(false);
    }
  };

  const handlePickAndroidFiles = async () => {
    setScanning(true);
    try {
      const data = await api.pickAndroidFiles();
      if (data && !data.canceled) {
        applyLibraryPayload(data);
        showToast('Audio files added');
      }
    } finally {
      setScanning(false);
    }
  };

  const handlePickAndroidFolder = async () => {
    setScanning(true);
    try {
      const data = await api.pickAndroidFolder();
      if (data && !data.canceled) {
        applyLibraryPayload(data);
        showToast('Folder added to library');
      }
    } finally {
      setScanning(false);
    }
  };

  // Android hardware back button bridge
  useEffect(() => {
    window.__larpifyBack = () => {
      if (expandedPlayer) {
        closeExpandedPlayer();
        return true;
      }
      if (playlistModal.open) {
        setPlaylistModal((m) => ({ ...m, open: false }));
        return true;
      }
      if (addSongsModal.open) {
        setAddSongsModal({ open: false, playlist: null });
        return true;
      }
      if (sourcesModalOpen) {
        setSourcesModalOpen(false);
        return true;
      }
      if (deleteTargetPlaylist) {
        setDeleteTargetPlaylist(null);
        return true;
      }
      if (mobileMenuOpen) {
        setMobileMenuOpen(false);
        return true;
      }
      if (rightPanel) {
        setRightPanel(null);
        return true;
      }
      if (historyIndex > 0) {
        goBack();
        return true;
      }
      return false;
    };
    return () => {
      delete window.__larpifyBack;
    };
  }, [
    expandedPlayer,
    closeExpandedPlayer,
    playlistModal.open,
    addSongsModal.open,
    sourcesModalOpen,
    deleteTargetPlaylist,
    mobileMenuOpen,
    rightPanel,
    historyIndex,
    goBack,
  ]);

  const handleToggleLike = async (trackId) => {
    const res = await api.toggleLike(trackId);
    setPlaylists(res.playlists);
    showToast(res.isLiked ? 'Added to Liked Songs' : 'Removed from Liked Songs');
  };

  const handleSavePlaylistForm = async ({ id, name, description, trackIds }) => {
    if (id) {
      const res = await api.updatePlaylist(id, { name, description });
      setPlaylists(res.playlists);
      showToast('Playlist updated');
    } else {
      const res = await api.createPlaylist({ name, description, trackIds });
      setPlaylists(res.playlists);
      navigate({ type: 'playlist', id: res.playlist.id });
      showToast(`Created "${res.playlist.name}"`);
    }
  };

  const handleDeletePlaylist = async (pl) => {
    const res = await api.deletePlaylist(pl.id);
    setPlaylists(res.playlists);
    if (activeRoute.type === 'playlist' && activeRoute.id === pl.id) {
      navigate({ type: 'home' });
    }
    showToast(`Deleted "${pl.name}"`);
  };

  const handleAddTracksToPlaylist = async (playlistId, trackIds) => {
    const res = await api.addTracksToPlaylist(playlistId, trackIds);
    setPlaylists(res.playlists);
    showToast(`Added to ${res.playlist.name}`);
  };

  const handleRemoveTrackFromPlaylist = async (playlistId, trackId) => {
    const res = await api.removeTrackFromPlaylist(playlistId, trackId);
    setPlaylists(res.playlists);
    showToast('Removed from playlist');
  };

  const handleReorderPlaylist = async (playlist, idx, direction) => {
    const target = idx + direction;
    if (target < 0 || target >= playlist.trackIds.length) return;
    const nextIds = [...playlist.trackIds];
    const [moved] = nextIds.splice(idx, 1);
    nextIds.splice(target, 0, moved);
    const res = await api.updatePlaylist(playlist.id, { trackIds: nextIds });
    setPlaylists(res.playlists);
  };

  const handleOpenLyricsForTrack = (track) => {
    if (!player.currentTrack || player.currentTrack.id !== track.id) {
      player.playTracks([track], 0, track.album || 'Library');
    }
    setRightPanel('lyrics');
  };

  const handleDrop = async (e) => {
    e.preventDefault();
    if (!window.larpifyNative?.getPathForFile) return;
    const dropped = Array.from(e.dataTransfer?.files || []);
    const paths = dropped
      .map((f) => window.larpifyNative.getPathForFile(f))
      .filter(Boolean);
    if (paths.length > 0) {
      await handleAddFiles(paths);
    }
  };

  const activeAlbum =
    activeRoute.type === 'album' ? albumMap.get(activeRoute.id) : null;
  const activeAlbumTracks = useMemo(() => {
    if (!activeAlbum) return [];
    return activeAlbum.trackIds.map((id) => trackMap.get(id)).filter(Boolean);
  }, [activeAlbum, trackMap]);

  const activeArtist =
    activeRoute.type === 'artist' ? artistMap.get(activeRoute.id) : null;
  const activeArtistTracks = useMemo(() => {
    if (!activeArtist) return [];
    return activeArtist.trackIds.map((id) => trackMap.get(id)).filter(Boolean);
  }, [activeArtist, trackMap]);
  const activeArtistAlbums = useMemo(() => {
    if (!activeArtist) return [];
    return activeArtist.albumIds.map((id) => albumMap.get(id)).filter(Boolean);
  }, [activeArtist, albumMap]);

  const activePlaylist =
    activeRoute.type === 'playlist'
      ? playlists.find((p) => p.id === activeRoute.id)
      : null;

  const breadcrumb = useMemo(() => {
    switch (activeRoute.type) {
      case 'home':
        return { label: 'Home' };
      case 'search':
        return { label: 'Search' };
      case 'songs':
        return { label: 'Songs' };
      case 'albums':
        return { label: 'Albums' };
      case 'album':
        return {
          parentLabel: 'Albums',
          parentRoute: { type: 'albums' },
          label: activeAlbum?.title || 'Album',
        };
      case 'artists':
        return { label: 'Artists' };
      case 'artist':
        return {
          parentLabel: 'Artists',
          parentRoute: { type: 'artists' },
          label: activeArtist?.name || 'Artist',
        };
      case 'folders':
        return activeRoute.path
          ? {
              parentLabel: 'Folders',
              parentRoute: { type: 'folders', path: null },
              label: pathBasename(activeRoute.path),
            }
          : { label: 'Folders' };
      case 'playlist':
        return {
          parentLabel: 'Playlists',
          parentRoute: { type: 'playlist', id: 'liked' },
          label: activePlaylist?.name || 'Playlist',
        };
      default:
        return { label: 'Home' };
    }
  }, [activeRoute, activeAlbum, activeArtist, activePlaylist]);

  const trackErrorId = player.playbackError?.trackId || null;

  return (
    <div
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDrop}
      className="h-screen w-screen bg-[var(--bg-app)] text-[var(--text-primary)] flex flex-col overflow-hidden"
    >
      {/* Middle Workspace: Sidebar + Main Scroll + Right Panel */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <Sidebar
          activeRoute={activeRoute}
          onNavigate={navigate}
          playlists={playlists}
          trackMap={trackMap}
          totalTracks={tracks.length}
          totalAlbums={albums.length}
          scanning={scanning}
          theme={theme}
          onChangeTheme={setTheme}
          mobileOpen={mobileMenuOpen}
          onCloseMobile={() => setMobileMenuOpen(false)}
          onCreatePlaylist={() =>
            setPlaylistModal({ open: true, playlist: null, initialTrackIds: [] })
          }
          onOpenSources={() => setSourcesModalOpen(true)}
          onRescan={() => handleRescan(false)}
        />

        {/* Main View Column */}
        <div className="flex-1 min-w-0 flex flex-col h-full bg-[var(--bg-app)] overflow-hidden">
          <TopBar
            canGoBack={historyIndex > 0}
            canGoForward={historyIndex < history.length - 1}
            onBack={goBack}
            onForward={goForward}
            breadcrumb={breadcrumb}
            onNavigate={navigate}
            searchQuery={searchQuery}
            onSearchChange={handleSearchChange}
            onFocusSearch={() => {
              if (activeRoute.type !== 'search') navigate({ type: 'search' });
            }}
            onOpenSources={() => setSourcesModalOpen(true)}
            onOpenMobileMenu={() => setMobileMenuOpen(true)}
            onRescan={() => handleRescan(false)}
            scanning={scanning}
          />

          {libraryError && (
            <div
              role="alert"
              className="mx-6 mt-4 px-4 py-2.5 rounded-xl bg-red-500/12 border border-red-500/25 flex flex-wrap items-center justify-between gap-3 text-[13px]"
            >
              <div className="flex items-center gap-2 text-[var(--text-primary)]">
                <AlertTriangle size={15} className="text-red-400 shrink-0" />
                <span>{libraryError}</span>
              </div>
              <button
                onClick={loadBootstrap}
                className="px-3 py-1 rounded-full bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] text-[12px] font-medium flex items-center gap-1.5"
              >
                <RefreshCw size={12} />
                <span>Retry</span>
              </button>
            </div>
          )}

          <main ref={mainScrollRef} className="flex-1 overflow-y-auto overflow-x-hidden">
            {loading ? (
              <LoadingSkeleton />
            ) : (
              <div key={routeViewKey} className="animate-view-enter min-h-full">
                {activeRoute.type === 'home' ? (
              <HomeView
                tracks={tracks}
                albums={albums}
                playlists={playlists}
                folders={folders}
                files={files}
                scanning={scanning}
                recentlyPlayed={recentlyPlayed}
                trackMap={trackMap}
                albumMap={albumMap}
                accentRgb={accentRgb}
                currentTrackId={player.currentTrack?.id}
                isPlaying={player.isPlaying}
                trackErrorId={trackErrorId}
                likedSet={likedSet}
                onPlayTrack={player.playTracks}
                onTogglePlay={player.togglePlay}
                onPlayAlbum={playAlbum}
                onPlayPlaylist={playPlaylist}
                onOpenAlbum={(id) => navigate({ type: 'album', id })}
                onOpenArtist={(id) => navigate({ type: 'artist', id })}
                onOpenPlaylist={(id) => navigate({ type: 'playlist', id })}
                onOpenSources={() => setSourcesModalOpen(true)}
                onRescan={() => handleRescan(false)}
                hasAudioPermission={hasAudioPermission}
                onRequestAndroidPermission={handleRequestAndroidPermission}
                onPickAndroidFiles={handlePickAndroidFiles}
                onToggleLike={handleToggleLike}
                onPlayNext={(t) => {
                  player.playNext(t);
                  showToast(`Playing "${t.title}" next`);
                }}
                onAddToQueue={(t) => {
                  player.addToQueue(t);
                  showToast(`Added "${t.title}" to queue`);
                }}
                onAddToPlaylist={handleAddTracksToPlaylist}
                onCreatePlaylistWithTrack={(trackId) =>
                  setPlaylistModal({
                    open: true,
                    playlist: null,
                    initialTrackIds: [trackId],
                  })
                }
                onOpenLyrics={handleOpenLyricsForTrack}
                onOpenFolder={openFolderRoute}
              />
            ) : activeRoute.type === 'search' ? (
              <SearchView
                query={searchQuery}
                tracks={tracks}
                albums={albums}
                artists={artists}
                playlists={playlists}
                trackMap={trackMap}
                currentTrackId={player.currentTrack?.id}
                isPlaying={player.isPlaying}
                trackErrorId={trackErrorId}
                likedSet={likedSet}
                onPlayTrack={player.playTracks}
                onTogglePlay={player.togglePlay}
                onPlayAlbum={playAlbum}
                onPlayArtist={playArtist}
                onPlayPlaylist={playPlaylist}
                onOpenAlbum={(id) => navigate({ type: 'album', id })}
                onOpenArtist={(id) => navigate({ type: 'artist', id })}
                onOpenPlaylist={(id) => navigate({ type: 'playlist', id })}
                onToggleLike={handleToggleLike}
                onPlayNext={(t) => {
                  player.playNext(t);
                  showToast(`Playing "${t.title}" next`);
                }}
                onAddToQueue={(t) => {
                  player.addToQueue(t);
                  showToast(`Added "${t.title}" to queue`);
                }}
                onAddToPlaylist={handleAddTracksToPlaylist}
                onCreatePlaylistWithTrack={(trackId) =>
                  setPlaylistModal({
                    open: true,
                    playlist: null,
                    initialTrackIds: [trackId],
                  })
                }
                onOpenLyrics={handleOpenLyricsForTrack}
                onOpenFolder={openFolderRoute}
                onSetQuery={(q) => setSearchQuery(q)}
              />
            ) : activeRoute.type === 'albums' ? (
              <AlbumsGridView
                albums={albums}
                folders={folders}
                files={files}
                scanning={scanning}
                onOpenAlbum={(id) => navigate({ type: 'album', id })}
                onPlayAlbum={playAlbum}
                onOpenSources={() => setSourcesModalOpen(true)}
                onRescan={() => handleRescan(false)}
                hasAudioPermission={hasAudioPermission}
                onRequestAndroidPermission={handleRequestAndroidPermission}
                onPickAndroidFiles={handlePickAndroidFiles}
              />
            ) : activeRoute.type === 'artists' ? (
              <ArtistsGridView
                artists={artists}
                folders={folders}
                files={files}
                scanning={scanning}
                onOpenArtist={(id) => navigate({ type: 'artist', id })}
                onPlayArtist={playArtist}
                onOpenSources={() => setSourcesModalOpen(true)}
                onRescan={() => handleRescan(false)}
                hasAudioPermission={hasAudioPermission}
                onRequestAndroidPermission={handleRequestAndroidPermission}
                onPickAndroidFiles={handlePickAndroidFiles}
              />
            ) : activeRoute.type === 'artist' ? (
              <ArtistView
                artist={activeArtist}
                albums={activeArtistAlbums}
                tracks={activeArtistTracks}
                playlists={playlists}
                currentTrackId={player.currentTrack?.id}
                isPlaying={player.isPlaying}
                trackErrorId={trackErrorId}
                likedSet={likedSet}
                onPlayTrack={player.playTracks}
                onTogglePlay={player.togglePlay}
                onPlayArtist={playArtist}
                onPlayAlbum={playAlbum}
                onOpenAlbum={(id) => navigate({ type: 'album', id })}
                onAddToQueue={(t) => {
                  player.addToQueue(t);
                  showToast(`Added "${t.title}" to queue`);
                }}
                onToggleLike={handleToggleLike}
                onPlayNext={(t) => {
                  player.playNext(t);
                  showToast(`Playing "${t.title}" next`);
                }}
                onAddToPlaylist={handleAddTracksToPlaylist}
                onCreatePlaylistWithTrack={(trackId) =>
                  setPlaylistModal({
                    open: true,
                    playlist: null,
                    initialTrackIds: [trackId],
                  })
                }
                onOpenLyrics={handleOpenLyricsForTrack}
                onOpenFolder={openFolderRoute}
              />
            ) : activeRoute.type === 'folders' ? (
              <FoldersView
                folders={folders}
                files={files}
                tracks={tracks}
                playlists={playlists}
                selectedFolderPath={activeRoute.path || null}
                scanning={scanning}
                currentTrackId={player.currentTrack?.id}
                isPlaying={player.isPlaying}
                trackErrorId={trackErrorId}
                likedSet={likedSet}
                onSelectFolder={openFolderRoute}
                onOpenSources={() => setSourcesModalOpen(true)}
                onRemoveFolder={handleRemoveFolder}
                onRescan={() => handleRescan(false)}
                onPlayTrack={player.playTracks}
                onTogglePlay={player.togglePlay}
                onToggleLike={handleToggleLike}
                onPlayNext={(t) => {
                  player.playNext(t);
                  showToast(`Playing "${t.title}" next`);
                }}
                onAddToQueue={(t) => {
                  player.addToQueue(t);
                  showToast(`Added "${t.title}" to queue`);
                }}
                onAddToPlaylist={handleAddTracksToPlaylist}
                onCreatePlaylistWithTrack={(trackId) =>
                  setPlaylistModal({
                    open: true,
                    playlist: null,
                    initialTrackIds: [trackId],
                  })
                }
                onOpenAlbum={(id) => navigate({ type: 'album', id })}
                onOpenArtist={(id) => navigate({ type: 'artist', id })}
                onOpenLyrics={handleOpenLyricsForTrack}
                hasAudioPermission={hasAudioPermission}
                onRequestAndroidPermission={handleRequestAndroidPermission}
                onPickAndroidFiles={handlePickAndroidFiles}
              />
            ) : activeRoute.type === 'songs' ? (
              <SongsView
                tracks={tracks}
                playlists={playlists}
                folders={folders}
                files={files}
                scanning={scanning}
                currentTrackId={player.currentTrack?.id}
                isPlaying={player.isPlaying}
                trackErrorId={trackErrorId}
                likedSet={likedSet}
                onPlayTrack={player.playTracks}
                onTogglePlay={player.togglePlay}
                onToggleLike={handleToggleLike}
                onPlayNext={(t) => {
                  player.playNext(t);
                  showToast(`Playing "${t.title}" next`);
                }}
                onAddToQueue={(t) => {
                  player.addToQueue(t);
                  showToast(`Added "${t.title}" to queue`);
                }}
                onAddToPlaylist={handleAddTracksToPlaylist}
                onCreatePlaylistWithTrack={(trackId) =>
                  setPlaylistModal({
                    open: true,
                    playlist: null,
                    initialTrackIds: [trackId],
                  })
                }
                onOpenAlbum={(id) => navigate({ type: 'album', id })}
                onOpenArtist={(id) => navigate({ type: 'artist', id })}
                onOpenLyrics={handleOpenLyricsForTrack}
                onOpenFolder={openFolderRoute}
                onOpenSources={() => setSourcesModalOpen(true)}
                onRescan={() => handleRescan(false)}
                hasAudioPermission={hasAudioPermission}
                onRequestAndroidPermission={handleRequestAndroidPermission}
                onPickAndroidFiles={handlePickAndroidFiles}
              />
            ) : activeRoute.type === 'album' ? (
              <AlbumView
                album={activeAlbum}
                tracks={activeAlbumTracks}
                playlists={playlists}
                currentTrackId={player.currentTrack?.id}
                isPlaying={player.isPlaying}
                trackErrorId={trackErrorId}
                likedSet={likedSet}
                onPlayTrack={player.playTracks}
                onTogglePlay={player.togglePlay}
                onPlayAlbum={playAlbum}
                onAddToQueue={(t) => {
                  player.addToQueue(t);
                  showToast(`Added "${t.title}" to queue`);
                }}
                onToggleLike={handleToggleLike}
                onPlayNext={(t) => {
                  player.playNext(t);
                  showToast(`Playing "${t.title}" next`);
                }}
                onAddToPlaylist={handleAddTracksToPlaylist}
                onCreatePlaylistWithTrack={(trackId) =>
                  setPlaylistModal({
                    open: true,
                    playlist: null,
                    initialTrackIds: [trackId],
                  })
                }
                onOpenArtist={(id) => navigate({ type: 'artist', id })}
                onOpenLyrics={handleOpenLyricsForTrack}
                onOpenFolder={openFolderRoute}
              />
            ) : activeRoute.type === 'playlist' ? (
              <PlaylistView
                playlist={activePlaylist}
                playlists={playlists}
                trackMap={trackMap}
                currentTrackId={player.currentTrack?.id}
                isPlaying={player.isPlaying}
                trackErrorId={trackErrorId}
                likedSet={likedSet}
                onPlayTrack={player.playTracks}
                onTogglePlay={player.togglePlay}
                onPlayPlaylist={playPlaylist}
                onToggleLike={handleToggleLike}
                onPlayNext={(t) => {
                  player.playNext(t);
                  showToast(`Playing "${t.title}" next`);
                }}
                onAddToQueue={(t) => {
                  player.addToQueue(t);
                  showToast(`Added "${t.title}" to queue`);
                }}
                onAddToPlaylist={handleAddTracksToPlaylist}
                onCreatePlaylistWithTrack={(trackId) =>
                  setPlaylistModal({
                    open: true,
                    playlist: null,
                    initialTrackIds: [trackId],
                  })
                }
                onRemoveFromPlaylist={handleRemoveTrackFromPlaylist}
                onReorderPlaylist={handleReorderPlaylist}
                onOpenAddSongs={(pl) =>
                  setAddSongsModal({ open: true, playlist: pl })
                }
                onEditPlaylist={(pl) =>
                  setPlaylistModal({
                    open: true,
                    playlist: pl,
                    initialTrackIds: [],
                  })
                }
                onDeletePlaylist={(pl) => setDeleteTargetPlaylist(pl)}
                onOpenAlbum={(id) => navigate({ type: 'album', id })}
                onOpenArtist={(id) => navigate({ type: 'artist', id })}
                onOpenLyrics={handleOpenLyricsForTrack}
                onOpenFolder={openFolderRoute}
              />
            ) : null}
              </div>
            )}
          </main>
        </div>

        {/* Right Side Panel (Queue / Lyrics) */}
        {rightPanel && (
          <SidePanel
            mode={rightPanel}
            onChangeMode={setRightPanel}
            onClose={() => setRightPanel(null)}
            currentTrack={player.currentTrack}
            isPlaying={player.isPlaying}
            playbackError={player.playbackError}
            timeStore={player.timeStore}
            onSeek={player.seek}
            manualQueue={player.manualQueue}
            upcomingContext={player.upcomingContext}
            contextName={player.contextName}
            onPlayQueueItem={player.playQueueItem}
            onRemoveFromQueue={player.removeFromQueue}
            onMoveQueueItem={player.moveQueueItem}
            onClearQueue={player.clearQueue}
            onShuffleUpcoming={player.shuffleUpcoming}
            onSaveQueueAsPlaylist={(ids) =>
              setPlaylistModal({
                open: true,
                playlist: null,
                initialTrackIds: ids,
              })
            }
            onPlayContextItem={player.playContextItem}
            onOpenAlbum={(id) => navigate({ type: 'album', id })}
            onOpenArtist={(id) => navigate({ type: 'artist', id })}
          />
        )}
      </div>

      {/* Persistent Bottom Player Bar */}
      <PlayerBar
        currentTrack={player.currentTrack}
        isPlaying={player.isPlaying}
        timeStore={player.timeStore}
        duration={player.duration}
        playbackError={player.playbackError}
        volume={player.volume}
        isMuted={player.isMuted}
        shuffle={player.shuffle}
        repeatMode={player.repeatMode}
        isLiked={
          player.currentTrack ? likedSet.has(player.currentTrack.id) : false
        }
        rightPanel={rightPanel}
        queueCount={player.manualQueue.length}
        onTogglePlay={player.togglePlay}
        onPrev={player.prev}
        onNext={player.next}
        onSeek={player.seek}
        onVolumeChange={player.setVolume}
        onToggleMute={player.toggleMute}
        onToggleShuffle={() => player.setShuffle((s) => !s)}
        onToggleRepeat={player.toggleRepeat}
        onToggleLike={handleToggleLike}
        onTogglePanel={togglePanel}
        onOpenAlbum={(id) => navigate({ type: 'album', id })}
        onOpenArtist={(id) => navigate({ type: 'artist', id })}
        onOpenExpanded={() => player.currentTrack && openExpandedPlayer()}
        onDismissError={player.clearPlaybackError}
        onRescan={() => handleRescan(false)}
      />

      {/* Immersive Fullscreen Now Playing */}
      {expandedPlayer && (
        <NowPlayingOverlay
          closing={expandedClosing}
          currentTrack={player.currentTrack}
          isPlaying={player.isPlaying}
          timeStore={player.timeStore}
          duration={player.duration}
          playbackError={player.playbackError}
          volume={player.volume}
          isMuted={player.isMuted}
          shuffle={player.shuffle}
          repeatMode={player.repeatMode}
          isLiked={
            player.currentTrack ? likedSet.has(player.currentTrack.id) : false
          }
          playlists={playlists}
          manualQueue={player.manualQueue}
          upcomingContext={player.upcomingContext}
          contextName={player.contextName}
          onClose={closeExpandedPlayer}
          onTogglePlay={player.togglePlay}
          onPrev={player.prev}
          onNext={player.next}
          onSeek={player.seek}
          onVolumeChange={player.setVolume}
          onToggleMute={player.toggleMute}
          onToggleShuffle={() => player.setShuffle((s) => !s)}
          onToggleRepeat={player.toggleRepeat}
          onToggleLike={handleToggleLike}
          onAddToPlaylist={handleAddTracksToPlaylist}
          onCreatePlaylistWithTrack={(trackId) =>
            setPlaylistModal({
              open: true,
              playlist: null,
              initialTrackIds: [trackId],
            })
          }
          onSaveQueueAsPlaylist={(ids) =>
            setPlaylistModal({
              open: true,
              playlist: null,
              initialTrackIds: ids,
            })
          }
          onOpenAlbum={(id) => navigate({ type: 'album', id })}
          onOpenArtist={(id) => navigate({ type: 'artist', id })}
          onOpenFolder={openFolderRoute}
          onPlayQueueItem={player.playQueueItem}
          onRemoveFromQueue={player.removeFromQueue}
          onMoveQueueItem={player.moveQueueItem}
          onClearQueue={player.clearQueue}
          onShuffleUpcoming={player.shuffleUpcoming}
          onPlayContextItem={player.playContextItem}
          onRetryTrack={player.retryCurrentTrack}
        />
      )}

      {/* Modals */}
      <PlaylistFormModal
        open={playlistModal.open}
        initialPlaylist={playlistModal.playlist}
        initialTrackIds={playlistModal.initialTrackIds}
        onClose={() =>
          setPlaylistModal({ open: false, playlist: null, initialTrackIds: [] })
        }
        onSubmit={handleSavePlaylistForm}
      />

      <AddSongsModal
        open={addSongsModal.open}
        playlist={
          addSongsModal.playlist
            ? playlists.find((p) => p.id === addSongsModal.playlist.id) ||
              addSongsModal.playlist
            : null
        }
        tracks={tracks}
        onClose={() => setAddSongsModal({ open: false, playlist: null })}
        onAddTracks={handleAddTracksToPlaylist}
      />

      <LocalSourcesModal
        open={sourcesModalOpen}
        folders={folders}
        scanning={scanning}
        hasAudioPermission={hasAudioPermission}
        onRequestAndroidPermission={handleRequestAndroidPermission}
        onPickAndroidFiles={handlePickAndroidFiles}
        onPickAndroidFolder={handlePickAndroidFolder}
        onClose={() => setSourcesModalOpen(false)}
        onAddFolder={handleAddFolder}
        onRemoveFolder={handleRemoveFolder}
        onAddFiles={handleAddFiles}
        onRescan={handleRescan}
      />

      <ConfirmDeleteModal
        playlist={deleteTargetPlaylist}
        onClose={() => setDeleteTargetPlaylist(null)}
        onConfirm={handleDeletePlaylist}
      />

      {/* Minimal Toast */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-24 left-1/2 -translate-x-1/2 z-[60] px-4 py-2 rounded-full bg-[var(--bg-popover)] backdrop-blur-xl border border-[var(--border-strong)] text-[12.5px] font-medium text-[var(--text-primary)] shadow-2xl pointer-events-none animate-pane-fade"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
