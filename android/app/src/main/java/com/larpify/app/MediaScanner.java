package com.larpify.app;

import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.Context;
import android.database.Cursor;
import android.media.MediaMetadataRetriever;
import android.net.Uri;
import android.os.Build;
import android.provider.DocumentsContract;
import android.provider.MediaStore;
import android.provider.OpenableColumns;
import android.util.Base64;
import java.io.BufferedReader;
import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.nio.charset.Charset;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Collections;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONObject;

public class MediaScanner {
    private static final Set<String> AUDIO_EXTS = new HashSet<>();
    static {
        String[] exts = {
            ".mp3", ".flac", ".m4a", ".mp4", ".aac", ".ogg", ".oga",
            ".opus", ".wav", ".webm", ".aiff", ".aif", ".wma", ".alac", ".m4b"
        };
        Collections.addAll(AUDIO_EXTS, exts);
    }

    private static final Pattern LRC_TIME_RE = Pattern.compile("\\[(\\d{1,3}):(\\d{2})(?:[.:](\\d{1,3}))?\\]");
    private static final Pattern LRC_META_RE = Pattern.compile("^\\[(ti|ar|al|au|length|by|offset|re|ve):(.*)\\]$", Pattern.CASE_INSENSITIVE);

    private final Context context;
    private final LarpifyStore store;
    private final LocalMediaHttpServer server;

    private final Map<String, JSONObject> lastTracksById = new ConcurrentHashMap<>();
    private final Set<String> activeRoots = new HashSet<>();

    public MediaScanner(Context context, LarpifyStore store, LocalMediaHttpServer server) {
        this.context = context.getApplicationContext();
        this.store = store;
        this.server = server;
    }

    public synchronized JSONObject scanAndBuildPayload(boolean hasAudioPermission) {
        List<JSONObject> scanned = new ArrayList<>();
        Set<String> seenKeys = new HashSet<>();
        Set<String> seenSignatures = new HashSet<>();
        activeRoots.clear();

        if (hasAudioPermission) {
            scanMediaStore(scanned, seenKeys, seenSignatures);
        }

        // Scan user-picked SAF folders
        JSONArray safFolders = store.getFolders();
        if (safFolders != null) {
            for (int i = 0; i < safFolders.length(); i++) {
                String folderEntry = safFolders.optString(i);
                if (folderEntry == null || folderEntry.isEmpty()) continue;
                if (folderEntry.startsWith("content://")) {
                    scanSafTree(Uri.parse(folderEntry), scanned, seenKeys, seenSignatures);
                }
            }
        }

        // Scan individually picked SAF audio files
        JSONArray safFiles = store.getFiles();
        if (safFiles != null) {
            for (int i = 0; i < safFiles.length(); i++) {
                String uriStr = safFiles.optString(i);
                if (uriStr == null || uriStr.isEmpty()) continue;
                if (uriStr.startsWith("content://")) {
                    scanSingleSafUri(Uri.parse(uriStr), "/Picked Files", scanned, seenKeys, seenSignatures);
                }
            }
        }

        // Sort tracks by Album, Disc, Track #, Title
        scanned.sort((a, b) -> {
            int cmp = a.optString("album").compareToIgnoreCase(b.optString("album"));
            if (cmp != 0) return cmp;
            int disc = Integer.compare(a.optInt("discNumber", 1), b.optInt("discNumber", 1));
            if (disc != 0) return disc;
            int trk = Integer.compare(a.optInt("trackNumber", 9999), b.optInt("trackNumber", 9999));
            if (trk != 0) return trk;
            return a.optString("title").compareToIgnoreCase(b.optString("title"));
        });

        store.setLastScanAt(System.currentTimeMillis());

        return buildPayload(scanned);
    }

