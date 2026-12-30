package app.levelup.ecosystem.localai;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.SystemClock;
import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import androidx.work.Data;
import androidx.work.ForegroundInfo;
import androidx.work.Worker;
import androidx.work.WorkerParameters;
import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Locale;

/**
 * Resilient, session-guarded WorkManager downloader for on-device MediaPipe (.task) LLM weights.
 * Supports foreground dataSync promotion, in-worker HTTP Range auto-reconnects, strict HTTPS
 * redirect validation, free-space checks, live speed reporting, and SHA-256 verification.
 */
public class ModelDownloadWorker extends Worker {

    public static final String KEY_MODEL_ID = "model_id";
    public static final String KEY_ALLOW_METERED = "allow_metered";
    public static final String KEY_SESSION_ID = "session_id";

    private static final int MAX_REDIRECTS = 6;
    private static final int MAX_IN_WORKER_RECONNECTS = 6;
    private static final int MAX_WORKMANAGER_RETRIES = 8;
    private static final int CONNECT_TIMEOUT_MS = 25_000;
    private static final int READ_TIMEOUT_MS = 60_000;
    private static final long PROGRESS_THROTTLE_MS = 400L;
    private static final long FLUSH_INTERVAL_MS = 4_000L;

    public ModelDownloadWorker(@NonNull Context context, @NonNull WorkerParameters params) {
        super(context, params);
    }

