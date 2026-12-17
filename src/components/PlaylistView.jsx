import { useMemo, useState } from 'react';
import { Pencil, Play, Plus, Shuffle, Trash2 } from 'lucide-react';
import { PlaylistCover } from './Artwork';
import { TrackTable } from './TrackTable';
import { formatTotalDuration } from '../utils/format';

export function PlaylistView({
  playlist,
  playlists,
  trackMap,
  currentTrackId,
  isPlaying,
  trackErrorId,
  likedSet,
  onPlayTrack,
  onTogglePlay,
  onPlayPlaylist,
  onToggleLike,
  onPlayNext,
  onAddToQueue,
  onAddToPlaylist,
  onCreatePlaylistWithTrack,
  onRemoveFromPlaylist,
  onReorderPlaylist,
  onOpenAddSongs,
  onEditPlaylist,
  onDeletePlaylist,
  onOpenAlbum,
  onOpenArtist,
  onOpenLyrics,
  onOpenFolder,
}) {
  const [filter, setFilter] = useState('');

  if (!playlist) {
    return (
      <div className="p-10 text-center text-[var(--text-muted)]">
        Playlist not found.
      </div>
    );
  }

  const isLiked = playlist.id === 'liked' || playlist.isSystem;

  const resolvedTracks = useMemo(() => {
    const list = [];
    for (const tid of playlist.trackIds) {
      const t = trackMap.get(tid);
      if (t) list.push(t);
    }
    return list;
  }, [playlist.trackIds, trackMap]);

  const filteredTracks = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return resolvedTracks;
    return resolvedTracks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.album.toLowerCase().includes(q)
    );
  }, [resolvedTracks, filter]);

  const totalDur = resolvedTracks.reduce((acc, t) => acc + (t.duration || 0), 0);

  return (
    <div className="relative pb-12">
      {/* Ambient gradient */}
      <div
        className="absolute inset-x-0 top-0 h-[320px] pointer-events-none"
        style={{
          background: isLiked
            ? 'radial-gradient(ellipse 75% 65% at 20% 0%, rgba(250, 45, 72, 0.2), transparent 70%)'
            : 'radial-gradient(ellipse 75% 65% at 20% 0%, rgba(140, 145, 180, 0.14), transparent 70%)',
        }}
      />

      <div className="relative px-6 sm:px-7 pt-8 max-w-[1600px] mx-auto space-y-7">
        {/* Header */}
        <div className="flex flex-col sm:flex-row items-start sm:items-end gap-6">
          <PlaylistCover
            playlist={playlist}
            trackMap={trackMap}
            className="w-44 h-44 sm:w-52 sm:h-52 rounded-2xl shadow-[0_24px_60px_rgba(0,0,0,0.35)] ring-1 ring-[var(--border-strong)]"
            iconSize={56}
          />
          <div className="min-w-0 flex-1">
            <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)] block mb-1.5">
              {isLiked ? 'Default Collection' : 'Playlist'}
            </span>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-[var(--text-primary)] leading-tight">
              {playlist.name}
            </h1>
            {playlist.description && (
              <p className="text-[14px] text-[var(--text-secondary)] mt-1.5 max-w-2xl">
                {playlist.description}
              </p>
            )}
            <p className="text-[13px] text-[var(--text-muted)] font-mono-num mt-2">
              {resolvedTracks.length}{' '}
              {resolvedTracks.length === 1 ? 'song' : 'songs'} ·{' '}
              {formatTotalDuration(totalDur)}
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              <button
                onClick={() => onPlayPlaylist(playlist.id, false)}
                disabled={resolvedTracks.length === 0}
                className="h-10 px-6 rounded-full btn-primary font-semibold text-[13.5px] flex items-center gap-2 shadow-md disabled:opacity-40"
              >
                <Play size={15} fill="currentColor" />
                <span>Play</span>
              </button>
              <button
                onClick={() => onPlayPlaylist(playlist.id, true)}
                disabled={resolvedTracks.length === 0}
                className="h-10 px-5 rounded-full bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] text-[var(--text-primary)] text-[13.5px] font-medium flex items-center gap-2 disabled:opacity-40 transition-colors"
              >
                <Shuffle size={15} />
                <span>Shuffle</span>
              </button>
              {!isLiked && (
                <>
                  <button
                    onClick={() => onOpenAddSongs(playlist)}
                    className="h-10 px-4 rounded-full bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] text-[var(--text-primary)] text-[13px] font-medium flex items-center gap-1.5 transition-colors"
                  >
                    <Plus size={15} />
                    <span>Add Songs</span>
                  </button>
                  <button
                    onClick={() => onEditPlaylist(playlist)}
                    title="Edit playlist"
                    aria-label="Edit playlist"
                    className="h-10 w-10 rounded-full bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex items-center justify-center transition-colors"
                  >
                    <Pencil size={15} />
                  </button>
                  <button
                    onClick={() => onDeletePlaylist(playlist)}
                    title="Delete playlist"
                    aria-label="Delete playlist"
                    className="h-10 w-10 rounded-full bg-[var(--bg-surface)] hover:bg-red-500/15 border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-red-400 flex items-center justify-center transition-colors"
                  >
                    <Trash2 size={15} />
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Filter bar when songs exist */}
        {resolvedTracks.length > 0 && (
          <div className="flex items-center justify-between gap-4">
            <input
              type="text"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              aria-label={`Filter songs inside ${playlist.name}`}
              placeholder={`Filter inside ${playlist.name}...`}
              className="h-8 px-3.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[12.5px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--border-strong)] w-64"
            />
          </div>
        )}

        {/* Tracks or empty state */}
        {resolvedTracks.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-12 text-center">
            <p className="text-[15px] font-medium text-[var(--text-primary)] mb-1">
              {isLiked ? 'No liked songs yet' : 'This playlist is empty'}
            </p>
            <p className="text-[13px] text-[var(--text-muted)] mb-5">
              {isLiked
                ? 'Tap the heart icon on any track to save it here automatically.'
                : 'Add local tracks from your library to build this playlist.'}
            </p>
            {!isLiked && (
              <button
                onClick={() => onOpenAddSongs(playlist)}
                className="h-9 px-4 rounded-full btn-primary font-semibold text-[13px] inline-flex items-center gap-1.5"
              >
                <Plus size={15} />
                <span>Add Songs</span>
              </button>
            )}
          </div>
        ) : (
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-2">
            <TrackTable
              tracks={filteredTracks}
              currentTrackId={currentTrackId}
              isPlaying={isPlaying}
              trackErrorId={trackErrorId}
              likedSet={likedSet}
              playlists={playlists}
              playlistId={playlist.id}
              allowReorder={!isLiked && !filter.trim()}
              onPlayTrack={(list, idx) => onPlayTrack(list, idx, playlist.name)}
              onTogglePlay={onTogglePlay}
              onToggleLike={onToggleLike}
              onPlayNext={onPlayNext}
              onAddToQueue={onAddToQueue}
              onAddToPlaylist={onAddToPlaylist}
              onCreatePlaylistWithTrack={onCreatePlaylistWithTrack}
              onRemoveFromPlaylist={onRemoveFromPlaylist}
              onReorderPlaylist={(idx, dir) =>
                onReorderPlaylist(playlist, idx, dir)
              }
              onOpenAlbum={onOpenAlbum}
              onOpenArtist={onOpenArtist}
              onOpenLyrics={onOpenLyrics}
              onOpenFolder={onOpenFolder}
            />
          </div>
        )}
      </div>
    </div>
  );
}
