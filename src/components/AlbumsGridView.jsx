import { Play } from 'lucide-react';
import { CoverArt } from './Artwork';
import { EmptyLibraryState } from './EmptyState';

export function AlbumsGridView({
  albums,
  folders,
  files,
  scanning,
  onOpenAlbum,
  onPlayAlbum,
  onOpenSources,
  onRescan,
  hasAudioPermission,
  onRequestAndroidPermission,
  onPickAndroidFiles,
}) {
  if (albums.length === 0) {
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
    <div className="px-6 sm:px-7 py-6 max-w-[1600px] mx-auto pb-12">
      <div className="flex items-end justify-between mb-5">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
            Albums
          </h1>
          <p className="text-[13px] text-[var(--text-muted)] mt-0.5 font-mono-num">
            {albums.length} {albums.length === 1 ? 'album' : 'albums'} in local library
          </p>
        </div>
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
    </div>
  );
}
