import { FolderOpen, ListEnd, Play, Shuffle } from 'lucide-react';
import { CoverArt } from './Artwork';
import { TrackTable } from './TrackTable';
import { coverUrl, formatAudioSpec, formatTotalDuration, pathDirname } from '../utils/format';

export function AlbumView({
  album,
  tracks,
  playlists,
  currentTrackId,
  isPlaying,
  trackErrorId,
  likedSet,
  onPlayTrack,
  onTogglePlay,
  onPlayAlbum,
  onAddToQueue,
  onToggleLike,
  onPlayNext,
  onAddToPlaylist,
  onCreatePlaylistWithTrack,
  onOpenArtist,
  onOpenLyrics,
  onOpenFolder,
}) {
  if (!album) {
    return (
      <div className="p-10 text-center text-[var(--text-muted)]">
        Album not found.
      </div>
    );
  }

  const sampleTrack = tracks[0];
  const folderPath = sampleTrack?.filePath ? pathDirname(sampleTrack.filePath) : null;

  return (
    <div className="relative pb-12">
      {/* Ambient cover bloom */}
      {album.coverId && coverUrl(album.coverId) && (
        <div
          className="absolute inset-x-0 top-0 h-[340px] opacity-25 blur-3xl pointer-events-none"
          style={{
            backgroundImage: `url(${coverUrl(album.coverId)})`,
            backgroundSize: 'cover',
            backgroundPosition: 'center',
          }}
        />
      )}
      <div
        className="absolute inset-x-0 top-0 h-[360px] pointer-events-none"
        style={{
          background:
            'linear-gradient(to bottom, transparent, var(--album-fade-via) 60%, var(--bg-app))',
        }}
      />

      <div className="relative px-6 sm:px-7 pt-8 max-w-[1600px] mx-auto space-y-7">
        {/* Editorial Album Header */}
        <div className="flex flex-col sm:flex-row items-start sm:items-end gap-6">
          <CoverArt
            coverId={album.coverId}
            alt={album.title}
            className="w-44 h-44 sm:w-56 sm:h-56 rounded-2xl shadow-[0_24px_60px_rgba(0,0,0,0.45)] ring-1 ring-[var(--border-strong)]"
            iconSize={56}
          />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2 mb-2">
              <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)]">
                Album
              </span>
              {sampleTrack && (
                <span className="px-2 py-0.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[10.5px] font-mono-num text-[var(--text-secondary)]">
                  {formatAudioSpec(sampleTrack)}
                </span>
              )}
            </div>
            <h1 className="text-3xl sm:text-4xl font-bold tracking-[-0.03em] text-[var(--text-primary)] leading-tight">
              {album.title}
            </h1>
            <p className="text-[15px] text-[var(--text-secondary)] mt-2 flex flex-wrap items-center gap-1.5">
              {album.artistId && onOpenArtist ? (
                <button
                  type="button"
                  onClick={() => onOpenArtist(album.artistId)}
                  className="font-medium text-[var(--text-primary)] hover:underline"
                >
                  {album.artist}
                </button>
              ) : (
                <span className="font-medium text-[var(--text-primary)]">
                  {album.artist}
                </span>
              )}
              {album.year ? <span>· {album.year}</span> : null}
              {album.genre ? <span>· {album.genre}</span> : null}
              <span className="text-[var(--text-muted)] font-mono-num text-[13px]">
                · {tracks.length} {tracks.length === 1 ? 'song' : 'songs'},{' '}
                {formatTotalDuration(album.duration)}
              </span>
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-2.5">
              <button
                onClick={() => onPlayAlbum(album.id, false)}
                className="h-10 px-6 rounded-full btn-primary font-semibold text-[13.5px] flex items-center gap-2 shadow-md"
              >
                <Play size={15} fill="currentColor" />
                <span>Play</span>
              </button>
              <button
                onClick={() => onPlayAlbum(album.id, true)}
                className="h-10 px-5 rounded-full bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] text-[var(--text-primary)] text-[13.5px] font-medium flex items-center gap-2 transition-colors"
              >
                <Shuffle size={15} />
                <span>Shuffle</span>
              </button>
              <button
                onClick={() => tracks.forEach((t) => onAddToQueue(t))}
                className="h-10 px-4 rounded-full bg-[var(--bg-surface-subtle)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-[13px] font-medium flex items-center gap-2 transition-colors"
              >
                <ListEnd size={15} />
                <span>Add to Queue</span>
              </button>
              {folderPath && onOpenFolder && (
                <button
                  onClick={() => onOpenFolder(folderPath)}
                  className="h-10 px-4 rounded-full bg-[var(--bg-surface-subtle)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-[13px] font-medium flex items-center gap-2 transition-colors"
                >
                  <FolderOpen size={15} />
                  <span>Open Folder</span>
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Tracklist */}
        <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-2">
          <TrackTable
            tracks={tracks}
            currentTrackId={currentTrackId}
            isPlaying={isPlaying}
            trackErrorId={trackErrorId}
            likedSet={likedSet}
            playlists={playlists}
            showCover={false}
            showAlbum={false}
            onPlayTrack={(list, idx) => onPlayTrack(list, idx, album.title)}
            onTogglePlay={onTogglePlay}
            onToggleLike={onToggleLike}
            onPlayNext={onPlayNext}
            onAddToQueue={onAddToQueue}
            onAddToPlaylist={onAddToPlaylist}
            onCreatePlaylistWithTrack={onCreatePlaylistWithTrack}
            onOpenArtist={onOpenArtist}
            onOpenLyrics={onOpenLyrics}
            onOpenFolder={onOpenFolder}
          />
        </div>
      </div>
    </div>
  );
}
