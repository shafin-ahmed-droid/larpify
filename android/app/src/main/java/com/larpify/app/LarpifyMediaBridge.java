package com.larpify.app;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Process-wide bridge connecting LarpifyMediaPlugin (WebView/Capacitor lifecycle)
 * and LarpifyPlaybackService (background/lock-screen foreground audio service).
 */
public final class LarpifyMediaBridge {
    public interface Listener {
        void onStateChanged(JSONObject snapshot);
        void onPositionChanged(JSONObject posPayload);
        void onPlaybackError(JSONObject errPayload);
    }

    public static class TrackInfo {
        public final String id;
        public final String title;
        public final String artist;
        public final String album;
        public final String coverId;
        public final double duration;
        public final Double cueStart;
        public final Double cueEnd;

        public TrackInfo(
            String id,
            String title,
            String artist,
            String album,
            String coverId,
            double duration,
            Double cueStart,
            Double cueEnd
        ) {
            this.id = id;
            this.title = title != null && !title.isEmpty() ? title : "Unknown Track";
            this.artist = artist != null && !artist.isEmpty() ? artist : "Local Artist";
            this.album = album != null && !album.isEmpty() ? album : "Unknown Album";
            this.coverId = coverId != null && !coverId.isEmpty() ? coverId : null;
            this.duration = duration;
            this.cueStart = cueStart;
            this.cueEnd = cueEnd;
        }

        public JSONObject toJson() {
            JSONObject obj = new JSONObject();
            try {
                obj.put("id", id);
                obj.put("title", title);
                obj.put("artist", artist);
                obj.put("album", album);
                obj.put("coverId", coverId != null ? coverId : JSONObject.NULL);
                obj.put("duration", duration);
                if (cueStart != null) obj.put("cueStart", cueStart);
                if (cueEnd != null) obj.put("cueEnd", cueEnd);
            } catch (Exception ignored) {
            }
            return obj;
        }
    }

    public static class QueueEntry {
        public final String uid;
        public final TrackInfo track;

        public QueueEntry(String uid, TrackInfo track) {
            this.uid = uid;
            this.track = track;
        }
    }

    public static class PlayCommand {
        public TrackInfo track;
        public List<QueueEntry> manualQueue;
        public List<String> contextTrackIds;
        public Map<String, TrackInfo> extraTracks;
        public int contextIndex;
        public String contextName;
        public boolean shuffle;
        public String repeatMode;
        public float volume = 1.0f;
        public boolean muted = false;
    }

    private static volatile LarpifyStore store;
    private static volatile LocalMediaHttpServer server;
    private static volatile MediaScanner scanner;
    private static volatile Listener listener;
    private static volatile PlayCommand pendingPlayCommand;
    private static volatile PlayCommand lastPlayCommand;
    private static volatile JSONObject latestSnapshot = new JSONObject();
    private static volatile String latestPosTrackId;
    private static volatile double latestPositionSec = 0;

    private LarpifyMediaBridge() {}

    public static void init(LarpifyStore s, LocalMediaHttpServer srv, MediaScanner scn) {
        store = s;
        server = srv;
        scanner = scn;
    }

    public static LarpifyStore getStore() {
        return store;
    }

    public static LocalMediaHttpServer getServer() {
        return server;
    }

    public static MediaScanner getScanner() {
        return scanner;
    }

    public static void setListener(Listener l) {
        listener = l;
    }

    public static void setPendingPlayCommand(PlayCommand cmd) {
        pendingPlayCommand = cmd;
        if (cmd != null) {
            lastPlayCommand = cmd;
        }
    }

    public static PlayCommand consumePendingPlayCommand() {
        PlayCommand cmd = pendingPlayCommand;
        pendingPlayCommand = null;
        return cmd;
    }

    public static void setLastPlayCommand(PlayCommand cmd) {
        if (cmd != null) {
            lastPlayCommand = cmd;
        }
    }

    public static PlayCommand getLastPlayCommand() {
        return lastPlayCommand;
    }

    public static void updateSnapshot(JSONObject snapshot) {
        if (snapshot != null) {
            latestSnapshot = snapshot;
            latestPosTrackId = snapshot.isNull("trackId") ? null : snapshot.optString("trackId", null);
            latestPositionSec = snapshot.optDouble("currentTime", 0);
            Listener l = listener;
            if (l != null) {
                l.onStateChanged(snapshot);
            }
        }
    }

    public static JSONObject getLatestSnapshot() {
        return latestSnapshot;
    }

