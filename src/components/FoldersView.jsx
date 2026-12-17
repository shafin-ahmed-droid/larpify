import { useMemo, useState } from 'react';
import {
  ChevronRight,
  Folder,
  FolderOpen,
  FolderPlus,
  Play,
  RefreshCw,
  Shuffle,
  Trash2,
} from 'lucide-react';
import { CoverArt } from './Artwork';
import { TrackTable } from './TrackTable';
import { EmptyLibraryState } from './EmptyState';
import { buildFolderViewData } from '../utils/folders';
import { formatTotalDuration } from '../utils/format';
import { isAndroidNative } from '../utils/platform';

export function FoldersView({
  folders,
  files,
  tracks,
  playlists,
  selectedFolderPath,
  scanning,
  currentTrackId,
  isPlaying,
  trackErrorId,
  likedSet,
  onSelectFolder,
  onOpenSources,
  onRemoveFolder,
  onRescan,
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
  hasAudioPermission,
  onRequestAndroidPermission,
  onPickAndroidFiles,
}) {
  const [includeNested, setIncludeNested] = useState(true);
  const isAndroid = isAndroidNative();

  const data = useMemo(
    () => buildFolderViewData(folders, files, tracks, selectedFolderPath),
    [folders, files, tracks, selectedFolderPath]
  );

  if (folders.length === 0 && files.length === 0 && tracks.length === 0) {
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

  const displayedFolderTracks =
    data.mode === 'folder'
      ? includeNested
        ? data.recursiveTracks
        : data.directTracks
      : [];

  return (
    <div className="px-6 sm:px-7 py-6 max-w-[1600px] mx-auto pb-12 space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            Folders
          </h1>
          <p className="text-[13px] text-[var(--text-muted)] mt-0.5 font-mono-num">
            {folders.length} watched {folders.length === 1 ? 'folder' : 'folders'} ·{' '}
            {tracks.length} local {tracks.length === 1 ? 'track' : 'tracks'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={onRescan}
            disabled={scanning}
            className="h-8 px-3.5 rounded-full bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] text-[12.5px] font-medium text-[var(--text-primary)] flex items-center gap-1.5 disabled:opacity-45"
          >
            <RefreshCw size={13} className={scanning ? 'animate-spin' : ''} />
            <span>{scanning ? 'Scanning...' : 'Rescan'}</span>
          </button>
          <button
            onClick={onOpenSources}
            className="h-8 px-3.5 rounded-full btn-primary text-[12.5px] font-semibold flex items-center gap-1.5"
          >
            <FolderPlus size={14} />
            <span>Add / Manage Folders</span>
          </button>
        </div>
      </div>

      {/* Breadcrumbs when drilled into a folder */}
      {data.mode === 'folder' && (
        <nav
          aria-label="Folder breadcrumbs"
          className="flex flex-wrap items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[var(--bg-surface-subtle)] border border-[var(--border-subtle)] text-[12.5px]"
        >
          <button
            onClick={() => onSelectFolder(null)}
            className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] font-medium transition-colors"
          >
            All Sources
          </button>
          {data.breadcrumbs.map((bc, idx) => {
            const isLast = idx === data.breadcrumbs.length - 1;
            return (
              <span key={bc.path} className="flex items-center gap-1.5 min-w-0">
                <ChevronRight size={13} className="text-[var(--text-muted)] shrink-0" />
                {isLast ? (
                  <span className="font-semibold text-[var(--text-primary)] truncate">
                    {bc.name}
                  </span>
                ) : (
                  <button
                    onClick={() => onSelectFolder(bc.path)}
                    className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] truncate transition-colors"
                  >
                    {bc.name}
                  </button>
                )}
              </span>
            );
          })}
          <span className="ml-auto text-[11px] font-mono-num text-[var(--text-muted)] hidden md:inline truncate max-w-[340px]">
            {data.currentPath}
          </span>
        </nav>
      )}

      {/* ROOT MODE: Watched root folders + Leaf folder cards */}
      {data.mode === 'root' && (
        <div className="space-y-8">
          <section>
            <h2 className="text-[15px] font-semibold text-[var(--text-primary)] mb-3">
              Watched Music Roots
            </h2>
            {data.watchedSummaries.length === 0 ? (
              <div className="p-6 rounded-2xl border border-dashed border-[var(--border-subtle)] text-center text-sm text-[var(--text-muted)]">
                No watched folders configured. Individual added files appear below.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
                {data.watchedSummaries.map((root) => (
                  <div
                    key={root.path}
                    className="group relative flex items-center gap-3.5 p-3 rounded-2xl bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectFolder(root.path)}
                      aria-label={`Browse folder ${root.name}`}
                      className="flex items-center gap-3.5 min-w-0 flex-1 text-left"
                    >
                      <div className="w-12 h-12 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
                        <FolderOpen size={22} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-[14px] font-semibold text-[var(--text-primary)] truncate">
                          {root.name}
                        </div>
                        <div className="text-[11.5px] font-mono-num text-[var(--text-muted)] truncate">
                          {root.path}
                        </div>
                        <div className="text-[11.5px] text-[var(--text-secondary)] mt-0.5 font-mono-num">
                          {root.trackCount} {root.trackCount === 1 ? 'track' : 'tracks'}
                          {root.duration > 0
                            ? ` · ${formatTotalDuration(root.duration)}`
                            : ''}
                        </div>
                      </div>
                    </button>

                    <div className="flex items-center gap-1 shrink-0">
                      {root.tracks.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            onPlayTrack(root.tracks, 0, `Folder: ${root.name}`)
                          }
                          aria-label={`Play all tracks in ${root.name}`}
                          className="w-8 h-8 rounded-full btn-primary flex items-center justify-center shadow"
                        >
                          <Play size={13} fill="currentColor" className="ml-0.5" />
                        </button>
                      )}
                      {(!isAndroid || root.path.startsWith('content://')) && (
                        <button
                          type="button"
                          onClick={() => onRemoveFolder(root.path)}
                          aria-label={`Remove watched folder ${root.name}`}
                          title="Stop watching this folder"
                          className="p-2 rounded-lg text-[var(--text-muted)] hover:text-red-400 hover:bg-red-500/10"
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Direct music folders discovered */}
          {data.folderCards.length > 0 && (
            <section>
              <h2 className="text-[15px] font-semibold text-[var(--text-primary)] mb-3">
                Folders With Audio ({data.folderCards.length})
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
                {data.folderCards.map((fc) => (
                  <div
                    key={fc.path}
                    className="group relative flex items-center gap-3 p-2.5 rounded-2xl bg-[var(--bg-surface-subtle)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectFolder(fc.path)}
                      aria-label={`Open folder ${fc.name}`}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left pr-10"
                    >
                      <CoverArt
                        coverId={fc.coverId}
                        alt={fc.name}
                        className="w-12 h-12 rounded-xl"
                        iconSize={18}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-[13.5px] font-medium text-[var(--text-primary)] truncate">
                          {fc.name}
                        </div>
                        <div className="text-[11.5px] text-[var(--text-muted)] truncate font-mono-num">
                          {fc.trackCount} {fc.trackCount === 1 ? 'song' : 'songs'}
                          {fc.codecs.length ? ` · ${fc.codecs.join('/')}` : ''}
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        onPlayTrack(fc.tracks, 0, `Folder: ${fc.name}`)
                      }
                      aria-label={`Play folder ${fc.name}`}
                      className="absolute right-3 w-8 h-8 rounded-full btn-primary shadow flex items-center justify-center opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity"
                    >
                      <Play size={13} fill="currentColor" className="ml-0.5" />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Standalone added files outside watched folders */}
          {data.standaloneTracks.length > 0 && (
            <section>
              <h2 className="text-[15px] font-semibold text-[var(--text-primary)] mb-3">
                Individual Added Files ({data.standaloneTracks.length})
              </h2>
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-2">
                <TrackTable
                  tracks={data.standaloneTracks}
                  currentTrackId={currentTrackId}
                  isPlaying={isPlaying}
                  trackErrorId={trackErrorId}
                  likedSet={likedSet}
                  playlists={playlists}
                  onPlayTrack={(list, idx) =>
                    onPlayTrack(list, idx, 'Individual Files')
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
                  onOpenFolder={onSelectFolder}
                />
              </div>
            </section>
          )}
        </div>
      )}

      {/* DRILLED FOLDER MODE */}
      {data.mode === 'folder' && (
        <div className="space-y-6">
          {/* Folder action header */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={() =>
                  onPlayTrack(
                    data.recursiveTracks,
                    0,
                    `Folder: ${data.breadcrumbs.at(-1)?.name || 'Files'}`
                  )
                }
                disabled={data.recursiveTracks.length === 0}
                className="h-9 px-5 rounded-full btn-primary text-[13px] font-semibold flex items-center gap-2 disabled:opacity-40"
              >
                <Play size={14} fill="currentColor" />
                <span>Play Folder ({data.recursiveTracks.length})</span>
              </button>
              <button
                onClick={() =>
                  onPlayTrack(
                    data.recursiveTracks,
                    0,
                    `Folder: ${data.breadcrumbs.at(-1)?.name || 'Files'}`,
                    { forceShuffle: true }
                  )
                }
                disabled={data.recursiveTracks.length === 0}
                className="h-9 px-4 rounded-full bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] text-[var(--text-primary)] text-[13px] font-medium flex items-center gap-1.5 disabled:opacity-40"
              >
                <Shuffle size={14} />
                <span>Shuffle</span>
              </button>
            </div>

            {data.subfolders.length > 0 && (
              <label className="inline-flex items-center gap-2 text-[12.5px] text-[var(--text-secondary)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includeNested}
                  onChange={(e) => setIncludeNested(e.target.checked)}
                  className="accent-[var(--accent)] w-3.5 h-3.5 rounded"
                />
                <span>Include songs in subfolders</span>
              </label>
            )}
          </div>

          {/* Subfolders */}
          {data.subfolders.length > 0 && (
            <section>
              <h2 className="text-[14px] font-semibold text-[var(--text-secondary)] uppercase tracking-wider mb-2.5">
                Subfolders ({data.subfolders.length})
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                {data.subfolders.map((sub) => (
                  <div
                    key={sub.path}
                    className="group relative flex items-center gap-3 p-2.5 rounded-xl bg-[var(--bg-surface-subtle)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectFolder(sub.path)}
                      aria-label={`Open subfolder ${sub.name}`}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left pr-9"
                    >
                      <div className="w-10 h-10 rounded-lg bg-[var(--bg-surface)] flex items-center justify-center text-[var(--accent)] shrink-0">
                        <Folder size={18} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-[13.5px] font-medium text-[var(--text-primary)] truncate">
                          {sub.name}
                        </div>
                        <div className="text-[11.5px] text-[var(--text-muted)] font-mono-num truncate">
                          {sub.trackCount} {sub.trackCount === 1 ? 'track' : 'tracks'}
                          {sub.codecs.length ? ` · ${sub.codecs.join('/')}` : ''}
                        </div>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onPlayTrack(sub.tracks, 0, `Folder: ${sub.name}`)
                      }
                      aria-label={`Play subfolder ${sub.name}`}
                      className="absolute right-2.5 w-8 h-8 rounded-full btn-primary shadow flex items-center justify-center opacity-0 group-hover:opacity-100 focus-visible:opacity-100 transition-opacity"
                    >
                      <Play size={13} fill="currentColor" className="ml-0.5" />
                    </button>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Track list in folder */}
          <section>
            <h2 className="text-[14px] font-semibold text-[var(--text-secondary)] uppercase tracking-wider mb-2.5">
              Tracks ({displayedFolderTracks.length})
            </h2>
            {displayedFolderTracks.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-[var(--border-subtle)] p-8 text-center text-sm text-[var(--text-muted)]">
                {data.subfolders.length > 0
                  ? 'No audio files directly in this folder. Open a subfolder above or enable "Include songs in subfolders".'
                  : 'No tracks found inside this folder.'}
              </div>
            ) : (
              <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-2">
                <TrackTable
                  tracks={displayedFolderTracks}
                  currentTrackId={currentTrackId}
                  isPlaying={isPlaying}
                  trackErrorId={trackErrorId}
                  likedSet={likedSet}
                  playlists={playlists}
                  onPlayTrack={(list, idx) =>
                    onPlayTrack(
                      list,
                      idx,
                      `Folder: ${data.breadcrumbs.at(-1)?.name || 'Files'}`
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
                  onOpenFolder={onSelectFolder}
                />
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
