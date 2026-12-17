import { useEffect, useState } from 'react';
import {
  Check,
  ChevronRight,
  CornerLeftUp,
  FileAudio,
  Folder,
  FolderPlus,
  Home,
  Music,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { CoverArt } from './Artwork';
import { api } from '../utils/api';
import { isAndroidNative } from '../utils/platform';

export function PlaylistFormModal({
  open,
  initialPlaylist,
  initialTrackIds,
  onClose,
  onSubmit,
}) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setName(initialPlaylist?.name || '');
      setDescription(initialPlaylist?.description || '');
      setError('');
    }
  }, [open, initialPlaylist]);

  if (!open) return null;

  const isEdit = Boolean(initialPlaylist);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Please enter a playlist name');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await onSubmit({
        id: initialPlaylist?.id,
        name: name.trim(),
        description: description.trim(),
        trackIds: Array.isArray(initialTrackIds) ? initialTrackIds : [],
      });
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isEdit ? 'Edit Playlist' : 'New Playlist'}
      onClick={onClose}
      className="fixed inset-0 z-50 bg-[var(--bg-backdrop)] backdrop-blur-sm flex items-center justify-center p-4 animate-backdrop-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ boxShadow: 'var(--shadow-elevated)' }}
        className="w-full max-w-md rounded-2xl bg-[var(--bg-modal)] border border-[var(--border-strong)] p-6 animate-modal-in"
      >
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-[var(--text-primary)]">
            {isEdit ? 'Edit Playlist' : 'New Playlist'}
          </h2>
          <button
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 rounded-full hover:bg-[var(--bg-surface-hover)] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label
              htmlFor="playlist-name-input"
              className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5"
            >
              Name
            </label>
            <input
              id="playlist-name-input"
              autoFocus
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Late Night Lossless, Driving, Study..."
              className="w-full h-10 px-3.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] focus:border-[var(--border-strong)] text-[13.5px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="playlist-desc-input"
              className="block text-[12px] font-medium text-[var(--text-secondary)] mb-1.5"
            >
              Description (optional)
            </label>
            <textarea
              id="playlist-desc-input"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Add notes or mood for this collection..."
              className="w-full p-3.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] focus:border-[var(--border-strong)] text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none resize-none"
            />
          </div>

          {!isEdit && initialTrackIds?.length > 0 && (
            <p className="text-[12px] text-[var(--text-muted)] font-mono-num">
              Includes {initialTrackIds.length}{' '}
              {initialTrackIds.length === 1 ? 'track' : 'tracks'}
            </p>
          )}

          {error && <p className="text-xs text-red-400">{error}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="h-9 px-4 rounded-full text-[13px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="h-9 px-5 rounded-full btn-primary font-semibold text-[13px] disabled:opacity-50"
            >
              {submitting ? 'Saving...' : isEdit ? 'Save Changes' : 'Create Playlist'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function AddSongsModal({ open, playlist, tracks, onClose, onAddTracks }) {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(new Set());
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (open) {
      setQuery('');
      setSelected(new Set());
    }
  }, [open]);

  if (!open || !playlist) return null;

  const existing = new Set(playlist.trackIds);
  const q = query.trim().toLowerCase();
  const candidates = tracks.filter((t) => {
    if (existing.has(t.id)) return false;
    if (!q) return true;
    return (
      t.title.toLowerCase().includes(q) ||
      t.artist.toLowerCase().includes(q) ||
      t.album.toLowerCase().includes(q)
    );
  });

  const toggle = (id) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleConfirm = async () => {
    if (selected.size === 0) return;
    setSaving(true);
    try {
      await onAddTracks(playlist.id, Array.from(selected));
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Add songs to ${playlist.name}`}
      onClick={onClose}
      className="fixed inset-0 z-50 bg-[var(--bg-backdrop)] backdrop-blur-sm flex items-center justify-center p-4 animate-backdrop-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ boxShadow: 'var(--shadow-elevated)' }}
        className="w-full max-w-lg rounded-2xl bg-[var(--bg-modal)] border border-[var(--border-strong)] flex flex-col max-h-[80vh] animate-modal-in"
      >
        <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">
              Add songs to {playlist.name}
            </h2>
            <p className="text-[12px] text-[var(--text-muted)]">
              Select tracks from your local library
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 rounded-full hover:bg-[var(--bg-surface-hover)] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <X size={16} />
          </button>
        </div>

        <div className="px-5 py-3 border-b border-[var(--border-subtle)]">
          <div className="relative">
            <Search
              size={14}
              aria-hidden="true"
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
            />
            <input
              autoFocus
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search local songs to add"
              placeholder="Search local songs..."
              className="w-full h-9 pl-9 pr-3 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--border-strong)]"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-1">
          {candidates.length === 0 ? (
            <div className="py-10 text-center text-sm text-[var(--text-muted)]">
              {tracks.length === existing.size
                ? 'All library tracks are already in this playlist.'
                : 'No matching tracks found.'}
            </div>
          ) : (
            candidates.map((track) => {
              const checked = selected.has(track.id);
              return (
                <button
                  key={track.id}
                  onClick={() => toggle(track.id)}
                  aria-pressed={checked}
                  className={`w-full flex items-center gap-3 p-2 rounded-xl text-left transition-colors ${
                    checked
                      ? 'bg-[var(--bg-surface-active)]'
                      : 'hover:bg-[var(--bg-surface)]'
                  }`}
                >
                  <CoverArt
                    coverId={track.coverId}
                    alt={track.album}
                    className="w-10 h-10 rounded-md"
                    iconSize={14}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-[13.5px] font-medium text-[var(--text-primary)] truncate">
                      {track.title}
                    </div>
                    <div className="text-[12px] text-[var(--text-muted)] truncate">
                      {track.artist} · {track.album}
                    </div>
                  </div>
                  <div
                    className={`w-5 h-5 rounded-full flex items-center justify-center border transition-colors ${
                      checked
                        ? 'bg-[var(--accent)] border-[var(--accent)] text-white'
                        : 'border-[var(--border-strong)] text-transparent'
                    }`}
                  >
                    <Check size={12} />
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-[var(--border-subtle)] flex items-center justify-between">
          <span className="text-[12px] text-[var(--text-muted)] font-mono-num">
            {selected.size} selected
          </span>
          <div className="flex gap-2">
            <button
              onClick={onClose}
              className="h-9 px-4 rounded-full text-[13px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
            >
              Cancel
            </button>
            <button
              onClick={handleConfirm}
              disabled={selected.size === 0 || saving}
              className="h-9 px-5 rounded-full btn-primary font-semibold text-[13px] disabled:opacity-40"
            >
              {saving ? 'Adding...' : 'Add Selected'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function LocalSourcesModal({
  open,
  folders,
  scanning,
  hasAudioPermission = true,
  onRequestAndroidPermission,
  onPickAndroidFiles,
  onPickAndroidFolder,
  onClose,
  onAddFolder,
  onRemoveFolder,
  onAddFiles,
  onRescan,
}) {
  const [browsing, setBrowsing] = useState(false);
  const [dirState, setDirState] = useState(null);
  const [manualPath, setManualPath] = useState('');
  const [error, setError] = useState('');
  const isAndroid = isAndroidNative();
  const hasElectronPicker = !isAndroid && Boolean(window.larpifyNative?.pickFolder);

  const loadDirectory = async (dirPath = '') => {
    setError('');
    try {
      const data = await api.browseFs(dirPath);
      setDirState(data);
      setManualPath(data.currentPath);
    } catch (err) {
      setError(err.message);
    }
  };

  useEffect(() => {
    if (open) {
      setError('');
      setBrowsing(false);
    }
  }, [open]);

  if (!open) return null;

  const handleNativeFolderPick = async () => {
    setError('');
    try {
      const picked = await window.larpifyNative.pickFolder();
      if (picked) await onAddFolder(picked);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleNativeFilesPick = async () => {
    setError('');
    try {
      const picked = await window.larpifyNative.pickAudioFiles();
      if (picked && picked.length > 0) await onAddFiles(picked);
    } catch (err) {
      setError(err.message);
    }
  };

  const handleManualAdd = async (e) => {
    e.preventDefault();
    if (!manualPath.trim()) return;
    setError('');
    try {
      await onAddFolder(manualPath.trim());
      setManualPath('');
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Local Music Sources"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-[var(--bg-backdrop)] backdrop-blur-sm flex items-center justify-center p-4 animate-backdrop-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ boxShadow: 'var(--shadow-elevated)' }}
        className="w-full max-w-xl rounded-2xl bg-[var(--bg-modal)] border border-[var(--border-strong)] flex flex-col max-h-[85vh] animate-modal-in"
      >
        <div className="px-6 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-[var(--text-primary)]">
              Local Music Sources
            </h2>
            <p className="text-[12.5px] text-[var(--text-muted)]">
              Supports FLAC, MP3, M4A, MP4, AAC, OGG, Opus, WAV, AIFF, and CUE albums.
            </p>
          </div>
          <button
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 rounded-full hover:bg-[var(--bg-surface-hover)] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto">
          <div className="flex flex-wrap gap-2.5">
            {isAndroid && (
              <>
                {!hasAudioPermission && onRequestAndroidPermission && (
                  <button
                    onClick={onRequestAndroidPermission}
                    className="h-9 px-4 rounded-full btn-primary font-semibold text-[13px] flex items-center gap-2"
                  >
                    <Check size={15} />
                    <span>Allow Audio Access</span>
                  </button>
                )}
                <button
                  onClick={onPickAndroidFolder}
                  className={`h-9 px-4 rounded-full text-[13px] flex items-center gap-2 ${
                    hasAudioPermission
                      ? 'btn-primary font-semibold'
                      : 'bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] text-[var(--text-primary)] font-medium'
                  }`}
                >
                  <FolderPlus size={15} />
                  <span>Add Folder...</span>
                </button>
                <button
                  onClick={onPickAndroidFiles}
                  className="h-9 px-4 rounded-full bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] text-[var(--text-primary)] text-[13px] font-medium flex items-center gap-2"
                >
                  <FileAudio size={15} />
                  <span>Add Audio Files...</span>
                </button>
              </>
            )}

            {hasElectronPicker && (
              <>
                <button
                  onClick={handleNativeFolderPick}
                  className="h-9 px-4 rounded-full btn-primary font-semibold text-[13px] flex items-center gap-2"
                >
                  <FolderPlus size={15} />
                  <span>Choose Folder...</span>
                </button>
                <button
                  onClick={handleNativeFilesPick}
                  className="h-9 px-4 rounded-full bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] text-[var(--text-primary)] text-[13px] font-medium flex items-center gap-2"
                >
                  <FileAudio size={15} />
                  <span>Add Audio Files...</span>
                </button>
              </>
            )}

            {!isAndroid && (
              <button
                onClick={() => {
                  if (!browsing) loadDirectory();
                  setBrowsing((v) => !v);
                }}
                className={`h-9 px-4 rounded-full text-[13px] font-medium flex items-center gap-2 border transition-colors ${
                  browsing
                    ? 'bg-[var(--bg-surface-active)] text-[var(--text-primary)] border-[var(--border-strong)]'
                    : hasElectronPicker
                    ? 'bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-secondary)] border-[var(--border-subtle)]'
                    : 'btn-primary font-semibold border-transparent'
                }`}
              >
                <Folder size={15} />
                <span>{browsing ? 'Hide Folder Browser' : 'Browse Local Folders'}</span>
              </button>
            )}

            <button
              onClick={() => onRescan(true)}
              disabled={scanning}
              className="h-9 px-4 rounded-full bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] text-[var(--text-primary)] text-[13px] font-medium flex items-center gap-2 disabled:opacity-40 ml-auto"
            >
              <RefreshCw size={14} className={scanning ? 'animate-spin' : ''} />
              <span>{scanning ? 'Scanning...' : isAndroid ? 'Rescan' : 'Deep Rescan'}</span>
            </button>
          </div>

          {browsing && dirState && (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] overflow-hidden">
              <div className="px-3.5 py-2.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 bg-[var(--bg-surface)]">
                <div className="flex items-center gap-1.5 min-w-0">
                  <button
                    onClick={() => loadDirectory(dirState.homePath)}
                    title="Home folder"
                    aria-label="Go to Home directory"
                    className="p-1.5 rounded-md hover:bg-[var(--bg-surface-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    <Home size={14} />
                  </button>
                  <button
                    onClick={() => loadDirectory(dirState.musicPath)}
                    title="Music folder"
                    aria-label="Go to Music directory"
                    className="p-1.5 rounded-md hover:bg-[var(--bg-surface-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    <Music size={14} />
                  </button>
                  {dirState.parentPath && (
                    <button
                      onClick={() => loadDirectory(dirState.parentPath)}
                      title="Up one folder"
                      aria-label="Go up one directory"
                      className="p-1.5 rounded-md hover:bg-[var(--bg-surface-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    >
                      <CornerLeftUp size={14} />
                    </button>
                  )}
                  <span className="text-[12px] font-mono-num text-[var(--text-secondary)] truncate ml-1">
                    {dirState.currentPath}
                  </span>
                </div>
                <button
                  onClick={async () => {
                    try {
                      await onAddFolder(dirState.currentPath);
                      setBrowsing(false);
                    } catch (err) {
                      setError(err.message);
                    }
                  }}
                  className="h-7 px-3 rounded-full bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[12px] font-semibold flex items-center gap-1 shrink-0"
                >
                  <Plus size={13} />
                  <span>Add This Folder</span>
                </button>
              </div>
              <div className="px-3.5 py-1.5 text-[11px] text-[var(--text-muted)] border-b border-[var(--border-subtle)] font-mono-num">
                {dirState.audioCount} audio files directly in this folder ·{' '}
                {dirState.directories.length} subfolders
              </div>
              <div className="max-h-48 overflow-y-auto divide-y divide-[var(--border-subtle)]">
                {dirState.directories.map((d) => (
                  <button
                    key={d.path}
                    onClick={() => loadDirectory(d.path)}
                    className="w-full px-3.5 py-2 flex items-center justify-between hover:bg-[var(--bg-surface-hover)] text-left text-[13px] text-[var(--text-primary)]"
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      <Folder size={14} className="text-[var(--text-muted)] shrink-0" />
                      <span className="truncate">{d.name}</span>
                    </span>
                    <ChevronRight size={14} className="text-[var(--text-muted)]" />
                  </button>
                ))}
                {dirState.directories.length === 0 && (
                  <div className="p-4 text-center text-xs text-[var(--text-muted)]">
                    No subdirectories
                  </div>
                )}
              </div>
            </div>
          )}

          {!isAndroid && (
            <form onSubmit={handleManualAdd} className="flex gap-2">
              <input
                type="text"
                value={manualPath}
                onChange={(e) => setManualPath(e.target.value)}
                aria-label="Local folder path"
                placeholder="/path/to/your/music/folder"
                className="flex-1 h-9 px-3.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[12.5px] font-mono-num text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--border-strong)]"
              />
              <button
                type="submit"
                className="h-9 px-4 rounded-xl bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] text-[12.5px] font-medium text-[var(--text-primary)]"
              >
                Add Path
              </button>
            </form>
          )}

          {error && <p className="text-xs text-red-400">{error}</p>}

          <div>
            <h3 className="text-[11.5px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)] mb-2.5">
              Watched Folders ({folders.length})
            </h3>
            {folders.length === 0 ? (
              <div className="p-4 rounded-xl border border-dashed border-[var(--border-subtle)] text-center text-xs text-[var(--text-muted)]">
                No folders added yet.
              </div>
            ) : (
              <div className="space-y-1.5">
                {folders.map((folder) => (
                  <div
                    key={folder}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Folder size={15} className="text-[var(--accent)] shrink-0" />
                      <span className="text-[12.5px] font-mono-num text-[var(--text-primary)] truncate">
                        {folder}
                      </span>
                    </div>
                    <button
                      onClick={() => onRemoveFolder(folder)}
                      aria-label={`Remove folder ${folder}`}
                      title="Remove folder from library"
                      className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-red-400 hover:bg-red-500/10 shrink-0"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export function ConfirmDeleteModal({ playlist, onClose, onConfirm }) {
  if (!playlist) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Confirm delete playlist"
      onClick={onClose}
      className="fixed inset-0 z-50 bg-[var(--bg-backdrop)] backdrop-blur-sm flex items-center justify-center p-4 animate-backdrop-in"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ boxShadow: 'var(--shadow-elevated)' }}
        className="w-full max-w-sm rounded-2xl bg-[var(--bg-modal)] border border-[var(--border-strong)] p-6 animate-modal-in"
      >
        <h2 className="text-base font-semibold text-[var(--text-primary)] mb-1.5">
          Delete playlist?
        </h2>
        <p className="text-[13px] text-[var(--text-secondary)] mb-5">
          &ldquo;{playlist.name}&rdquo; will be removed. Your local music files on disk will not be touched.
        </p>
        <div className="flex justify-end gap-2">
          <button
            onClick={onClose}
            className="h-9 px-4 rounded-full text-[13px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
          >
            Cancel
          </button>
          <button
            onClick={() => {
              onConfirm(playlist);
              onClose();
            }}
            className="h-9 px-5 rounded-full bg-red-500 hover:bg-red-600 text-white font-semibold text-[13px]"
          >
            Delete
          </button>
        </div>
      </div>
    </div>
  );
}
