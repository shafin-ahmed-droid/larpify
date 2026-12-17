import { Disc3, FileAudio, FolderPlus, RefreshCw, ShieldCheck } from 'lucide-react';
import { isAndroidNative } from '../utils/platform';

export function EmptyLibraryState({
  folders = [],
  files = [],
  scanning = false,
  hasAudioPermission = true,
  onRequestAndroidPermission,
  onPickAndroidFiles,
  onOpenSources,
  onRescan,
  title,
  description,
}) {
  const isAndroid = isAndroidNative();
  const hasSources = folders.length > 0 || files.length > 0;
  const needsAndroidPerm = isAndroid && !hasAudioPermission;

  return (
    <div className="px-6 py-14 max-w-xl mx-auto text-center">
      <div className="w-14 h-14 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-center mx-auto mb-5 text-[var(--text-muted)]">
        {needsAndroidPerm ? (
          <ShieldCheck size={28} strokeWidth={1.5} />
        ) : (
          <Disc3 size={28} strokeWidth={1.5} />
        )}
      </div>

      <h2 className="text-xl font-semibold tracking-tight text-[var(--text-primary)] mb-2">
        {title ||
          (needsAndroidPerm
            ? 'Allow access to your device audio'
            : hasSources
            ? 'No supported audio files found'
            : isAndroid
            ? 'No local music found yet'
            : 'No music folders added yet')}
      </h2>

      <p className="text-[13.5px] text-[var(--text-secondary)] mb-6 leading-relaxed">
        {description ||
          (needsAndroidPerm
            ? 'Larpify scans music stored on your phone completely offline. Grant audio permission to index your Music and Downloads folders, or pick files manually.'
            : isAndroid
            ? 'No audio files were found on your device yet. Pick a music folder or audio files from your phone, or rescan your device library.'
            : hasSources
            ? `Larpify scanned ${folders.length} ${
                folders.length === 1 ? 'folder' : 'folders'
              } but did not find any FLAC, MP3, M4A, MP4, AAC, OGG, Opus, WAV, AIFF, or CUE files.`
            : 'Choose a folder on your PC containing local audio files or CUE albums, or drag and drop files directly onto the window.')}
      </p>

      <div className="flex flex-wrap items-center justify-center gap-2.5">
        {needsAndroidPerm && onRequestAndroidPermission ? (
          <>
            <button
              onClick={onRequestAndroidPermission}
              className="h-10 px-5 rounded-full btn-primary font-semibold text-[13px] transition-opacity inline-flex items-center gap-2"
            >
              <ShieldCheck size={16} />
              <span>Allow Audio Access</span>
            </button>
            {onPickAndroidFiles && (
              <button
                onClick={onPickAndroidFiles}
                className="h-10 px-4 rounded-full bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] text-[var(--text-primary)] text-[13px] font-medium inline-flex items-center gap-2"
              >
                <FileAudio size={15} />
                <span>Pick Files</span>
              </button>
            )}
          </>
        ) : (
          <>
            <button
              onClick={onOpenSources}
              className="h-9 px-5 rounded-full btn-primary font-semibold text-[13px] transition-opacity inline-flex items-center gap-2"
            >
              <FolderPlus size={15} />
              <span>
                {isAndroid
                  ? 'Add Folders or Files'
                  : hasSources
                  ? 'Manage Music Folders'
                  : 'Add Music Folder'}
              </span>
            </button>

            {(hasSources || isAndroid) && onRescan && (
              <button
                onClick={onRescan}
                disabled={scanning}
                className="h-9 px-4 rounded-full bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] text-[var(--text-primary)] text-[13px] font-medium inline-flex items-center gap-2 disabled:opacity-45"
              >
                <RefreshCw size={14} className={scanning ? 'animate-spin' : ''} />
                <span>{scanning ? 'Scanning...' : 'Rescan'}</span>
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
