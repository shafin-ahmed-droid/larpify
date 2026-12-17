import { memo, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Disc3,
  FolderOpen,
  Heart,
  ListEnd,
  ListPlus,
  MessageSquareQuote,
  MoreHorizontal,
  Pause,
  Play,
  Plus,
  SkipForward,
  Trash2,
  UserRound,
} from 'lucide-react';
import { CoverArt, EqualizerBars } from './Artwork';
import { formatTime, pathDirname } from '../utils/format';

export const TrackTable = memo(function TrackTable({
  tracks,
  currentTrackId,
  isPlaying,
  trackErrorId = null,
  likedSet,
  playlists,
  showCover = true,
  showAlbum = true,
  showCodec = true,
  allowReorder = false,
  playlistId = null,
  onPlayTrack,
  onTogglePlay,
  onToggleLike,
  onPlayNext,
  onAddToQueue,
  onAddToPlaylist,
  onCreatePlaylistWithTrack,
  onRemoveFromPlaylist,
  onReorderPlaylist,
  onOpenAlbum,
  onOpenArtist,
  onOpenLyrics,
  onOpenFolder,
}) {
  const [menuState, setMenuState] = useState(null); // { track, x, y }
  const [playlistSubOpen, setPlaylistSubOpen] = useState(false);

  useEffect(() => {
    if (!menuState) return;
    const close = () => {
      setMenuState(null);
      setPlaylistSubOpen(false);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') close();
    };
    window.addEventListener('click', close);
    window.addEventListener('scroll', close, true);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('click', close);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('keydown', onKey);
    };
  }, [menuState]);

  const customPlaylists = (playlists || []).filter((p) => !p.isSystem);

  const openMenu = (e, track) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    const menuWidth = 228;
    const menuHeight = 300;
    const x = Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 12);
    const y =
      rect.bottom + menuHeight > window.innerHeight
        ? Math.max(12, rect.top - menuHeight)
        : rect.bottom + 6;
    setPlaylistSubOpen(false);
    setMenuState({ track, x: Math.max(12, x), y });
  };

  if (!tracks || tracks.length === 0) {
    return (
      <div className="py-12 text-center text-sm text-[var(--text-muted)]">
        No tracks to display.
      </div>
    );
  }

  return (
    <div className="w-full select-none">
      {/* Header row */}
      <div
        className={`grid items-center gap-2.5 px-3 py-2 border-b border-[var(--border-subtle)] text-[11px] font-medium uppercase tracking-[0.07em] text-[var(--text-muted)] ${
          showAlbum
            ? 'grid-cols-[28px_minmax(0,1fr)_auto] md:grid-cols-[32px_minmax(0,2fr)_minmax(0,1.1fr)_58px_auto]'
            : 'grid-cols-[28px_minmax(0,1fr)_auto] sm:grid-cols-[32px_minmax(0,1fr)_58px_auto]'
        }`}
      >
        <div className="text-center">#</div>
        <div>Title</div>
        {showAlbum && <div className="hidden md:block">Album</div>}
        <div className="text-right hidden md:block">Format</div>
        <div className="text-right pr-2">Time</div>
      </div>

      {/* Rows */}
      <div className="divide-y divide-[var(--border-subtle)]">
        {tracks.map((track, idx) => {
          const active = track.id === currentTrackId;
          const hasError = track.id === trackErrorId;
          const liked = likedSet.has(track.id);

          return (
            <div
              key={`${track.id}_${idx}`}
              onClick={() =>
                active ? onTogglePlay() : onPlayTrack(tracks, idx)
              }
              className={`track-row-vis group grid items-center gap-2.5 px-3 py-2 rounded-lg transition-colors cursor-pointer ${
                showAlbum
                  ? 'grid-cols-[28px_minmax(0,1fr)_auto] md:grid-cols-[32px_minmax(0,2fr)_minmax(0,1.1fr)_58px_auto]'
                  : 'grid-cols-[28px_minmax(0,1fr)_auto] sm:grid-cols-[32px_minmax(0,1fr)_58px_auto]'
              } ${
                active
                  ? 'bg-[var(--bg-surface-hover)]'
                  : 'hover:bg-[var(--bg-surface)] active:bg-[var(--bg-surface-hover)]'
              }`}
            >
              {/* Index / Play toggle */}
              <div className="flex items-center justify-center">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    active ? onTogglePlay() : onPlayTrack(tracks, idx);
                  }}
                  aria-label={
                    active && isPlaying ? `Pause ${track.title}` : `Play ${track.title}`
                  }
                  className="w-7 h-7 flex items-center justify-center rounded-full text-[var(--text-primary)]"
                >
                  {hasError ? (
                    <AlertCircle size={15} className="text-red-400" />
                  ) : active ? (
                    <>
                      <span className="group-hover:hidden group-focus-within:hidden">
                        <EqualizerBars playing={isPlaying} />
                      </span>
                      <span className="hidden group-hover:flex group-focus-within:flex">
                        {isPlaying ? (
                          <Pause size={14} fill="currentColor" />
                        ) : (
                          <Play size={14} fill="currentColor" />
                        )}
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="text-[12.5px] font-mono-num text-[var(--text-muted)] group-hover:hidden group-focus-within:hidden">
                        {track.trackNumber || idx + 1}
                      </span>
                      <span className="hidden group-hover:flex group-focus-within:flex">
                        <Play size={14} fill="currentColor" />
                      </span>
                    </>
                  )}
                </button>
              </div>

              {/* Cover + Title + Artist */}
              <div className="flex items-center gap-3 min-w-0">
                {showCover && (
                  <CoverArt
                    coverId={track.coverId}
                    alt={track.album}
                    className="w-10 h-10 rounded-md"
                    iconSize={16}
                  />
                )}
                <div className="min-w-0 flex-1">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      active ? onTogglePlay() : onPlayTrack(tracks, idx);
                    }}
                    className={`text-[13.5px] font-medium truncate block max-w-full text-left ${
                      hasError
                        ? 'text-red-400'
                        : active
                        ? 'text-[var(--accent)]'
                        : 'text-[var(--text-primary)]'
                    }`}
                  >
                    {track.title}
                  </button>
                  <div className="text-[12px] text-[var(--text-muted)] truncate flex items-center gap-1.5">
                    {track.artistId && onOpenArtist ? (
                      <>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onOpenArtist(track.artistId);
                          }}
                          className="hidden sm:inline truncate hover:text-[var(--text-primary)] hover:underline text-left"
                        >
                          {track.artist}
                        </button>
                        <span className="sm:hidden truncate">{track.artist}</span>
                      </>
                    ) : (
                      <span className="truncate">{track.artist}</span>
                    )}
                    {hasError && (
                      <span className="text-[10.5px] text-red-400 font-medium shrink-0">
                        · Unavailable
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Album */}
              {showAlbum && (
                <div className="min-w-0 hidden md:block">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (track.albumId && onOpenAlbum) onOpenAlbum(track.albumId);
                    }}
                    className="text-[12.5px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline truncate block max-w-full text-left"
                  >
                    {track.album}
                  </button>
                </div>
              )}

              {/* Codec pill */}
              <div className="hidden md:flex justify-end">
                {showCodec && track.codec && (
                  <span className="px-1.5 py-0.5 rounded text-[10px] font-mono-num tracking-wider text-[var(--text-muted)] bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                    {track.codec}
                  </span>
                )}
              </div>

              {/* Like, Duration, Reorder, Menu */}
              <div className="flex items-center justify-end gap-1.5">
                {allowReorder && (
                  <div className="hidden group-hover:flex group-focus-within:flex items-center gap-0.5 mr-0.5">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onReorderPlaylist?.(idx, -1);
                      }}
                      disabled={idx === 0}
                      aria-label={`Move ${track.title} up`}
                      title="Move up"
                      className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-20"
                    >
                      <ArrowUp size={12} />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onReorderPlaylist?.(idx, 1);
                      }}
                      disabled={idx === tracks.length - 1}
                      aria-label={`Move ${track.title} down`}
                      title="Move down"
                      className="p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-20"
                    >
                      <ArrowDown size={12} />
                    </button>
                  </div>
                )}

                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleLike(track.id);
                  }}
                  aria-label={
                    liked ? `Remove ${track.title} from Liked Songs` : `Like ${track.title}`
                  }
                  className={`p-1 rounded-full transition-opacity ${
                    liked
                      ? 'text-[var(--accent)] opacity-100'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100'
                  }`}
                >
                  <Heart size={14} fill={liked ? 'currentColor' : 'none'} />
                </button>

                <span className="text-[12px] font-mono-num text-[var(--text-muted)] w-10 text-right">
                  {formatTime(track.duration)}
                </span>

                <button
                  onClick={(e) => openMenu(e, track)}
                  aria-label={`More options for ${track.title}`}
                  className="p-1 rounded-full text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] opacity-75 sm:opacity-0 sm:group-hover:opacity-100 group-focus-within:opacity-100 focus-visible:opacity-100 transition-opacity"
                >
                  <MoreHorizontal size={15} />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Floating context menu */}
      {menuState && (
        <div
          role="menu"
          aria-label={`Options for ${menuState.track.title}`}
          style={{
            left: menuState.x,
            top: menuState.y,
            background: 'var(--bg-popover)',
            boxShadow: 'var(--shadow-elevated)',
          }}
          onClick={(e) => e.stopPropagation()}
          className="fixed z-50 w-[228px] rounded-xl backdrop-blur-2xl border border-[var(--border-strong)] py-1.5 text-[13px] text-[var(--text-primary)]"
        >
          <button
            role="menuitem"
            onClick={() => {
              onPlayNext(menuState.track);
              setMenuState(null);
            }}
            className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-[var(--bg-surface-hover)] text-left"
          >
            <SkipForward size={14} className="text-[var(--text-muted)]" />
            <span>Play Next</span>
          </button>
          <button
            role="menuitem"
            onClick={() => {
              onAddToQueue(menuState.track);
              setMenuState(null);
            }}
            className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-[var(--bg-surface-hover)] text-left"
          >
            <ListEnd size={14} className="text-[var(--text-muted)]" />
            <span>Add to Queue</span>
          </button>
          <button
            role="menuitem"
            onClick={() => {
              onToggleLike(menuState.track.id);
              setMenuState(null);
            }}
            className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-[var(--bg-surface-hover)] text-left"
          >
            <Heart
              size={14}
              className={
                likedSet.has(menuState.track.id)
                  ? 'text-[var(--accent)]'
                  : 'text-[var(--text-muted)]'
              }
              fill={likedSet.has(menuState.track.id) ? 'currentColor' : 'none'}
            />
            <span>
              {likedSet.has(menuState.track.id)
                ? 'Remove from Liked'
                : 'Add to Liked Songs'}
            </span>
          </button>

          <button
            role="menuitem"
            onClick={() => {
              onOpenLyrics?.(menuState.track);
              setMenuState(null);
            }}
            className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-[var(--bg-surface-hover)] text-left"
          >
            <MessageSquareQuote size={14} className="text-[var(--text-muted)]" />
            <span>View / Edit Lyrics</span>
          </button>

          {onOpenArtist && menuState.track.artistId && (
            <button
              role="menuitem"
              onClick={() => {
                onOpenArtist(menuState.track.artistId);
                setMenuState(null);
              }}
              className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-[var(--bg-surface-hover)] text-left"
            >
              <UserRound size={14} className="text-[var(--text-muted)]" />
              <span>Go to Artist</span>
            </button>
          )}

          {onOpenAlbum && menuState.track.albumId && (
            <button
              role="menuitem"
              onClick={() => {
                onOpenAlbum(menuState.track.albumId);
                setMenuState(null);
              }}
              className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-[var(--bg-surface-hover)] text-left"
            >
              <Disc3 size={14} className="text-[var(--text-muted)]" />
              <span>Go to Album</span>
            </button>
          )}

          {onOpenFolder && menuState.track.filePath && (
            <button
              role="menuitem"
              onClick={() => {
                onOpenFolder(pathDirname(menuState.track.filePath));
                setMenuState(null);
              }}
              className="w-full px-3.5 py-2 flex items-center gap-2.5 hover:bg-[var(--bg-surface-hover)] text-left"
            >
              <FolderOpen size={14} className="text-[var(--text-muted)]" />
              <span>Show in Folder</span>
            </button>
          )}

          <div className="my-1 border-t border-[var(--border-subtle)]" />

          <button
            role="menuitem"
            onClick={() => setPlaylistSubOpen((v) => !v)}
            className="w-full px-3.5 py-2 flex items-center justify-between hover:bg-[var(--bg-surface-hover)] text-left"
          >
            <span className="flex items-center gap-2.5">
              <ListPlus size={14} className="text-[var(--text-muted)]" />
              <span>Add to Playlist</span>
            </span>
            <span className="text-[11px] text-[var(--text-muted)]">›</span>
          </button>

          {playlistSubOpen && (
            <div className="bg-[var(--bg-surface-subtle)] border-y border-[var(--border-subtle)] max-h-40 overflow-y-auto py-1">
              <button
                onClick={() => {
                  onCreatePlaylistWithTrack?.(menuState.track.id);
                  setMenuState(null);
                }}
                className="w-full px-4 py-1.5 flex items-center gap-2 text-[var(--accent)] hover:bg-[var(--bg-surface-hover)] text-left text-[12.5px] font-medium"
              >
                <Plus size={13} />
                <span>New Playlist</span>
              </button>
              {customPlaylists.map((pl) => (
                <button
                  key={pl.id}
                  onClick={() => {
                    onAddToPlaylist(pl.id, [menuState.track.id]);
                    setMenuState(null);
                  }}
                  className="w-full px-4 py-1.5 hover:bg-[var(--bg-surface-hover)] text-left text-[12.5px] text-[var(--text-primary)] truncate"
                >
                  {pl.name}
                </button>
              ))}
            </div>
          )}

          {playlistId && playlistId !== 'liked' && onRemoveFromPlaylist && (
            <>
              <div className="my-1 border-t border-[var(--border-subtle)]" />
              <button
                role="menuitem"
                onClick={() => {
                  onRemoveFromPlaylist(playlistId, menuState.track.id);
                  setMenuState(null);
                }}
                className="w-full px-3.5 py-2 flex items-center gap-2.5 text-red-400 hover:bg-red-500/10 text-left"
              >
                <Trash2 size={14} />
                <span>Remove from Playlist</span>
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
});
