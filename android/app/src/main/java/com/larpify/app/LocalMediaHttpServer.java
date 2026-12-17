package com.larpify.app;

import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.Context;
import android.content.res.AssetFileDescriptor;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.MediaMetadataRetriever;
import android.net.Uri;
import android.os.Build;
import android.provider.MediaStore;
import android.util.Size;
import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.InetAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class LocalMediaHttpServer {
    public static class TrackTarget {
        public final Uri uri;
        public final String mimeType;
        public final long size;

        public TrackTarget(Uri uri, String mimeType, long size) {
            this.uri = uri;
            this.mimeType = mimeType;
            this.size = size;
        }
    }

    public static class CoverTarget {
        public final Uri trackUri;
        public final long albumId;

        public CoverTarget(Uri trackUri, long albumId) {
            this.trackUri = trackUri;
            this.albumId = albumId;
        }
    }

    private final Context context;
    private final File coverCacheDir;
    private final Map<String, TrackTarget> trackTargets = new ConcurrentHashMap<>();
    private final Map<String, CoverTarget> coverTargets = new ConcurrentHashMap<>();
    private final ExecutorService pool = Executors.newCachedThreadPool();

    private ServerSocket serverSocket;
    private volatile boolean running = false;
    private int port = 0;

    public LocalMediaHttpServer(Context context) {
        this.context = context.getApplicationContext();
        this.coverCacheDir = new File(this.context.getCacheDir(), "covers");
        if (!coverCacheDir.exists()) {
            //noinspection ResultOfMethodCallIgnored
            coverCacheDir.mkdirs();
        }
    }

    public void start() throws IOException {
        if (running) return;
        serverSocket = new ServerSocket(0, 64, InetAddress.getByName("127.0.0.1"));
        port = serverSocket.getLocalPort();
        running = true;
        pool.execute(() -> {
            while (running && !serverSocket.isClosed()) {
                try {
                    Socket client = serverSocket.accept();
                    pool.execute(() -> handleClient(client));
                } catch (IOException ignored) {
                    if (!running) break;
                }
            }
        });
    }

    public void stop() {
        running = false;
        try {
            if (serverSocket != null) serverSocket.close();
        } catch (IOException ignored) {
        }
        pool.shutdownNow();
    }

    public String getBaseUrl() {
        return "http://127.0.0.1:" + port;
    }

    public void registerTrack(String id, TrackTarget target) {
        trackTargets.put(id, target);
    }

    public void registerCover(String coverId, CoverTarget target) {
        coverTargets.put(coverId, target);
    }

    public TrackTarget getTrackTarget(String id) {
        return id != null ? trackTargets.get(id) : null;
    }

    public Bitmap loadCoverBitmap(String coverId, int maxPx) {
        byte[] bytes = getCoverBytes(coverId);
        if (bytes == null || bytes.length == 0) return null;
        try {
            BitmapFactory.Options bounds = new BitmapFactory.Options();
            bounds.inJustDecodeBounds = true;
            BitmapFactory.decodeByteArray(bytes, 0, bytes.length, bounds);
            int sampleSize = 1;
            int maxDim = Math.max(bounds.outWidth, bounds.outHeight);
            if (maxPx > 0 && maxDim > maxPx) {
                while ((maxDim / (sampleSize * 2)) >= maxPx) {
                    sampleSize *= 2;
                }
            }
            BitmapFactory.Options opts = new BitmapFactory.Options();
            opts.inSampleSize = sampleSize;
            return BitmapFactory.decodeByteArray(bytes, 0, bytes.length, opts);
        } catch (Exception ignored) {
            return null;
        }
    }

    private byte[] getCoverBytes(String coverId) {
        if (coverId == null || coverId.isEmpty()) return null;
        String safeName = new File(coverId).getName();
        File cached = new File(coverCacheDir, safeName + ".jpg");
        if (cached.exists() && cached.length() > 0) {
            try {
                return readAllBytes(cached);
            } catch (IOException ignored) {
            }
        }
        CoverTarget target = coverTargets.get(coverId);
        if (target == null) return null;
        byte[] bytes = extractCoverBytes(target);
        if (bytes != null && bytes.length > 0) {
            try (FileOutputStream fos = new FileOutputStream(cached)) {
                fos.write(bytes);
            } catch (IOException ignored) {
            }
        }
        return bytes;
    }

    private void handleClient(Socket socket) {
        try (Socket s = socket) {
            s.setSoTimeout(30000);
            s.setTcpNoDelay(true);
            BufferedReader reader = new BufferedReader(
                new InputStreamReader(s.getInputStream(), StandardCharsets.US_ASCII)
            );
            String requestLine = reader.readLine();
            if (requestLine == null || requestLine.isEmpty()) return;

            String[] parts = requestLine.split(" ");
            if (parts.length < 2) return;
            String method = parts[0].toUpperCase();
            String rawPath = parts[1];
            int qIdx = rawPath.indexOf('?');
            if (qIdx >= 0) rawPath = rawPath.substring(0, qIdx);

            String rangeHeader = null;
            String line;
            while ((line = reader.readLine()) != null && !line.isEmpty()) {
                int colon = line.indexOf(':');
                if (colon > 0) {
                    String key = line.substring(0, colon).trim().toLowerCase();
                    if ("range".equals(key)) {
                        rangeHeader = line.substring(colon + 1).trim();
                    }
                }
            }

            OutputStream out = s.getOutputStream();
            if (!"GET".equals(method) && !"HEAD".equals(method)) {
                sendJson(out, 405, "Method Not Allowed", "{\"error\":\"Method not allowed\"}", false);
                return;
            }
            boolean headOnly = "HEAD".equals(method);

            if (rawPath.startsWith("/stream/")) {
                String id = URLDecoder.decode(rawPath.substring("/stream/".length()), "UTF-8");
                handleStream(out, id, rangeHeader, headOnly);
            } else if (rawPath.startsWith("/cover/")) {
                String cid = URLDecoder.decode(rawPath.substring("/cover/".length()), "UTF-8");
                handleCover(out, cid, headOnly);
            } else {
                sendJson(out, 404, "Not Found", "{\"error\":\"Not found\"}", headOnly);
            }
        } catch (Exception ignored) {
        }
    }

    private void handleStream(OutputStream out, String trackId, String rangeHeader, boolean headOnly) throws IOException {
        TrackTarget target = trackTargets.get(trackId);
        if (target == null) {
            sendJson(out, 404, "Not Found", "{\"error\":\"Audio file not found on device.\"}", headOnly);
            return;
        }

        ContentResolver resolver = context.getContentResolver();
        AssetFileDescriptor afd = null;
        try {
            afd = resolver.openAssetFileDescriptor(target.uri, "r");
        } catch (Exception e) {
            sendJson(out, 404, "Not Found", "{\"error\":\"Local audio file could not be opened.\"}", headOnly);
            return;
        }

        if (afd == null) {
            sendJson(out, 404, "Not Found", "{\"error\":\"Local audio file unavailable.\"}", headOnly);
            return;
        }

        try (AssetFileDescriptor closableAfd = afd;
             InputStream is = closableAfd.createInputStream()) {
            long total = closableAfd.getLength();
            if (total <= 0) total = target.size;
            String mime = target.mimeType != null && !target.mimeType.isEmpty()
                ? target.mimeType
                : "audio/mpeg";

            if (total > 0 && rangeHeader != null && rangeHeader.startsWith("bytes=")) {
                String spec = rangeHeader.substring("bytes=".length()).trim();
                int comma = spec.indexOf(',');
                if (comma >= 0) spec = spec.substring(0, comma);
                String[] bounds = spec.split("-", -1);
                long start = 0;
                long end = total - 1;
                if (!bounds[0].isEmpty()) {
                    start = Long.parseLong(bounds[0]);
                    if (bounds.length > 1 && !bounds[1].isEmpty()) {
                        end = Math.min(Long.parseLong(bounds[1]), total - 1);
                    }
                } else if (bounds.length > 1 && !bounds[1].isEmpty()) {
                    long suffix = Long.parseLong(bounds[1]);
                    start = Math.max(0, total - suffix);
                }

                if (start >= total || end < start) {
                    String hdr = "HTTP/1.1 416 Range Not Satisfiable\r\n" +
                        "Content-Range: bytes */" + total + "\r\n" +
                        "Connection: close\r\n\r\n";
                    out.write(hdr.getBytes(StandardCharsets.US_ASCII));
                    out.flush();
                    return;
                }

                long len = end - start + 1;
                String hdr = "HTTP/1.1 206 Partial Content\r\n" +
                    "Content-Type: " + mime + "\r\n" +
                    "Accept-Ranges: bytes\r\n" +
                    "Content-Range: bytes " + start + "-" + end + "/" + total + "\r\n" +
                    "Content-Length: " + len + "\r\n" +
                    "Access-Control-Allow-Origin: *\r\n" +
                    "Connection: close\r\n\r\n";
                out.write(hdr.getBytes(StandardCharsets.US_ASCII));
                if (!headOnly) {
                    skipFully(is, start);
                    copyBounded(is, out, len);
                }
                out.flush();
            } else {
                StringBuilder hdr = new StringBuilder();
                hdr.append("HTTP/1.1 200 OK\r\n");
                hdr.append("Content-Type: ").append(mime).append("\r\n");
                hdr.append("Accept-Ranges: bytes\r\n");
                if (total > 0) hdr.append("Content-Length: ").append(total).append("\r\n");
                hdr.append("Access-Control-Allow-Origin: *\r\n");
                hdr.append("Connection: close\r\n\r\n");
                out.write(hdr.toString().getBytes(StandardCharsets.US_ASCII));
                if (!headOnly) {
                    byte[] buf = new byte[16384];
                    int n;
                    while ((n = is.read(buf)) != -1) {
                        out.write(buf, 0, n);
                    }
                }
                out.flush();
            }
        } catch (Exception ignored) {
        }
    }

    private void handleCover(OutputStream out, String coverId, boolean headOnly) throws IOException {
        byte[] bytes = getCoverBytes(coverId);

        if (bytes == null || bytes.length == 0) {
            String hdr = "HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n";
            out.write(hdr.getBytes(StandardCharsets.US_ASCII));
            out.flush();
            return;
        }

        String hdr = "HTTP/1.1 200 OK\r\n" +
            "Content-Type: image/jpeg\r\n" +
            "Content-Length: " + bytes.length + "\r\n" +
            "Cache-Control: public, max-age=31536000, immutable\r\n" +
            "Access-Control-Allow-Origin: *\r\n" +
            "Connection: close\r\n\r\n";
        out.write(hdr.getBytes(StandardCharsets.US_ASCII));
        if (!headOnly) {
            out.write(bytes);
        }
        out.flush();
    }

    private byte[] extractCoverBytes(CoverTarget target) {
        // 1. Try MediaStore album thumbnail on API 29+
        if (Build.VERSION.SDK_INT >= 29 && target.albumId > 0) {
            try {
                Uri albumUri = ContentUris.withAppendedId(
                    MediaStore.Audio.Albums.EXTERNAL_CONTENT_URI,
                    target.albumId
                );
                Bitmap bmp = context.getContentResolver().loadThumbnail(albumUri, new Size(512, 512), null);
                if (bmp != null) {
                    ByteArrayOutputStream bos = new ByteArrayOutputStream();
                    bmp.compress(Bitmap.CompressFormat.JPEG, 88, bos);
                    bmp.recycle();
                    byte[] arr = bos.toByteArray();
                    if (arr.length > 0) return arr;
                }
            } catch (Exception ignored) {
            }
        }

        // 2. Fall back to embedded picture via MediaMetadataRetriever
        if (target.trackUri != null) {
            MediaMetadataRetriever mmr = new MediaMetadataRetriever();
            try {
                mmr.setDataSource(context, target.trackUri);
                byte[] pic = mmr.getEmbeddedPicture();
                if (pic != null && pic.length > 0) return pic;
            } catch (Exception ignored) {
            } finally {
                try {
                    mmr.release();
                } catch (Exception ignored) {
                }
            }
        }
        return null;
    }

    private static void skipFully(InputStream is, long toSkip) throws IOException {
        if (toSkip <= 0) return;
        if (is instanceof FileInputStream) {
            try {
                ((FileInputStream) is).getChannel().position(toSkip);
                return;
            } catch (IOException ignored) {
                // Fall back to stream skip if channel is non-seekable
            }
        }
        long remaining = toSkip;
        byte[] skipBuf = new byte[8192];
        while (remaining > 0) {
            long skipped = is.skip(remaining);
            if (skipped > 0) {
                remaining -= skipped;
            } else {
                int r = is.read(skipBuf, 0, (int) Math.min(skipBuf.length, remaining));
                if (r < 0) break;
                remaining -= r;
            }
        }
    }

    private static void copyBounded(InputStream is, OutputStream out, long len) throws IOException {
        byte[] buf = new byte[16384];
        long remaining = len;
        while (remaining > 0) {
            int n = is.read(buf, 0, (int) Math.min(buf.length, remaining));
            if (n < 0) break;
            out.write(buf, 0, n);
            remaining -= n;
        }
    }

    private static byte[] readAllBytes(File file) throws IOException {
        try (FileInputStream fis = new FileInputStream(file);
             ByteArrayOutputStream bos = new ByteArrayOutputStream()) {
            byte[] buf = new byte[8192];
            int n;
            while ((n = fis.read(buf)) != -1) {
                bos.write(buf, 0, n);
            }
            return bos.toByteArray();
        }
    }

    private static void sendJson(OutputStream out, int code, String reason, String json, boolean headOnly) throws IOException {
        byte[] body = json.getBytes(StandardCharsets.UTF_8);
        String hdr = "HTTP/1.1 " + code + " " + reason + "\r\n" +
            "Content-Type: application/json\r\n" +
            "Content-Length: " + body.length + "\r\n" +
            "Access-Control-Allow-Origin: *\r\n" +
            "Connection: close\r\n\r\n";
        out.write(hdr.getBytes(StandardCharsets.US_ASCII));
        if (!headOnly) out.write(body);
        out.flush();
    }
}
