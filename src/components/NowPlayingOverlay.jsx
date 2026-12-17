import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  FolderOpen,
  Heart,
  ListMusic,
  ListPlus,
  MessageSquareQuote,
  Pause,
  Play,
  Plus,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CoverArt } from './Artwork';
import { LyricsBody, QueueBody } from './SidePanel';
import {
  coverUrl,
  formatAudioSpec,
  formatTime,
  pathBasename,
  pathDirname,
} from '../utils/format';

export function NowPlayingOverlay({
  currentTrack,
  isPlaying,
  currentTime,
  duration,
  playbackError,
  volume,
  isMuted,
  shuffle,
  repeatMode,
  isLiked,
  playlists,
  manualQueue,
  upcomingContext,
  contextName,
  onClose,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onVolumeChange,
  onToggleMute,
  onToggleShuffle,
  onToggleRepeat,
  onToggleLike,
  onAddToPlaylist,
  onCreatePlaylistWithTrack,
  onSaveQueueAsPlaylist,
  onOpenAlbum,
  onOpenArtist,
  onOpenFolder,
  onPlayQueueItem,
  onRemoveFromQueue,
  onMoveQueueItem,
  onClearQueue,
  onShuffleUpcoming,
  onPlayContextItem,
  onRetryTrack,
}) {
  const [tab, setTab] = useState('lyrics'); // 'lyrics' | 'queue'
  const [playlistMenuOpen, setPlaylistMenuOpen] = useState(false);

  useEffect(() => {
    setPlaylistMenuOpen(false);
  }, [currentTrack?.id]);

  useEffect(() => {
    if (!playlistMenuOpen) return;
    const closeMenu = () => setPlaylistMenuOpen(false);
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setPlaylistMenuOpen(false);
      }
    };
    window.addEventListener('click', closeMenu);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('click', closeMenu);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [playlistMenuOpen]);

  if (!currentTrack) return null;

  const progress = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const art = coverUrl(currentTrack.coverId);
  const customPlaylists = (playlists || []).filter((p) => !p.isSystem);
  const folderPath = currentTrack.filePath ? pathDirname(currentTrack.filePath) : null;
  const folderName = folderPath ? pathBasename(folderPath) : null;

  const repeatLabel =
    repeatMode === 'one'
      ? 'Repeat: One'
      : repeatMode === 'all'
      ? 'Repeat: All'
      : 'Repeat: Off';

  const handleSeekKey = (e) => {
    if (!duration) return;
    const step = e.shiftKey ? 15 : 5;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      onSeek(currentTime + step);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      onSeek(currentTime - step);
    } else if (e.key === 'Home') {
      e.preventDefault();
      onSeek(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      onSeek(duration);
    }
  };

  const handleVolumeKey = (e) => {
    const activeVol = isMuted ? 0 : volume;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      onVolumeChange(activeVol + 0.05);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      onVolumeChange(activeVol - 0.05);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Now Playing: ${currentTrack.title}`}
      className="fixed inset-0 z-50 bg-[#070709] text-white flex flex-col overflow-hidden select-none"
    >
      {/* Ambient dynamic cover art backdrop */}
      {art && (
        <div
          className="absolute inset-0 scale-125 opacity-35 blur-[90px] saturate-150 pointer-events-none"
          style={{
            backgroundImage: `url(${art})`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
          }}
        />
      )}
      <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-[#070709]/68 to-[#070709]/94 pointer-events-none" />

      {/* Top Bar */}
      <div className="relative z-10 h-16 px-5 sm:px-8 flex items-center justify-between gap-3 shrink-0">
        <button
          onClick={onClose}
          aria-label="Minimize Now Playing view"
          className="h-9 px-3.5 rounded-full bg-white/[0.09] hover:bg-white/[0.16] border border-white/[0.1] text-white/90 text-[13px] font-medium flex items-center gap-1.5 transition-colors"
        >
          <ChevronDown size={16} />
          <span>Minimize</span>
        </button>

        <div
          role="tablist"
          aria-label="Now Playing side view"
          className="flex items-center p-1 rounded-full bg-white/[0.08] border border-white/[0.1]"
        >
          <button
            role="tab"
            aria-selected={tab === 'lyrics'}
            onClick={() => setTab('lyrics')}
            className={`px-4 py-1.5 rounded-full text-[12.5px] font-medium flex items-center gap-1.5 transition-colors ${
              tab === 'lyrics'
                ? 'bg-white text-black shadow'
                : 'text-white/70 hover:text-white'
            }`}
          >
            <MessageSquareQuote size={14} />
            <span>Lyrics</span>
          </button>
          <button
            role="tab"
            aria-selected={tab === 'queue'}
            onClick={() => setTab('queue')}
            className={`px-4 py-1.5 rounded-full text-[12.5px] font-medium flex items-center gap-1.5 transition-colors ${
              tab === 'queue'
                ? 'bg-white text-black shadow'
                : 'text-white/70 hover:text-white'
            }`}
          >
            <ListMusic size={14} />
            <span>Queue</span>
          </button>
        </div>

        <div className="hidden sm:flex items-center justify-end min-w-[140px]">
          <span className="text-[11px] font-mono-num uppercase tracking-wider text-white/55 whitespace-nowrap">
            {formatAudioSpec(currentTrack)}
          </span>
        </div>
      </div>

      {/* Main Split Content */}
      <div className="relative z-10 flex-1 min-h-0 max-w-6xl w-full mx-auto px-5 sm:px-10 py-3 grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-14 items-center overflow-y-auto lg:overflow-hidden">
        {/* Left: Cover, Metadata, Controls */}
        <div className="flex flex-col items-center lg:items-start max-w-[440px] w-full mx-auto">
          <CoverArt
            coverId={currentTrack.coverId}
            alt={currentTrack.album}
            className="w-56 h-56 sm:w-72 sm:h-72 lg:w-[340px] lg:h-[340px] rounded-2xl shadow-[0_30px_80px_rgba(0,0,0,0.7)] ring-1 ring-white/15 mb-5"
            iconSize={72}
          />

          {/* Track Title, Artist, Album & Context chips */}
          <div className="w-full flex items-start justify-between gap-3 mb-3">
            <div className="min-w-0 flex-1">
              <h2 className="text-2xl font-bold tracking-tight text-white truncate">
                {currentTrack.title}
              </h2>
              <p className="text-[15px] text-white/75 truncate mt-0.5 flex flex-wrap items-center gap-1.5">
                {currentTrack.artistId && onOpenArtist ? (
                  <button
                    type="button"
                    onClick={() => {
                      onOpenArtist(currentTrack.artistId);
                      onClose();
                    }}
                    className="hover:text-white hover:underline text-left truncate max-w-full"
                  >
                    {currentTrack.artist}
                  </button>
                ) : (
                  <span>{currentTrack.artist}</span>
                )}
                <span aria-hidden="true" className="text-white/40">·</span>
                <button
                  type="button"
                  onClick={() => {
                    if (currentTrack.albumId) {
                      onOpenAlbum(currentTrack.albumId);
                      onClose();
                    }
                  }}
                  className="hover:text-white hover:underline text-left truncate max-w-full"
                >
                  {currentTrack.album}
                </button>
              </p>

              {/* Technical & source pills */}
              <div className="flex flex-wrap items-center gap-1.5 mt-2.5 text-[11px] text-white/60">
                {currentTrack.year && (
                  <span className="px-2 py-0.5 rounded-full bg-white/[0.08] font-mono-num">
                    {currentTrack.year}
                  </span>
                )}
                {currentTrack.genre && (
                  <span className="px-2 py-0.5 rounded-full bg-white/[0.08]">
                    {currentTrack.genre}
                  </span>
                )}
                {folderPath && onOpenFolder && (
                  <button
                    type="button"
                    onClick={() => {
                      onOpenFolder(folderPath);
                      onClose();
                    }}
                    title={currentTrack.filePath}
                    className="px-2.5 py-0.5 rounded-full bg-white/[0.08] hover:bg-white/[0.15] text-white/75 hover:text-white inline-flex items-center gap-1 transition-colors max-w-[220px]"
                  >
                    <FolderOpen size={11} className="shrink-0" />
                    <span className="truncate">{folderName}</span>
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0 relative">
              <button
                onClick={() => onToggleLike(currentTrack.id)}
                aria-label={isLiked ? 'Remove from Liked Songs' : 'Add to Liked Songs'}
                aria-pressed={isLiked}
                className={`p-2 rounded-full transition-colors ${
                  isLiked
                    ? 'text-[#fa2d48]'
                    : 'text-white/55 hover:text-white hover:bg-white/[0.1]'
                }`}
              >
                <Heart size={19} fill={isLiked ? 'currentColor' : 'none'} />
              </button>

              <button
                onClick={(e) => {
                  e.stopPropagation();
                  setPlaylistMenuOpen((v) => !v);
                }}
                aria-label="Add track to playlist"
                aria-expanded={playlistMenuOpen}
                title="Add to Playlist"
                className="p-2 rounded-full text-white/55 hover:text-white hover:bg-white/[0.1] transition-colors"
              >
                <ListPlus size={19} />
              </button>

              {playlistMenuOpen && (
                <div
                  role="menu"
                  aria-label="Add to Playlist"
                  onClick={(e) => e.stopPropagation()}
                  className="absolute right-0 top-11 z-30 w-52 rounded-xl bg-[#18181f]/95 backdrop-blur-2xl border border-white/15 shadow-2xl py-1.5 text-[12.5px]"
                >
                  <button
                    role="menuitem"
                    onClick={() => {
                      onCreatePlaylistWithTrack?.(currentTrack.id);
                      setPlaylistMenuOpen(false);
                    }}
                    className="w-full px-3.5 py-2 flex items-center gap-2 text-[#fa2d48] hover:bg-white/[0.08] font-medium text-left"
                  >
                    <Plus size={14} />
                    <span>New Playlist</span>
                  </button>
                  {customPlaylists.length > 0 && (
                    <div className="my-1 border-t border-white/10" />
                  )}
                  {customPlaylists.map((pl) => (
                    <button
                      role="menuitem"
                      key={pl.id}
                      onClick={() => {
                        onAddToPlaylist?.(pl.id, [currentTrack.id]);
                        setPlaylistMenuOpen(false);
                      }}
                      className="w-full px-3.5 py-2 hover:bg-white/[0.08] text-left text-white/85 truncate"
                    >
                      {pl.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Inline Playback Error */}
          {playbackError?.trackId === currentTrack.id && (
            <div
              role="alert"
              className="w-full mb-3 px-3 py-2 rounded-xl bg-red-500/15 border border-red-500/30 text-[12px] text-red-100 flex items-center justify-between gap-2"
            >
              <div className="flex items-center gap-2 min-w-0">
                <AlertTriangle size={14} className="text-red-400 shrink-0" />
                <span className="truncate">{playbackError.message}</span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  onClick={onRetryTrack}
                  className="px-2 py-0.5 rounded bg-white/15 hover:bg-white/25 text-[11px] font-medium"
                >
                  Retry
                </button>
                <button
                  onClick={onNext}
                  className="px-2 py-0.5 rounded bg-white/15 hover:bg-white/25 text-[11px] font-medium"
                >
                  Next
                </button>
              </div>
            </div>
          )}

          {/* Scrubber */}
          <div className="w-full mb-3">
            <div
              role="slider"
              tabIndex={0}
              aria-label="Seek track position"
              aria-valuemin={0}
              aria-valuemax={Math.round(duration || 0)}
              aria-valuenow={Math.round(currentTime || 0)}
              aria-valuetext={`${formatTime(currentTime)} of ${formatTime(duration)}`}
              onKeyDown={handleSeekKey}
              className="group relative w-full h-5 flex items-center cursor-pointer rounded-full"
              onClick={(e) => {
                if (!duration) return;
                const rect = e.currentTarget.getBoundingClientRect();
                const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
                onSeek(ratio * duration);
              }}
            >
              <div className="w-full h-1.5 rounded-full bg-white/[0.16] overflow-hidden">
                <div
                  className="h-full bg-white group-hover:bg-[#fa2d48] rounded-full transition-colors"
                  style={{ width: `${progress}%` }}
                />
              </div>
            </div>
            <div className="flex justify-between text-[11.5px] font-mono-num text-white/55">
              <span>{formatTime(currentTime)}</span>
              <span>{formatTime(duration)}</span>
            </div>
          </div>

          {/* Transport */}
          <div className="w-full flex items-center justify-between px-1 mb-4">
            <button
              onClick={onToggleShuffle}
              aria-label={shuffle ? 'Turn off shuffle' : 'Turn on shuffle'}
              aria-pressed={shuffle}
              title={shuffle ? 'Shuffle: On' : 'Shuffle: Off'}
              className={`p-2 rounded-full ${
                shuffle ? 'text-[#fa2d48]' : 'text-white/55 hover:text-white'
              }`}
            >
              <Shuffle size={18} />
            </button>
            <button
              onClick={onPrev}
              aria-label="Previous track"
              className="p-2 text-white/85 hover:text-white"
            >
              <SkipBack size={26} fill="currentColor" />
            </button>
            <button
              onClick={onTogglePlay}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="w-14 h-14 rounded-full bg-white text-black hover:scale-105 active:scale-95 flex items-center justify-center shadow-2xl transition-transform"
            >
              {isPlaying ? (
                <Pause size={24} fill="currentColor" />
              ) : (
                <Play size={24} fill="currentColor" className="ml-0.5" />
              )}
            </button>
            <button
              onClick={onNext}
              aria-label="Next track"
              className="p-2 text-white/85 hover:text-white"
            >
              <SkipForward size={26} fill="currentColor" />
            </button>
            <button
              onClick={onToggleRepeat}
              aria-label={repeatLabel}
              title={repeatLabel}
              className={`p-2 rounded-full ${
                repeatMode !== 'off'
                  ? 'text-[#fa2d48]'
                  : 'text-white/55 hover:text-white'
              }`}
            >
              {repeatMode === 'one' ? <Repeat1 size={18} /> : <Repeat size={18} />}
            </button>
          </div>

          {/* Volume + clear mode indicator */}
          <div className="w-full flex items-center justify-between gap-4 pt-1 border-t border-white/[0.08]">
            <div className="flex items-center gap-2 flex-1 max-w-[180px]">
              <button
                onClick={onToggleMute}
                aria-label={isMuted || volume === 0 ? 'Unmute' : 'Mute'}
                className="p-1.5 rounded-lg text-white/60 hover:text-white"
              >
                {isMuted || volume === 0 ? (
                  <VolumeX size={15} />
                ) : (
                  <Volume2 size={15} />
                )}
              </button>
              <div
                role="slider"
                tabIndex={0}
                aria-label="Volume"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round((isMuted ? 0 : volume) * 100)}
                onKeyDown={handleVolumeKey}
                className="flex-1 h-4 flex items-center cursor-pointer rounded-full"
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const v = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
                  onVolumeChange(v);
                }}
              >
                <div className="w-full h-1 rounded-full bg-white/[0.18] overflow-hidden">
                  <div
                    className="h-full bg-white/85 rounded-full"
                    style={{ width: `${(isMuted ? 0 : volume) * 100}%` }}
                  />
                </div>
              </div>
            </div>

            <span className="text-[11px] text-white/45 font-mono-num truncate">
              {contextName ? `From ${contextName}` : 'Local Library'}
            </span>
          </div>
        </div>

        {/* Right: Lyrics or Queue Glass Pane */}
        <div className="h-[420px] lg:h-[530px] rounded-2xl border border-white/[0.1] bg-black/35 backdrop-blur-2xl flex flex-col overflow-hidden">
          {tab === 'lyrics' ? (
            <LyricsBody
              track={currentTrack}
              currentTime={currentTime}
              onSeek={onSeek}
              overlayDark
            />
          ) : (
            <QueueBody
              currentTrack={currentTrack}
              isPlaying={isPlaying}
              playbackError={playbackError}
              manualQueue={manualQueue}
              upcomingContext={upcomingContext}
              contextName={contextName}
              onPlayQueueItem={onPlayQueueItem}
              onRemoveFromQueue={onRemoveFromQueue}
              onMoveQueueItem={onMoveQueueItem}
              onClearQueue={onClearQueue}
              onShuffleUpcoming={onShuffleUpcoming}
              onSaveQueueAsPlaylist={onSaveQueueAsPlaylist}
              onPlayContextItem={onPlayContextItem}
              onOpenAlbum={(id) => {
                onOpenAlbum(id);
                onClose();
              }}
              onOpenArtist={(id) => {
                onOpenArtist?.(id);
                onClose();
              }}
              overlayDark
            />
          )}
        </div>
      </div>
    </div>
  );
}
