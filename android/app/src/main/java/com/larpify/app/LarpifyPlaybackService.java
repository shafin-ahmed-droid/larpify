package com.larpify.app;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.content.res.AssetFileDescriptor;
import android.graphics.Bitmap;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.support.v4.media.MediaMetadataCompat;
import android.support.v4.media.session.MediaSessionCompat;
import android.support.v4.media.session.PlaybackStateCompat;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import androidx.media.app.NotificationCompat.MediaStyle;
import androidx.media.session.MediaButtonReceiver;
import com.larpify.app.LarpifyMediaBridge.PlayCommand;
import com.larpify.app.LarpifyMediaBridge.QueueEntry;
import com.larpify.app.LarpifyMediaBridge.TrackInfo;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Foreground MediaPlaybackService managing native Android AudioPlayer,
 * MediaSessionCompat (lock screen & Bluetooth/headset controls), AudioFocus,
 * and MediaStyle notification bar controls.
 */
public class LarpifyPlaybackService extends Service {
    public static final String CHANNEL_ID = "larpify_playback";
    public static final int NOTIFICATION_ID = 4107;

    public static final String ACTION_SYNC_AND_PLAY = "com.larpify.app.ACTION_SYNC_AND_PLAY";
    public static final String ACTION_PLAY_PAUSE = "com.larpify.app.ACTION_PLAY_PAUSE";
    public static final String ACTION_PLAY = "com.larpify.app.ACTION_PLAY";
    public static final String ACTION_PAUSE = "com.larpify.app.ACTION_PAUSE";
    public static final String ACTION_NEXT = "com.larpify.app.ACTION_NEXT";
    public static final String ACTION_PREV = "com.larpify.app.ACTION_PREV";
    public static final String ACTION_STOP = "com.larpify.app.ACTION_STOP";

    private static volatile LarpifyPlaybackService instance;

    public static LarpifyPlaybackService getInstance() {
        return instance;
    }

    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final ExecutorService bgExecutor = Executors.newSingleThreadExecutor();
    private final Random random = new Random();

    private MediaSessionCompat mediaSession;
    private NotificationManager notificationManager;
    private AudioManager audioManager;
    private AudioFocusRequest audioFocusRequest;
    private MediaPlayer mediaPlayer;

    private final List<QueueEntry> manualQueue = new ArrayList<>();
    private final List<String> contextTrackIds = new ArrayList<>();
    private final Map<String, TrackInfo> extraTracks = new HashMap<>();
    private final List<String> historyIds = new ArrayList<>();

    private TrackInfo currentTrack;
    private String contextName = "";
    private int contextIndex = -1;
    private boolean shuffle = false;
    private String repeatMode = "off";

    private boolean isPlaying = false;
    private boolean isPrepared = false;
    private boolean foregroundStarted = false;
    private int loadGeneration = 0;

    private double currentSec = 0;
    private double durationSec = 0;
    private float userVolume = 1.0f;
    private boolean muted = false;
    private boolean ducked = false;
    private boolean resumeOnFocusGain = false;

    private String loadedCoverId = null;
    private Bitmap loadedCoverBitmap = null;
    private JSONArray lastRecentlyPlayed = null;

    private final AudioManager.OnAudioFocusChangeListener focusListener = focusChange -> {
        if (focusChange == AudioManager.AUDIOFOCUS_LOSS) {
            resumeOnFocusGain = false;
            ducked = false;
            pausePlayback(false);
        } else if (focusChange == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) {
            if (isPlaying) {
                resumeOnFocusGain = true;
                pausePlayback(true);
            }
        } else if (focusChange == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK) {
            ducked = true;
            applyVolume();
        } else if (focusChange == AudioManager.AUDIOFOCUS_GAIN) {
            ducked = false;
            applyVolume();
            if (resumeOnFocusGain) {
                resumeOnFocusGain = false;
                resumePlayback();
            }
        }
    };

