import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../utils/api';
import { coverUrl } from '../utils/format';
import { buildStreamUrl } from '../utils/platform';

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

export function useAudioPlayer({ onPlayed } = {}) {
  const audioRef = useRef(null);
  const activeFilePathRef = useRef(null);
  const pendingSeekRef = useRef(null);
  const endingGuardRef = useRef(false);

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
    const saved = parseFloat(localStorage.getItem('larpify_volume') || '0.85');
    return Number.isFinite(saved) ? Math.min(1, Math.max(0, saved)) : 0.85;
  });
  const [isMuted, setIsMuted] = useState(false);
  const [shuffle, setShuffle] = useState(false);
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
    isPlaying,
  };

  useEffect(() => {
    const audio = new Audio();
    audio.preload = 'auto';
    audio.volume = volume;
    audioRef.current = audio;

    return () => {
      audio.pause();
      audio.src = '';
    };
  }, []);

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
    (track, { recordHistory = true, pushBackHistory = true } = {}) => {
      const audio = audioRef.current;
      if (!audio || !track) return;

      const prevTrack = stateRef.current.currentTrack;
      if (pushBackHistory && prevTrack && prevTrack.id !== track.id) {
        setHistoryStack((prev) => [prevTrack, ...prev].slice(0, 30));
      }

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
    [onPlayed, handlePlayPromise, timeStore]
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
      if (forceShuffle) {
        setShuffle(true);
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
      loadAndPlayTrack(list[idx]);
    },
    [loadAndPlayTrack]
  );

  const next = useCallback(
    (fromAutoEnd = false) => {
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
        loadAndPlayTrack(first.track);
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
        loadAndPlayTrack(ctx[randIdx]);
        return;
      }

      const nextIdx = cIdx + 1;
      if (nextIdx < ctx.length) {
        setContextIndex(nextIdx);
        loadAndPlayTrack(ctx[nextIdx]);
      } else if (rep === 'all' && ctx.length > 0) {
        setContextIndex(0);
        loadAndPlayTrack(ctx[0]);
      } else {
        if (audio) audio.pause();
        setIsPlaying(false);
      }
    },
    [loadAndPlayTrack, handlePlayPromise]
  );

  const prev = useCallback(() => {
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
  }, [historyStack, loadAndPlayTrack, timeStore]);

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
    if (!('mediaSession' in navigator) || !currentTrack) return;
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
  }, [currentTrack, next, prev]);

  const togglePlay = useCallback(() => {
    const audio = audioRef.current;
    const cur = stateRef.current.currentTrack;
    if (!audio || !cur) return;
    if (audio.paused) {
      if (playbackError && playbackError.trackId === cur.id) {
        retryCurrentTrack();
      } else {
        handlePlayPromise(audio.play(), cur);
      }
    } else {
      audio.pause();
    }
  }, [playbackError, retryCurrentTrack, handlePlayPromise]);

  const seek = useCallback(
    (seconds) => {
      const audio = audioRef.current;
      const cur = stateRef.current.currentTrack;
      if (!audio || !cur) return;
      const baseStart = cur.cueStart ?? 0;
      const maxDur = cur.duration || audio.duration || 0;
      const clamped = Math.max(0, Math.min(seconds, maxDur));
      audio.currentTime = baseStart + clamped;
      timeStore.set(clamped);
    },
    [timeStore]
  );

  const setVolume = useCallback((val) => {
    const clamped = Math.min(1, Math.max(0, val));
    setVolumeState(clamped);
    setIsMuted(clamped === 0);
    localStorage.setItem('larpify_volume', String(clamped));
    if (audioRef.current) {
      audioRef.current.volume = clamped;
      audioRef.current.muted = clamped === 0;
    }
  }, []);

  const toggleMute = useCallback(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const nextMuted = !isMuted;
    setIsMuted(nextMuted);
    audio.muted = nextMuted;
  }, [isMuted]);

  const toggleRepeat = useCallback(() => {
    setRepeatMode((prevMode) =>
      prevMode === 'off' ? 'all' : prevMode === 'all' ? 'one' : 'off'
    );
  }, []);

  const playNext = useCallback((track) => {
    if (!track) return;
    setManualQueue((prev) => [{ uid: makeUid(), track }, ...prev]);
  }, []);

  const addToQueue = useCallback((track) => {
    if (!track) return;
    setManualQueue((prev) => [...prev, { uid: makeUid(), track }]);
  }, []);

  const removeFromQueue = useCallback((uid) => {
    setManualQueue((prev) => prev.filter((item) => item.uid !== uid));
  }, []);

  const moveQueueItem = useCallback((uid, direction) => {
    setManualQueue((prev) => {
      const idx = prev.findIndex((i) => i.uid === uid);
      if (idx < 0) return prev;
      const target = idx + direction;
      if (target < 0 || target >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(target, 0, item);
      return copy;
    });
  }, []);

  const clearQueue = useCallback(() => {
    setManualQueue([]);
  }, []);

  const shuffleUpcoming = useCallback(() => {
    setManualQueue((prev) => {
      if (prev.length < 2) return prev;
      const copy = [...prev];
      for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
      }
      return copy;
    });
  }, []);

  const playQueueItem = useCallback(
    (uid) => {
      const idx = manualQueue.findIndex((i) => i.uid === uid);
      if (idx < 0) return;
      const picked = manualQueue[idx];
      setManualQueue((prev) => prev.slice(idx + 1));
      loadAndPlayTrack(picked.track);
    },
    [manualQueue, loadAndPlayTrack]
  );

  const playContextItem = useCallback(
    (index) => {
      if (index < 0 || index >= contextTracks.length) return;
      setContextIndex(index);
      loadAndPlayTrack(contextTracks[index]);
    },
    [contextTracks, loadAndPlayTrack]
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