    private void scanMediaStore(List<JSONObject> out, Set<String> seenKeys, Set<String> seenSignatures) {
        ContentResolver resolver = context.getContentResolver();
        List<String> cols = new ArrayList<>();
        cols.add(MediaStore.Audio.Media._ID);
        cols.add(MediaStore.Audio.Media.TITLE);
        cols.add(MediaStore.Audio.Media.ARTIST);
        cols.add(MediaStore.Audio.Media.ALBUM);
        cols.add(MediaStore.Audio.Media.ALBUM_ID);
        cols.add(MediaStore.Audio.Media.TRACK);
        cols.add(MediaStore.Audio.Media.YEAR);
        cols.add(MediaStore.Audio.Media.DURATION);
        cols.add(MediaStore.Audio.Media.MIME_TYPE);
        cols.add(MediaStore.Audio.Media.SIZE);
        cols.add(MediaStore.Audio.Media.DATE_ADDED);
        cols.add(MediaStore.Audio.Media.DATA);
        cols.add(MediaStore.Audio.Media.IS_MUSIC);
        if (Build.VERSION.SDK_INT >= 29) {
            cols.add(MediaStore.Audio.Media.RELATIVE_PATH);
            cols.add(MediaStore.Audio.Media.DISPLAY_NAME);
            cols.add(MediaStore.Audio.Media.IS_PENDING);
        }
        if (Build.VERSION.SDK_INT >= 30) {
            cols.add(MediaStore.Audio.Media.IS_TRASHED);
        }

        try (Cursor cursor = resolver.query(
            MediaStore.Audio.Media.EXTERNAL_CONTENT_URI,
            cols.toArray(new String[0]),
            null,
            null,
            MediaStore.Audio.Media.TITLE + " ASC"
        )) {
            if (cursor == null) return;
            int idCol = cursor.getColumnIndex(MediaStore.Audio.Media._ID);
            int titleCol = cursor.getColumnIndex(MediaStore.Audio.Media.TITLE);
            int artistCol = cursor.getColumnIndex(MediaStore.Audio.Media.ARTIST);
            int albumCol = cursor.getColumnIndex(MediaStore.Audio.Media.ALBUM);
            int albumIdCol = cursor.getColumnIndex(MediaStore.Audio.Media.ALBUM_ID);
            int trackCol = cursor.getColumnIndex(MediaStore.Audio.Media.TRACK);
            int yearCol = cursor.getColumnIndex(MediaStore.Audio.Media.YEAR);
            int durCol = cursor.getColumnIndex(MediaStore.Audio.Media.DURATION);
            int mimeCol = cursor.getColumnIndex(MediaStore.Audio.Media.MIME_TYPE);
            int sizeCol = cursor.getColumnIndex(MediaStore.Audio.Media.SIZE);
            int addedCol = cursor.getColumnIndex(MediaStore.Audio.Media.DATE_ADDED);
            int dataCol = cursor.getColumnIndex(MediaStore.Audio.Media.DATA);
            int isMusicCol = cursor.getColumnIndex(MediaStore.Audio.Media.IS_MUSIC);
            int relCol = Build.VERSION.SDK_INT >= 29 ? cursor.getColumnIndex(MediaStore.Audio.Media.RELATIVE_PATH) : -1;
            int nameCol = Build.VERSION.SDK_INT >= 29 ? cursor.getColumnIndex(MediaStore.Audio.Media.DISPLAY_NAME) : -1;
            int pendingCol = Build.VERSION.SDK_INT >= 29 ? cursor.getColumnIndex(MediaStore.Audio.Media.IS_PENDING) : -1;
            int trashedCol = Build.VERSION.SDK_INT >= 30 ? cursor.getColumnIndex(MediaStore.Audio.Media.IS_TRASHED) : -1;

            while (cursor.moveToNext()) {
                long mediaId = idCol >= 0 ? cursor.getLong(idCol) : -1;
                if (mediaId < 0) continue;
                if (pendingCol >= 0 && cursor.getInt(pendingCol) == 1) continue;
                if (trashedCol >= 0 && cursor.getInt(trashedCol) == 1) continue;

                long durMs = durCol >= 0 ? cursor.getLong(durCol) : 0;
                int isMusic = isMusicCol >= 0 ? cursor.getInt(isMusicCol) : 1;
                String mime = mimeCol >= 0 ? cursor.getString(mimeCol) : "";
                String dataPath = dataCol >= 0 ? cursor.getString(dataCol) : null;
                String relPath = relCol >= 0 ? cursor.getString(relCol) : null;
                String dispName = nameCol >= 0 ? cursor.getString(nameCol) : null;

                String filePath = buildReadablePath(dataPath, relPath, dispName, mediaId);
                String ext = getExtension(filePath);

                // Skip tiny notification/UI sounds unless marked as music or known audio file > 1s
                if (isMusic == 0 && durMs < 2000) continue;
                if (!AUDIO_EXTS.contains(ext) && (mime == null || !mime.startsWith("audio/"))) continue;

                long size = sizeCol >= 0 ? cursor.getLong(sizeCol) : 0;
                String normPathKey = filePath != null ? filePath.toLowerCase(Locale.ROOT) : ("id:" + mediaId);
                if (!seenKeys.add(normPathKey)) continue;

                String fileName = new File(filePath).getName().toLowerCase(Locale.ROOT);
                String sig = size > 0 ? (fileName + "|" + size + "|" + Math.round(durMs / 1000.0)) : null;
                if (sig != null && !seenSignatures.add(sig)) continue;

                String dedupKey = filePath != null ? filePath : String.valueOf(mediaId);

                // Track top-level root folder (e.g. /storage/emulated/0/Music)
                String topRoot = extractTopRoot(filePath);
                if (topRoot != null) activeRoots.add(topRoot);

                Uri trackUri = ContentUris.withAppendedId(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, mediaId);
                long albumIdNum = albumIdCol >= 0 ? cursor.getLong(albumIdCol) : 0;
                long addedAt = addedCol >= 0 ? cursor.getLong(addedCol) * 1000L : System.currentTimeMillis();

                String rawTitle = titleCol >= 0 ? cursor.getString(titleCol) : null;
                String rawArtist = artistCol >= 0 ? cursor.getString(artistCol) : null;
                String rawAlbum = albumCol >= 0 ? cursor.getString(albumCol) : null;
                int rawTrack = trackCol >= 0 ? cursor.getInt(trackCol) : 0;
                int yearVal = yearCol >= 0 ? cursor.getInt(yearCol) : 0;

                String title = cleanTagOrFilename(rawTitle, dispName != null ? dispName : filePath);
                String artist = cleanUnknownArtist(rawArtist);
                String parentName = new File(filePath).getParentFile() != null
                    ? new File(filePath).getParentFile().getName()
                    : "Local Music";
                String album = (rawAlbum != null && !rawAlbum.trim().isEmpty() && !"<unknown>".equalsIgnoreCase(rawAlbum.trim()))
                    ? rawAlbum.trim()
                    : parentName;

                int discNumber = rawTrack >= 1000 ? rawTrack / 1000 : 1;
                Integer trackNumber = rawTrack > 0 ? (rawTrack % 1000) : null;
                if (trackNumber != null && trackNumber == 0) trackNumber = null;

                String id = sha1Short("ms:" + dedupKey);
                String coverId = albumIdNum > 0 ? ("alb_" + albumIdNum) : ("trk_" + id);

                server.registerTrack(id, new LocalMediaHttpServer.TrackTarget(trackUri, mime, size));
                server.registerCover(coverId, new LocalMediaHttpServer.CoverTarget(trackUri, albumIdNum));

                JSONObject track = new JSONObject();
                try {
                    track.put("id", id);
                    track.put("title", title);
                    track.put("artist", artist);
                    track.put("album", album);
                    track.put("albumArtist", artist);
                    track.put("year", yearVal > 0 ? yearVal : JSONObject.NULL);
                    track.put("genre", JSONObject.NULL);
                    track.put("trackNumber", trackNumber != null ? trackNumber : JSONObject.NULL);
                    track.put("discNumber", discNumber);
                    track.put("duration", durMs / 1000.0);
                    track.put("filePath", filePath);
                    track.put("ext", ext);
                    track.put("codec", cleanCodec(mime, ext));
                    track.put("sampleRate", JSONObject.NULL);
                    track.put("bitDepth", JSONObject.NULL);
                    track.put("bitrate", JSONObject.NULL);
                    track.put("coverId", coverId);
                    track.put("uri", trackUri.toString());
                    track.put("addedAt", addedAt);
                    track.put("size", size);
                    out.add(track);
                } catch (Exception ignored) {
                }
            }
        } catch (Exception ignored) {
        }
    }