    @NonNull
    @Override
    public Result doWork() {
        Context ctx = getApplicationContext();
        LocalAiStorage storage = new LocalAiStorage(ctx);

        String modelId = getInputData().getString(KEY_MODEL_ID);
        boolean allowMetered = getInputData().getBoolean(KEY_ALLOW_METERED, false);
        String sessionId = getInputData().getString(KEY_SESSION_ID);
        if (sessionId == null) sessionId = "";

        // If a newer download session or explicit pause already replaced this worker, exit silently
        if (!sessionId.isEmpty() && !storage.isCurrentDownloadSession(sessionId)) {
            return Result.success();
        }
        if (storage.isUserPaused()) {
            return Result.failure(errorData("PAUSED", "Paused by user"));
        }

        LocalAiConstants.ModelSpec spec = LocalAiConstants.findModelById(modelId);
        if (spec == null) {
            storage.setDownloadState("failed", safe(modelId), 0L, 0L, 0, "Selected model was not found.", "MODEL_UNKNOWN", 0L);
            LevelUpLocalAiPlugin.emitDownloadSnapshot(ctx);
            return Result.failure(errorData("MODEL_UNKNOWN", "Selected model was not found."));
        }

        // Respect Wi-Fi only preference unless explicitly confirmed by the user for this download
        if (!allowMetered && storage.isWifiOnly()) {
            String net = LocalAiStorage.getNetworkType(ctx);
            if ("cellular".equals(net)) {
                long saved = LocalAiConstants.getPartialModelFile(ctx, spec).length();
                storage.setDownloadState(
                        "queued",
                        spec.id,
                        saved,
                        spec.sizeBytes,
                        pct(saved, spec.sizeBytes),
                        "Waiting for Wi-Fi (Wi-Fi only is enabled).",
                        "WAITING_WIFI",
                        0L
                );
                LevelUpLocalAiPlugin.emitDownloadSnapshot(ctx);
                return Result.retry();
            }
        }

        File partFile = LocalAiConstants.getPartialModelFile(ctx, spec);
        File finalFile = LocalAiConstants.getModelFile(ctx, spec);

        // If already present & valid checksum, mark installed immediately without re-downloading
        if (finalFile.exists() && finalFile.length() == spec.sizeBytes) {
            if (!isSessionActive(storage, sessionId)) return Result.success();
            storage.setDownloadState("verifying", spec.id, spec.sizeBytes, spec.sizeBytes, 99, "", "", 0L);
            LevelUpLocalAiPlugin.emitDownloadSnapshot(ctx);
            if (verifySha256(finalFile, spec.sha256)) {
                storage.setInstalledModel(spec, finalFile.length(), true);
                storage.setDownloadState("ready", spec.id, finalFile.length(), spec.sizeBytes, 100, "", "", 0L);
                LevelUpLocalAiPlugin.emitStateSnapshot(ctx);
                return Result.success();
            } else {
                //noinspection ResultOfMethodCallIgnored
                finalFile.delete();
            }
        }

        long existingBytes = partFile.exists() ? partFile.length() : 0L;
        if (spec.sizeBytes > 0L && existingBytes > spec.sizeBytes) {
            // Corrupted partial file larger than expected size
            //noinspection ResultOfMethodCallIgnored
            partFile.delete();
            existingBytes = 0L;
        }

        long remainingNeeded = Math.max(0L, spec.sizeBytes - existingBytes) + LocalAiConstants.STORAGE_SAFETY_BUFFER_BYTES;
        long availableBytes = LocalAiStorage.getAvailableStorageBytes(ctx);
        if (availableBytes > 0L && availableBytes < remainingNeeded) {
            String msg = String.format(
                    Locale.US,
                    "Not enough free storage. Need ~%.1f GB free (including 500 MB buffer), currently %.1f GB available.",
                    remainingNeeded / (1024.0 * 1024.0 * 1024.0),
                    availableBytes / (1024.0 * 1024.0 * 1024.0)
            );
            storage.setDownloadState("failed", spec.id, existingBytes, spec.sizeBytes, pct(existingBytes, spec.sizeBytes), msg, "LOW_STORAGE", 0L);
            LevelUpLocalAiPlugin.emitDownloadSnapshot(ctx);
            return Result.failure(errorData("LOW_STORAGE", msg));
        }

        ensureChannel(ctx);
        tryPromoteForeground(ctx, spec.shortName, existingBytes, spec.sizeBytes);

        if (!isSessionActive(storage, sessionId)) return Result.success();
        storage.setDownloadState("downloading", spec.id, existingBytes, spec.sizeBytes, pct(existingBytes, spec.sizeBytes), "", "", 0L);
        LevelUpLocalAiPlugin.emitDownloadSnapshot(ctx);

        int reconnectAttempt = 0;
        String lastError = "";

        while (true) {
            if (isStopped() || storage.isUserPaused() || !isSessionActive(storage, sessionId)) {
                return handleStopped(ctx, storage, spec, sessionId, partFile.length());
            }

            if (!allowMetered && storage.isWifiOnly() && "cellular".equals(LocalAiStorage.getNetworkType(ctx))) {
                long saved = partFile.exists() ? partFile.length() : 0L;
                storage.setDownloadState(
                        "queued",
                        spec.id,
                        saved,
                        spec.sizeBytes,
                        pct(saved, spec.sizeBytes),
                        "Waiting for Wi-Fi (Wi-Fi only is enabled).",
                        "WAITING_WIFI",
                        0L
                );
                LevelUpLocalAiPlugin.emitDownloadSnapshot(ctx);
                return Result.retry();
            }

            existingBytes = partFile.exists() ? partFile.length() : 0L;
            if (spec.sizeBytes > 0L && existingBytes >= spec.sizeBytes) {
                break; // Ready for checksum verification
            }

            HttpURLConnection conn = null;
            boolean madeProgress = false;
            try {
                conn = openTrustedConnection(spec.url, existingBytes);
                int code = conn.getResponseCode();

                if (code == 416) {
                    conn.disconnect();
                    conn = null;
                    if (spec.sizeBytes > 0L && existingBytes == spec.sizeBytes) {
                        break; // Already fully downloaded
                    }
                    // Partial file doesn't match server range; reset cleanly instead of looping forever
                    //noinspection ResultOfMethodCallIgnored
                    partFile.delete();
                    existingBytes = 0L;
                    reconnectAttempt++;
                    if (reconnectAttempt <= MAX_IN_WORKER_RECONNECTS) {
                        continue;
                    }
                    throw new Exception("Server could not resume partial download. Please retry.");
                }

                if (code == HttpURLConnection.HTTP_OK && existingBytes > 0L) {
                    // Server ignored Range header; restart cleanly from 0
                    existingBytes = 0L;
                } else if (code != HttpURLConnection.HTTP_OK && code != HttpURLConnection.HTTP_PARTIAL) {
                    throw new Exception("Model server responded with HTTP " + code);
                }

                long totalExpected = spec.sizeBytes > 0L
                        ? spec.sizeBytes
                        : Math.max(0L, conn.getContentLengthLong()) + existingBytes;
                boolean append = (code == HttpURLConnection.HTTP_PARTIAL && existingBytes > 0L);

                long written = existingBytes;
                long bytesAtWindowStart = written;
                long windowStartMs = SystemClock.elapsedRealtime();
                long lastEmitMs = 0L;
                long lastFlushMs = windowStartMs;
                long smoothedSpeedBps = 0L;
                byte[] buffer = new byte[16 * 1024];

                try (InputStream in = new BufferedInputStream(conn.getInputStream(), 32 * 1024);
                     OutputStream out = new FileOutputStream(partFile, append)) {
                    int read;
                    while ((read = in.read(buffer)) != -1) {
                        if (isStopped() || storage.isUserPaused() || !isSessionActive(storage, sessionId)) {
                            out.flush();
                            return handleStopped(ctx, storage, spec, sessionId, written);
                        }
                        out.write(buffer, 0, read);
                        written += read;
                        if (written > existingBytes) {
                            madeProgress = true;
                        }

                        long now = SystemClock.elapsedRealtime();
                        if (now - lastFlushMs >= FLUSH_INTERVAL_MS) {
                            out.flush();
                            lastFlushMs = now;
                        }
                        if (now - lastEmitMs >= PROGRESS_THROTTLE_MS) {
                            long dt = Math.max(1L, now - windowStartMs);
                            long instantBps = ((written - bytesAtWindowStart) * 1000L) / dt;
                            if (dt >= 1500L) {
                                smoothedSpeedBps = smoothedSpeedBps == 0L
                                        ? instantBps
                                        : (smoothedSpeedBps * 2L + instantBps) / 3L;
                                bytesAtWindowStart = written;
                                windowStartMs = now;
                            } else if (smoothedSpeedBps == 0L) {
                                smoothedSpeedBps = instantBps;
                            }

                            lastEmitMs = now;
                            int p = pct(written, totalExpected);
                            if (!isSessionActive(storage, sessionId)) {
                                out.flush();
                                return Result.success();
                            }
                            storage.setDownloadState("downloading", spec.id, written, totalExpected, p, "", "", smoothedSpeedBps);
                            LevelUpLocalAiPlugin.emitDownloadSnapshot(ctx);
                            showNotification(
                                    ctx,
                                    spec.shortName,
                                    formatNotificationText(p, written, totalExpected, smoothedSpeedBps),
                                    p,
                                    true
                            );
                        }
                    }
                    out.flush();
                }

                // If the stream reached the expected size, exit reconnect loop cleanly
                long afterLen = partFile.exists() ? partFile.length() : 0L;
                if (spec.sizeBytes <= 0L || afterLen >= spec.sizeBytes) {
                    break;
                }

                // Early EOF from CDN before reaching full byte length -> reconnect immediately
                if (madeProgress) {
                    reconnectAttempt = Math.max(0, reconnectAttempt - 1);
                }
                reconnectAttempt++;
                lastError = String.format(
                        Locale.US,
                        "Connection reset at %.0f / %.0f MB",
                        afterLen / 1048576.0,
                        spec.sizeBytes / 1048576.0
                );
            } catch (SecurityException secErr) {
                if (!isSessionActive(storage, sessionId)) return Result.success();
                String msg = secErr.getMessage() != null ? secErr.getMessage() : "Untrusted download host blocked.";
                storage.setDownloadState("failed", spec.id, partFile.length(), spec.sizeBytes, pct(partFile.length(), spec.sizeBytes), msg, "UNTRUSTED_HOST", 0L);
                LevelUpLocalAiPlugin.emitDownloadSnapshot(ctx);
                showNotification(ctx, spec.shortName, "Download blocked (untrusted host).", 0, false);
                return Result.failure(errorData("UNTRUSTED_HOST", msg));
            } catch (Throwable t) {
                if (isStopped() || storage.isUserPaused() || !isSessionActive(storage, sessionId)) {
                    return handleStopped(ctx, storage, spec, sessionId, partFile.exists() ? partFile.length() : 0L);
                }
                reconnectAttempt++;
                lastError = t.getMessage() != null && !t.getMessage().isEmpty()
                        ? t.getMessage()
                        : "Network hiccup while downloading.";
            } finally {
                if (conn != null) {
                    conn.disconnect();
                }
            }

            if (reconnectAttempt > MAX_IN_WORKER_RECONNECTS) {
                long savedBytes = partFile.exists() ? partFile.length() : 0L;
                if (!isSessionActive(storage, sessionId)) return Result.success();
                boolean retryLater = getRunAttemptCount() < MAX_WORKMANAGER_RETRIES;
                String msg = retryLater
                        ? "Network unstable — waiting to resume automatically."
                        : (lastError.isEmpty() ? "Download interrupted. Tap Resume to continue." : lastError);
                storage.setDownloadState(
                        retryLater ? "queued" : "paused",
                        spec.id,
                        savedBytes,
                        spec.sizeBytes,
                        pct(savedBytes, spec.sizeBytes),
                        msg,
                        retryLater ? "RECONNECTING" : "NETWORK_ERROR",
                        0L
                );
                LevelUpLocalAiPlugin.emitDownloadSnapshot(ctx);
                showNotification(
                        ctx,
                        spec.shortName,
                        retryLater ? "Waiting to resume download..." : "Download paused — tap Resume.",
                        pct(savedBytes, spec.sizeBytes),
                        false
                );
                return retryLater ? Result.retry() : Result.failure(errorData("DOWNLOAD_INTERRUPTED", msg));
            }

            // Brief backoff before immediate HTTP Range reconnect inside this same worker
            long savedNow = partFile.exists() ? partFile.length() : 0L;
            if (!isSessionActive(storage, sessionId)) return Result.success();
            storage.setDownloadState(
                    "downloading",
                    spec.id,
                    savedNow,
                    spec.sizeBytes,
                    pct(savedNow, spec.sizeBytes),
                    String.format(Locale.US, "Reconnecting (%d/%d)…", reconnectAttempt, MAX_IN_WORKER_RECONNECTS),
                    "RECONNECTING",
                    0L
            );
            LevelUpLocalAiPlugin.emitDownloadSnapshot(ctx);
            try {
                long delayMs = Math.min(6_000L, 1_500L * reconnectAttempt);
                Thread.sleep(delayMs);
            } catch (InterruptedException ie) {
                Thread.currentThread().interrupt();
                return handleStopped(ctx, storage, spec, sessionId, savedNow);
            }
        }

        if (isStopped() || storage.isUserPaused() || !isSessionActive(storage, sessionId)) {
            return handleStopped(ctx, storage, spec, sessionId, partFile.length());
        }

        long downloadedLen = partFile.length();
        if (downloadedLen <= 0L || (spec.sizeBytes > 0L && downloadedLen != spec.sizeBytes)) {
            if (!isSessionActive(storage, sessionId)) return Result.success();
            String msg = String.format(
                    Locale.US,
                    "Download incomplete (%.1f / %.1f MB). Will retry automatically.",
                    downloadedLen / 1048576.0,
                    spec.sizeBytes / 1048576.0
            );
            storage.setDownloadState("queued", spec.id, downloadedLen, spec.sizeBytes, pct(downloadedLen, spec.sizeBytes), msg, "INCOMPLETE", 0L);
            LevelUpLocalAiPlugin.emitDownloadSnapshot(ctx);
            return Result.retry();
        }

        if (!isSessionActive(storage, sessionId)) return Result.success();
        storage.setDownloadState("verifying", spec.id, downloadedLen, spec.sizeBytes, 99, "", "", 0L);
        LevelUpLocalAiPlugin.emitDownloadSnapshot(ctx);
        showNotification(ctx, spec.shortName, "Verifying model checksum (SHA-256)...", 99, true);

        if (!verifySha256(partFile, spec.sha256)) {
            //noinspection ResultOfMethodCallIgnored
            partFile.delete();
            if (!isSessionActive(storage, sessionId)) return Result.success();
            String msg = "Downloaded model file failed SHA-256 integrity verification and was removed safely.";
            storage.setDownloadState("failed", spec.id, 0L, spec.sizeBytes, 0, msg, "CHECKSUM_MISMATCH", 0L);
            LevelUpLocalAiPlugin.emitDownloadSnapshot(ctx);
            showNotification(ctx, spec.shortName, "Verification failed — please retry.", 0, false);
            return Result.failure(errorData("CHECKSUM_MISMATCH", msg));
        }

        // Unload existing active engine if replacing the same file
        LocalAiEngine.getInstance().unloadIfModel(spec.id);

        if (finalFile.exists()) {
            //noinspection ResultOfMethodCallIgnored
            finalFile.delete();
        }
        if (!partFile.renameTo(finalFile)) {
            try {
                copyFile(partFile, finalFile);
                //noinspection ResultOfMethodCallIgnored
                partFile.delete();
            } catch (Throwable copyErr) {
                if (!isSessionActive(storage, sessionId)) return Result.success();
                String msg = "Could not finalize model file in app storage.";
                storage.setDownloadState("failed", spec.id, downloadedLen, spec.sizeBytes, 99, msg, "STORAGE_ERROR", 0L);
                LevelUpLocalAiPlugin.emitDownloadSnapshot(ctx);
                return Result.failure(errorData("STORAGE_ERROR", msg));
            }
        }

        storage.setInstalledModel(spec, finalFile.length(), true);
        storage.setDownloadState("ready", spec.id, finalFile.length(), spec.sizeBytes, 100, "", "", 0L);
        LevelUpLocalAiPlugin.emitStateSnapshot(ctx);
        showNotification(ctx, spec.shortName, "Ready for offline AI chat!", 100, false);
        return Result.success();
    }

