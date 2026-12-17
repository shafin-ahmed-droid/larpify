package com.larpify.app;

import android.content.Context;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;
import org.json.JSONArray;
import org.json.JSONObject;

public class LarpifyStore {
    private static final String FILE_NAME = "larpify-library.json";
    private final File dbFile;
    private JSONObject state;

    public LarpifyStore(Context context) {
        this.dbFile = new File(context.getFilesDir(), FILE_NAME);
        this.state = loadOrCreate();
    }

    private synchronized JSONObject loadOrCreate() {
        try {
            if (dbFile.exists()) {
                try (FileInputStream fis = new FileInputStream(dbFile);
                     ByteArrayOutputStream bos = new ByteArrayOutputStream()) {
                    byte[] buf = new byte[8192];
                    int n;
                    while ((n = fis.read(buf)) != -1) {
                        bos.write(buf, 0, n);
                    }
                    String raw = bos.toString(StandardCharsets.UTF_8.name());
                    JSONObject parsed = new JSONObject(raw);
                    return normalize(parsed);
                }
            }
        } catch (Exception ignored) {
            // Fall through to default state
        }
        JSONObject fresh = defaultState();
        saveObject(fresh);
        return fresh;
    }

    private JSONObject defaultState() {
        long now = System.currentTimeMillis();
        JSONObject root = new JSONObject();
        try {
            root.put("version", 1);
            root.put("folders", new JSONArray());
            root.put("files", new JSONArray());

            JSONArray playlists = new JSONArray();
            JSONObject liked = new JSONObject();
            liked.put("id", "liked");
            liked.put("name", "Liked Songs");
            liked.put("description", "Your favorite tracks from local files");
            liked.put("isSystem", true);
            liked.put("trackIds", new JSONArray());
            liked.put("createdAt", now);
            liked.put("updatedAt", now);
            playlists.put(liked);

            root.put("playlists", playlists);
            root.put("customLyrics", new JSONObject());
            root.put("recentlyPlayed", new JSONArray());
            root.put("lastScanAt", JSONObject.NULL);
        } catch (Exception ignored) {
        }
        return root;
    }

    private JSONObject normalize(JSONObject raw) {
        JSONObject def = defaultState();
        try {
            if (!raw.has("folders") || !(raw.opt("folders") instanceof JSONArray)) {
                raw.put("folders", new JSONArray());
            }
            if (!raw.has("files") || !(raw.opt("files") instanceof JSONArray)) {
                raw.put("files", new JSONArray());
            }
            if (!raw.has("customLyrics") || !(raw.opt("customLyrics") instanceof JSONObject)) {
                raw.put("customLyrics", new JSONObject());
            }
            if (!raw.has("recentlyPlayed") || !(raw.opt("recentlyPlayed") instanceof JSONArray)) {
                raw.put("recentlyPlayed", new JSONArray());
            }
            JSONArray pls = raw.optJSONArray("playlists");
            if (pls == null) {
                raw.put("playlists", def.getJSONArray("playlists"));
            } else {
                boolean hasLiked = false;
                for (int i = 0; i < pls.length(); i++) {
                    JSONObject p = pls.optJSONObject(i);
                    if (p != null && "liked".equals(p.optString("id"))) {
                        p.put("isSystem", true);
                        p.put("name", "Liked Songs");
                        hasLiked = true;
                        break;
                    }
                }
                if (!hasLiked) {
                    JSONArray next = new JSONArray();
                    next.put(def.getJSONArray("playlists").getJSONObject(0));
                    for (int i = 0; i < pls.length(); i++) {
                        next.put(pls.get(i));
                    }
                    raw.put("playlists", next);
                }
            }
            return raw;
        } catch (Exception e) {
            return def;
        }
    }

    private synchronized void saveObject(JSONObject data) {
        try {
            File tmp = new File(dbFile.getParentFile(), FILE_NAME + ".tmp");
            try (FileOutputStream fos = new FileOutputStream(tmp)) {
                fos.write(data.toString().getBytes(StandardCharsets.UTF_8));
                fos.getFD().sync();
            }
            if (dbFile.exists()) {
                //noinspection ResultOfMethodCallIgnored
                dbFile.delete();
            }
            //noinspection ResultOfMethodCallIgnored
            tmp.renameTo(dbFile);
        } catch (Exception ignored) {
        }
    }

    public synchronized void save() {
        saveObject(state);
    }

    public synchronized JSONArray getFolders() {
        return state.optJSONArray("folders");
    }

    public synchronized JSONArray getFiles() {
        return state.optJSONArray("files");
    }

    public synchronized JSONArray getPlaylists() {
        return state.optJSONArray("playlists");
    }

