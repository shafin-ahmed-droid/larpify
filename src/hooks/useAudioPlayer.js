import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../utils/api';
import { coverUrl } from '../utils/format';
import {
  buildStreamUrl,
  getLarpifyMediaPlugin,
  isAndroidNative,
} from '../utils/platform';

function toCompactTrack(t) {
  if (!t) return null;
  return {
    id: t.id,
    title: t.title || 'Unknown Track',
    artist: t.artist || 'Local Artist',
    album: t.album || 'Unknown Album',
    coverId: t.coverId || null,
    duration: t.duration || 0,
    ...(t.cueStart != null ? { cueStart: t.cueStart } : {}),
    ...(t.cueEnd != null ? { cueEnd: t.cueEnd } : {}),
  };
}

let uidCounter = 1;
const makeUid = () => `q_${Date.now()}_${uidCounter++}`;

function describeMediaError(code) {
  switch (code) {
    case 1:
      return 'Playback was aborted before loading finished.';
    case 2:
      return 'Local stream could not be read from the server.';
    case 3:
      return 'Audio file appears corrupted or could not be decoded.';
    case 4:
      return 'Local audio file is missing or uses an unsupported format.';
    default:
      return 'This local file could not be played.';
  }
}

/**
 * Subscribe only progress/lyrics components to frequent currentTime ticks,
 * keeping App, HomeView, SongsView, and TrackTable free of 4x/sec re-renders.
 */
export function usePlaybackTime(timeStore) {
  const [time, setTime] = useState(() => timeStore.get());
  useEffect(() => {
    setTime(timeStore.get());
    return timeStore.subscribe(setTime);
  }, [timeStore]);
  return time;
}