    public static JSONObject getLiveSnapshot() {
        JSONObject base = latestSnapshot;
        if (base == null) return new JSONObject();
        try {
            JSONObject copy = new JSONObject(base.toString());
            String tid = copy.isNull("trackId") ? null : copy.optString("trackId", null);
            if (tid != null && tid.equals(latestPosTrackId)) {
                copy.put("currentTime", latestPositionSec);
            }
            return copy;
        } catch (Exception e) {
            return base;
        }
    }

    public static void emitPosition(String trackId, double currentTime, double duration) {
        latestPosTrackId = trackId;
        latestPositionSec = currentTime;
        Listener l = listener;
        if (l == null) return;
        JSONObject obj = new JSONObject();
        try {
            obj.put("trackId", trackId);
            obj.put("currentTime", currentTime);
            obj.put("duration", duration);
        } catch (Exception ignored) {
        }
        l.onPositionChanged(obj);
    }

    public static void emitError(String trackId, String title, String message) {
        Listener l = listener;
        if (l == null) return;
        JSONObject obj = new JSONObject();
        try {
            obj.put("trackId", trackId);
            obj.put("title", title != null ? title : "Track");
            obj.put("message", message != null ? message : "Local audio file could not be played.");
        } catch (Exception ignored) {
        }
        l.onPlaybackError(obj);
    }

    public static TrackInfo trackFromJson(JSONObject obj) {
        if (obj == null) return null;
        String id = obj.optString("id", "");
        if (id.isEmpty()) return null;
        String cover = obj.isNull("coverId") ? null : obj.optString("coverId", null);
        Double cueStart = obj.has("cueStart") && !obj.isNull("cueStart") ? obj.optDouble("cueStart") : null;
        Double cueEnd = obj.has("cueEnd") && !obj.isNull("cueEnd") ? obj.optDouble("cueEnd") : null;
        return new TrackInfo(
            id,
            obj.optString("title", ""),
            obj.optString("artist", ""),
            obj.optString("album", ""),
            cover,
            obj.optDouble("duration", 0),
            cueStart,
            cueEnd
        );
    }

    public static TrackInfo resolveTrackById(String trackId, Map<String, TrackInfo> extraTracks) {
        if (trackId == null || trackId.isEmpty()) return null;
        if (extraTracks != null) {
            TrackInfo hint = extraTracks.get(trackId);
            if (hint != null) return hint;
        }
        MediaScanner scn = scanner;
        if (scn != null) {
            JSONObject meta = scn.getTrackMeta(trackId);
            if (meta != null) {
                return trackFromJson(meta);
            }
        }
        return null;
    }

    public static PlayCommand parsePlayCommand(JSONObject args) {
        PlayCommand cmd = new PlayCommand();
        if (args == null) return cmd;

        cmd.track = trackFromJson(args.optJSONObject("track"));
        cmd.contextIndex = args.optInt("contextIndex", -1);
        cmd.contextName = args.optString("contextName", "");
        cmd.shuffle = args.optBoolean("shuffle", false);
        cmd.repeatMode = args.optString("repeatMode", "off");
        cmd.volume = (float) Math.max(0.0, Math.min(1.0, args.optDouble("volume", 1.0)));
        cmd.muted = args.optBoolean("muted", false);

        List<QueueEntry> mq = new ArrayList<>();
        JSONArray mqArr = args.optJSONArray("manualQueue");
        if (mqArr != null) {
            for (int i = 0; i < mqArr.length(); i++) {
                JSONObject item = mqArr.optJSONObject(i);
                if (item == null) continue;
                String uid = item.optString("uid", "q_" + i);
                TrackInfo t = trackFromJson(item.optJSONObject("track"));
                if (t == null) {
                    String tid = item.optString("trackId", "");
                    t = resolveTrackById(tid, null);
                }
                if (t != null) mq.add(new QueueEntry(uid, t));
            }
        }
        cmd.manualQueue = mq;

        List<String> ctxIds = new ArrayList<>();
        JSONArray ctxArr = args.optJSONArray("contextTrackIds");
        if (ctxArr != null) {
            for (int i = 0; i < ctxArr.length(); i++) {
                String id = ctxArr.optString(i, "");
                if (!id.isEmpty()) ctxIds.add(id);
            }
        }
        cmd.contextTrackIds = ctxIds;

        Map<String, TrackInfo> extra = new HashMap<>();
        if (cmd.track != null) extra.put(cmd.track.id, cmd.track);
        cmd.extraTracks = extra;

        return cmd;
    }
}