    private void scanSafTree(Uri treeUri, List<JSONObject> out, Set<String> seenKeys, Set<String> seenSignatures) {
        try {
            String rootDocId = DocumentsContract.getTreeDocumentId(treeUri);
            Uri rootDocUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, rootDocId);
            String folderName = queryDisplayName(rootDocUri);
            if (folderName == null || folderName.isEmpty()) folderName = "Selected Folder";
            String realRoot = resolveExternalStoragePath(context, treeUri, rootDocId);
            String baseVirtual = realRoot != null ? realRoot : ("/Folders/" + folderName);
            activeRoots.add(baseVirtual);
            walkSafFolder(treeUri, rootDocId, baseVirtual, out, seenKeys, seenSignatures, 0);
        } catch (Exception ignored) {
        }
    }

    private void walkSafFolder(
        Uri treeUri,
        String parentDocId,
        String currentVirtualPath,
        List<JSONObject> out,
        Set<String> seenKeys,
        Set<String> seenSignatures,
        int depth
    ) {
        if (depth > 8) return;
        Uri childrenUri = DocumentsContract.buildChildDocumentsUriUsingTree(treeUri, parentDocId);
        String[] cols = {
            DocumentsContract.Document.COLUMN_DOCUMENT_ID,
            DocumentsContract.Document.COLUMN_DISPLAY_NAME,
            DocumentsContract.Document.COLUMN_MIME_TYPE,
            DocumentsContract.Document.COLUMN_SIZE
        };
        try (Cursor c = context.getContentResolver().query(childrenUri, cols, null, null, null)) {
            if (c == null) return;
            int idIdx = c.getColumnIndex(DocumentsContract.Document.COLUMN_DOCUMENT_ID);
            int nameIdx = c.getColumnIndex(DocumentsContract.Document.COLUMN_DISPLAY_NAME);
            int mimeIdx = c.getColumnIndex(DocumentsContract.Document.COLUMN_MIME_TYPE);
            while (c.moveToNext()) {
                String docId = idIdx >= 0 ? c.getString(idIdx) : null;
                String name = nameIdx >= 0 ? c.getString(nameIdx) : null;
                String mime = mimeIdx >= 0 ? c.getString(mimeIdx) : "";
                if (docId == null || name == null || name.startsWith(".")) continue;

                if (DocumentsContract.Document.MIME_TYPE_DIR.equals(mime)) {
                    walkSafFolder(treeUri, docId, currentVirtualPath + "/" + name, out, seenKeys, seenSignatures, depth + 1);
                } else {
                    String ext = getExtension(name);
                    if (AUDIO_EXTS.contains(ext) || (mime != null && mime.startsWith("audio/"))) {
                        Uri fileUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, docId);
                        scanSingleSafUri(fileUri, currentVirtualPath, out, seenKeys, seenSignatures);
                    }
                }
            }
        } catch (Exception ignored) {
        }
    }

    private void scanSingleSafUri(Uri uri, String virtualFolder, List<JSONObject> out, Set<String> seenKeys, Set<String> seenSignatures) {
        String uriStr = uri.toString();
        String resolvedPath = resolveExternalStoragePath(context, uri, null);
        if (resolvedPath != null && seenKeys.contains(resolvedPath.toLowerCase(Locale.ROOT))) {
            return;
        }
        if (!seenKeys.add(uriStr)) return;

        String displayName = queryDisplayName(uri);
        long size = querySize(uri);
        String mime = context.getContentResolver().getType(uri);
        String ext = getExtension(displayName != null ? displayName : uriStr);

        String title = null;
        String artist = null;
        String album = null;
        String yearStr = null;
        String trackStr = null;
        long durMs = 0;

        MediaMetadataRetriever mmr = new MediaMetadataRetriever();
        try {
            mmr.setDataSource(context, uri);
            title = mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_TITLE);
            artist = mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_ARTIST);
            album = mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_ALBUM);
            yearStr = mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_YEAR);
            trackStr = mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_CD_TRACK_NUMBER);
            String dur = mmr.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION);
            if (dur != null) durMs = Long.parseLong(dur);
        } catch (Exception ignored) {
        } finally {
            try {
                mmr.release();
            } catch (Exception ignored) {
            }
        }

        String fileNameLower = (displayName != null ? displayName : "").toLowerCase(Locale.ROOT);
        String sig = (size > 0 && !fileNameLower.isEmpty())
            ? (fileNameLower + "|" + size + "|" + Math.round(durMs / 1000.0))
            : null;
        if (sig != null && !seenSignatures.add(sig)) {
            return;
        }
        if (resolvedPath != null) {
            seenKeys.add(resolvedPath.toLowerCase(Locale.ROOT));
        }

        String finalTitle = cleanTagOrFilename(title, displayName != null ? displayName : "Audio Track");
        String finalArtist = cleanUnknownArtist(artist);
        String finalAlbum = (album != null && !album.trim().isEmpty())
            ? album.trim()
            : new File(virtualFolder).getName();

        Integer trackNumber = null;
        if (trackStr != null) {
            try {
                String firstPart = trackStr.split("/")[0].trim();
                int parsed = Integer.parseInt(firstPart);
                if (parsed > 0) trackNumber = parsed;
            } catch (Exception ignored) {
            }
        }
        Integer year = null;
        if (yearStr != null && yearStr.length() >= 4) {
            try {
                year = Integer.parseInt(yearStr.substring(0, 4));
            } catch (Exception ignored) {
            }
        }

        String virtualPath = virtualFolder + "/" + (displayName != null ? displayName : finalTitle + ext);
        String finalFilePath = resolvedPath != null ? resolvedPath : virtualPath;
        String id = sha1Short("saf:" + (resolvedPath != null ? resolvedPath : uriStr));
        String coverId = "trk_" + id;

        server.registerTrack(id, new LocalMediaHttpServer.TrackTarget(uri, mime, size));
        server.registerCover(coverId, new LocalMediaHttpServer.CoverTarget(uri, 0));

        JSONObject track = new JSONObject();
        try {
            track.put("id", id);
            track.put("title", finalTitle);
            track.put("artist", finalArtist);
            track.put("album", finalAlbum);
            track.put("albumArtist", finalArtist);
            track.put("year", year != null ? year : JSONObject.NULL);
            track.put("genre", JSONObject.NULL);
            track.put("trackNumber", trackNumber != null ? trackNumber : JSONObject.NULL);
            track.put("discNumber", 1);
            track.put("duration", durMs / 1000.0);
            track.put("filePath", finalFilePath);
            track.put("ext", ext);
            track.put("codec", cleanCodec(mime, ext));
            track.put("sampleRate", JSONObject.NULL);
            track.put("bitDepth", JSONObject.NULL);
            track.put("bitrate", JSONObject.NULL);
            track.put("coverId", coverId);
            track.put("uri", uriStr);
            track.put("addedAt", System.currentTimeMillis());
            track.put("size", size);
            out.add(track);
        } catch (Exception ignored) {
        }
    }

    private JSONObject buildPayload(List<JSONObject> tracks) {
        Map<String, JSONObject> albumMap = new LinkedHashMap<>();
        Map<String, JSONObject> artistMap = new LinkedHashMap<>();
        Map<String, Set<String>> artistAlbums = new HashMap<>();

        lastTracksById.clear();

        try {
            for (JSONObject t : tracks) {
                String albumName = t.optString("album", "Unknown Album");
                String albumArtist = t.optString("albumArtist", t.optString("artist", "Local Artist"));
                String filePath = t.optString("filePath", "");
                String dir = new File(filePath).getParent() != null ? new File(filePath).getParent() : "";
                String albKey = albumName.toLowerCase(Locale.ROOT) + "::" +
                    (albumArtist.isEmpty() ? dir : albumArtist).toLowerCase(Locale.ROOT);
                String albId = base64Short(albKey);
                String artName = t.optString("artist", "Local Artist");
                String artId = "art_" + base64Short(artName.toLowerCase(Locale.ROOT));

                t.put("albumId", albId);
                t.put("artistId", artId);
                String tid = t.optString("id");
                boolean hasLyrics = store.getCustomLyrics(tid) != null || findSidecarLrcFile(filePath) != null;
                t.put("hasLyrics", hasLyrics);
                lastTracksById.put(tid, t);

                JSONObject alb = albumMap.get(albId);
                if (alb == null) {
                    alb = new JSONObject();
                    alb.put("id", albId);
                    alb.put("title", albumName);
                    alb.put("artist", albumArtist);
                    alb.put("artistId", "art_" + base64Short(albumArtist.toLowerCase(Locale.ROOT)));
                    alb.put("year", t.opt("year"));
                    alb.put("genre", t.opt("genre"));
                    alb.put("coverId", t.opt("coverId"));
                    alb.put("trackIds", new JSONArray());
                    alb.put("duration", 0.0);
                    alb.put("codec", t.opt("codec"));
                    albumMap.put(albId, alb);
                }
                alb.getJSONArray("trackIds").put(tid);
                alb.put("duration", alb.optDouble("duration", 0) + t.optDouble("duration", 0));

                JSONObject art = artistMap.get(artId);
                if (art == null) {
                    art = new JSONObject();
                    art.put("id", artId);
                    art.put("name", artName);
                    art.put("coverId", t.opt("coverId"));
                    art.put("trackIds", new JSONArray());
                    art.put("albumIds", new JSONArray());
                    art.put("duration", 0.0);
                    artistMap.put(artId, art);
                    artistAlbums.put(artId, new HashSet<>());
                }
                art.getJSONArray("trackIds").put(tid);
                art.put("duration", art.optDouble("duration", 0) + t.optDouble("duration", 0));
                if (artistAlbums.get(artId).add(albId)) {
                    art.getJSONArray("albumIds").put(albId);
                }
            }

            List<JSONObject> sortedAlbums = new ArrayList<>(albumMap.values());
            sortedAlbums.sort((a, b) -> a.optString("title").compareToIgnoreCase(b.optString("title")));

            List<JSONObject> sortedArtists = new ArrayList<>(artistMap.values());
            sortedArtists.sort((a, b) -> a.optString("name").compareToIgnoreCase(b.optString("name")));

            JSONArray tracksArr = new JSONArray();
            for (JSONObject t : tracks) tracksArr.put(t);

            JSONArray albumsArr = new JSONArray();
            for (JSONObject a : sortedAlbums) albumsArr.put(a);

            JSONArray artistsArr = new JSONArray();
            for (JSONObject a : sortedArtists) artistsArr.put(a);

            JSONArray foldersArr = new JSONArray();
            List<String> sortedRoots = new ArrayList<>(activeRoots);
            Collections.sort(sortedRoots);
            for (String r : sortedRoots) foldersArr.put(r);

            JSONObject payload = new JSONObject();
            payload.put("tracks", tracksArr);
            payload.put("albums", albumsArr);
            payload.put("artists", artistsArr);
            payload.put("playlists", store.getPlaylists());
            payload.put("folders", foldersArr);
            payload.put("files", store.getFiles());
            payload.put("recentlyPlayed", store.getRecentlyPlayed());
            payload.put("lastScanAt", store.getLastScanAt());
            return payload;
        } catch (Exception e) {
            return new JSONObject();
        }
    }

    public JSONObject getTrackMeta(String trackId) {
        return trackId != null ? lastTracksById.get(trackId) : null;
    }

    public JSONObject resolveLyrics(String trackId) {
        String custom = store.getCustomLyrics(trackId);
        if (custom != null) {
            return parseLyricsText(custom, "custom");
        }
        JSONObject track = lastTracksById.get(trackId);
        if (track != null) {
            String filePath = track.optString("filePath", "");
            File sidecar = findSidecarLrcFile(filePath);
            if (sidecar != null) {
                try {
                    String content = readTextFile(sidecar);
                    if (!content.trim().isEmpty()) {
                        return parseLyricsText(content, "sidecar");
                    }
                } catch (Exception ignored) {
                }
            }

            String uriStr = track.optString("uri", "");
            if (!uriStr.isEmpty()) {
                String embedded = extractId3Uslt(Uri.parse(uriStr));
                if (embedded != null && !embedded.trim().isEmpty()) {
                    return parseLyricsText(embedded, "embedded");
                }
            }
        }
        return parseLyricsText("", "none");
    }

    private File findSidecarLrcFile(String filePath) {
        if (filePath == null || filePath.isEmpty() || !filePath.startsWith("/storage/")) return null;
        File audioFile = new File(filePath);
        File dir = audioFile.getParentFile();
        if (dir == null || !dir.exists()) return null;
        String name = audioFile.getName();
        int dot = name.lastIndexOf('.');
        String stem = dot > 0 ? name.substring(0, dot) : name;
        File lrc = new File(dir, stem + ".lrc");
        if (lrc.exists() && lrc.isFile() && lrc.canRead()) return lrc;
        File txt = new File(dir, stem + ".txt");
        if (txt.exists() && txt.isFile() && txt.canRead()) return txt;
        return null;
    }

    private String readTextFile(File f) throws Exception {
        StringBuilder sb = new StringBuilder();
        try (BufferedReader br = new BufferedReader(new InputStreamReader(new FileInputStream(f), StandardCharsets.UTF_8))) {
            String line;
            while ((line = br.readLine()) != null) {
                sb.append(line).append('\n');
            }
        }
        return sb.toString();
    }

    /**
     * Lightweight ID3v2 USLT lyrics extractor reading up to 512 KB of header.
     */
    private String extractId3Uslt(Uri uri) {
        try (InputStream is = context.getContentResolver().openInputStream(uri)) {
            if (is == null) return null;
            byte[] header = new byte[10];
            if (is.read(header) < 10) return null;
            if (header[0] != 'I' || header[1] != 'D' || header[2] != '3') return null;
            int version = header[3] & 0xFF;
            int tagSize = ((header[6] & 0x7F) << 21)
                | ((header[7] & 0x7F) << 14)
                | ((header[8] & 0x7F) << 7)
                | (header[9] & 0x7F);
            int toRead = Math.min(tagSize, 512 * 1024);
            byte[] buf = new byte[toRead];
            int offset = 0;
            while (offset < toRead) {
                int r = is.read(buf, offset, toRead - offset);
                if (r < 0) break;
                offset += r;
            }
            int pos = 0;
            while (pos + 10 <= offset) {
                if (buf[pos] == 0) break;
                String frameId = new String(buf, pos, 4, StandardCharsets.US_ASCII);
                int frameSize;
                if (version == 4) {
                    frameSize = ((buf[pos + 4] & 0x7F) << 21)
                        | ((buf[pos + 5] & 0x7F) << 14)
                        | ((buf[pos + 6] & 0x7F) << 7)
                        | (buf[pos + 7] & 0x7F);
                } else {
                    frameSize = ((buf[pos + 4] & 0xFF) << 24)
                        | ((buf[pos + 5] & 0xFF) << 16)
                        | ((buf[pos + 6] & 0xFF) << 8)
                        | (buf[pos + 7] & 0xFF);
                }
                pos += 10;
                if (frameSize <= 0 || pos + frameSize > offset) break;
                if ("USLT".equals(frameId) && frameSize > 4) {
                    int enc = buf[pos] & 0xFF;
                    Charset cs = enc == 1 || enc == 2 ? StandardCharsets.UTF_16
                        : enc == 3 ? StandardCharsets.UTF_8 : StandardCharsets.ISO_8859_1;
                    int p = pos + 4; // skip encoding (1) + language (3)
                    // skip content descriptor up to null terminator
                    if (enc == 1 || enc == 2) {
                        while (p + 1 < pos + frameSize && !(buf[p] == 0 && buf[p + 1] == 0)) p += 2;
                        p += 2;
                    } else {
                        while (p < pos + frameSize && buf[p] != 0) p++;
                        p += 1;
                    }
                    if (p < pos + frameSize) {
                        return new String(buf, p, (pos + frameSize) - p, cs).trim();
                    }
                }
                pos += frameSize;
            }
        } catch (Exception ignored) {
        }
        return null;
    }

    private JSONObject parseLyricsText(String rawText, String source) {
        JSONObject result = new JSONObject();
        try {
            if (rawText == null || rawText.trim().isEmpty()) {
                result.put("synced", false);
                result.put("rawText", "");
                result.put("lines", new JSONArray());
                result.put("source", source);
                return result;
            }

            String[] rawLines = rawText.replace("\uFEFF", "").split("\\r?\\n");
            int offsetMs = 0;
            List<double[]> timedTimes = new ArrayList<>();
            List<String> timedTexts = new ArrayList<>();
            List<String> plainTexts = new ArrayList<>();

            for (String rawLine : rawLines) {
                String trimmed = rawLine.trim();
                Matcher metaM = LRC_META_RE.matcher(trimmed);
                if (metaM.matches()) {
                    if ("offset".equalsIgnoreCase(metaM.group(1))) {
                        try {
                            offsetMs = Integer.parseInt(metaM.group(2).trim());
                        } catch (Exception ignored) {
                        }
                    }
                    continue;
                }

                Matcher m = LRC_TIME_RE.matcher(trimmed);
                List<Double> timestamps = new ArrayList<>();
                while (m.find()) {
                    int mins = Integer.parseInt(m.group(1));
                    int secs = Integer.parseInt(m.group(2));
                    String fracStr = m.group(3) != null ? m.group(3) : "0";
                    double frac = fracStr.length() == 3
                        ? Integer.parseInt(fracStr) / 1000.0
                        : Integer.parseInt(fracStr) / Math.pow(10, fracStr.length());
                    timestamps.add(mins * 60.0 + secs + frac);
                }

                String cleanText = LRC_TIME_RE.matcher(trimmed).replaceAll("").trim();
                if (!timestamps.isEmpty()) {
                    for (double t : timestamps) {
                        timedTimes.add(new double[]{Math.max(0, t + offsetMs / 1000.0)});
                        timedTexts.add(cleanText.isEmpty() ? "♪" : cleanText);
                    }
                } else {
                    plainTexts.add(trimmed);
                }
            }

            if (timedTimes.size() >= 2) {
                List<Integer> order = new ArrayList<>();
                for (int i = 0; i < timedTimes.size(); i++) order.add(i);
                order.sort((a, b) -> Double.compare(timedTimes.get(a)[0], timedTimes.get(b)[0]));
                JSONArray lines = new JSONArray();
                for (int idx : order) {
                    JSONObject obj = new JSONObject();
                    obj.put("time", timedTimes.get(idx)[0]);
                    obj.put("text", timedTexts.get(idx));
                    lines.put(obj);
                }
                result.put("synced", true);
                result.put("rawText", rawText);
                result.put("lines", lines);
                result.put("source", source);
                return result;
            }

            while (!plainTexts.isEmpty() && plainTexts.get(0).isEmpty()) plainTexts.remove(0);
            while (!plainTexts.isEmpty() && plainTexts.get(plainTexts.size() - 1).isEmpty()) {
                plainTexts.remove(plainTexts.size() - 1);
            }

            JSONArray lines = new JSONArray();
            for (String pt : plainTexts) {
                JSONObject obj = new JSONObject();
                obj.put("time", JSONObject.NULL);
                obj.put("text", pt);
                lines.put(obj);
            }
            result.put("synced", false);
            result.put("rawText", rawText);
            result.put("lines", lines);
            result.put("source", source);
        } catch (Exception ignored) {
        }
        return result;
    }

    private String queryDisplayName(Uri uri) {
        try (Cursor c = context.getContentResolver().query(uri, new String[]{OpenableColumns.DISPLAY_NAME}, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                int idx = c.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                if (idx >= 0) return c.getString(idx);
            }
        } catch (Exception ignored) {
        }
        return uri.getLastPathSegment();
    }

    private long querySize(Uri uri) {
        try (Cursor c = context.getContentResolver().query(uri, new String[]{OpenableColumns.SIZE}, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                int idx = c.getColumnIndex(OpenableColumns.SIZE);
                if (idx >= 0) return c.getLong(idx);
            }
        } catch (Exception ignored) {
        }
        return 0;
    }

    private static String buildReadablePath(String dataPath, String relPath, String dispName, long id) {
        if (dataPath != null && !dataPath.trim().isEmpty()) {
            return dataPath.replace("\\", "/");
        }
        if (relPath != null && dispName != null) {
            String cleanRel = relPath.startsWith("/") ? relPath.substring(1) : relPath;
            return "/storage/emulated/0/" + cleanRel + dispName;
        }
        return "/storage/emulated/0/Music/track_" + id;
    }

    private static String resolveExternalStoragePath(Context ctx, Uri uri, String explicitDocId) {
        if (uri == null) return null;
        try {
            if (!"com.android.externalstorage.documents".equals(uri.getAuthority())) {
                return null;
            }
            String docId = explicitDocId;
            if (docId == null && ctx != null && DocumentsContract.isDocumentUri(ctx, uri)) {
                docId = DocumentsContract.getDocumentId(uri);
            }
            if (docId == null) {
                List<String> segs = uri.getPathSegments();
                if (segs != null && segs.size() >= 2 && "document".equals(segs.get(segs.size() - 2))) {
                    docId = segs.get(segs.size() - 1);
                }
            }
            if (docId != null && docId.startsWith("primary:")) {
                String rel = docId.substring("primary:".length());
                return rel.isEmpty() ? "/storage/emulated/0" : ("/storage/emulated/0/" + rel);
            }
        } catch (Exception ignored) {
        }
        return null;
    }

    private static String extractTopRoot(String filePath) {
        if (filePath == null) return null;
        if (filePath.startsWith("/storage/emulated/0/")) {
            String rest = filePath.substring("/storage/emulated/0/".length());
            int slash = rest.indexOf('/');
            String first = slash > 0 ? rest.substring(0, slash) : "Music";
            return "/storage/emulated/0/" + first;
        }
        File parent = new File(filePath).getParentFile();
        return parent != null ? parent.getAbsolutePath() : null;
    }

    private static String getExtension(String nameOrPath) {
        if (nameOrPath == null) return "";
        int dot = nameOrPath.lastIndexOf('.');
        return dot >= 0 ? nameOrPath.substring(dot).toLowerCase(Locale.ROOT) : "";
    }

    private static String cleanTagOrFilename(String tag, String fallbackName) {
        if (tag != null && !tag.trim().isEmpty() && !"<unknown>".equalsIgnoreCase(tag.trim())) {
            return tag.trim();
        }
        String name = new File(fallbackName != null ? fallbackName : "Track").getName();
        int dot = name.lastIndexOf('.');
        String stem = dot > 0 ? name.substring(0, dot) : name;
        if (stem.contains("_") && !stem.contains(" ")) stem = stem.replace('_', ' ');
        return stem.trim();
    }

    private static String cleanUnknownArtist(String artist) {
        if (artist == null || artist.trim().isEmpty() || "<unknown>".equalsIgnoreCase(artist.trim())) {
            return "Local Artist";
        }
        return artist.trim();
    }

    private static String cleanCodec(String mime, String ext) {
        String up = (mime != null ? mime : "").toUpperCase(Locale.ROOT);
        if (up.contains("FLAC")) return "FLAC";
        if (up.contains("MPEG") || ".mp3".equals(ext)) return "MP3";
        if (up.contains("MP4") || up.contains("AAC") || ".m4a".equals(ext) || ".mp4".equals(ext)) return "AAC";
        if (up.contains("OPUS") || ".opus".equals(ext)) return "OPUS";
        if (up.contains("OGG") || up.contains("VORBIS")) return "OGG";
        if (up.contains("WAV") || ".wav".equals(ext)) return "WAV";
        return ext.isEmpty() ? "AUDIO" : ext.substring(1).toUpperCase(Locale.ROOT);
    }

    private static String sha1Short(String s) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-1");
            byte[] dig = md.digest(s.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            for (int i = 0; i < 8 && i < dig.length; i++) {
                sb.append(String.format(Locale.US, "%02x", dig[i] & 0xFF));
            }
            return sb.toString();
        } catch (Exception e) {
            return Integer.toHexString(s.hashCode());
        }
    }

    private static String base64Short(String s) {
        String enc = Base64.encodeToString(s.getBytes(StandardCharsets.UTF_8), Base64.URL_SAFE | Base64.NO_WRAP | Base64.NO_PADDING);
        return enc.length() > 24 ? enc.substring(0, 24) : enc;
    }
}
