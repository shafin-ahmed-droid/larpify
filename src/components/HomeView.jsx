import { Play, Shuffle, Sparkles } from 'lucide-react';
import { CoverArt, PlaylistCover } from './Artwork';
import { EmptyLibraryState } from './EmptyState';
import { TrackTable } from './TrackTable';
import { coverUrl, formatAudioSpec, formatTotalDuration, getGreeting } from '../utils/format';

export function HomeView({
  tracks,
  albums,
  playlists,
  folders,
  files,
  scanning,
  recentlyPlayed,
  trackMap,
  albumMap,
  accentRgb,
  currentTrackId,
  isPlaying,
  trackErrorId,
  likedSet,
  onPlayTrack,
  onTogglePlay,
  onPlayAlbum,
  onPlayPlaylist,
  onOpenAlbum,
  onOpenArtist,
  onOpenPlaylist,
  onOpenSources,
  onRescan,
  hasAudioPermission,
  onRequestAndroidPermission,
  onPickAndroidFiles,
  onToggleLike,
  onPlayNext,
  onAddToQueue,
  onAddToPlaylist,
  onCreatePlaylistWithTrack,
  onOpenLyrics,
  onOpenFolder,
}) {
  const recentTracks = [];
  const seenRecent = new Set();
  for (const item of recentlyPlayed || []) {
    const t = trackMap.get(item.trackId);
    if (t && !seenRecent.has(t.id)) {
      seenRecent.add(t.id);
      recentTracks.push(t);
    }
  }

  const featuredAlbum = (() => {
    if (recentTracks.length > 0 && recentTracks[0].albumId) {
      const a = albumMap.get(recentTracks[0].albumId);
      if (a) return a;
    }
    return albums.find((a) => a.coverId) || albums[0] || null;
  })();

  const featuredSampleTrack = featuredAlbum
    ? trackMap.get(featuredAlbum.trackIds[0])
    : null;

  const quickCards = [];
  const likedPl = playlists.find((p) => p.id === 'liked');
  if (likedPl) {
    quickCards.push({
      key: 'pl_liked',
      title: likedPl.name,
      subtitle: `${likedPl.trackIds.length} ${
        likedPl.trackIds.length === 1 ? 'song' : 'songs'
      }`,
      type: 'playlist',
      item: likedPl,
    });
  }
  for (const pl of playlists) {
    if (pl.id === 'liked') continue;
    quickCards.push({
      key: `pl_${pl.id}`,
      title: pl.name,
      subtitle: `${pl.trackIds.length} ${pl.trackIds.length === 1 ? 'song' : 'songs'}`,
      type: 'playlist',
      item: pl,
    });
  }
  for (const alb of albums) {
    if (quickCards.length >= 6) break;
    quickCards.push({
      key: `alb_${alb.id}`,
      title: alb.title,
      subtitle: alb.artist,
      type: 'album',
      item: alb,
    });
  }

  const displayTracks =
    recentTracks.length > 0 ? recentTracks.slice(0, 8) : tracks.slice(0, 10);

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

  return (
    <div className="relative pb-12">
      {/* Subtle ambient header bloom */}
      <div
        className="absolute inset-x-0 top-0 h-[340px] pointer-events-none transition-colors duration-700"
        style={{
          background: `radial-gradient(ellipse 80% 70% at 25% 0%, rgba(${accentRgb}, 0.16), transparent 72%)`,
        }}
      />

      <div className="relative px-4 sm:px-7 pt-5 sm:pt-6 space-y-7 sm:space-y-9 max-w-[1600px] mx-auto">
        {/* Greeting Header */}
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="text-[11.5px] font-medium uppercase tracking-[0.12em] text-[var(--text-muted)] mb-1">
              Listen Now
            </p>
            <h1 className="text-[28px] sm:text-[32px] font-semibold tracking-[-0.03em] text-[var(--text-primary)] leading-tight">
              {getGreeting()}
            </h1>
          </div>
          <div className="hidden sm:flex items-center gap-2 text-[12px] text-[var(--text-secondary)] glass-pill px-3 py-1.5 rounded-full">
            <Sparkles size={13} className="text-[var(--accent)]" />
            <span className="font-mono-num">
              {tracks.length} local {tracks.length === 1 ? 'track' : 'tracks'} ·{' '}
              {albums.length} {albums.length === 1 ? 'album' : 'albums'}
            </span>
          </div>
        </div>

        {/* Featured Spotlight Hero */}
        {featuredAlbum && (
          <section className="relative overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-4 sm:p-6 flex flex-row items-center gap-4 sm:gap-6">
            {featuredAlbum.coverId && coverUrl(featuredAlbum.coverId) && (
              <div
                className="absolute inset-0 opacity-20 blur-3xl scale-125 pointer-events-none"
                style={{
                  backgroundImage: `url(${coverUrl(featuredAlbum.coverId)})`,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                }}
              />
            )}
            <div
              className="absolute inset-0 pointer-events-none"
              style={{
                background:
                  'linear-gradient(to right, var(--hero-from), var(--hero-via), var(--hero-to))',
              }}
            />

            <button
              onClick={() => onOpenAlbum(featuredAlbum.id)}
              aria-label={`Open featured album ${featuredAlbum.title}`}
              className="relative group shrink-0 rounded-xl overflow-hidden shadow-[0_14px_36px_rgba(0,0,0,0.45)] ring-1 ring-[var(--border-strong)]"
            >
              <CoverArt
                coverId={featuredAlbum.coverId}
                alt={featuredAlbum.title}
                className="w-24 h-24 sm:w-44 sm:h-44 rounded-xl"
                iconSize={34}
              />
            </button>

            <div className="relative flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-1 sm:mb-2">
                <span className="text-[10px] sm:text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[var(--accent)]">
                  {recentTracks.length > 0 ? 'Continue Listening' : 'Featured'}
                </span>
                {featuredSampleTrack?.codec && (
                  <span className="hidden sm:inline-block text-[10.5px] font-mono-num text-[var(--text-secondary)] px-2 py-0.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                    {formatAudioSpec(featuredSampleTrack)}
                  </span>
                )}
              </div>

              <button
                onClick={() => onOpenAlbum(featuredAlbum.id)}
                className="text-left block group max-w-full"
              >
                <h2 className="text-lg sm:text-3xl font-semibold tracking-[-0.025em] text-[var(--text-primary)] group-hover:underline underline-offset-4 truncate">
                  {featuredAlbum.title}
                </h2>
              </button>
              <p className="text-[13px] sm:text-[15px] text-[var(--text-secondary)] mt-0.5 sm:mt-1 flex flex-wrap items-center gap-1.5 truncate">
                {featuredAlbum.artistId && onOpenArtist ? (
                  <button
                    type="button"
                    onClick={() => onOpenArtist(featuredAlbum.artistId)}
                    className="hover:text-[var(--text-primary)] hover:underline font-medium truncate"
                  >
                    {featuredAlbum.artist}
                  </button>
                ) : (
                  <span className="truncate">{featuredAlbum.artist}</span>
                )}
                {featuredAlbum.year ? <span className="hidden sm:inline">· {featuredAlbum.year}</span> : null}
                <span className="hidden sm:inline text-[var(--text-muted)] font-mono-num text-[13px]">
                  · {featuredAlbum.trackIds.length}{' '}
                  {featuredAlbum.trackIds.length === 1 ? 'track' : 'tracks'} ·{' '}
                  {formatTotalDuration(featuredAlbum.duration)}
                </span>
              </p>

              <div className="mt-3 sm:mt-5 flex items-center gap-2">
                <button
                  onClick={() => onPlayAlbum(featuredAlbum.id, false)}
                  className="h-8 sm:h-9 px-3.5 sm:px-5 rounded-full btn-primary font-semibold text-[12.5px] sm:text-[13px] flex items-center gap-1.5 shadow-md whitespace-nowrap"
                >
                  <Play size={13} fill="currentColor" />
                  <span>Play</span>
                </button>
                <button
                  onClick={() => onPlayAlbum(featuredAlbum.id, true)}
                  className="h-8 sm:h-9 px-3 sm:px-4 rounded-full bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] text-[var(--text-primary)] text-[12.5px] sm:text-[13px] font-medium flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Shuffle size={13} />
                  <span>Shuffle</span>
                </button>
                <button
                  onClick={() => onOpenAlbum(featuredAlbum.id)}
                  className="hidden sm:inline-flex items-center h-9 px-3.5 rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] text-[13px] font-medium transition-colors whitespace-nowrap"
                >
                  Open Album
                </button>
              </div>
            </div>
          </section>
        )}

        {/* Quick Picks */}
        {quickCards.length > 0 && (
          <section>
            <h2 className="text-[16px] sm:text-[17px] font-semibold tracking-tight text-[var(--text-primary)] mb-3">
              Quick Picks
            </h2>
            <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-3">
              {quickCards.map((card) => (
                <div
                  key={card.key}
                  className="group relative flex items-center p-1.5 sm:p-2 rounded-xl bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] active:scale-[0.98] border border-[var(--border-subtle)] transition-all duration-150 overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() =>
                      card.type === 'playlist'
                        ? onOpenPlaylist(card.item.id)
                        : onOpenAlbum(card.item.id)
                    }
                    aria-label={`Open ${card.title}`}
                    className="flex items-center gap-2.5 sm:gap-3.5 min-w-0 flex-1 text-left sm:pr-10"
                  >
                    {card.type === 'playlist' ? (
                      <PlaylistCover
                        playlist={card.item}
                        trackMap={trackMap}
                        className="w-11 h-11 sm:w-14 sm:h-14 rounded-lg"
                        iconSize={18}
                      />
                    ) : (
                      <CoverArt
                        coverId={card.item.coverId}
                        alt={card.title}
                        className="w-11 h-11 sm:w-14 sm:h-14 rounded-lg"
                        iconSize={18}
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] sm:text-[14px] font-medium text-[var(--text-primary)] truncate">
                        {card.title}
                      </div>
                      <div className="text-[11px] sm:text-[12px] text-[var(--text-muted)] truncate">
                        {card.subtitle}
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (card.type === 'playlist') onPlayPlaylist(card.item.id, false);
                      else onPlayAlbum(card.item.id, false);
                    }}
                    aria-label={`Play ${card.title}`}
                    className="hidden sm:flex absolute right-3 w-9 h-9 rounded-full btn-primary shadow-lg items-center justify-center opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 focus-visible:opacity-100 focus-visible:translate-y-0 transition-all hover:scale-105"
                  >
                    <Play size={15} fill="currentColor" className="ml-0.5" />
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Albums Grid */}
        {albums.length > 0 && (
          <section>
            <div className="flex items-center justify-between mb-3.5">
              <h2 className="text-[17px] font-semibold tracking-tight text-[var(--text-primary)]">
                Albums & Collections
              </h2>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
              {albums.map((alb) => (
                <div
                  key={alb.id}
                  className="group relative p-3 rounded-2xl bg-[var(--bg-surface-subtle)] hover:bg-[var(--bg-surface-hover)] active:scale-[0.98] border border-[var(--border-subtle)] transition-all duration-200"
                >
                  <button
                    type="button"
                    onClick={() => onOpenAlbum(alb.id)}
                    aria-label={`Open album ${alb.title}`}
                    className="w-full text-left block"
                  >
                    <div className="relative aspect-square mb-3 rounded-xl overflow-hidden shadow-[0_10px_28px_rgba(0,0,0,0.28)] ring-1 ring-[var(--border-subtle)]">
                      <CoverArt
                        coverId={alb.coverId}
                        alt={alb.title}
                        className="w-full h-full rounded-xl transition-transform duration-300 ease-out group-hover:scale-[1.04]"
                        iconSize={34}
                      />
                    </div>
                    <div className="text-[13.5px] font-medium text-[var(--text-primary)] truncate">
                      {alb.title}
                    </div>
                    <div className="text-[12px] text-[var(--text-muted)] truncate mt-0.5">
                      {alb.artist}
                      {alb.year ? ` · ${alb.year}` : ''}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onPlayAlbum(alb.id, false)}
                    aria-label={`Play album ${alb.title}`}
                    className="absolute bottom-[68px] right-5 w-10 h-10 rounded-full btn-primary shadow-xl flex items-center justify-center opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 focus-visible:opacity-100 focus-visible:translate-y-0 transition-all hover:scale-105"
                  >
                    <Play size={16} fill="currentColor" className="ml-0.5" />
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Recent / Local Tracks */}
        {displayTracks.length > 0 && (
          <section>
            <h2 className="text-[17px] font-semibold tracking-tight text-[var(--text-primary)] mb-3">
              {recentTracks.length > 0 ? 'Recently Played' : 'Quick Play Tracks'}
            </h2>
            <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-2">
              <TrackTable
                tracks={displayTracks}
                currentTrackId={currentTrackId}
                isPlaying={isPlaying}
                trackErrorId={trackErrorId}
                likedSet={likedSet}
                playlists={playlists}
                onPlayTrack={(list, idx) =>
                  onPlayTrack(
                    list,
                    idx,
                    recentTracks.length > 0 ? 'Recently Played' : 'Home'
                  )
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
      </div>
    </div>
  );
}
