package com.larpify.app;

import android.Manifest;
import android.app.Activity;
import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import androidx.activity.result.ActivityResult;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONObject;

@CapacitorPlugin(
    name = "LarpifyMedia",
    permissions = {
        @Permission(alias = "audio33", strings = { Manifest.permission.READ_MEDIA_AUDIO }),
        @Permission(alias = "audioLegacy", strings = { Manifest.permission.READ_EXTERNAL_STORAGE }),
        @Permission(alias = "notify33", strings = { Manifest.permission.POST_NOTIFICATIONS })
    }
)
public class LarpifyMediaPlugin extends Plugin {
    private static final String PREFS_NAME = "larpify_prefs";
    private static final String KEY_ASKED_NOTIF = "asked_post_notifications";
    private final ExecutorService ioExecutor = Executors.newSingleThreadExecutor();
    private LarpifyStore store;
    private LocalMediaHttpServer server;
    private MediaScanner scanner;

    @Override
    public void load() {
        if (LarpifyMediaBridge.getStore() != null
            && LarpifyMediaBridge.getServer() != null
            && LarpifyMediaBridge.getScanner() != null) {
            store = LarpifyMediaBridge.getStore();
            server = LarpifyMediaBridge.getServer();
            scanner = LarpifyMediaBridge.getScanner();
            try {
                server.start();
            } catch (IOException e) {
                e.printStackTrace();
            }
        } else {
            store = new LarpifyStore(getContext());
            server = new LocalMediaHttpServer(getContext());
            try {
                server.start();
            } catch (IOException e) {
                e.printStackTrace();
            }
            scanner = new MediaScanner(getContext(), store, server);
            LarpifyMediaBridge.init(store, server, scanner);
        }
        LarpifyMediaBridge.setListener(new LarpifyMediaBridge.Listener() {
            @Override
            public void onStateChanged(JSONObject snapshot) {
                notifyListeners("nativeState", toJSObject(snapshot));
            }

            @Override
            public void onPositionChanged(JSONObject posPayload) {
                notifyListeners("nativePosition", toJSObject(posPayload));
            }

            @Override
            public void onPlaybackError(JSONObject errPayload) {
                notifyListeners("nativeError", toJSObject(errPayload));
            }
        });
    }

    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        JSONObject live = LarpifyMediaBridge.getLiveSnapshot();
        if (live != null && (live.optBoolean("active", false) || live.has("trackId"))) {
            notifyListeners("nativeState", toJSObject(live));
        }
    }

    @Override
    protected void handleOnDestroy() {
        LarpifyMediaBridge.setListener(null);
        ioExecutor.shutdownNow();
        super.handleOnDestroy();
    }

    private boolean hasAudioPermission() {
        String perm = Build.VERSION.SDK_INT >= 33
            ? Manifest.permission.READ_MEDIA_AUDIO
            : Manifest.permission.READ_EXTERNAL_STORAGE;
        return ContextCompat.checkSelfPermission(getContext(), perm) == PackageManager.PERMISSION_GRANTED;
    }

    private String activePermissionAlias() {
        return Build.VERSION.SDK_INT >= 33 ? "audio33" : "audioLegacy";
    }

    private JSObject toJSObject(JSONObject json) {
        try {
            return JSObject.fromJSONObject(json);
        } catch (Exception e) {
            return new JSObject();
        }
    }

    private JSObject buildResponsePayload() {
        JSONObject raw = scanner.scanAndBuildPayload(hasAudioPermission());
        try {
            raw.put("baseUrl", server.getBaseUrl());
            raw.put("hasAudioPermission", hasAudioPermission());
        } catch (Exception ignored) {
        }
        return toJSObject(raw);
    }

    @PluginMethod
    public void getServerInfo(PluginCall call) {
        JSObject res = new JSObject();
        res.put("baseUrl", server.getBaseUrl());
        res.put("hasAudioPermission", hasAudioPermission());
        call.resolve(res);
    }

    @PluginMethod
    public void requestAudioPermission(PluginCall call) {
        if (hasAudioPermission()) {
            ioExecutor.execute(() -> call.resolve(buildResponsePayload()));
            return;
        }
        requestPermissionForAlias(activePermissionAlias(), call, "onAudioPermissionResult");
    }

    @PermissionCallback
    private void onAudioPermissionResult(PluginCall call) {
        ioExecutor.execute(() -> call.resolve(buildResponsePayload()));
    }

    @PluginMethod
    public void bootstrap(PluginCall call) {
        ioExecutor.execute(() -> call.resolve(buildResponsePayload()));
    }

    @PluginMethod
    public void scan(PluginCall call) {
        ioExecutor.execute(() -> call.resolve(buildResponsePayload()));
    }

    @PluginMethod
    public void pickAudioFiles(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType("audio/*");
        intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
        startActivityForResult(call, intent, "onPickFilesResult");
    }

    @ActivityCallback
    private void onPickFilesResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
            JSObject canceled = new JSObject();
            canceled.put("canceled", true);
            call.resolve(canceled);
            return;
        }
        Intent data = result.getData();
        List<String> uris = new ArrayList<>();
        if (data.getClipData() != null) {
            ClipData clip = data.getClipData();
            for (int i = 0; i < clip.getItemCount(); i++) {
                Uri u = clip.getItemAt(i).getUri();
                if (u != null) {
                    takePersistableRead(u);
                    uris.add(u.toString());
                }
            }
        } else if (data.getData() != null) {
            Uri u = data.getData();
            takePersistableRead(u);
            uris.add(u.toString());
        }
        ioExecutor.execute(() -> {
            store.addFiles(uris);
            JSObject payload = buildResponsePayload();
            payload.put("canceled", false);
            call.resolve(payload);
        });
    }

    @PluginMethod
    public void pickFolder(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE);
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
        startActivityForResult(call, intent, "onPickFolderResult");
    }

    @ActivityCallback
    private void onPickFolderResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null || result.getData().getData() == null) {
            JSObject canceled = new JSObject();
            canceled.put("canceled", true);
            call.resolve(canceled);
            return;
        }
        Uri treeUri = result.getData().getData();
        takePersistableRead(treeUri);
        ioExecutor.execute(() -> {
            store.addFolder(treeUri.toString());
            JSObject payload = buildResponsePayload();
            payload.put("canceled", false);
            call.resolve(payload);
        });
    }

    @PluginMethod
    public void removeFolder(PluginCall call) {
        String folderPath = call.getString("path");
        if (folderPath == null || folderPath.isEmpty()) {
            call.reject("Folder path is required");
            return;
        }
        ioExecutor.execute(() -> {
            store.removeFolder(folderPath);
            call.resolve(buildResponsePayload());
        });
    }

    @PluginMethod
    public void toggleLike(PluginCall call) {
        String trackId = call.getString("trackId");
        if (trackId == null || trackId.isEmpty()) {
            call.reject("trackId is required");
            return;
        }
        call.resolve(toJSObject(store.toggleLike(trackId)));
    }

    @PluginMethod
    public void createPlaylist(PluginCall call) {
        String name = call.getString("name");
        String description = call.getString("description", "");
        JSArray trackIds = call.getArray("trackIds");
        try {
            JSONObject res = store.createPlaylist(name, description, trackIds);
            call.resolve(toJSObject(res));
        } catch (Exception e) {
            call.reject(e.getMessage());
        }
    }

    @PluginMethod
    public void updatePlaylist(PluginCall call) {
        String id = call.getString("id");
        String name = call.getString("name");
        String description = call.getString("description");
        JSArray trackIds = call.getArray("trackIds");
        try {
            JSONObject res = store.updatePlaylist(id, name, description, trackIds);
            call.resolve(toJSObject(res));
        } catch (Exception e) {
            call.reject(e.getMessage());
        }
    }

    @PluginMethod
    public void deletePlaylist(PluginCall call) {
        String id = call.getString("id");
        try {
            JSONObject res = store.deletePlaylist(id);
            call.resolve(toJSObject(res));
        } catch (Exception e) {
            call.reject(e.getMessage());
        }
    }

    @PluginMethod
    public void addTracksToPlaylist(PluginCall call) {
        String id = call.getString("id");
        JSArray trackIds = call.getArray("trackIds");
        try {
            JSONObject res = store.addTracksToPlaylist(id, trackIds);
            call.resolve(toJSObject(res));
        } catch (Exception e) {
            call.reject(e.getMessage());
        }
    }

    @PluginMethod
    public void removeTrackFromPlaylist(PluginCall call) {
        String id = call.getString("id");
        String trackId = call.getString("trackId");
        try {
            JSONObject res = store.removeTrackFromPlaylist(id, trackId);
            call.resolve(toJSObject(res));
        } catch (Exception e) {
            call.reject(e.getMessage());
        }
    }

    @PluginMethod
    public void getLyrics(PluginCall call) {
        String trackId = call.getString("trackId");
        if (trackId == null || trackId.isEmpty()) {
            call.reject("trackId is required");
            return;
        }
        ioExecutor.execute(() -> call.resolve(toJSObject(scanner.resolveLyrics(trackId))));
    }

    @PluginMethod
    public void saveLyrics(PluginCall call) {
        String trackId = call.getString("trackId");
        String text = call.getString("text", "");
        if (trackId == null || trackId.isEmpty()) {
            call.reject("trackId is required");
            return;
        }
        ioExecutor.execute(() -> {
            store.setCustomLyrics(trackId, text);
            call.resolve(toJSObject(scanner.resolveLyrics(trackId)));
        });
    }

    @PluginMethod
    public void recordPlay(PluginCall call) {
        String trackId = call.getString("trackId");
        if (trackId == null || trackId.isEmpty()) {
            call.reject("trackId is required");
            return;
        }
        JSONArray recent = store.recordPlay(trackId);
        JSONObject res = new JSONObject();
        try {
            res.put("recentlyPlayed", recent);
        } catch (Exception ignored) {
        }
        call.resolve(toJSObject(res));
    }

    @PluginMethod
    public void nativePlay(PluginCall call) {
        maybePromptNotificationPermissionOnce();
        LarpifyMediaBridge.PlayCommand cmd = LarpifyMediaBridge.parsePlayCommand(call.getData());
        LarpifyMediaBridge.setPendingPlayCommand(cmd);
        Intent intent = new Intent(getContext(), LarpifyPlaybackService.class);
        intent.setAction(LarpifyPlaybackService.ACTION_SYNC_AND_PLAY);
        ContextCompat.startForegroundService(getContext(), intent);
        call.resolve();
    }

    @PluginMethod
    public void nativeSyncQueue(PluginCall call) {
        LarpifyMediaBridge.PlayCommand cmd = LarpifyMediaBridge.parsePlayCommand(call.getData());
        LarpifyPlaybackService svc = LarpifyPlaybackService.getInstance();
        if (svc != null) {
            svc.syncQueueOnly(cmd);
        }
        call.resolve();
    }

    @PluginMethod
    public void nativeTogglePlay(PluginCall call) {
        LarpifyPlaybackService svc = LarpifyPlaybackService.getInstance();
        if (svc != null) {
            svc.togglePlayPause();
        } else {
            JSONObject live = LarpifyMediaBridge.getLiveSnapshot();
            if (live.optBoolean("active", false)) {
                Intent intent = new Intent(getContext(), LarpifyPlaybackService.class);
                intent.setAction(LarpifyPlaybackService.ACTION_PLAY);
                ContextCompat.startForegroundService(getContext(), intent);
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void nativePause(PluginCall call) {
        LarpifyPlaybackService svc = LarpifyPlaybackService.getInstance();
        if (svc != null) svc.pausePlayback(false);
        call.resolve();
    }

    @PluginMethod
    public void nativeResume(PluginCall call) {
        LarpifyPlaybackService svc = LarpifyPlaybackService.getInstance();
        if (svc != null) {
            svc.resumePlayback();
        } else {
            JSONObject live = LarpifyMediaBridge.getLiveSnapshot();
            if (live.optBoolean("active", false)) {
                Intent intent = new Intent(getContext(), LarpifyPlaybackService.class);
                intent.setAction(LarpifyPlaybackService.ACTION_PLAY);
                ContextCompat.startForegroundService(getContext(), intent);
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void nativeNext(PluginCall call) {
        LarpifyPlaybackService svc = LarpifyPlaybackService.getInstance();
        if (svc != null) svc.skipNext();
        call.resolve();
    }

    @PluginMethod
    public void nativePrev(PluginCall call) {
        LarpifyPlaybackService svc = LarpifyPlaybackService.getInstance();
        if (svc != null) svc.skipPrev();
        call.resolve();
    }

    @PluginMethod
    public void nativeSeek(PluginCall call) {
        double sec = call.getDouble("seconds", 0.0);
        LarpifyPlaybackService svc = LarpifyPlaybackService.getInstance();
        if (svc != null) svc.seekToSeconds(sec);
        call.resolve();
    }

    @PluginMethod
    public void nativeSetVolume(PluginCall call) {
        float vol = call.getFloat("volume", 1.0f);
        boolean muted = Boolean.TRUE.equals(call.getBoolean("muted", false));
        LarpifyPlaybackService svc = LarpifyPlaybackService.getInstance();
        if (svc != null) svc.setVolumeAndMute(vol, muted);
        call.resolve();
    }

    @PluginMethod
    public void nativeGetPlaybackState(PluginCall call) {
        call.resolve(toJSObject(LarpifyMediaBridge.getLiveSnapshot()));
    }

    @PermissionCallback
    private void onNotificationPermissionResult(PluginCall call) {
        // Notification prompt completed asynchronously
    }

    private void maybePromptNotificationPermissionOnce() {
        if (Build.VERSION.SDK_INT < 33) return;
        if (ContextCompat.checkSelfPermission(getContext(), Manifest.permission.POST_NOTIFICATIONS)
            == PackageManager.PERMISSION_GRANTED) {
            return;
        }
        SharedPreferences prefs = getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        if (prefs.getBoolean(KEY_ASKED_NOTIF, false)) {
            return;
        }
        prefs.edit().putBoolean(KEY_ASKED_NOTIF, true).apply();
        if (getActivity() != null) {
            getActivity().requestPermissions(
                new String[]{ Manifest.permission.POST_NOTIFICATIONS },
                4108
            );
        }
    }

    private void takePersistableRead(Uri uri) {
        try {
            getContext().getContentResolver().takePersistableUriPermission(
                uri,
                Intent.FLAG_GRANT_READ_URI_PERMISSION
            );
        } catch (Exception ignored) {
        }
    }
}