    public synchronized JSONArray getRecentlyPlayed() {
        return state.optJSONArray("recentlyPlayed");
    }

    public synchronized void setLastScanAt(long ts) {
        try {
            state.put("lastScanAt", ts);
            save();
        } catch (Exception ignored) {
        }
    }

    public synchronized long getLastScanAt() {
        return state.optLong("lastScanAt", 0L);
    }

    public synchronized void addFolder(String uriOrPath) {
        JSONArray arr = getFolders();
        for (int i = 0; i < arr.length(); i++) {
            if (uriOrPath.equals(arr.optString(i))) return;
        }
        arr.put(uriOrPath);
        save();
    }

    public synchronized void removeFolder(String uriOrPath) {
        JSONArray arr = getFolders();
        JSONArray next = new JSONArray();
        for (int i = 0; i < arr.length(); i++) {
            String val = arr.optString(i);
            if (!uriOrPath.equals(val)) next.put(val);
        }
        try {
            state.put("folders", next);
            save();
        } catch (Exception ignored) {
        }
    }

    public synchronized void addFiles(Iterable<String> uris) {
        JSONArray arr = getFiles();
        Set<String> seen = new HashSet<>();
        for (int i = 0; i < arr.length(); i++) {
            seen.add(arr.optString(i));
        }
        boolean changed = false;
        for (String u : uris) {
            if (u != null && !u.isEmpty() && !seen.contains(u)) {
                arr.put(u);
                seen.add(u);
                changed = true;
            }
        }
        if (changed) save();
    }

    public synchronized JSONObject toggleLike(String trackId) {
        JSONObject res = new JSONObject();
        try {
            JSONArray pls = getPlaylists();
            JSONObject liked = null;
            for (int i = 0; i < pls.length(); i++) {
                JSONObject p = pls.optJSONObject(i);
                if (p != null && "liked".equals(p.optString("id"))) {
                    liked = p;
                    break;
                }
            }
            if (liked == null) return res;
            JSONArray ids = liked.optJSONArray("trackIds");
            if (ids == null) ids = new JSONArray();
            int foundIdx = -1;
            for (int i = 0; i < ids.length(); i++) {
                if (trackId.equals(ids.optString(i))) {
                    foundIdx = i;
                    break;
                }
            }
            JSONArray next = new JSONArray();
            boolean isLiked;
            if (foundIdx >= 0) {
                isLiked = false;
                for (int i = 0; i < ids.length(); i++) {
                    if (i != foundIdx) next.put(ids.getString(i));
                }
            } else {
                isLiked = true;
                next.put(trackId);
                for (int i = 0; i < ids.length(); i++) {
                    next.put(ids.getString(i));
                }
            }
            liked.put("trackIds", next);
            liked.put("updatedAt", System.currentTimeMillis());
            save();
            res.put("isLiked", isLiked);
            res.put("playlist", liked);
            res.put("playlists", pls);
        } catch (Exception ignored) {
        }
        return res;
    }

    public synchronized JSONObject createPlaylist(String name, String description, JSONArray trackIds) throws Exception {
        String cleanName = name == null ? "" : name.trim();
        if (cleanName.isEmpty()) throw new IllegalArgumentException("Playlist name is required");
        long now = System.currentTimeMillis();
        JSONObject pl = new JSONObject();
        pl.put("id", "pl_" + UUID.randomUUID().toString().replace("-", "").substring(0, 10));
        pl.put("name", cleanName);
        pl.put("description", description == null ? "" : description.trim());
        pl.put("isSystem", false);

        JSONArray dedup = new JSONArray();
        Set<String> seen = new HashSet<>();
        if (trackIds != null) {
            for (int i = 0; i < trackIds.length(); i++) {
                String id = trackIds.optString(i);
                if (!id.isEmpty() && !seen.contains(id)) {
                    seen.add(id);
                    dedup.put(id);
                }
            }
        }
        pl.put("trackIds", dedup);
        pl.put("createdAt", now);
        pl.put("updatedAt", now);
        getPlaylists().put(pl);
        save();

        JSONObject res = new JSONObject();
        res.put("playlist", pl);
        res.put("playlists", getPlaylists());
        return res;
    }

