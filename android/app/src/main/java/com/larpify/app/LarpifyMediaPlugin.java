package com.larpify.app;

import android.Manifest;
import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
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
        @Permission(alias = "audioLegacy", strings = { Manifest.permission.READ_EXTERNAL_STORAGE })
    }
)
public class LarpifyMediaPlugin extends Plugin {
    private final ExecutorService ioExecutor = Executors.newSingleThreadExecutor();
    private LarpifyStore store;
    private LocalMediaHttpServer server;
    private MediaScanner scanner;

    @Override
    public void load() {
        store = new LarpifyStore(getContext());
        server = new LocalMediaHttpServer(getContext());
        try {
            server.start();
        } catch (IOException e) {
            e.printStackTrace();
        }
        scanner = new MediaScanner(getContext(), store, server);
    }

    @Override
    protected void handleOnDestroy() {
        if (server != null) server.stop();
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