    private HttpURLConnection openTrustedConnection(String startUrl, long rangeStart) throws Exception {
        URL url = new URL(startUrl);
        int redirects = 0;
        while (true) {
            if (!"https".equalsIgnoreCase(url.getProtocol())
                    || !LocalAiConstants.isTrustedDownloadHost(url.getHost())) {
                throw new SecurityException("Blocked untrusted download host: " + url.getHost());
            }
            HttpURLConnection conn = (HttpURLConnection) url.openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(CONNECT_TIMEOUT_MS);
            conn.setReadTimeout(READ_TIMEOUT_MS);
            conn.setRequestProperty("User-Agent", "LEVEL-UP-Android-LocalAI/1.1");
            conn.setRequestProperty("Accept-Encoding", "identity");
            if (rangeStart > 0L) {
                conn.setRequestProperty("Range", "bytes=" + rangeStart + "-");
            }
            int code = conn.getResponseCode();
            if (code == HttpURLConnection.HTTP_MOVED_PERM
                    || code == HttpURLConnection.HTTP_MOVED_TEMP
                    || code == HttpURLConnection.HTTP_SEE_OTHER
                    || code == 307
                    || code == 308) {
                String location = conn.getHeaderField("Location");
                conn.disconnect();
                if (location == null || location.isEmpty() || redirects++ >= MAX_REDIRECTS) {
                    throw new Exception("Too many redirects while contacting model host.");
                }
                url = new URL(url, location);
                continue;
            }
            return conn;
        }
    }