export function useAudioPlayer({ trackMap, onPlayed } = {}) {
  const androidNative = isAndroidNative();
  const audioRef = useRef(null);
  const activeFilePathRef = useRef(null);
  const pendingSeekRef = useRef(null);
  const endingGuardRef = useRef(false);
  const nativeStartedRef = useRef(false);
  const trackMapRef = useRef(trackMap);
  trackMapRef.current = trackMap;
  const onPlayedRef = useRef(onPlayed);
  onPlayedRef.current = onPlayed;

  // Isolated lightweight time store so timeupdate never re-renders the whole app
  const currentTimeRef = useRef(0);
  const timeListenersRef = useRef(new Set());
  const timeStore = useMemo(
    () => ({
      get: () => currentTimeRef.current,
      set: (val) => {
        if (Math.abs(currentTimeRef.current - val) < 0.05 && val !== 0) return;
        currentTimeRef.current = val;
        timeListenersRef.current.forEach((fn) => fn(val));
      },
      subscribe: (fn) => {
        timeListenersRef.current.add(fn);
        return () => timeListenersRef.current.delete(fn);
      },
    }),
    []
  );

  const [currentTrack, setCurrentTrack] = useState(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [playbackError, setPlaybackError] = useState(null); // { trackId, title, filePath, message }
  const [volume, setVolumeState] = useState(() => {
    const fallback = androidNative ? '1' : '0.85';
    const saved = parseFloat(localStorage.getItem('larpify_volume') || fallback);
    return Number.isFinite(saved) ? Math.min(1, Math.max(0, saved)) : 0.85;
  });
  const [isMuted, setIsMuted] = useState(false);
  const [shuffle, setShuffleState] = useState(false);
  const [repeatMode, setRepeatMode] = useState('off'); // 'off' | 'all' | 'one'

  const [manualQueue, setManualQueue] = useState([]); // [{ uid, track }]
  const [contextTracks, setContextTracks] = useState([]);
  const [contextIndex, setContextIndex] = useState(-1);
  const [contextName, setContextName] = useState('');
  const [historyStack, setHistoryStack] = useState([]);

  const stateRef = useRef({});
  stateRef.current = {
    currentTrack,
    repeatMode,
    shuffle,
    manualQueue,
    contextTracks,
    contextIndex,
    contextName,
    volume,
    isMuted,
    isPlaying,
    playbackError,
  };

  const buildNativeQueuePayload = useCallback((overrides = {}) => {
    const s = stateRef.current;
    const mq = overrides.manualQueue ?? s.manualQueue;
    const ctx = overrides.contextTracks ?? s.contextTracks;
    const cIdx = overrides.contextIndex ?? s.contextIndex;
    const cName = overrides.contextName ?? s.contextName;
    const shuf = overrides.shuffle ?? s.shuffle;
    const rep = overrides.repeatMode ?? s.repeatMode;
    const vol = overrides.volume ?? s.volume;
    const mut = overrides.muted ?? s.isMuted;

    return {
      manualQueue: (mq || []).map((item) => ({
        uid: item.uid,
        track: toCompactTrack(item.track),
      })),
      contextTrackIds: (ctx || []).map((t) => t.id),
      contextIndex: cIdx,
      contextName: cName || '',
      shuffle: Boolean(shuf),
      repeatMode: rep || 'off',
      volume: vol,
      muted: Boolean(mut),
    };
  }, []);

  const syncNativeQueue = useCallback(
    (overrides = {}) => {
      if (!androidNative) return;
      getLarpifyMediaPlugin()
        .nativeSyncQueue(buildNativeQueuePayload(overrides))
        .catch(() => {});
    },
    [androidNative, buildNativeQueuePayload]
  );

  useEffect(() => {
    if (androidNative) return;
    const audio = new Audio();
    audio.preload = 'auto';
    audio.volume = volume;
    audioRef.current = audio;

    return () => {
      audio.pause();
      audio.src = '';
    };
  }, [androidNative]);

  useEffect(() => {
    if (!androidNative) return;
    const plugin = getLarpifyMediaPlugin();
    let cancelled = false;
    const handles = [];

    const applyNativeSnapshot = (snap) => {
      if (cancelled || !snap || typeof snap !== 'object') return;
      const map = trackMapRef.current;
      if (snap.active) {
        nativeStartedRef.current = true;
      }
      if (snap.trackId && snap.track) {
        const resolved = map?.get(snap.trackId) || snap.track;
        setCurrentTrack(resolved);
        setDuration(snap.duration || resolved.duration || 0);
      }
      if (typeof snap.isPlaying === 'boolean') {
        setIsPlaying(snap.isPlaying);
      }
      if (typeof snap.currentTime === 'number') {
        timeStore.set(snap.currentTime);
      }
      if (typeof snap.contextIndex === 'number') {
        setContextIndex(snap.contextIndex);
      }
      if (Array.isArray(snap.manualQueue)) {
        setManualQueue(
          snap.manualQueue
            .map((item) => ({
              uid: item.uid,
              track: map?.get(item.track?.id) || item.track,
            }))
            .filter((item) => item.track)
        );
      }
      if (Array.isArray(snap.recentlyPlayed)) {
        onPlayedRef.current?.(snap.recentlyPlayed);
      }
    };

    const register = async () => {
      try {
        const h1 = await plugin.addListener('nativeState', applyNativeSnapshot);
        const h2 = await plugin.addListener('nativePosition', (pos) => {
          if (cancelled || !pos) return;
          if (typeof pos.currentTime === 'number') timeStore.set(pos.currentTime);
          if (typeof pos.duration === 'number' && pos.duration > 0) {
            setDuration(pos.duration);
          }
        });
        const h3 = await plugin.addListener('nativeError', (err) => {
          if (cancelled || !err) return;
          setIsPlaying(false);
          setPlaybackError({
            trackId: err.trackId,
            title: err.title || 'Track',
            message: err.message || 'Local audio file could not be played.',
          });
        });
        if (cancelled) {
          h1?.remove?.();
          h2?.remove?.();
          h3?.remove?.();
        } else {
          handles.push(h1, h2, h3);
        }
      } catch {
        // ignore listener failure
      }
      plugin.nativeGetPlaybackState().then(applyNativeSnapshot).catch(() => {});
    };

    register();

    const handleVisibility = () => {
      if (!document.hidden) {
        plugin.nativeGetPlaybackState().then(applyNativeSnapshot).catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibility);
      handles.forEach((h) => h?.remove?.());
    };
  }, [androidNative, timeStore]);

  const clearPlaybackError = useCallback(() => {
    setPlaybackError(null);
  }, []);

  const handlePlayPromise = useCallback((promise, track) => {
    if (!promise) return;
    promise
      .then(() => {
        setIsPlaying(true);
        setPlaybackError(null);
      })
      .catch((err) => {
        if (err?.name === 'AbortError') return;
        setIsPlaying(false);
        if (err?.name === 'NotAllowedError') {
          setPlaybackError({
            trackId: track.id,
            title: track.title,
            filePath: track.filePath,
            message: 'Playback was blocked. Tap Play to start.',
          });
        }
      });
  }, []);

  const loadAndPlayTrack = useCallback(
    (track, { recordHistory = true, pushBackHistory = true, queueOverrides = null } = {}) => {
      if (!track) return;

      const prevTrack = stateRef.current.currentTrack;
      if (pushBackHistory && prevTrack && prevTrack.id !== track.id) {
        setHistoryStack((prev) => [prevTrack, ...prev].slice(0, 30));
      }

      if (androidNative) {
        nativeStartedRef.current = true;
        endingGuardRef.current = false;
        setPlaybackError(null);
        setCurrentTrack(track);
        timeStore.set(0);
        setDuration(track.duration || 0);
        setIsPlaying(true);

        const payload = {
          track: toCompactTrack(track),
          ...buildNativeQueuePayload(queueOverrides || {}),
        };
        getLarpifyMediaPlugin()
          .nativePlay(payload)
          .catch((err) => {
            setIsPlaying(false);
            setPlaybackError({
              trackId: track.id,
              title: track.title,
              filePath: track.filePath,
              message: err?.message || 'Local audio file could not be played.',
            });
          });
        return;
      }

      const audio = audioRef.current;
      if (!audio) return;

      endingGuardRef.current = false;
      setPlaybackError(null);
      setCurrentTrack(track);
      timeStore.set(0);
      setDuration(track.duration || 0);

      const startSec = track.cueStart != null ? track.cueStart : 0;
      const sameBackingFile =
        activeFilePathRef.current &&
        activeFilePathRef.current === track.filePath &&
        audio.readyState >= 1;

      if (sameBackingFile) {
        audio.currentTime = startSec;
        handlePlayPromise(audio.play(), track);
      } else {
        activeFilePathRef.current = track.filePath;
        pendingSeekRef.current = startSec > 0 ? startSec : null;
        audio.src = buildStreamUrl(track.id);
        handlePlayPromise(audio.play(), track);
      }

      if (recordHistory) {
        api
          .recordPlay(track.id)
          .then((res) => onPlayed?.(res.recentlyPlayed))
          .catch(() => {});
      }
    },
    [androidNative, buildNativeQueuePayload, onPlayed, handlePlayPromise, timeStore]
  );

  const retryCurrentTrack = useCallback(() => {
    const cur = stateRef.current.currentTrack;
    if (!cur) return;
    activeFilePathRef.current = null;
    loadAndPlayTrack(cur, { recordHistory: false, pushBackHistory: false });
  }, [loadAndPlayTrack]);

  const playTracks = useCallback(
    (tracks, startIndex = 0, name = 'Library', { forceShuffle = false } = {}) => {
      if (!tracks || tracks.length === 0) return;
      let list = [...tracks];
      let idx = Math.max(0, Math.min(startIndex, list.length - 1));
      let nextShuffle = stateRef.current.shuffle;
      if (forceShuffle) {
        setShuffleState(true);
        nextShuffle = true;
        const first = list[idx];
        const rest = list.filter((_, i) => i !== idx);
        for (let i = rest.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [rest[i], rest[j]] = [rest[j], rest[i]];
        }
        list = [first, ...rest];
        idx = 0;
      }
      setContextTracks(list);
      setContextIndex(idx);
      setContextName(name);
      loadAndPlayTrack(list[idx], {
        queueOverrides: {
          contextTracks: list,
          contextIndex: idx,
          contextName: name,
          shuffle: nextShuffle,
        },
      });
    },
    [loadAndPlayTrack]
  );

  const next = useCallback(
    (fromAutoEnd = false) => {
      if (androidNative && !fromAutoEnd && nativeStartedRef.current) {
        getLarpifyMediaPlugin().nativeNext().catch(() => {});
        return;
      }
      const {
        currentTrack: cur,
        repeatMode: rep,
        shuffle: shuf,
        manualQueue: mq,
        contextTracks: ctx,
        contextIndex: cIdx,
      } = stateRef.current;

      const audio = audioRef.current;

      if (fromAutoEnd && rep === 'one' && cur && audio) {
        endingGuardRef.current = false;
        audio.currentTime = cur.cueStart ?? 0;
        handlePlayPromise(audio.play(), cur);
        return;
      }

      if (mq.length > 0) {
        const [first, ...rest] = mq;
        setManualQueue(rest);
        loadAndPlayTrack(first.track, { queueOverrides: { manualQueue: rest } });
        return;
      }

      if (ctx.length === 0) {
        setIsPlaying(false);
        return;
      }

      if (shuf && ctx.length > 1) {
        let randIdx = Math.floor(Math.random() * ctx.length);
        if (randIdx === cIdx) randIdx = (cIdx + 1) % ctx.length;
        setContextIndex(randIdx);
        loadAndPlayTrack(ctx[randIdx], { queueOverrides: { contextIndex: randIdx } });
        return;
      }

      const nextIdx = cIdx + 1;
      if (nextIdx < ctx.length) {
        setContextIndex(nextIdx);
        loadAndPlayTrack(ctx[nextIdx], { queueOverrides: { contextIndex: nextIdx } });
      } else if (rep === 'all' && ctx.length > 0) {
        setContextIndex(0);
        loadAndPlayTrack(ctx[0], { queueOverrides: { contextIndex: 0 } });
      } else {
        if (audio) audio.pause();
        setIsPlaying(false);
      }
    },
    [androidNative, loadAndPlayTrack, handlePlayPromise]
  );

  const prev = useCallback(() => {
    if (androidNative && nativeStartedRef.current) {
      getLarpifyMediaPlugin().nativePrev().catch(() => {});
      return;
    }
    const audio = audioRef.current;
    const cur = stateRef.current.currentTrack;
    if (!cur || !audio) return;

    const startSec = cur.cueStart ?? 0;
    const elapsed = audio.currentTime - startSec;
    if (elapsed > 3) {
      audio.currentTime = startSec;
      timeStore.set(0);
      return;
    }

    if (historyStack.length > 0) {
      const [prevTrack, ...rest] = historyStack;
      setHistoryStack(rest);
      const foundIdx = stateRef.current.contextTracks.findIndex(
        (t) => t.id === prevTrack.id
      );
      if (foundIdx >= 0) setContextIndex(foundIdx);
      loadAndPlayTrack(prevTrack, { pushBackHistory: false });
      return;
    }

    const ctx = stateRef.current.contextTracks;
    const idx = stateRef.current.contextIndex;
    if (ctx.length > 0 && idx > 0) {
      setContextIndex(idx - 1);
      loadAndPlayTrack(ctx[idx - 1], { pushBackHistory: false });
    } else {
      audio.currentTime = startSec;
      timeStore.set(0);
    }
  }, [androidNative, historyStack, loadAndPlayTrack, timeStore]);

  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;

    const handleLoadedMetadata = () => {
      if (pendingSeekRef.current != null) {
        audio.currentTime = pendingSeekRef.current;
        pendingSeekRef.current = null;
      }
      const cur = stateRef.current.currentTrack;
      if (cur && !cur.duration && Number.isFinite(audio.duration)) {
        setDuration(audio.duration);
      }
    };

    const handleTimeUpdate = () => {
      const cur = stateRef.current.currentTrack;
      if (!cur) return;
      const baseStart = cur.cueStart ?? 0;
      const relTime = Math.max(0, audio.currentTime - baseStart);
      timeStore.set(relTime);

      if (cur.cueEnd != null && !endingGuardRef.current) {
        if (audio.currentTime >= cur.cueEnd - 0.12) {
          endingGuardRef.current = true;
          next(true);
        }
      }
    };

    const handleEnded = () => {
      if (!endingGuardRef.current) {
        endingGuardRef.current = true;
        next(true);
      }
    };

    const handlePlay = () => setIsPlaying(true);
    const handlePause = () => setIsPlaying(false);

    const handleError = async () => {
      const cur = stateRef.current.currentTrack;
      if (!cur) return;
      activeFilePathRef.current = null;
      setIsPlaying(false);

      let message = describeMediaError(audio.error?.code);
      try {
        const probe = await fetch(buildStreamUrl(cur.id), {
          headers: { Range: 'bytes=0-0' },
        });
        if (!probe.ok) {
          const data = await probe.json().catch(() => null);
          if (data?.error) {
            message =
              probe.status === 404
                ? 'Local audio file was moved or deleted from disk.'
                : data.error;
          }
        }
      } catch {
        // Keep media error description
      }

      setPlaybackError({
        trackId: cur.id,
        title: cur.title,
        filePath: cur.filePath,
        message,
      });
    };

    audio.addEventListener('loadedmetadata', handleLoadedMetadata);
    audio.addEventListener('timeupdate', handleTimeUpdate);
    audio.addEventListener('ended', handleEnded);
    audio.addEventListener('play', handlePlay);
    audio.addEventListener('pause', handlePause);
    audio.addEventListener('error', handleError);

    return () => {
      audio.removeEventListener('loadedmetadata', handleLoadedMetadata);
      audio.removeEventListener('timeupdate', handleTimeUpdate);
      audio.removeEventListener('ended', handleEnded);
      audio.removeEventListener('play', handlePlay);
      audio.removeEventListener('pause', handlePause);
      audio.removeEventListener('error', handleError);
    };
  }, [next, timeStore]);

  useEffect(() => {
    if (androidNative || !('mediaSession' in navigator) || !currentTrack) return;
    const art = coverUrl(currentTrack.coverId);
    navigator.mediaSession.metadata = new MediaMetadata({
      title: currentTrack.title,
      artist: currentTrack.artist,
      album: currentTrack.album,
      artwork: art ? [{ src: art, sizes: '512x512', type: 'image/jpeg' }] : [],
    });
    navigator.mediaSession.setActionHandler('play', () => audioRef.current?.play());
    navigator.mediaSession.setActionHandler('pause', () => audioRef.current?.pause());
    navigator.mediaSession.setActionHandler('previoustrack', () => prev());
    navigator.mediaSession.setActionHandler('nexttrack', () => next(false));
  }, [androidNative, currentTrack, next, prev]);

  const togglePlay = useCallback(() => {
    const cur = stateRef.current.currentTrack;
    if (!cur) return;

    if (androidNative) {
      if (playbackError && playbackError.trackId === cur.id) {
        retryCurrentTrack();
        return;
      }
      if (!nativeStartedRef.current) {
        loadAndPlayTrack(cur, { recordHistory: false, pushBackHistory: false });
        return;
      }
      const plugin = getLarpifyMediaPlugin();
      if (stateRef.current.isPlaying) {
        plugin.nativePause().catch(() => {});
      } else {
        plugin.nativeResume().catch(() => {});
      }
      return;
    }

    const audio = audioRef.current;
    if (!audio) return;
    if (audio.paused) {
      if (playbackError && playbackError.trackId === cur.id) {
        retryCurrentTrack();
      } else {
        handlePlayPromise(audio.play(), cur);
      }
    } else {
      audio.pause();
    }
  }, [androidNative, playbackError, retryCurrentTrack, handlePlayPromise, loadAndPlayTrack]);

  const seek = useCallback(
    (seconds) => {
      const cur = stateRef.current.currentTrack;
      if (!cur) return;
      if (androidNative) {
        const maxDur = duration || cur.duration || 0;
        const clamped = Math.max(0, maxDur > 0 ? Math.min(seconds, maxDur) : seconds);
        timeStore.set(clamped);
        getLarpifyMediaPlugin().nativeSeek({ seconds: clamped }).catch(() => {});
        return;
      }
      const audio = audioRef.current;
      if (!audio) return;
      const baseStart = cur.cueStart ?? 0;
      const maxDur = cur.duration || audio.duration || 0;
      const clamped = Math.max(0, Math.min(seconds, maxDur));
      audio.currentTime = baseStart + clamped;
      timeStore.set(clamped);
    },
    [androidNative, duration, timeStore]
  );

  const setVolume = useCallback(
    (val) => {
      const clamped = Math.min(1, Math.max(0, val));
      setVolumeState(clamped);
      setIsMuted(clamped === 0);
      localStorage.setItem('larpify_volume', String(clamped));
      if (androidNative) {
        getLarpifyMediaPlugin()
          .nativeSetVolume({ volume: clamped, muted: clamped === 0 })
          .catch(() => {});
      } else if (audioRef.current) {
        audioRef.current.volume = clamped;
        audioRef.current.muted = clamped === 0;
      }
    },
    [androidNative]
  );

  const toggleMute = useCallback(() => {
    const nextMuted = !stateRef.current.isMuted;
    setIsMuted(nextMuted);
    if (androidNative) {
      getLarpifyMediaPlugin()
        .nativeSetVolume({ volume: stateRef.current.volume, muted: nextMuted })
        .catch(() => {});
    } else if (audioRef.current) {
      audioRef.current.muted = nextMuted;
    }
  }, [androidNative]);

  const setShuffle = useCallback(
    (updater) => {
      const nextVal =
        typeof updater === 'function' ? updater(stateRef.current.shuffle) : Boolean(updater);
      setShuffleState(nextVal);
      syncNativeQueue({ shuffle: nextVal });
    },
    [syncNativeQueue]
  );

  const toggleRepeat = useCallback(() => {
    const prevMode = stateRef.current.repeatMode;
    const nextMode = prevMode === 'off' ? 'all' : prevMode === 'all' ? 'one' : 'off';
    setRepeatMode(nextMode);
    syncNativeQueue({ repeatMode: nextMode });
  }, [syncNativeQueue]);

  const playNext = useCallback(
    (track) => {
      if (!track) return;
      const nextMq = [{ uid: makeUid(), track }, ...stateRef.current.manualQueue];
      setManualQueue(nextMq);
      syncNativeQueue({ manualQueue: nextMq });
    },
    [syncNativeQueue]
  );

  const addToQueue = useCallback(
    (track) => {
      if (!track) return;
      const nextMq = [...stateRef.current.manualQueue, { uid: makeUid(), track }];
      setManualQueue(nextMq);
      syncNativeQueue({ manualQueue: nextMq });
    },
    [syncNativeQueue]
  );

  const removeFromQueue = useCallback(
    (uid) => {
      const nextMq = stateRef.current.manualQueue.filter((item) => item.uid !== uid);
      setManualQueue(nextMq);
      syncNativeQueue({ manualQueue: nextMq });
    },
    [syncNativeQueue]
  );

  const moveQueueItem = useCallback(
    (uid, direction) => {
      const prev = stateRef.current.manualQueue;
      const idx = prev.findIndex((i) => i.uid === uid);
      if (idx < 0) return;
      const target = idx + direction;
      if (target < 0 || target >= prev.length) return;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      setManualQueue(copy);
      syncNativeQueue({ manualQueue: copy });
    },
    [syncNativeQueue]
  );

  const clearQueue = useCallback(() => {
    setManualQueue([]);
    syncNativeQueue({ manualQueue: [] });
  }, [syncNativeQueue]);

  const shuffleUpcoming = useCallback(() => {
    const prev = stateRef.current.manualQueue;
    if (prev.length < 2) return;
    const copy = [...prev];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    setManualQueue(copy);
    syncNativeQueue({ manualQueue: copy });
  }, [syncNativeQueue]);

  const playQueueItem = useCallback(
    (uid) => {
      const mq = stateRef.current.manualQueue;
      const idx = mq.findIndex((i) => i.uid === uid);
      if (idx < 0) return;
      const picked = mq[idx];
      const rest = mq.slice(idx + 1);
      setManualQueue(rest);
      loadAndPlayTrack(picked.track, { queueOverrides: { manualQueue: rest } });
    },
    [loadAndPlayTrack]
  );

  const playContextItem = useCallback(
    (index) => {
      const ctx = stateRef.current.contextTracks;
      if (index < 0 || index >= ctx.length) return;
      setContextIndex(index);
      loadAndPlayTrack(ctx[index], { queueOverrides: { contextIndex: index } });
    },
    [loadAndPlayTrack]
  );

  const upcomingContext = useMemo(() => {
    if (contextIndex < 0 || contextIndex >= contextTracks.length - 1) return [];
    return contextTracks
      .slice(contextIndex + 1)
      .map((track, offset) => ({ track, contextIdx: contextIndex + 1 + offset }));
  }, [contextTracks, contextIndex]);

  return {
    currentTrack,
    isPlaying,
    timeStore,
    duration,
    playbackError,
    volume,
    isMuted,
    shuffle,
    repeatMode,
    manualQueue,
    upcomingContext,
    contextName,
    playTracks,
    togglePlay,
    next: () => next(false),
    prev,
    seek,
    setVolume,
    toggleMute,
    setShuffle,
    toggleRepeat,
    playNext,
    addToQueue,
    removeFromQueue,
    moveQueueItem,
    clearQueue,
    shuffleUpcoming,
    playQueueItem,
    playContextItem,
    clearPlaybackError,
    retryCurrentTrack,
  };
}
