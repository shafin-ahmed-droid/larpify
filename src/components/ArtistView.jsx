import { ListEnd, Play, Shuffle } from 'lucide-react';
import { ArtistAvatar, CoverArt } from './Artwork';
import { TrackTable } from './TrackTable';
import { coverUrl, formatTotalDuration } from '../utils/format';

export function ArtistView({
  artist,
  albums,
  tracks,
  playlists,
  currentTrackId,
  isPlaying,
  trackErrorId,
  likedSet,
  onPlayTrack,
  onTogglePlay,
  onPlayArtist,
  onPlayAlbum,
  onOpenAlbum,
  onAddToQueue,
  onToggleLike,
  onPlayNext,
  onAddToPlaylist,
  onCreatePlaylistWithTrack,
  onOpenLyrics,
  onOpenFolder,
}) {
  if (!artist) {
    return (
      <div className="p-10 text-center text-[var(--text-muted)]">
        Artist not found.
      </div>
    );
  }

  return (
    <div className="relative pb-12">
      {artist.coverId && coverUrl(artist.coverId) && (
        <div
          className="absolute inset-x-0 top-0 h-[320px] opacity-20 blur-3xl pointer-events-none"
          style={{
            backgroundImage: `url(${coverUrl(artist.coverId)})`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
          }}
        />
      )}
      <div
        className="absolute inset-x-0 top-0 h-[340px] pointer-events-none"
        style={{
          background:
            'linear-gradient(to bottom, transparent, var(--album-fade-via) 60%, var(--bg-app))',
        }}
      />

      <div className="relative px-6 sm:px-7 pt-8 max-w-[1600px] mx-auto space-y-8">
        {/* Artist Header */}
        <div className="flex flex-col sm:flex-row items-start sm:items-end gap-6">
          <ArtistAvatar
            coverId={artist.coverId}
            name={artist.name}
            className="w-40 h-40 sm:w-48 sm:h-48 rounded-full shadow-[0_24px_60px_rgba(0,0,0,0.35)] ring-1 ring-[var(--border-strong)]"
            iconSize={56}
          />
          <div className="min-w-0 flex-1">
            <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)] block mb-1.5">
              Artist
            </span>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-[var(--text-primary)] leading-tight">
              {artist.name}
            </h1>
            <p className="text-[13.5px] text-[var(--text-secondary)] font-mono-num mt-2">
              {albums.length} {albums.length === 1 ? 'album' : 'albums'} ·{' '}
              {tracks.length} {tracks.length === 1 ? 'song' : 'songs'} ·{' '}
              {formatTotalDuration(artist.duration)}
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              <button
                onClick={() => onPlayArtist(artist.id, false)}
                disabled={tracks.length === 0}
                className="h-10 px-6 rounded-full btn-primary font-semibold text-[13.5px] flex items-center gap-2 shadow-md disabled:opacity-40"
              >
                <Play size={15} fill="currentColor" />
                <span>Play</span>
              </button>
              <button
                onClick={() => onPlayArtist(artist.id, true)}
                disabled={tracks.length === 0}
                className="h-10 px-5 rounded-full bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] text-[var(--text-primary)] text-[13.5px] font-medium flex items-center gap-2 disabled:opacity-40"
              >
                <Shuffle size={15} />
                <span>Shuffle</span>
              </button>
              <button
                onClick={() => tracks.forEach((t) => onAddToQueue(t))}
                disabled={tracks.length === 0}
                className="h-10 px-4 rounded-full bg-[var(--bg-surface-subtle)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-[13px] font-medium flex items-center gap-2 disabled:opacity-40"
              >
                <ListEnd size={15} />
                <span>Add to Queue</span>
              </button>
            </div>
          </div>
        </div>

        {/* Artist Albums */}
        {albums.length > 0 && (
          <section>
            <h2 className="text-[17px] font-semibold tracking-tight text-[var(--text-primary)] mb-3.5">
              Albums
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 gap-4">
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
                    <div className="relative aspect-square mb-3 rounded-xl overflow-hidden shadow-md ring-1 ring-[var(--border-subtle)]">
                      <CoverArt
                        coverId={alb.coverId}
                        alt={alb.title}
                        className="w-full h-full rounded-xl"
                        iconSize={30}
                      />
                    </div>
                    <div className="text-[13.5px] font-medium text-[var(--text-primary)] truncate">
                      {alb.title}
                    </div>
                    <div className="text-[12px] text-[var(--text-muted)] truncate mt-0.5 font-mono-num">
                      {alb.year || `${alb.trackIds.length} tracks`}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => onPlayAlbum(alb.id, false)}
                    aria-label={`Play album ${alb.title}`}
                    className="absolute bottom-[68px] right-5 w-9 h-9 rounded-full btn-primary shadow-xl flex items-center justify-center opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0 focus-visible:opacity-100 focus-visible:translate-y-0 transition-all"
                  >
                    <Play size={15} fill="currentColor" className="ml-0.5" />
                  </button>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Artist Tracks */}
        <section>
          <h2 className="text-[17px] font-semibold tracking-tight text-[var(--text-primary)] mb-3">
            Songs
          </h2>
          <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-2">
            <TrackTable
              tracks={tracks}
              currentTrackId={currentTrackId}
              isPlaying={isPlaying}
              trackErrorId={trackErrorId}
              likedSet={likedSet}
              playlists={playlists}
              onPlayTrack={(list, idx) => onPlayTrack(list, idx, artist.name)}
              onTogglePlay={onTogglePlay}
              onToggleLike={onToggleLike}
              onPlayNext={onPlayNext}
              onAddToQueue={onAddToQueue}
              onAddToPlaylist={onAddToPlaylist}
              onCreatePlaylistWithTrack={onCreatePlaylistWithTrack}
              onOpenAlbum={onOpenAlbum}
              onOpenLyrics={onOpenLyrics}
              onOpenFolder={onOpenFolder}
            />
          </div>
        </section>
      </div>
    </div>
  );
}