    private Result handleStopped(
            Context ctx,
            LocalAiStorage storage,
            LocalAiConstants.ModelSpec spec,
            String sessionId,
            long savedBytes
    ) {
        // CRITICAL: Never clobber state or cancel notification if a newer Resume session replaced us!
        if (!isSessionActive(storage, sessionId)) {
            return Result.success();
        }
        if (storage.isUserPaused()) {
            storage.setDownloadState("paused", spec.id, savedBytes, spec.sizeBytes, pct(savedBytes, spec.sizeBytes), "", "", 0L);
            LevelUpLocalAiPlugin.emitDownloadSnapshot(ctx);
            cancelNotification(ctx);
            return Result.failure(errorData("PAUSED", "Paused by user"));
        }
        // System/HyperOS preempted the worker — preserve progress and ask WorkManager to resume automatically
        storage.setDownloadState(
                "queued",
                spec.id,
                savedBytes,
                spec.sizeBytes,
                pct(savedBytes, spec.sizeBytes),
                "Waiting to resume in background…",
                "SYSTEM_DEFERRED",
                0L
        );
        LevelUpLocalAiPlugin.emitDownloadSnapshot(ctx);
        return Result.retry();
    }

    private static boolean isSessionActive(LocalAiStorage storage, String sessionId) {
        return sessionId.isEmpty() || storage.isCurrentDownloadSession(sessionId);
    }

