import { useState } from 'react';
import {
  AlertTriangle,
  Heart,
  ListMusic,
  Maximize2,
  MessageSquareQuote,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { CoverArt } from './Artwork';
import { usePlaybackTime } from '../hooks/useAudioPlayer';
import { formatTime } from '../utils/format';

export function PlayerBar({
  currentTrack,
  isPlaying,
  timeStore,
  duration,
  playbackError,
  volume,
  isMuted,
  shuffle,
  repeatMode,
  isLiked,
  rightPanel,
  queueCount,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onVolumeChange,
  onToggleMute,
  onToggleShuffle,
  onToggleRepeat,
  onToggleLike,
  onTogglePanel,
  onOpenAlbum,
  onOpenArtist,
  onOpenExpanded,
  onDismissError,
  onRescan,
}) {
  const currentTime = usePlaybackTime(timeStore);
  const [hoverTime, setHoverTime] = useState(null);
  const progress = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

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
    } else if (e.key === 'Home') {
      e.preventDefault();
      onVolumeChange(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      onVolumeChange(1);
    }
  };

  const scrubAtPointer = (e) => {
    if (!duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    onSeek(ratio * duration);
  };

  const repeatLabel =
    repeatMode === 'one'
      ? 'Repeat one track'
      : repeatMode === 'all'
      ? 'Repeat all tracks'
      : 'Repeat off';

  return (
    <div className="shrink-0 z-40 select-none">
      {/* Playback Error Banner */}
      {playbackError && (
        <div
          role="alert"
          className="px-4 sm:px-6 py-2 bg-red-500/12 border-t border-red-500/25 flex flex-wrap items-center justify-between gap-2 text-[12.5px]"
        >
          <div className="flex items-center gap-2 min-w-0 text-[var(--text-primary)]">
            <AlertTriangle size={15} className="text-red-400 shrink-0" />
            <span className="truncate">
              <strong>{playbackError.title}</strong>: {playbackError.message}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={onNext}
              className="px-2.5 py-1 rounded-full bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] text-[11.5px] font-medium text-[var(--text-primary)]"
            >
              Skip Next
            </button>
            <button
              onClick={onRescan}
              className="px-2.5 py-1 rounded-full bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] text-[11.5px] font-medium text-[var(--text-primary)]"
            >
              Rescan Library
            </button>
            <button
              onClick={onDismissError}
              aria-label="Dismiss playback error"
              className="p-1 rounded-full text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <X size={14} />
            </button>
          </div>
        </div>
      )}

      {/* Mobile compact player (< sm) */}
      <footer className="sm:hidden border-t border-[var(--border-subtle)] glass-panel pb-[env(safe-area-inset-bottom)]">
        <div
          className="h-[2.5px] w-full overflow-hidden"
          style={{ backgroundColor: 'var(--bg-scrubber-track)' }}
        >
          <div
            className="h-full bg-[var(--accent)] transition-all"
            style={{ width: `${progress}%` }}
          />
        </div>
        <div className="h-[68px] px-3 flex items-center justify-between gap-2.5">
          {currentTrack ? (
            <>
              <button
                type="button"
                onClick={onOpenExpanded}
                aria-label={`Open Now Playing for ${currentTrack.title}`}
                className="flex items-center gap-2.5 min-w-0 flex-1 text-left active:scale-[0.985] transition-transform duration-150"
              >
                <CoverArt
                  coverId={currentTrack.coverId}
                  alt={currentTrack.album}
                  className="w-11 h-11 rounded-lg ring-1 ring-[var(--border-strong)]"
                  iconSize={18}
                />
                <div className="min-w-0 flex-1">
                  <div className="text-[13px] font-semibold text-[var(--text-primary)] truncate">
                    {currentTrack.title}
                  </div>
                  <div className="text-[11.5px] text-[var(--text-secondary)] truncate">
                    {currentTrack.artist} · {currentTrack.album}
                  </div>
                </div>
              </button>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  onClick={() => onToggleLike(currentTrack.id)}
                  aria-label={isLiked ? 'Remove from Liked Songs' : 'Add to Liked Songs'}
                  className={`p-2 rounded-full ${
                    isLiked ? 'text-[var(--accent)]' : 'text-[var(--text-muted)]'
                  }`}
                >
                  <Heart size={16} fill={isLiked ? 'currentColor' : 'none'} />
                </button>
                <button
                  onClick={onTogglePlay}
                  aria-label={isPlaying ? 'Pause' : 'Play'}
                  className="w-9 h-9 rounded-full btn-primary flex items-center justify-center shadow active:scale-90 transition-transform duration-150"
                >
                  {isPlaying ? (
                    <Pause size={16} fill="currentColor" />
                  ) : (
                    <Play size={16} fill="currentColor" className="ml-0.5" />
                  )}
                </button>
                <button
                  onClick={() => onTogglePanel('queue')}
                  aria-label="Toggle Queue panel"
                  className={`p-2 rounded-lg ${
                    rightPanel === 'queue'
                      ? 'text-[var(--accent)]'
                      : 'text-[var(--text-secondary)]'
                  }`}
                >
                  <ListMusic size={17} />
                </button>
              </div>
            </>
          ) : (
            <div className="flex items-center gap-2.5 text-[var(--text-muted)] text-[12.5px]">
              <ListMusic size={17} />
              <span>Tap any local track to play</span>
            </div>
          )}
        </div>
      </footer>

      {/* Desktop / Tablet player bar (>= sm) */}
      <footer className="hidden sm:grid h-[86px] border-t border-[var(--border-subtle)] glass-panel px-3 sm:px-5 grid-cols-[minmax(0,1fr)_minmax(210px,1.25fr)_minmax(0,1fr)] items-center gap-2 sm:gap-4">
        {/* Left: Album Cover + Title + Artist & Album + Like */}
        <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0">
          {currentTrack ? (
            <>
              <button
                onClick={onOpenExpanded}
                title="Expand Now Playing"
                aria-label="Expand Now Playing"
                className="group relative shrink-0 rounded-lg overflow-hidden ring-1 ring-[var(--border-strong)] shadow-md"
              >
                <CoverArt
                  coverId={currentTrack.coverId}
                  alt={currentTrack.album}
                  className="w-11 h-11 sm:w-[52px] sm:h-[52px] rounded-lg"
                  iconSize={20}
                />
                <div className="absolute inset-0 bg-black/45 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity flex items-center justify-center text-white">
                  <Maximize2 size={14} />
                </div>
              </button>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={onOpenExpanded}
                    className="text-[13px] sm:text-[13.5px] font-semibold text-[var(--text-primary)] truncate hover:underline text-left"
                  >
                    {currentTrack.title}
                  </button>
                  {currentTrack.codec && (
                    <span className="hidden xl:inline-block shrink-0 px-1.5 py-0.2 rounded text-[9.5px] font-mono-num uppercase tracking-wider text-[var(--text-muted)] bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                      {currentTrack.codec}
                    </span>
                  )}
                </div>
                <div className="text-[11.5px] sm:text-[12px] text-[var(--text-muted)] truncate mt-0.5 flex items-center gap-1 min-w-0">
                  {currentTrack.artistId && onOpenArtist ? (
                    <button
                      type="button"
                      onClick={() => onOpenArtist(currentTrack.artistId)}
                      className="truncate hover:text-[var(--text-primary)] hover:underline text-[var(--text-secondary)] text-left"
                      title={`Artist: ${currentTrack.artist}`}
                    >
                      {currentTrack.artist}
                    </button>
                  ) : (
                    <span className="truncate">{currentTrack.artist}</span>
                  )}
                  <span className="shrink-0" aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={() =>
                      currentTrack.albumId && onOpenAlbum(currentTrack.albumId)
                    }
                    className="truncate hover:text-[var(--text-primary)] hover:underline text-[var(--text-secondary)] transition-colors text-left"
                    title={`Album: ${currentTrack.album}`}
                  >
                    {currentTrack.album}
                  </button>
                </div>
              </div>

              <button
                onClick={() => onToggleLike(currentTrack.id)}
                aria-label={isLiked ? 'Remove from Liked Songs' : 'Add to Liked Songs'}
                aria-pressed={isLiked}
                className={`p-1.5 rounded-full transition-colors shrink-0 ${
                  isLiked
                    ? 'text-[var(--accent)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]'
                }`}
              >
                <Heart size={15} fill={isLiked ? 'currentColor' : 'none'} />
              </button>
            </>
          ) : (
            <div className="flex items-center gap-3 text-[var(--text-muted)] min-w-0">
              <div className="w-11 h-11 sm:w-[52px] sm:h-[52px] rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-center shrink-0">
                <ListMusic size={18} />
              </div>
              <div className="text-[12.5px] min-w-0 truncate">
                <div className="text-[var(--text-secondary)] font-medium truncate">
                  Ready to play
                </div>
                <div className="text-[var(--text-muted)] text-[11.5px] truncate">
                  Choose any local track
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Center: Transport Controls + Accessible Scrubber */}
        <div className="flex flex-col items-center gap-1.5 w-full max-w-[520px] mx-auto min-w-0">
          <div className="flex items-center gap-2 sm:gap-3.5">
            <button
              onClick={onToggleShuffle}
              title={shuffle ? 'Shuffle: On' : 'Shuffle: Off'}
              aria-label={shuffle ? 'Turn off shuffle' : 'Turn on shuffle'}
              aria-pressed={shuffle}
              className={`p-1.5 rounded-full transition-colors ${
                shuffle
                  ? 'text-[var(--accent)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Shuffle size={14} />
            </button>

            <button
              onClick={onPrev}
              disabled={!currentTrack}
              aria-label="Previous track"
              className="p-1.5 text-[var(--text-primary)] hover:opacity-80 disabled:opacity-30 transition-opacity"
            >
              <SkipBack size={18} fill="currentColor" />
            </button>

            <button
              onClick={onTogglePlay}
              disabled={!currentTrack}
              aria-label={isPlaying ? 'Pause' : 'Play'}
              className="w-9 h-9 rounded-full btn-primary hover:scale-[1.04] active:scale-[0.97] disabled:opacity-35 flex items-center justify-center transition-transform shadow-md shrink-0"
            >
              {isPlaying ? (
                <Pause size={16} fill="currentColor" />
              ) : (
                <Play size={16} fill="currentColor" className="ml-0.5" />
              )}
            </button>

            <button
              onClick={onNext}
              disabled={!currentTrack}
              aria-label="Next track"
              className="p-1.5 text-[var(--text-primary)] hover:opacity-80 disabled:opacity-30 transition-opacity"
            >
              <SkipForward size={18} fill="currentColor" />
            </button>

            <button
              onClick={onToggleRepeat}
              title={repeatLabel}
              aria-label={repeatLabel}
              className={`p-1.5 rounded-full transition-colors ${
                repeatMode !== 'off'
                  ? 'text-[var(--accent)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {repeatMode === 'one' ? <Repeat1 size={14} /> : <Repeat size={14} />}
            </button>
          </div>

          {/* Progress Scrubber */}
          <div className="w-full flex items-center gap-2">
            <span className="text-[10.5px] sm:text-[11px] font-mono-num text-[var(--text-muted)] w-8 sm:w-10 text-right shrink-0">
              {formatTime(currentTime)}
            </span>

            <div
              role="slider"
              tabIndex={currentTrack ? 0 : -1}
              aria-label="Seek track position"
              aria-valuemin={0}
              aria-valuemax={Math.round(duration || 0)}
              aria-valuenow={Math.round(currentTime || 0)}
              aria-valuetext={`${formatTime(currentTime)} of ${formatTime(duration)}`}
              onKeyDown={handleSeekKey}
              className="group relative flex-1 h-4 flex items-center cursor-pointer min-w-[60px] rounded-full"
              onMouseMove={(e) => {
                if (!duration) return;
                const rect = e.currentTarget.getBoundingClientRect();
                const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
                setHoverTime(ratio * duration);
              }}
              onMouseLeave={() => setHoverTime(null)}
              onClick={scrubAtPointer}
            >
              <div
                className="w-full h-[3.5px] group-hover:h-[5px] transition-all rounded-full overflow-hidden"
                style={{ backgroundColor: 'var(--bg-scrubber-track)' }}
              >
                <div
                  className="h-full bg-[var(--text-primary)] group-hover:bg-[var(--accent)] rounded-full transition-colors"
                  style={{ width: `${progress}%` }}
                />
              </div>
              <div
                className="absolute w-3 h-3 rounded-full bg-[var(--text-primary)] shadow opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 transition-opacity -translate-x-1/2 pointer-events-none"
                style={{ left: `${progress}%` }}
              />
              {hoverTime != null && currentTrack && (
                <div
                  className="absolute -top-6 -translate-x-1/2 px-1.5 py-0.5 rounded text-[10px] font-mono-num text-white pointer-events-none"
                  style={{
                    backgroundColor: 'var(--bg-tooltip)',
                    left: `${duration ? (hoverTime / duration) * 100 : 0}%`,
                  }}
                >
                  {formatTime(hoverTime)}
                </div>
              )}
            </div>

            <span className="text-[10.5px] sm:text-[11px] font-mono-num text-[var(--text-muted)] w-8 sm:w-10 shrink-0">
              {formatTime(duration)}
            </span>
          </div>
        </div>

        {/* Right: Lyrics, Queue, Volume, Expand */}
        <div className="flex items-center justify-end gap-1 sm:gap-1.5 min-w-0">
          <button
            onClick={() => onTogglePanel('lyrics')}
            title="Lyrics (L)"
            aria-label="Toggle Lyrics panel"
            aria-pressed={rightPanel === 'lyrics'}
            className={`h-8 px-2 xl:px-2.5 rounded-lg flex items-center gap-1.5 text-[12px] font-medium transition-colors shrink-0 ${
              rightPanel === 'lyrics'
                ? 'bg-[var(--bg-surface-active)] text-[var(--text-primary)] border border-[var(--border-strong)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]'
            }`}
          >
            <MessageSquareQuote
              size={15}
              className={rightPanel === 'lyrics' ? 'text-[var(--accent)]' : ''}
            />
            <span className="hidden xl:inline">Lyrics</span>
          </button>

          <button
            onClick={() => onTogglePanel('queue')}
            title="Queue (Q)"
            aria-label="Toggle Queue panel"
            aria-pressed={rightPanel === 'queue'}
            className={`h-8 px-2 xl:px-2.5 rounded-lg flex items-center gap-1.5 text-[12px] font-medium transition-colors shrink-0 ${
              rightPanel === 'queue'
                ? 'bg-[var(--bg-surface-active)] text-[var(--text-primary)] border border-[var(--border-strong)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]'
            }`}
          >
            <ListMusic
              size={15}
              className={rightPanel === 'queue' ? 'text-[var(--accent)]' : ''}
            />
            <span className="hidden xl:inline">Queue</span>
            {queueCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-[var(--bg-surface-hover)] text-[10px] font-mono-num text-[var(--text-primary)]">
                {queueCount}
              </span>
            )}
          </button>

          <div className="hidden md:flex items-center gap-1.5 ml-0.5 shrink-0">
            <button
              onClick={onToggleMute}
              aria-label={isMuted || volume === 0 ? 'Unmute audio' : 'Mute audio'}
              aria-pressed={isMuted || volume === 0}
              className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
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
              className="group relative w-16 lg:w-20 h-4 flex items-center cursor-pointer rounded-full"
              onClick={(e) => {
                const rect = e.currentTarget.getBoundingClientRect();
                const v = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
                onVolumeChange(v);
              }}
            >
              <div
                className="w-full h-1 rounded-full overflow-hidden"
                style={{ backgroundColor: 'var(--bg-scrubber-track)' }}
              >
                <div
                  className="h-full bg-[var(--text-secondary)] group-hover:bg-[var(--text-primary)] rounded-full"
                  style={{ width: `${(isMuted ? 0 : volume) * 100}%` }}
                />
              </div>
            </div>
          </div>

          <button
            onClick={onOpenExpanded}
            disabled={!currentTrack}
            title="Expand Now Playing"
            aria-label="Expand Now Playing view"
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] disabled:opacity-30 shrink-0"
          >
            <Maximize2 size={15} />
          </button>
        </div>
      </footer>
    </div>
  );
}
