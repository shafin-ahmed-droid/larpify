import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Check,
  Edit3,
  ListMusic,
  ListPlus,
  MessageSquareQuote,
  Shuffle,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { CoverArt } from './Artwork';
import { usePlaybackTime } from '../hooks/useAudioPlayer';
import { api } from '../utils/api';
import { formatTime, formatTotalDuration } from '../utils/format';

export function LyricsBody({
  track,
  timeStore,
  onSeek,
  compact = false,
  overlayDark = false,
}) {
  const currentTime = usePlaybackTime(timeStore);
  const [lyricsData, setLyricsData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const activeLineRef = useRef(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (!track) {
      setLyricsData(null);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setEditing(false);
    api
      .getLyrics(track.id)
      .then((res) => {
        if (!cancelled) {
          setLyricsData(res);
          setDraft(res.rawText || '');
        }
      })
      .catch(() => {
        if (!cancelled)
          setLyricsData({ synced: false, lines: [], rawText: '', source: 'none' });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [track?.id]);

  const activeLineIndex = useMemo(() => {
    if (!lyricsData?.synced || !lyricsData.lines.length) return -1;
    let idx = -1;
    for (let i = 0; i < lyricsData.lines.length; i++) {
      if (lyricsData.lines[i].time <= currentTime + 0.15) {
        idx = i;
      } else {
        break;
      }
    }
    return idx;
  }, [lyricsData, currentTime]);

  useEffect(() => {
    if (activeLineIndex >= 0 && activeLineRef.current) {
      activeLineRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }
  }, [activeLineIndex]);

  const handleSave = async () => {
    if (!track) return;
    setSaving(true);
    try {
      const updated = await api.saveLyrics(track.id, draft);
      setLyricsData(updated);
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  const handleImportFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file || !track) return;
    const text = await file.text();
    setDraft(text);
    const updated = await api.saveLyrics(track.id, text);
    setLyricsData(updated);
    setEditing(false);
  };

  const primaryTxt = overlayDark ? 'text-white' : 'text-[var(--text-primary)]';
  const secondaryTxt = overlayDark ? 'text-white/60' : 'text-[var(--text-secondary)]';
  const mutedTxt = overlayDark ? 'text-white/35' : 'text-[var(--text-muted)]';
  const borderCls = overlayDark ? 'border-white/[0.08]' : 'border-[var(--border-subtle)]';

  if (!track) {
    return (
      <div className={`h-full flex flex-col items-center justify-center text-center px-6 ${mutedTxt}`}>
        <MessageSquareQuote size={28} className="mb-2.5 opacity-50" />
        <p className="text-sm">Play a track to view lyrics.</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full min-h-0">
      <div className={`px-4 py-3 border-b ${borderCls} flex items-center justify-between gap-2 shrink-0`}>
        <div className="min-w-0">
          <div className={`text-[13px] font-semibold truncate ${primaryTxt}`}>
            {track.title}
          </div>
          <div className={`text-[11.5px] truncate ${secondaryTxt}`}>
            {track.artist} · {track.album}
          </div>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept=".lrc,.txt"
            onChange={handleImportFile}
            className="hidden"
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            title="Import .lrc or .txt lyrics"
            aria-label="Import .lrc or .txt lyrics file"
            className={`p-1.5 rounded-lg ${mutedTxt} hover:${primaryTxt} hover:bg-[var(--bg-surface-hover)]`}
          >
            <Upload size={14} />
          </button>
          <button
            onClick={() => setEditing((v) => !v)}
            title="Edit or paste lyrics"
            aria-label="Edit or paste lyrics"
            aria-pressed={editing}
            className={`p-1.5 rounded-lg transition-colors ${
              editing
                ? 'bg-[var(--bg-surface-active)] text-[var(--text-primary)]'
                : `${mutedTxt} hover:bg-[var(--bg-surface-hover)]`
            }`}
          >
            <Edit3 size={14} />
          </button>
        </div>
      </div>

      {editing ? (
        <div className="flex-1 p-4 flex flex-col gap-3 min-h-0">
          <p className={`text-[11.5px] ${secondaryTxt}`}>
            Paste plain lyrics or timestamped{' '}
            <code className={primaryTxt}>[mm:ss.xx]</code> LRC lines. Saved locally for this track.
          </p>
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            aria-label="Lyrics editor"
            placeholder="[00:12.40] First line of lyrics..."
            className={`flex-1 w-full rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] p-3 text-[13px] ${primaryTxt} placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--border-strong)] resize-none font-mono-num`}
          />
          <div className="flex items-center justify-end gap-2">
            <button
              onClick={() => setEditing(false)}
              className={`h-8 px-3 rounded-lg text-[12.5px] ${secondaryTxt} hover:bg-[var(--bg-surface-hover)]`}
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              disabled={saving}
              className="h-8 px-3.5 rounded-lg btn-primary font-semibold text-[12.5px] flex items-center gap-1.5"
            >
              <Check size={14} />
              <span>{saving ? 'Saving...' : 'Save Lyrics'}</span>
            </button>
          </div>
        </div>
      ) : loading ? (
        <div className={`flex-1 flex items-center justify-center text-sm ${mutedTxt}`}>
          Loading lyrics...
        </div>
      ) : !lyricsData || lyricsData.lines.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center px-6">
          <MessageSquareQuote size={30} className={`${mutedTxt} opacity-60 mb-3`} />
          <p className={`text-[14px] font-medium mb-1 ${primaryTxt}`}>
            No lyrics available
          </p>
          <p className={`text-[12px] mb-5 leading-relaxed ${secondaryTxt}`}>
            Larpify checks embedded tags and matching{' '}
            <code className={primaryTxt}>.lrc</code> files automatically. You can also import or paste lyrics here.
          </p>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setEditing(true)}
              className="h-8 px-3.5 rounded-full btn-primary text-[12.5px] font-semibold"
            >
              Add Lyrics
            </button>
            <button
              onClick={() => fileInputRef.current?.click()}
              className={`h-8 px-3.5 rounded-full bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border ${borderCls} ${primaryTxt} text-[12.5px]`}
            >
              Import .lrc
            </button>
          </div>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto px-5 py-6 space-y-3.5">
          {lyricsData.lines.map((line, idx) => {
            if (!line.text && !lyricsData.synced) {
              return <div key={idx} className="h-3" />;
            }
            const isActive = lyricsData.synced && idx === activeLineIndex;
            const isPast = lyricsData.synced && idx < activeLineIndex;
            return (
              <div
                key={idx}
                ref={isActive ? activeLineRef : null}
                onClick={() => {
                  if (lyricsData.synced && line.time != null && onSeek) {
                    onSeek(line.time);
                  }
                }}
                className={`origin-left transition-all duration-300 ease-out leading-snug ${
                  compact ? 'text-[17px]' : 'text-[22px] sm:text-[25px]'
                } font-semibold tracking-[-0.015em] ${
                  lyricsData.synced ? 'cursor-pointer' : ''
                } ${
                  lyricsData.synced
                    ? isActive
                      ? `${primaryTxt} scale-[1.03] opacity-100`
                      : isPast
                      ? `${mutedTxt} opacity-55`
                      : `${secondaryTxt} opacity-80 hover:opacity-100`
                    : primaryTxt
                }`}
              >
                {line.text}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function QueueBody({
  currentTrack,
  isPlaying,
  playbackError,
  manualQueue,
  upcomingContext,
  contextName,
  onPlayQueueItem,
  onRemoveFromQueue,
  onMoveQueueItem,
  onClearQueue,
  onShuffleUpcoming,
  onSaveQueueAsPlaylist,
  onPlayContextItem,
  onOpenAlbum,
  onOpenArtist,
  overlayDark = false,
}) {
  const totalUpcomingCount = manualQueue.length + upcomingContext.length;
  const totalUpcomingSeconds =
    manualQueue.reduce((acc, q) => acc + (q.track.duration || 0), 0) +
    upcomingContext.reduce((acc, u) => acc + (u.track.duration || 0), 0);

  const primaryTxt = overlayDark ? 'text-white' : 'text-[var(--text-primary)]';
  const secondaryTxt = overlayDark ? 'text-white/65' : 'text-[var(--text-secondary)]';
  const mutedTxt = overlayDark ? 'text-white/40' : 'text-[var(--text-muted)]';
  const surfaceBg = overlayDark ? 'bg-white/[0.06]' : 'bg-[var(--bg-surface)]';
  const hoverBg = overlayDark ? 'hover:bg-white/[0.08]' : 'hover:bg-[var(--bg-surface-hover)]';
  const borderCls = overlayDark ? 'border-white/[0.08]' : 'border-[var(--border-subtle)]';

  const allQueueTrackIds = [
    ...(currentTrack ? [currentTrack.id] : []),
    ...manualQueue.map((q) => q.track.id),
    ...upcomingContext.map((u) => u.track.id),
  ];

  return (
    <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
      {/* Queue Summary & Save Action */}
      {(currentTrack || totalUpcomingCount > 0) && (
        <div className={`flex items-center justify-between gap-2 pb-2 border-b ${borderCls}`}>
          <span className={`text-[11.5px] font-mono-num ${mutedTxt}`}>
            {totalUpcomingCount} upcoming · {formatTotalDuration(totalUpcomingSeconds)}
          </span>
          {allQueueTrackIds.length > 0 && onSaveQueueAsPlaylist && (
            <button
              type="button"
              onClick={() => onSaveQueueAsPlaylist(allQueueTrackIds)}
              className={`h-7 px-2.5 rounded-full ${surfaceBg} ${hoverBg} border ${borderCls} text-[11.5px] font-medium ${primaryTxt} flex items-center gap-1.5`}
            >
              <ListPlus size={12} />
              <span>Save as Playlist</span>
            </button>
          )}
        </div>
      )}

      {/* Now Playing */}
      {currentTrack ? (
        <div>
          <div className="flex items-center justify-between mb-2">
            <span className={`text-[11px] font-semibold uppercase tracking-[0.08em] ${mutedTxt}`}>
              Now Playing
            </span>
            <span
              className={`text-[10.5px] font-medium px-2 py-0.5 rounded-full ${
                playbackError?.trackId === currentTrack.id
                  ? 'bg-red-500/15 text-red-400'
                  : isPlaying
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                  : `${surfaceBg} ${mutedTxt}`
              }`}
            >
              {playbackError?.trackId === currentTrack.id
                ? 'Playback error'
                : isPlaying
                ? 'Playing'
                : 'Paused'}
            </span>
          </div>

          <div className={`flex items-center gap-3 p-2.5 rounded-xl ${surfaceBg} border ${borderCls}`}>
            <CoverArt
              coverId={currentTrack.coverId}
              alt={currentTrack.album}
              className="w-11 h-11 rounded-lg"
              iconSize={16}
            />
            <div className="min-w-0 flex-1">
              <div
                className={`text-[13.5px] font-semibold truncate flex items-center gap-1.5 ${
                  playbackError?.trackId === currentTrack.id
                    ? 'text-red-400'
                    : 'text-[var(--accent)]'
                }`}
              >
                {playbackError?.trackId === currentTrack.id && (
                  <AlertCircle size={13} className="shrink-0" />
                )}
                <span className="truncate">{currentTrack.title}</span>
              </div>
              <div className={`text-[12px] truncate flex items-center gap-1 ${secondaryTxt}`}>
                {currentTrack.artistId && onOpenArtist ? (
                  <button
                    type="button"
                    onClick={() => onOpenArtist(currentTrack.artistId)}
                    className="truncate hover:underline text-left"
                  >
                    {currentTrack.artist}
                  </button>
                ) : (
                  <span className="truncate">{currentTrack.artist}</span>
                )}
                <span aria-hidden="true">·</span>
                {currentTrack.albumId && onOpenAlbum ? (
                  <button
                    type="button"
                    onClick={() => onOpenAlbum(currentTrack.albumId)}
                    className="truncate hover:underline text-left"
                  >
                    {currentTrack.album}
                  </button>
                ) : (
                  <span className="truncate">{currentTrack.album}</span>
                )}
              </div>
            </div>
            <span className={`text-[11px] font-mono-num shrink-0 ${mutedTxt}`}>
              {formatTime(currentTrack.duration)}
            </span>
          </div>
        </div>
      ) : (
        <div className={`py-8 text-center text-sm ${mutedTxt}`}>
          Queue is empty. Play a song or album to get started.
        </div>
      )}

      {/* Manual Queue (Up Next) */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <span className={`text-[11px] font-semibold uppercase tracking-[0.08em] ${mutedTxt}`}>
            Next in Queue {manualQueue.length > 0 ? `(${manualQueue.length})` : ''}
          </span>
          {manualQueue.length > 0 && (
            <div className="flex items-center gap-2">
              {manualQueue.length > 1 && onShuffleUpcoming && (
                <button
                  onClick={onShuffleUpcoming}
                  title="Shuffle queued items"
                  aria-label="Shuffle Next in Queue"
                  className={`text-[11.5px] ${mutedTxt} hover:${primaryTxt} flex items-center gap-1`}
                >
                  <Shuffle size={11} />
                  <span>Shuffle</span>
                </button>
              )}
              <button
                onClick={onClearQueue}
                aria-label="Clear manual queue"
                className={`text-[11.5px] ${mutedTxt} hover:${primaryTxt} transition-colors`}
              >
                Clear
              </button>
            </div>
          )}
        </div>

        {manualQueue.length === 0 ? (
          <div className={`py-4 px-3 rounded-xl border border-dashed ${borderCls} text-center text-[12px] ${mutedTxt}`}>
            Use &ldquo;Play Next&rdquo; or &ldquo;Add to Queue&rdquo; on any song to build your Up Next queue.
          </div>
        ) : (
          <div className="space-y-1">
            {manualQueue.map((item, idx) => (
              <div
                key={item.uid}
                className={`group flex items-center gap-2 p-1.5 rounded-lg ${hoverBg}`}
              >
                <button
                  type="button"
                  onClick={() => onPlayQueueItem(item.uid)}
                  aria-label={`Play ${item.track.title} now`}
                  className="flex items-center gap-2.5 min-w-0 flex-1 text-left"
                >
                  <CoverArt
                    coverId={item.track.coverId}
                    alt={item.track.album}
                    className="w-9 h-9 rounded-md"
                    iconSize={14}
                  />
                  <div className="min-w-0 flex-1">
                    <div className={`text-[13px] font-medium truncate ${primaryTxt}`}>
                      {item.track.title}
                    </div>
                    <div className={`text-[11.5px] truncate ${mutedTxt}`}>
                      {item.track.artist}
                    </div>
                  </div>
                </button>
                <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 focus-within:opacity-100 transition-opacity shrink-0">
                  <button
                    onClick={() => onMoveQueueItem(item.uid, -1)}
                    disabled={idx === 0}
                    aria-label={`Move ${item.track.title} up in queue`}
                    className={`p-1 ${mutedTxt} disabled:opacity-20`}
                  >
                    <ArrowUp size={12} />
                  </button>
                  <button
                    onClick={() => onMoveQueueItem(item.uid, 1)}
                    disabled={idx === manualQueue.length - 1}
                    aria-label={`Move ${item.track.title} down in queue`}
                    className={`p-1 ${mutedTxt} disabled:opacity-20`}
                  >
                    <ArrowDown size={12} />
                  </button>
                  <button
                    onClick={() => onRemoveFromQueue(item.uid)}
                    aria-label={`Remove ${item.track.title} from queue`}
                    className={`p-1 ${mutedTxt} hover:text-red-400`}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Playing From Context */}
      {upcomingContext.length > 0 && (
        <div>
          <div className={`text-[11px] font-semibold uppercase tracking-[0.08em] ${mutedTxt} mb-2 truncate`}>
            Playing From: {contextName || 'Library'}
          </div>
          <div className="space-y-0.5">
            {upcomingContext.slice(0, 40).map(({ track, contextIdx }) => (
              <button
                type="button"
                key={`${track.id}_${contextIdx}`}
                onClick={() => onPlayContextItem(contextIdx)}
                aria-label={`Play ${track.title} from ${contextName || 'Library'}`}
                className={`w-full flex items-center gap-2.5 p-2 rounded-lg ${hoverBg} text-left`}
              >
                <CoverArt
                  coverId={track.coverId}
                  alt={track.album}
                  className="w-9 h-9 rounded-md"
                  iconSize={14}
                />
                <div className="min-w-0 flex-1">
                  <div className={`text-[13px] font-medium truncate ${primaryTxt}`}>
                    {track.title}
                  </div>
                  <div className={`text-[11.5px] truncate ${mutedTxt}`}>
                    {track.artist}
                  </div>
                </div>
                <span className={`text-[11px] font-mono-num shrink-0 ${mutedTxt}`}>
                  {formatTime(track.duration)}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function SidePanel({
  mode, // 'queue' | 'lyrics'
  onChangeMode,
  onClose,
  currentTrack,
  isPlaying,
  playbackError,
  timeStore,
  onSeek,
  manualQueue,
  upcomingContext,
  contextName,
  onPlayQueueItem,
  onRemoveFromQueue,
  onMoveQueueItem,
  onClearQueue,
  onShuffleUpcoming,
  onSaveQueueAsPlaylist,
  onPlayContextItem,
  onOpenAlbum,
  onOpenArtist,
}) {
  return (
    <aside
      aria-label={mode === 'queue' ? 'Play queue panel' : 'Lyrics panel'}
      className="fixed right-0 top-[env(safe-area-inset-top)] bottom-[calc(70px+env(safe-area-inset-bottom))] sm:bottom-[86px] xl:static xl:top-auto xl:bottom-auto z-30 w-full sm:w-[340px] lg:w-[360px] shrink-0 xl:h-full bg-[var(--bg-panel)]/95 backdrop-blur-2xl border-l border-[var(--border-subtle)] shadow-[-20px_0_50px_rgba(0,0,0,0.45)] xl:shadow-none flex flex-col select-none animate-panel-in"
    >
      {/* Header segmented switcher */}
      <div className="h-[62px] px-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 shrink-0">
        <div
          role="tablist"
          aria-label="Queue or Lyrics"
          className="flex items-center p-1 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
        >
          <button
            role="tab"
            aria-selected={mode === 'queue'}
            onClick={() => onChangeMode('queue')}
            className={`px-3.5 py-1 rounded-full text-[12.5px] font-medium flex items-center gap-1.5 transition-colors ${
              mode === 'queue'
                ? 'bg-[var(--bg-surface-active)] text-[var(--text-primary)] shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <ListMusic size={13} />
            <span>Queue</span>
          </button>
          <button
            role="tab"
            aria-selected={mode === 'lyrics'}
            onClick={() => onChangeMode('lyrics')}
            className={`px-3.5 py-1 rounded-full text-[12.5px] font-medium flex items-center gap-1.5 transition-colors ${
              mode === 'lyrics'
                ? 'bg-[var(--bg-surface-active)] text-[var(--text-primary)] shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <MessageSquareQuote size={13} />
            <span>Lyrics</span>
          </button>
        </div>

        <button
          onClick={onClose}
          aria-label="Close side panel"
          className="w-7 h-7 rounded-full hover:bg-[var(--bg-surface-hover)] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors"
        >
          <X size={16} />
        </button>
      </div>

      <div key={mode} className="flex-1 min-h-0 flex flex-col animate-pane-fade">
        {mode === 'queue' ? (
          <QueueBody
            currentTrack={currentTrack}
            isPlaying={isPlaying}
            playbackError={playbackError}
            manualQueue={manualQueue}
            upcomingContext={upcomingContext}
            contextName={contextName}
            onPlayQueueItem={onPlayQueueItem}
            onRemoveFromQueue={onRemoveFromQueue}
            onMoveQueueItem={onMoveQueueItem}
            onClearQueue={onClearQueue}
            onShuffleUpcoming={onShuffleUpcoming}
            onSaveQueueAsPlaylist={onSaveQueueAsPlaylist}
            onPlayContextItem={onPlayContextItem}
            onOpenAlbum={onOpenAlbum}
            onOpenArtist={onOpenArtist}
          />
        ) : (
          <LyricsBody
            track={currentTrack}
            timeStore={timeStore}
            onSeek={onSeek}
            compact
          />
        )}
      </div>
    </aside>
  );
}