    private final BroadcastReceiver noisyReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            if (AudioManager.ACTION_AUDIO_BECOMING_NOISY.equals(intent.getAction())) {
                if (isPlaying) {
                    pausePlayback(false);
                }
            }
        }
    };

    private final Runnable progressTicker = new Runnable() {
        @Override
        public void run() {
            if (!isPlaying) return;
            MediaPlayer mp = mediaPlayer;
            if (mp != null && isPrepared) {
                try {
                    int posMs = mp.getCurrentPosition();
                    TrackInfo cur = currentTrack;
                    double baseStart = cur != null && cur.cueStart != null ? cur.cueStart : 0.0;
                    double absSec = posMs / 1000.0;
                    currentSec = Math.max(0.0, absSec - baseStart);

                    if (cur != null && cur.cueEnd != null && absSec >= cur.cueEnd - 0.12) {
                        handleNext(true);
                        return;
                    }

                    if (cur != null) {
                        LarpifyMediaBridge.emitPosition(cur.id, currentSec, durationSec);
                    }
                } catch (IllegalStateException ignored) {
                }
            }
            mainHandler.postDelayed(this, 500);
        }
    };

    @Override
    public void onCreate() {
        super.onCreate();
        instance = this;
        notificationManager = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        audioManager = (AudioManager) getSystemService(Context.AUDIO_SERVICE);
        createNotificationChannel();

        mediaSession = new MediaSessionCompat(this, "LarpifyMediaSession");
        mediaSession.setCallback(new MediaSessionCompat.Callback() {
            @Override
            public void onPlay() {
                resumePlayback();
            }

            @Override
            public void onPause() {
                pausePlayback(false);
            }

            @Override
            public void onSkipToNext() {
                handleNext(false);
            }

            @Override
            public void onSkipToPrevious() {
                handlePrev();
            }

            @Override
            public void onSeekTo(long posMs) {
                seekToSeconds(posMs / 1000.0);
            }

            @Override
            public void onStop() {
                handleStop();
            }
        });
        mediaSession.setSessionActivity(buildContentPendingIntent());

        IntentFilter noisyFilter = new IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY);
        ContextCompat.registerReceiver(this, noisyReceiver, noisyFilter, ContextCompat.RECEIVER_NOT_EXPORTED);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null) {
            if (currentTrack == null) {
                stopSelf();
            }
            return START_NOT_STICKY;
        }

        if (Intent.ACTION_MEDIA_BUTTON.equals(intent.getAction())) {
            MediaButtonReceiver.handleIntent(mediaSession, intent);
            return START_NOT_STICKY;
        }

        String action = intent.getAction();
        if (ACTION_STOP.equals(action)) {
            handleStop();
            return START_NOT_STICKY;
        }

        if (ACTION_SYNC_AND_PLAY.equals(action)) {
            PlayCommand cmd = LarpifyMediaBridge.consumePendingPlayCommand();
            if (cmd != null) {
                applyQueueCommand(cmd);
                if (cmd.track != null) {
                    TrackInfo prev = currentTrack;
                    if (prev != null && !prev.id.equals(cmd.track.id)) {
                        pushHistory(prev.id);
                    }
                    ensureForegroundForCommand();
                    loadAndPlay(cmd.track, true);
                    return START_NOT_STICKY;
                }
            }
            ensureForegroundForCommand();
            return START_NOT_STICKY;
        }

        ensureForegroundForCommand();

        if (ACTION_PLAY_PAUSE.equals(action)) {
            if (isPlaying) {
                pausePlayback(false);
            } else {
                resumeAfterRestartIfNeeded();
            }
        } else if (ACTION_PLAY.equals(action)) {
            resumeAfterRestartIfNeeded();
        } else if (ACTION_PAUSE.equals(action)) {
            pausePlayback(false);
        } else if (ACTION_NEXT.equals(action)) {
            handleNext(false);
        } else if (ACTION_PREV.equals(action)) {
            handlePrev();
        }

        return START_NOT_STICKY;
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public void onDestroy() {
        instance = null;
        mainHandler.removeCallbacks(progressTicker);
        try {
            unregisterReceiver(noisyReceiver);
        } catch (Exception ignored) {
        }
        releaseMediaPlayer();
        abandonAudioFocus();
        if (mediaSession != null) {
            mediaSession.setActive(false);
            mediaSession.release();
        }
        bgExecutor.shutdownNow();
        super.onDestroy();
    }

    public void syncQueueOnly(PlayCommand cmd) {
        mainHandler.post(() -> {
            applyQueueCommand(cmd);
            emitSnapshot();
        });
    }

    public void resumePlayback() {
        mainHandler.post(() -> {
            if (currentTrack == null) return;
            resumeOnFocusGain = false;
            if (!requestAudioFocus()) return;

            if (isPrepared && mediaPlayer != null) {
                try {
                    mediaPlayer.start();
                    isPlaying = true;
                    mediaSession.setActive(true);
                    startTicker();
                    updateSessionAndNotification();
                    emitSnapshot();
                    return;
                } catch (IllegalStateException ignored) {
                }
            }
            loadAndPlay(currentTrack, false);
        });
    }

    public void pausePlayback(boolean transientLoss) {
        mainHandler.post(() -> {
            if (!transientLoss) {
                resumeOnFocusGain = false;
            }
            isPlaying = false;
            mainHandler.removeCallbacks(progressTicker);
            if (mediaPlayer != null && isPrepared) {
                try {
                    if (mediaPlayer.isPlaying()) {
                        updateCurrentSecFromPlayer();
                        mediaPlayer.pause();
                    }
                } catch (IllegalStateException ignored) {
                }
            }
            updateSessionAndNotification();
            emitSnapshot();
        });
    }

    public void togglePlayPause() {
        mainHandler.post(() -> {
            if (isPlaying) {
                pausePlayback(false);
            } else {
                resumePlayback();
            }
        });
    }

    public void seekToSeconds(double seconds) {
        mainHandler.post(() -> {
            if (currentTrack == null) return;
            double maxDur = durationSec > 0 ? durationSec : currentTrack.duration;
            double clamped = Math.max(0.0, maxDur > 0 ? Math.min(seconds, maxDur) : seconds);
            currentSec = clamped;

            if (mediaPlayer != null && isPrepared) {
                double baseStart = currentTrack.cueStart != null ? currentTrack.cueStart : 0.0;
                long targetMs = Math.round((baseStart + clamped) * 1000.0);
                try {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        mediaPlayer.seekTo(targetMs, MediaPlayer.SEEK_CLOSEST);
                    } else {
                        mediaPlayer.seekTo((int) targetMs);
                    }
                } catch (IllegalStateException ignored) {
                }
            }

            updatePlaybackState();
            LarpifyMediaBridge.emitPosition(currentTrack.id, currentSec, durationSec);
            emitSnapshot();
        });
    }

    public void setVolumeAndMute(float volume, boolean isMuted) {
        mainHandler.post(() -> {
            userVolume = Math.max(0.0f, Math.min(1.0f, volume));
            muted = isMuted;
            applyVolume();
        });
    }

    public void skipNext() {
        mainHandler.post(() -> handleNext(false));
    }

    public void skipPrev() {
        mainHandler.post(this::handlePrev);
    }

    public JSONObject getSnapshotJson() {
        JSONObject obj = new JSONObject();
        try {
            obj.put("active", currentTrack != null);
            obj.put("trackId", currentTrack != null ? currentTrack.id : JSONObject.NULL);
            obj.put("track", currentTrack != null ? currentTrack.toJson() : JSONObject.NULL);
            obj.put("isPlaying", isPlaying);
            obj.put("currentTime", currentSec);
            obj.put("duration", durationSec);
            obj.put("contextIndex", contextIndex);
            obj.put("contextName", contextName != null ? contextName : "");
            obj.put("shuffle", shuffle);
            obj.put("repeatMode", repeatMode);

            JSONArray mqArr = new JSONArray();
            for (QueueEntry e : manualQueue) {
                JSONObject item = new JSONObject();
                item.put("uid", e.uid);
                item.put("track", e.track.toJson());
                mqArr.put(item);
            }
            obj.put("manualQueue", mqArr);
            if (lastRecentlyPlayed != null) {
                obj.put("recentlyPlayed", lastRecentlyPlayed);
            }
        } catch (Exception ignored) {
        }
        return obj;
    }

    private void applyQueueCommand(PlayCommand cmd) {
        if (cmd.manualQueue != null) {
            manualQueue.clear();
            manualQueue.addAll(cmd.manualQueue);
        }
        if (cmd.contextTrackIds != null) {
            contextTrackIds.clear();
            contextTrackIds.addAll(cmd.contextTrackIds);
        }
        if (cmd.extraTracks != null) {
            extraTracks.putAll(cmd.extraTracks);
        }
        if (cmd.contextName != null) {
            contextName = cmd.contextName;
        }
        contextIndex = cmd.contextIndex;
        shuffle = cmd.shuffle;
        repeatMode = cmd.repeatMode != null ? cmd.repeatMode : "off";
        userVolume = cmd.volume;
        muted = cmd.muted;
        applyVolume();
    }

    private void loadAndPlay(TrackInfo track, boolean recordHistory) {
        if (track == null) return;
        loadGeneration++;
        final int gen = loadGeneration;

        currentTrack = track;
        currentSec = 0;
        durationSec = track.duration > 0 ? track.duration : 0;
        isPrepared = false;
        isPlaying = true;
        resumeOnFocusGain = false;

        mainHandler.removeCallbacks(progressTicker);
        releaseMediaPlayer();

        if (!requestAudioFocus()) {
            isPlaying = false;
            updateSessionAndNotification();
            emitSnapshot();
            return;
        }

        LocalMediaHttpServer srv = LarpifyMediaBridge.getServer();
        LocalMediaHttpServer.TrackTarget target = srv != null ? srv.getTrackTarget(track.id) : null;
        if (target == null || target.uri == null) {
            isPlaying = false;
            updateSessionAndNotification();
            emitSnapshot();
            LarpifyMediaBridge.emitError(track.id, track.title, "Audio file not found on device.");
            return;
        }

        mediaSession.setActive(true);
        loadCoverArtAsync(track.coverId);
        updateSessionAndNotification();
        emitSnapshot();

        if (recordHistory) {
            recordPlayAsync(track.id);
        }

        MediaPlayer mp = new MediaPlayer();
        mediaPlayer = mp;
        mp.setWakeMode(getApplicationContext(), PowerManager.PARTIAL_WAKE_LOCK);
        mp.setAudioAttributes(
            new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                .build()
        );
        applyVolumeOnPlayer(mp);

        mp.setOnPreparedListener(preparedPlayer -> {
            if (gen != loadGeneration) return;
            isPrepared = true;

            if (track.cueEnd != null && track.cueStart != null) {
                durationSec = Math.max(0.0, track.cueEnd - track.cueStart);
            } else if (durationSec <= 0) {
                int rawDurMs = preparedPlayer.getDuration();
                if (rawDurMs > 0) durationSec = rawDurMs / 1000.0;
            }

            if (track.cueStart != null && track.cueStart > 0) {
                long startMs = Math.round(track.cueStart * 1000.0);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    preparedPlayer.seekTo(startMs, MediaPlayer.SEEK_CLOSEST);
                } else {
                    preparedPlayer.seekTo((int) startMs);
                }
            }

            if (isPlaying) {
                preparedPlayer.start();
                startTicker();
            }
            updateMetadata();
            updatePlaybackState();
            emitSnapshot();
        });

        mp.setOnCompletionListener(completedPlayer -> {
            if (gen != loadGeneration) return;
            handleNext(true);
        });

        mp.setOnErrorListener((errPlayer, what, extra) -> {
            if (gen != loadGeneration) return true;
            isPlaying = false;
            isPrepared = false;
            mainHandler.removeCallbacks(progressTicker);
            updateSessionAndNotification();
            emitSnapshot();
            LarpifyMediaBridge.emitError(track.id, track.title, "Audio file appears corrupted or unsupported on this device.");
            return true;
        });

        try {
            AssetFileDescriptor afd = getContentResolver().openAssetFileDescriptor(target.uri, "r");
            if (afd != null) {
                try {
                    mp.setDataSource(afd.getFileDescriptor(), afd.getStartOffset(), afd.getLength());
                } finally {
                    afd.close();
                }
            } else {
                mp.setDataSource(getApplicationContext(), target.uri);
            }
            mp.prepareAsync();
        } catch (Exception e) {
            try {
                mp.reset();
                mp.setDataSource(getApplicationContext(), target.uri);
                mp.prepareAsync();
            } catch (Exception inner) {
                isPlaying = false;
                isPrepared = false;
                updateSessionAndNotification();
                emitSnapshot();
                LarpifyMediaBridge.emitError(track.id, track.title, "Local audio file could not be opened.");
            }
        }
    }

    private void handleNext(boolean fromAutoEnd) {
        if (fromAutoEnd && "one".equals(repeatMode) && currentTrack != null) {
            seekToSeconds(0);
            resumePlayback();
            return;
        }

        if (!manualQueue.isEmpty()) {
            QueueEntry first = manualQueue.remove(0);
            if (currentTrack != null && !currentTrack.id.equals(first.track.id)) {
                pushHistory(currentTrack.id);
            }
            loadAndPlay(first.track, true);
            return;
        }

        if (contextTrackIds.isEmpty()) {
            pausePlayback(false);
            return;
        }

        int targetIdx = -1;
        if (shuffle && contextTrackIds.size() > 1) {
            targetIdx = random.nextInt(contextTrackIds.size());
            if (targetIdx == contextIndex) {
                targetIdx = (contextIndex + 1) % contextTrackIds.size();
            }
        } else if (contextIndex + 1 < contextTrackIds.size()) {
            targetIdx = contextIndex + 1;
        } else if ("all".equals(repeatMode)) {
            targetIdx = 0;
        }

        if (targetIdx >= 0 && targetIdx < contextTrackIds.size()) {
            String nextId = contextTrackIds.get(targetIdx);
            TrackInfo nextTrack = LarpifyMediaBridge.resolveTrackById(nextId, extraTracks);
            if (nextTrack != null) {
                if (currentTrack != null && !currentTrack.id.equals(nextTrack.id)) {
                    pushHistory(currentTrack.id);
                }
                contextIndex = targetIdx;
                loadAndPlay(nextTrack, true);
                return;
            }
        }

        pausePlayback(false);
    }

    private void handlePrev() {
        if (currentTrack == null) return;
        updateCurrentSecFromPlayer();
        if (currentSec > 3.0) {
            seekToSeconds(0);
            return;
        }

        if (!historyIds.isEmpty()) {
            String prevId = historyIds.remove(0);
            TrackInfo prevTrack = LarpifyMediaBridge.resolveTrackById(prevId, extraTracks);
            if (prevTrack != null) {
                int idx = contextTrackIds.indexOf(prevId);
                if (idx >= 0) contextIndex = idx;
                loadAndPlay(prevTrack, true);
                return;
            }
        }

        if (!contextTrackIds.isEmpty() && contextIndex > 0) {
            int newIdx = contextIndex - 1;
            TrackInfo prevTrack = LarpifyMediaBridge.resolveTrackById(contextTrackIds.get(newIdx), extraTracks);
            if (prevTrack != null) {
                contextIndex = newIdx;
                loadAndPlay(prevTrack, true);
                return;
            }
        }

        seekToSeconds(0);
    }

    private void handleStop() {
        mainHandler.post(() -> {
            resumeOnFocusGain = false;
            isPlaying = false;
            isPrepared = false;
            mainHandler.removeCallbacks(progressTicker);
            releaseMediaPlayer();
            abandonAudioFocus();
            if (mediaSession != null) {
                mediaSession.setPlaybackState(
                    new PlaybackStateCompat.Builder()
                        .setState(PlaybackStateCompat.STATE_STOPPED, 0, 0f)
                        .build()
                );
                mediaSession.setActive(false);
            }
            foregroundStarted = false;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                stopForeground(STOP_FOREGROUND_REMOVE);
            } else {
                stopForeground(true);
            }
            if (notificationManager != null) {
                notificationManager.cancel(NOTIFICATION_ID);
            }
            emitSnapshot();
            stopSelf();
        });
    }

    private void pushHistory(String trackId) {
        if (trackId == null || trackId.isEmpty()) return;
        historyIds.add(0, trackId);
        while (historyIds.size() > 30) {
            historyIds.remove(historyIds.size() - 1);
        }
    }

    private void startTicker() {
        mainHandler.removeCallbacks(progressTicker);
        mainHandler.postDelayed(progressTicker, 500);
    }

    private void updateCurrentSecFromPlayer() {
        MediaPlayer mp = mediaPlayer;
        TrackInfo cur = currentTrack;
        if (mp != null && isPrepared && cur != null) {
            try {
                double baseStart = cur.cueStart != null ? cur.cueStart : 0.0;
                currentSec = Math.max(0.0, mp.getCurrentPosition() / 1000.0 - baseStart);
            } catch (IllegalStateException ignored) {
            }
        }
    }

    private void releaseMediaPlayer() {
        MediaPlayer mp = mediaPlayer;
        mediaPlayer = null;
        isPrepared = false;
        if (mp != null) {
            try {
                mp.reset();
            } catch (Exception ignored) {
            }
            try {
                mp.release();
            } catch (Exception ignored) {
            }
        }
    }

    private void applyVolume() {
        if (mediaPlayer != null) {
            applyVolumeOnPlayer(mediaPlayer);
        }
    }

    private void applyVolumeOnPlayer(MediaPlayer mp) {
        if (mp == null) return;
        float v = muted ? 0.0f : (ducked ? userVolume * 0.25f : userVolume);
        try {
            mp.setVolume(v, v);
        } catch (IllegalStateException ignored) {
        }
    }

    private boolean requestAudioFocus() {
        if (audioManager == null) return true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            if (audioFocusRequest == null) {
                AudioAttributes attrs = new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
                    .build();
                audioFocusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                    .setAudioAttributes(attrs)
                    .setAcceptsDelayedFocusGain(false)
                    .setOnAudioFocusChangeListener(focusListener, mainHandler)
                    .build();
            }
            return audioManager.requestAudioFocus(audioFocusRequest) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
        }
        return audioManager.requestAudioFocus(
            focusListener,
            AudioManager.STREAM_MUSIC,
            AudioManager.AUDIOFOCUS_GAIN
        ) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
    }

    private void abandonAudioFocus() {
        if (audioManager == null) return;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && audioFocusRequest != null) {
            audioManager.abandonAudioFocusRequest(audioFocusRequest);
        } else {
            audioManager.abandonAudioFocus(focusListener);
        }
    }

    private void loadCoverArtAsync(String coverId) {
        if (coverId == null || coverId.isEmpty()) {
            loadedCoverId = null;
            loadedCoverBitmap = null;
            return;
        }
        if (coverId.equals(loadedCoverId) && loadedCoverBitmap != null) {
            return;
        }
        loadedCoverId = coverId;
        loadedCoverBitmap = null;

        bgExecutor.execute(() -> {
            LocalMediaHttpServer srv = LarpifyMediaBridge.getServer();
            Bitmap bmp = srv != null ? srv.loadCoverBitmap(coverId, 512) : null;
            if (bmp == null) return;
            mainHandler.post(() -> {
                if (currentTrack != null && coverId.equals(currentTrack.coverId)) {
                    loadedCoverId = coverId;
                    loadedCoverBitmap = bmp;
                    updateMetadata();
                    postNotification();
                }
            });
        });
    }

    private void recordPlayAsync(String trackId) {
        if (trackId == null) return;
        bgExecutor.execute(() -> {
            LarpifyStore store = LarpifyMediaBridge.getStore();
            if (store == null) return;
            JSONArray recent = store.recordPlay(trackId);
            mainHandler.post(() -> {
                lastRecentlyPlayed = recent;
                emitSnapshot();
            });
        });
    }

    private void updateSessionAndNotification() {
        updateMetadata();
        updatePlaybackState();
        postNotification();
    }

    private void updateMetadata() {
        if (mediaSession == null || currentTrack == null) return;
        MediaMetadataCompat.Builder meta = new MediaMetadataCompat.Builder()
            .putString(MediaMetadataCompat.METADATA_KEY_TITLE, currentTrack.title)
            .putString(MediaMetadataCompat.METADATA_KEY_ARTIST, currentTrack.artist)
            .putString(MediaMetadataCompat.METADATA_KEY_ALBUM, currentTrack.album)
            .putLong(MediaMetadataCompat.METADATA_KEY_DURATION, Math.round(Math.max(0.0, durationSec) * 1000.0));
        if (loadedCoverBitmap != null && !loadedCoverBitmap.isRecycled()) {
            meta.putBitmap(MediaMetadataCompat.METADATA_KEY_ALBUM_ART, loadedCoverBitmap);
        }
        mediaSession.setMetadata(meta.build());
    }

    private void updatePlaybackState() {
        if (mediaSession == null) return;
        int state = isPlaying
            ? PlaybackStateCompat.STATE_PLAYING
            : (currentTrack != null ? PlaybackStateCompat.STATE_PAUSED : PlaybackStateCompat.STATE_NONE);

        long actions = PlaybackStateCompat.ACTION_PLAY
            | PlaybackStateCompat.ACTION_PAUSE
            | PlaybackStateCompat.ACTION_PLAY_PAUSE
            | PlaybackStateCompat.ACTION_SKIP_TO_NEXT
            | PlaybackStateCompat.ACTION_SKIP_TO_PREVIOUS
            | PlaybackStateCompat.ACTION_SEEK_TO
            | PlaybackStateCompat.ACTION_STOP;

        long posMs = Math.round(Math.max(0.0, currentSec) * 1000.0);
        float speed = isPlaying ? 1.0f : 0.0f;

        mediaSession.setPlaybackState(
            new PlaybackStateCompat.Builder()
                .setActions(actions)
                .setState(state, posMs, speed, SystemClock.elapsedRealtime())
                .build()
        );
    }

    private void ensureForegroundForCommand() {
        if (!foregroundStarted) {
            Notification notif = buildNotification();
            startForegroundCompat(notif);
        }
    }

    private void postNotification() {
        if (currentTrack == null) return;
        Notification notif = buildNotification();
        if (isPlaying) {
            startForegroundCompat(notif);
        } else {
            boolean canPostNormal = hasNotificationPermission();
            if (canPostNormal) {
                foregroundStarted = false;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                    stopForeground(STOP_FOREGROUND_DETACH);
                } else {
                    stopForeground(false);
                }
                if (notificationManager != null) {
                    try {
                        notificationManager.notify(NOTIFICATION_ID, notif);
                    } catch (SecurityException ignored) {
                    }
                }
            } else {
                // Keep foreground service attached when POST_NOTIFICATIONS is denied on API 33+
                // so the system Media Carousel and Lock Screen keep controls visible while paused.
                startForegroundCompat(notif);
            }
        }
    }

    private void startForegroundCompat(Notification notif) {
        foregroundStarted = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIFICATION_ID, notif, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        } else {
            startForeground(NOTIFICATION_ID, notif);
        }
    }

    private boolean hasNotificationPermission() {
        if (Build.VERSION.SDK_INT < 33) return true;
        return ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
            == PackageManager.PERMISSION_GRANTED;
    }

    private Notification buildNotification() {
        String title = currentTrack != null ? currentTrack.title : "larpify";
        String artist = currentTrack != null ? currentTrack.artist : "Local Music";
        String album = currentTrack != null && currentTrack.album != null ? currentTrack.album : "";
        String subText = !album.isEmpty() && !album.equals("Unknown Album")
            ? artist + " · " + album
            : artist;

        PendingIntent stopIntent = buildServicePendingIntent(ACTION_STOP, 104, false);
        NotificationCompat.Builder builder = new NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_larpify)
            .setContentTitle(title)
            .setContentText(subText)
            .setSubText("larpify")
            .setContentIntent(buildContentPendingIntent())
            .setDeleteIntent(stopIntent)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setOngoing(isPlaying)
            .setShowWhen(false);

        if (loadedCoverBitmap != null && !loadedCoverBitmap.isRecycled()) {
            builder.setLargeIcon(loadedCoverBitmap);
        }

        builder.addAction(
            R.drawable.ic_media_prev,
            "Previous",
            buildServicePendingIntent(ACTION_PREV, 101, true)
        );
        builder.addAction(
            isPlaying ? R.drawable.ic_media_pause : R.drawable.ic_media_play,
            isPlaying ? "Pause" : "Play",
            buildServicePendingIntent(ACTION_PLAY_PAUSE, 102, true)
        );
        builder.addAction(
            R.drawable.ic_media_next,
            "Next",
            buildServicePendingIntent(ACTION_NEXT, 103, true)
        );
        builder.addAction(
            R.drawable.ic_media_close,
            "Close",
            stopIntent
        );

        MediaStyle style = new MediaStyle()
            .setMediaSession(mediaSession.getSessionToken())
            .setShowActionsInCompactView(0, 1, 2)
            .setShowCancelButton(true)
            .setCancelButtonIntent(stopIntent);
        builder.setStyle(style);

        return builder.build();
    }

    private PendingIntent buildContentPendingIntent() {
        Intent launch = new Intent(this, MainActivity.class);
        launch.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getActivity(this, 100, launch, flags);
    }

    private PendingIntent buildServicePendingIntent(String action, int reqCode, boolean foreground) {
        Intent intent = new Intent(this, LarpifyPlaybackService.class);
        intent.setAction(action);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        if (foreground && Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            return PendingIntent.getForegroundService(this, reqCode, intent, flags);
        }
        return PendingIntent.getService(this, reqCode, intent, flags);
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && notificationManager != null) {
            NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID,
                "Music Playback",
                NotificationManager.IMPORTANCE_LOW
            );
            channel.setDescription("Playback controls for larpify");
            channel.setShowBadge(false);
            channel.setSound(null, null);
            channel.enableVibration(false);
            channel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            notificationManager.createNotificationChannel(channel);
        }
    }

    private void resumeAfterRestartIfNeeded() {
        if (currentTrack != null) {
            resumePlayback();
            return;
        }
        PlayCommand last = LarpifyMediaBridge.getLastPlayCommand();
        if (last != null && last.track != null) {
            applyQueueCommand(last);
            loadAndPlay(last.track, false);
        }
    }

    private void emitSnapshot() {
        PlayCommand snapshotCmd = new PlayCommand();
        snapshotCmd.track = currentTrack;
        snapshotCmd.manualQueue = new ArrayList<>(manualQueue);
        snapshotCmd.contextTrackIds = new ArrayList<>(contextTrackIds);
        snapshotCmd.extraTracks = new HashMap<>(extraTracks);
        snapshotCmd.contextIndex = contextIndex;
        snapshotCmd.contextName = contextName;
        snapshotCmd.shuffle = shuffle;
        snapshotCmd.repeatMode = repeatMode;
        snapshotCmd.volume = userVolume;
        snapshotCmd.muted = muted;
        LarpifyMediaBridge.setLastPlayCommand(snapshotCmd);
        LarpifyMediaBridge.updateSnapshot(getSnapshotJson());
    }
}
