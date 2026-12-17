import { useMemo, useState } from 'react';
import { Play } from 'lucide-react';
import { ArtistAvatar } from './Artwork';
import { EmptyLibraryState } from './EmptyState';

export function ArtistsGridView({
  artists,
  folders,
  files,
  scanning,
  onOpenArtist,
  onPlayArtist,
  onOpenSources,
  onRescan,
  hasAudioPermission,
  onRequestAndroidPermission,
  onPickAndroidFiles,
}) {
  const [filter, setFilter] = useState('');
  const [sortBy, setSortBy] = useState('name'); // 'name' | 'tracks' | 'albums'

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    const list = q
      ? artists.filter((a) => a.name.toLowerCase().includes(q))
      : [...artists];

    if (sortBy === 'tracks') {
      list.sort(
        (a, b) =>
          b.trackIds.length - a.trackIds.length || a.name.localeCompare(b.name)
      );
    } else if (sortBy === 'albums') {
      list.sort(
        (a, b) =>
          b.albumIds.length - a.albumIds.length || a.name.localeCompare(b.name)
      );
    } else {
      list.sort((a, b) => a.name.localeCompare(b.name));
    }
    return list;
  }, [artists, filter, sortBy]);

  if (artists.length === 0) {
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

  return (
    <div className="px-6 sm:px-7 py-6 max-w-[1600px] mx-auto pb-12 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            Artists
          </h1>
          <p className="text-[13px] text-[var(--text-muted)] mt-0.5 font-mono-num">
            {artists.length} {artists.length === 1 ? 'artist' : 'artists'} in local library
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            aria-label="Filter artists"
            placeholder="Filter artists..."
            className="h-8 px-3.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[12.5px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--border-strong)] w-44"
          />
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            aria-label="Sort artists"
            className="h-8 px-3 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[12.5px] text-[var(--text-primary)] outline-none cursor-pointer"
          >
            <option value="name" className="bg-[var(--bg-modal)]">Sort: Name</option>
            <option value="tracks" className="bg-[var(--bg-modal)]">Sort: Most Songs</option>
            <option value="albums" className="bg-[var(--bg-modal)]">Sort: Most Albums</option>
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="py-14 text-center text-sm text-[var(--text-muted)]">
          No artists match &ldquo;{filter}&rdquo;.
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
          {filtered.map((artist) => (
            <div
              key={artist.id}
              className="group relative p-3.5 rounded-2xl bg-[var(--bg-surface-subtle)] hover:bg-[var(--bg-surface-hover)] active:scale-[0.98] border border-[var(--border-subtle)] transition-all duration-200"
            >
              <button
                type="button"
                onClick={() => onOpenArtist(artist.id)}
                aria-label={`Open artist ${artist.name}`}
                className="w-full text-center block rounded-xl focus-visible:outline-none"
              >
                <div className="relative aspect-square w-full mb-3 flex items-center justify-center">
                  <ArtistAvatar
                    coverId={artist.coverId}
                    name={artist.name}
                    className="w-full h-full rounded-full shadow-[0_10px_28px_rgba(0,0,0,0.28)] ring-1 ring-[var(--border-subtle)] transition-transform duration-300 ease-out group-hover:scale-[1.04]"
                    iconSize={36}
                  />
                </div>
                <div className="text-[13.5px] font-medium text-[var(--text-primary)] truncate">
                  {artist.name}
                </div>
                <div className="text-[12px] text-[var(--text-muted)] truncate mt-0.5 font-mono-num">
                  {artist.albumIds.length}{' '}
                  {artist.albumIds.length === 1 ? 'album' : 'albums'} ·{' '}
                  {artist.trackIds.length}{' '}
                  {artist.trackIds.length === 1 ? 'song' : 'songs'}
                </div>
              </button>

              <button
                type="button"
                onClick={() => onPlayArtist(artist.id, false)}
                aria-label={`Play all songs by ${artist.name}`}
                className="absolute bottom-[74px] right-5 w-10 h-10 rounded-full btn-primary shadow-xl flex items-center justify-center opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 focus-visible:opacity-100 focus-visible:translate-y-0 transition-all hover:scale-105"
              >
                <Play size={16} fill="currentColor" className="ml-0.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