    private void tryPromoteForeground(Context ctx, String modelName, long done, long total) {
        try {
            Notification notif = buildNotification(
                    ctx,
                    modelName,
                    done > 0L
                            ? formatNotificationText(pct(done, total), done, total, 0L)
                            : "Preparing download...",
                    pct(done, total),
                    true
            );
            if (notif == null) return;
            ForegroundInfo info;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                info = new ForegroundInfo(
                        LocalAiConstants.NOTIFICATION_DOWNLOAD_ID,
                        notif,
                        ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC
                );
            } else {
                info = new ForegroundInfo(LocalAiConstants.NOTIFICATION_DOWNLOAD_ID, notif);
            }
            setForegroundAsync(info);
        } catch (Throwable ignored) {
            // Gracefully fall back to standard WorkManager execution if OS blocks foreground promotion
        }
    }

    public static boolean verifySha256(File file, String expectedHex) {
        if (file == null || !file.exists()) return false;
        if (expectedHex == null || expectedHex.trim().isEmpty()) return true;
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            byte[] buf = new byte[128 * 1024];
            try (InputStream in = new BufferedInputStream(new FileInputStream(file))) {
                int r;
                while ((r = in.read(buf)) != -1) {
                    digest.update(buf, 0, r);
                }
            }
            byte[] hash = digest.digest();
            StringBuilder sb = new StringBuilder(hash.length * 2);
            for (byte b : hash) {
                sb.append(String.format(Locale.US, "%02x", b));
            }
            return sb.toString().equalsIgnoreCase(expectedHex.trim());
        } catch (Throwable t) {
            return false;
        }
    }

    private static void copyFile(File src, File dst) throws Exception {
        byte[] buf = new byte[128 * 1024];
        try (InputStream in = new FileInputStream(src); OutputStream out = new FileOutputStream(dst)) {
            int r;
            while ((r = in.read(buf)) != -1) {
                out.write(buf, 0, r);
            }
            out.flush();
        }
    }

    private static String formatNotificationText(int pctVal, long done, long total, long speedBps) {
        String base = String.format(Locale.US, "%d%% · %.0f / %.0f MB", pctVal, done / 1048576.0, total / 1048576.0);
        if (speedBps <= 0L) return base;
        if (speedBps >= 1024L * 1024L) {
            return String.format(Locale.US, "%s · %.1f MB/s", base, speedBps / 1048576.0);
        }
        return String.format(Locale.US, "%s · %.0f KB/s", base, speedBps / 1024.0);
    }

    private static int pct(long done, long total) {
        if (total <= 0L) return 0;
        return (int) Math.max(0L, Math.min(100L, (done * 100L) / total));
    }

    private static Data errorData(String code, String msg) {
        return new Data.Builder()
                .putString("code", safe(code))
                .putString("message", safe(msg))
                .build();
    }

    private static String safe(String s) {
        return s == null ? "" : s;
    }

    private static void ensureChannel(Context ctx) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            NotificationChannel ch = new NotificationChannel(
                    LocalAiConstants.CHANNEL_DOWNLOAD_ID,
                    "LEVEL UP Local AI Downloads",
                    NotificationManager.IMPORTANCE_LOW
            );
            ch.setDescription("Progress notifications while downloading offline AI models.");
            nm.createNotificationChannel(ch);
        }
    }

    private static Notification buildNotification(Context ctx, String title, String text, int progress, boolean ongoing) {
        try {
            NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, LocalAiConstants.CHANNEL_DOWNLOAD_ID)
                    .setSmallIcon(ctx.getApplicationInfo().icon)
                    .setContentTitle("LEVEL UP Local AI · " + title)
                    .setContentText(text)
                    .setOnlyAlertOnce(true)
                    .setOngoing(ongoing)
                    .setPriority(NotificationCompat.PRIORITY_LOW);
            if (ongoing && progress >= 0 && progress <= 100) {
                b.setProgress(100, progress, progress == 0);
            }
            return b.build();
        } catch (Throwable ignored) {
            return null;
        }
    }

    private static void showNotification(Context ctx, String title, String text, int progress, boolean ongoing) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                    && ContextCompat.checkSelfPermission(ctx, android.Manifest.permission.POST_NOTIFICATIONS)
                    != PackageManager.PERMISSION_GRANTED) {
                return;
            }
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
            Notification notif = buildNotification(ctx, title, text, progress, ongoing);
            if (notif != null) {
                nm.notify(LocalAiConstants.NOTIFICATION_DOWNLOAD_ID, notif);
            }
        } catch (Throwable ignored) {}
    }

    private static void cancelNotification(Context ctx) {
        try {
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null) {
                nm.cancel(LocalAiConstants.NOTIFICATION_DOWNLOAD_ID);
            }
        } catch (Throwable ignored) {}
    }
}
