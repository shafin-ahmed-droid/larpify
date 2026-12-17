import { useMemo, useState } from 'react';
import { Play, Shuffle } from 'lucide-react';
import { EmptyLibraryState } from './EmptyState';
import { TrackTable } from './TrackTable';
import { formatTotalDuration } from '../utils/format';

export function SongsView({
  tracks,
  playlists,
  folders,
  files,
  scanning,
  currentTrackId,
  isPlaying,
  trackErrorId,
  likedSet,
  onPlayTrack,
  onTogglePlay,
  onToggleLike,
  onPlayNext,
  onAddToQueue,
  onAddToPlaylist,
  onCreatePlaylistWithTrack,
  onOpenAlbum,
  onOpenArtist,
  onOpenLyrics,
  onOpenFolder,
  onOpenSources,
  onRescan,
  hasAudioPermission,
  onRequestAndroidPermission,
  onPickAndroidFiles,
}) {
  const [sortBy, setSortBy] = useState('album'); // 'album' | 'title' | 'artist' | 'duration'
  const [filter, setFilter] = useState('');

  const filteredAndSorted = useMemo(() => {
    const q = filter.trim().toLowerCase();
    const list = q
      ? tracks.filter(
          (t) =>
            t.title.toLowerCase().includes(q) ||
            t.artist.toLowerCase().includes(q) ||
            t.album.toLowerCase().includes(q)
        )
      : [...tracks];

    if (sortBy === 'title') {
      list.sort((a, b) => a.title.localeCompare(b.title));
    } else if (sortBy === 'artist') {
      list.sort((a, b) => a.artist.localeCompare(b.artist) || a.title.localeCompare(b.title));
    } else if (sortBy === 'duration') {
      list.sort((a, b) => (b.duration || 0) - (a.duration || 0));
    }
    return list;
  }, [tracks, filter, sortBy]);

  if (tracks.length === 0) {
    return (
      <EmptyLibraryState
        folders={folders}
        files={files}
        scanning={scanning}
        hasAudioPermission={hasAudioPermission}
        onRequestAndroidPermission={onRequestAndroidPermission}
        onPickAndroidFiles={onPickAndroidFiles}
        onOpenSources={onOpenSources}
        onRescan={onRescan}
      />
    );
  }

  const totalDur = tracks.reduce((acc, t) => acc + (t.duration || 0), 0);

  return (
    <div className="px-6 sm:px-7 py-6 max-w-[1600px] mx-auto pb-12 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            Songs
          </h1>
          <p className="text-[13px] text-[var(--text-muted)] mt-0.5 font-mono-num">
            {tracks.length} {tracks.length === 1 ? 'track' : 'tracks'} ·{' '}
            {formatTotalDuration(totalDur)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            aria-label="Filter songs"
            placeholder="Filter songs..."
            className="h-8 px-3.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[12.5px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--border-strong)] w-44"
          />
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            aria-label="Sort songs"
            className="h-8 px-3 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[12.5px] text-[var(--text-primary)] outline-none cursor-pointer"
          >
            <option value="album" className="bg-[var(--bg-modal)]">Sort: Album</option>
            <option value="title" className="bg-[var(--bg-modal)]">Sort: Title</option>
            <option value="artist" className="bg-[var(--bg-modal)]">Sort: Artist</option>
            <option value="duration" className="bg-[var(--bg-modal)]">Sort: Longest</option>
          </select>
          <button
            onClick={() => onPlayTrack(filteredAndSorted, 0, 'All Songs')}
            disabled={filteredAndSorted.length === 0}
            className="h-8 px-4 rounded-full btn-primary font-semibold text-[12.5px] flex items-center gap-1.5 disabled:opacity-40"
          >
            <Play size={13} fill="currentColor" />
            <span>Play All</span>
          </button>
          <button
            onClick={() =>
              onPlayTrack(filteredAndSorted, 0, 'All Songs', { forceShuffle: true })
            }
            disabled={filteredAndSorted.length === 0}
            className="h-8 px-3.5 rounded-full bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] text-[var(--text-primary)] text-[12.5px] font-medium flex items-center gap-1.5 disabled:opacity-40"
          >
            <Shuffle size={13} />
            <span>Shuffle</span>
          </button>
        </div>
      </div>

      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-2">
        <TrackTable
          tracks={filteredAndSorted}
          currentTrackId={currentTrackId}
          isPlaying={isPlaying}
          trackErrorId={trackErrorId}
          likedSet={likedSet}
          playlists={playlists}
          onPlayTrack={(list, idx) => onPlayTrack(list, idx, 'All Songs')}
          onTogglePlay={onTogglePlay}
          onToggleLike={onToggleLike}
          onPlayNext={onPlayNext}
          onAddToQueue={onAddToQueue}
          onAddToPlaylist={onAddToPlaylist}
          onCreatePlaylistWithTrack={onCreatePlaylistWithTrack}
          onOpenAlbum={onOpenAlbum}
          onOpenArtist={onOpenArtist}
          onOpenLyrics={onOpenLyrics}
          onOpenFolder={onOpenFolder}
        />
      </div>
    </div>
  );
}
