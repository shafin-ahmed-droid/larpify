import { Play, Search as SearchIcon } from 'lucide-react';
import { ArtistAvatar, CoverArt, PlaylistCover } from './Artwork';
import { TrackTable } from './TrackTable';

export function SearchView({
  query,
  tracks,
  albums,
  artists,
  playlists,
  trackMap,
  currentTrackId,
  isPlaying,
  trackErrorId,
  likedSet,
  onPlayTrack,
  onTogglePlay,
  onPlayAlbum,
  onPlayArtist,
  onPlayPlaylist,
  onOpenAlbum,
  onOpenArtist,
  onOpenPlaylist,
  onToggleLike,
  onPlayNext,
  onAddToQueue,
  onAddToPlaylist,
  onCreatePlaylistWithTrack,
  onOpenLyrics,
  onOpenFolder,
  onSetQuery,
}) {
  const q = query.trim().toLowerCase();

  if (!q) {
    const codecs = [...new Set(tracks.map((t) => t.codec).filter(Boolean))];
    return (
      <div className="px-6 sm:px-7 py-7 max-w-[1600px] mx-auto space-y-8">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)] mb-1">
            Search your library
          </h1>
          <p className="text-sm text-[var(--text-muted)]">
            Find songs, albums, artists, formats, folder paths, and playlists across your local files.
          </p>
        </div>

        {codecs.length > 0 && (
          <div>
            <h2 className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)] mb-3">
              Filter by Format
            </h2>
            <div className="flex flex-wrap gap-2">
              {codecs.map((codec) => (
                <button
                  key={codec}
                  onClick={() => onSetQuery(codec)}
                  className="px-4 py-2 rounded-full bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] text-[13px] font-mono-num text-[var(--text-primary)] transition-colors"
                >
                  {codec}
                </button>
              ))}
            </div>
          </div>
        )}

        <div>
          <h2 className="text-[17px] font-semibold text-[var(--text-primary)] mb-3.5">
            Browse Albums
          </h2>
          {albums.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)]">No albums in library yet.</p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
              {albums.map((alb) => (
                <div
                  key={alb.id}
                  className="group relative p-3 rounded-2xl bg-[var(--bg-surface-subtle)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => onOpenAlbum(alb.id)}
                    aria-label={`Open album ${alb.title}`}
                    className="w-full text-left block"
                  >
                    <div className="relative aspect-square mb-3 rounded-xl overflow-hidden">
                      <CoverArt
                        coverId={alb.coverId}
                        alt={alb.title}
                        className="w-full h-full rounded-xl"
                        iconSize={32}
                      />
                    </div>
                    <div className="text-[13.5px] font-medium text-[var(--text-primary)] truncate">
                      {alb.title}
                    </div>
                    <div className="text-[12px] text-[var(--text-muted)] truncate">
                      {alb.artist}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onPlayAlbum(alb.id, false)}
                    aria-label={`Play album ${alb.title}`}
                    className="absolute bottom-[68px] right-5 w-9 h-9 rounded-full btn-primary shadow-lg flex items-center justify-center opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity"
                  >
                    <Play size={14} fill="currentColor" className="ml-0.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  const matchedTracks = tracks.filter(
    (t) =>
      t.title.toLowerCase().includes(q) ||
      t.artist.toLowerCase().includes(q) ||
      t.album.toLowerCase().includes(q) ||
      (t.codec && t.codec.toLowerCase().includes(q)) ||
      (t.genre && t.genre.toLowerCase().includes(q)) ||
      (t.filePath && t.filePath.toLowerCase().includes(q))
  );

  const matchedAlbums = albums.filter(
    (a) =>
      a.title.toLowerCase().includes(q) ||
      a.artist.toLowerCase().includes(q) ||
      (a.codec && a.codec.toLowerCase().includes(q))
  );

  const matchedArtists = (artists || []).filter((art) =>
    art.name.toLowerCase().includes(q)
  );

  const matchedPlaylists = playlists.filter((p) =>
    p.name.toLowerCase().includes(q)
  );

  const noResults =
    matchedTracks.length === 0 &&
    matchedAlbums.length === 0 &&
    matchedArtists.length === 0 &&
    matchedPlaylists.length === 0;

  if (noResults) {
    return (
      <div className="px-7 py-20 text-center max-w-md mx-auto">
        <SearchIcon size={34} className="mx-auto mb-3 text-[var(--text-muted)]" />
        <h2 className="text-lg font-medium text-[var(--text-primary)] mb-1">
          No results for &ldquo;{query}&rdquo;
        </h2>
        <p className="text-sm text-[var(--text-muted)]">
          Check the spelling or try searching by artist, album, folder name, or format like FLAC.
        </p>
      </div>
    );
  }

  const topAlbum = matchedAlbums[0];
  const topArtist = !topAlbum ? matchedArtists[0] : null;
  const topTrack = matchedTracks[0];

  return (
    <div className="px-6 sm:px-7 py-6 max-w-[1600px] mx-auto space-y-8 pb-12">
      {/* Top Result + Top Songs */}
      <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-6">
        {(topAlbum || topArtist || topTrack) && (
          <div>
            <h2 className="text-[16px] font-semibold text-[var(--text-primary)] mb-3">
              Top Result
            </h2>
            <div className="group relative p-5 rounded-2xl bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] transition-colors h-[210px] flex flex-col justify-between">
              <button
                type="button"
                onClick={() =>
                  topAlbum
                    ? onOpenAlbum(topAlbum.id)
                    : topArtist
                    ? onOpenArtist(topArtist.id)
                    : onPlayTrack(matchedTracks, 0, `Search: ${query}`)
                }
                aria-label={`Open top result ${
                  topAlbum ? topAlbum.title : topArtist ? topArtist.name : topTrack.title
                }`}
                className="text-left flex flex-col justify-between h-full w-full"
              >
                {topArtist ? (
                  <ArtistAvatar
                    coverId={topArtist.coverId}
                    name={topArtist.name}
                    className="w-24 h-24 rounded-full shadow-lg"
                    iconSize={28}
                  />
                ) : (
                  <CoverArt
                    coverId={topAlbum ? topAlbum.coverId : topTrack.coverId}
                    alt={topAlbum ? topAlbum.title : topTrack.title}
                    className="w-24 h-24 rounded-xl shadow-lg"
                    iconSize={28}
                  />
                )}
                <div className="pr-12">
                  <div className="text-xl font-semibold text-[var(--text-primary)] truncate">
                    {topAlbum
                      ? topAlbum.title
                      : topArtist
                      ? topArtist.name
                      : topTrack.title}
                  </div>
                  <div className="text-[13px] text-[var(--text-secondary)] mt-1 flex items-center gap-2">
                    <span className="truncate">
                      {topAlbum
                        ? topAlbum.artist
                        : topArtist
                        ? `${topArtist.trackIds.length} songs`
                        : topTrack.artist}
                    </span>
                    <span className="text-[10.5px] uppercase tracking-wider px-2 py-0.5 rounded-full bg-[var(--bg-surface-active)] text-[var(--text-primary)] shrink-0">
                      {topAlbum ? 'Album' : topArtist ? 'Artist' : 'Song'}
                    </span>
                  </div>
                </div>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (topAlbum) onPlayAlbum(topAlbum.id, false);
                  else if (topArtist) onPlayArtist(topArtist.id, false);
                  else onPlayTrack(matchedTracks, 0, `Search: ${query}`);
                }}
                aria-label={`Play ${
                  topAlbum ? topAlbum.title : topArtist ? topArtist.name : topTrack.title
                }`}
                className="absolute bottom-5 right-5 w-11 h-11 rounded-full btn-primary shadow-xl flex items-center justify-center opacity-90 group-hover:opacity-100 group-hover:scale-105 transition-all"
              >
                <Play size={18} fill="currentColor" className="ml-0.5" />
              </button>
            </div>
          </div>
        )}

        {matchedTracks.length > 0 && (
          <div className="min-w-0">
            <h2 className="text-[16px] font-semibold text-[var(--text-primary)] mb-3">
              Songs ({matchedTracks.length})
            </h2>
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-2">
              <TrackTable
                tracks={matchedTracks.slice(0, 6)}
                currentTrackId={currentTrackId}
                isPlaying={isPlaying}
                trackErrorId={trackErrorId}
                likedSet={likedSet}
                playlists={playlists}
                onPlayTrack={(list, idx) =>
                  onPlayTrack(matchedTracks, idx, `Search: ${query}`)
                }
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
        )}
      </div>

      {matchedTracks.length > 6 && (
        <section>
          <h2 className="text-[16px] font-semibold text-[var(--text-primary)] mb-3">
            All Matching Songs
          </h2>
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-2">
            <TrackTable
              tracks={matchedTracks}
              currentTrackId={currentTrackId}
              isPlaying={isPlaying}
              trackErrorId={trackErrorId}
              likedSet={likedSet}
              playlists={playlists}
              onPlayTrack={(list, idx) =>
                onPlayTrack(list, idx, `Search: ${query}`)
              }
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
        </section>
      )}

      {matchedArtists.length > 0 && (
        <section>
          <h2 className="text-[16px] font-semibold text-[var(--text-primary)] mb-3">
            Artists
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4">
            {matchedArtists.map((art) => (
              <button
                key={art.id}
                type="button"
                onClick={() => onOpenArtist(art.id)}
                className="p-3 rounded-2xl bg-[var(--bg-surface-subtle)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] text-center transition-colors"
              >
                <ArtistAvatar
                  coverId={art.coverId}
                  name={art.name}
                  className="w-24 h-24 rounded-full mx-auto mb-2.5"
                  iconSize={28}
                />
                <div className="text-[13.5px] font-medium text-[var(--text-primary)] truncate">
                  {art.name}
                </div>
                <div className="text-[12px] text-[var(--text-muted)] font-mono-num">
                  {art.trackIds.length} songs
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {matchedAlbums.length > 0 && (
        <section>
          <h2 className="text-[16px] font-semibold text-[var(--text-primary)] mb-3">
            Albums
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4">
            {matchedAlbums.map((alb) => (
              <button
                key={alb.id}
                type="button"
                onClick={() => onOpenAlbum(alb.id)}
                className="p-3 rounded-2xl bg-[var(--bg-surface-subtle)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] text-left transition-colors"
              >
                <CoverArt
                  coverId={alb.coverId}
                  alt={alb.title}
                  className="w-full aspect-square rounded-xl mb-2.5"
                  iconSize={28}
                />
                <div className="text-[13.5px] font-medium text-[var(--text-primary)] truncate">
                  {alb.title}
                </div>
                <div className="text-[12px] text-[var(--text-muted)] truncate">
                  {alb.artist}
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {matchedPlaylists.length > 0 && (
        <section>
          <h2 className="text-[16px] font-semibold text-[var(--text-primary)] mb-3">
            Playlists
          </h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {matchedPlaylists.map((pl) => (
              <div
                key={pl.id}
                className="group relative p-3 rounded-2xl bg-[var(--bg-surface-subtle)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)]"
              >
                <button
                  type="button"
                  onClick={() => onOpenPlaylist(pl.id)}
                  className="w-full text-left block"
                >
                  <div className="relative aspect-square mb-2.5 rounded-xl overflow-hidden">
                    <PlaylistCover
                      playlist={pl}
                      trackMap={trackMap}
                      className="w-full h-full rounded-xl"
                      iconSize={30}
                    />
                  </div>
                  <div className="text-[13.5px] font-medium text-[var(--text-primary)] truncate">
                    {pl.name}
                  </div>
                  <div className="text-[12px] text-[var(--text-muted)]">
                    {pl.trackIds.length} {pl.trackIds.length === 1 ? 'song' : 'songs'}
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onPlayPlaylist(pl.id, false)}
                  aria-label={`Play playlist ${pl.name}`}
                  className="absolute bottom-[68px] right-5 w-9 h-9 rounded-full btn-primary shadow-lg flex items-center justify-center opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity"
                >
                  <Play size={14} fill="currentColor" className="ml-0.5" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