    public synchronized JSONObject updatePlaylist(String id, String name, String description, JSONArray trackIds) throws Exception {
        JSONObject pl = findPlaylist(id);
        if (pl == null) throw new IllegalArgumentException("Playlist not found");
        boolean isSystem = pl.optBoolean("isSystem", false);
        if (name != null) {
            if (isSystem) throw new IllegalArgumentException("Cannot rename Liked Songs");
            String trimmed = name.trim();
            if (trimmed.isEmpty()) throw new IllegalArgumentException("Playlist name cannot be empty");
            pl.put("name", trimmed);
        }
        if (description != null) {
            pl.put("description", description.trim());
        }
        if (trackIds != null) {
            pl.put("trackIds", trackIds);
        }
        pl.put("updatedAt", System.currentTimeMillis());
        save();

        JSONObject res = new JSONObject();
        res.put("playlist", pl);
        res.put("playlists", getPlaylists());
        return res;
    }

    public synchronized JSONObject deletePlaylist(String id) throws Exception {
        JSONArray pls = getPlaylists();
        JSONArray next = new JSONArray();
        boolean found = false;
        for (int i = 0; i < pls.length(); i++) {
            JSONObject p = pls.optJSONObject(i);
            if (p != null && id.equals(p.optString("id"))) {
                if (p.optBoolean("isSystem", false)) {
                    throw new IllegalArgumentException("Cannot delete Liked Songs");
                }
                found = true;
            } else if (p != null) {
                next.put(p);
            }
        }
        if (!found) throw new IllegalArgumentException("Playlist not found");
        state.put("playlists", next);
        save();

        JSONObject res = new JSONObject();
        res.put("ok", true);
        res.put("playlists", next);
        return res;
    }

    public synchronized JSONObject addTracksToPlaylist(String id, JSONArray trackIds) throws Exception {
        JSONObject pl = findPlaylist(id);
        if (pl == null) throw new IllegalArgumentException("Playlist not found");
        JSONArray current = pl.optJSONArray("trackIds");
        if (current == null) current = new JSONArray();
        Set<String> existing = new HashSet<>();
        for (int i = 0; i < current.length(); i++) existing.add(current.optString(i));
        if (trackIds != null) {
            for (int i = 0; i < trackIds.length(); i++) {
                String tid = trackIds.optString(i);
                if (!tid.isEmpty() && !existing.contains(tid)) {
                    current.put(tid);
                    existing.add(tid);
                }
            }
        }
        pl.put("trackIds", current);
        pl.put("updatedAt", System.currentTimeMillis());
        save();

        JSONObject res = new JSONObject();
        res.put("playlist", pl);
        res.put("playlists", getPlaylists());
        return res;
    }

    public synchronized JSONObject removeTrackFromPlaylist(String id, String trackId) throws Exception {
        JSONObject pl = findPlaylist(id);
        if (pl == null) throw new IllegalArgumentException("Playlist not found");
        JSONArray current = pl.optJSONArray("trackIds");
        JSONArray next = new JSONArray();
        if (current != null) {
            for (int i = 0; i < current.length(); i++) {
                String tid = current.optString(i);
                if (!trackId.equals(tid)) next.put(tid);
            }
        }
        pl.put("trackIds", next);
        pl.put("updatedAt", System.currentTimeMillis());
        save();

        JSONObject res = new JSONObject();
        res.put("playlist", pl);
        res.put("playlists", getPlaylists());
        return res;
    }

    public synchronized String getCustomLyrics(String trackId) {
        JSONObject obj = state.optJSONObject("customLyrics");
        if (obj == null) return null;
        String txt = obj.optString(trackId, "");
        return txt.trim().isEmpty() ? null : txt;
    }

    public synchronized void setCustomLyrics(String trackId, String text) {
        try {
            JSONObject obj = state.optJSONObject("customLyrics");
            if (obj == null) {
                obj = new JSONObject();
                state.put("customLyrics", obj);
            }
            if (text == null || text.trim().isEmpty()) {
                obj.remove(trackId);
            } else {
                obj.put(trackId, text);
            }
            save();
        } catch (Exception ignored) {
        }
    }

    public synchronized JSONArray recordPlay(String trackId) {
        JSONArray cur = getRecentlyPlayed();
        JSONArray next = new JSONArray();
        try {
            JSONObject head = new JSONObject();
            head.put("trackId", trackId);
            head.put("playedAt", System.currentTimeMillis());
            next.put(head);
            for (int i = 0; i < cur.length() && next.length() < 40; i++) {
                JSONObject item = cur.optJSONObject(i);
                if (item != null && !trackId.equals(item.optString("trackId"))) {
                    next.put(item);
                }
            }
            state.put("recentlyPlayed", next);
            save();
        } catch (Exception ignored) {
        }
        return next;
    }

    private JSONObject findPlaylist(String id) {
        JSONArray pls = getPlaylists();
        for (int i = 0; i < pls.length(); i++) {
            JSONObject p = pls.optJSONObject(i);
            if (p != null && id.equals(p.optString("id"))) return p;
        }
        return null;
    }
}
