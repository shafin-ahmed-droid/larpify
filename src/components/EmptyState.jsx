import { Disc3, FolderPlus, RefreshCw } from 'lucide-react';

export function EmptyLibraryState({
  folders = [],
  files = [],
  scanning = false,
  onOpenSources,
  onRescan,
  title,
  description,
}) {
  const hasSources = folders.length > 0 || files.length > 0;

  return (
    <div className="px-6 py-14 max-w-xl mx-auto text-center">
      <div className="w-14 h-14 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-center mx-auto mb-5 text-[var(--text-muted)]">
        <Disc3 size={28} strokeWidth={1.5} />
      </div>

      <h2 className="text-xl font-semibold tracking-tight text-[var(--text-primary)] mb-2">
        {title ||
          (hasSources
            ? 'No supported audio files found'
            : 'No music folders added yet')}
      </h2>

      <p className="text-[13.5px] text-[var(--text-secondary)] mb-6 leading-relaxed">
        {description ||
          (hasSources
            ? `Larpify scanned ${folders.length} ${
                folders.length === 1 ? 'folder' : 'folders'
              } but did not find any FLAC, MP3, M4A, MP4, AAC, OGG, Opus, WAV, AIFF, or CUE files.`
            : 'Choose a folder on your PC containing local audio files or CUE albums, or drag and drop files directly onto the window.')}
      </p>

      <div className="flex flex-wrap items-center justify-center gap-2.5">
        <button
          onClick={onOpenSources}
          className="h-9 px-5 rounded-full btn-primary font-semibold text-[13px] transition-opacity inline-flex items-center gap-2"
        >
          <FolderPlus size={15} />
          <span>{hasSources ? 'Manage Music Folders' : 'Add Music Folder'}</span>
        </button>

        {hasSources && onRescan && (
          <button
            onClick={onRescan}
            disabled={scanning}
            className="h-9 px-4 rounded-full bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] text-[var(--text-primary)] text-[13px] font-medium inline-flex items-center gap-2 disabled:opacity-45"
          >
            <RefreshCw size={14} className={scanning ? 'animate-spin' : ''} />
            <span>{scanning ? 'Scanning...' : 'Rescan Folders'}</span>
          </button>
        )}
      </div>
    </div>
  );
}
