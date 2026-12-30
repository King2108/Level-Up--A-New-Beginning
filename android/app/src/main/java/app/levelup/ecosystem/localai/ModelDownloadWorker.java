package app.levelup.ecosystem.localai;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Context;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.SystemClock;
import androidx.annotation.NonNull;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import androidx.work.Data;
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
 * Resumable WorkManager downloader for on-device MediaPipe (.task) LLM weights.
 * Validates HTTPS redirects, checks free disk space, supports HTTP Range resume,
 * and verifies SHA-256 checksum before marking the model ready for offline inference.
 */
public class ModelDownloadWorker extends Worker {

    public static final String KEY_MODEL_ID = "model_id";
    public static final String KEY_ALLOW_METERED = "allow_metered";

    private static final int MAX_REDIRECTS = 6;
    private static final int CONNECT_TIMEOUT_MS = 25000;
    private static final int READ_TIMEOUT_MS = 45000;
    private static final long PROGRESS_THROTTLE_MS = 350L;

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
        LocalAiConstants.ModelSpec spec = LocalAiConstants.findModelById(modelId);
        if (spec == null) {
            storage.setDownloadState("failed", safe(modelId), 0L, 0L, 0, "Selected model was not found.", "MODEL_UNKNOWN");
            LevelUpLocalAiPlugin.emitDownloadSnapshot(ctx);
            return Result.failure(errorData("MODEL_UNKNOWN", "Selected model was not found."));
        }

        // Respect Wi-Fi only preference unless explicitly confirmed by the user for this download
        if (!allowMetered && storage.isWifiOnly()) {
            String net = LocalAiStorage.getNetworkType(ctx);
            if ("cellular".equals(net)) {
                storage.setDownloadState(
                        "paused",
                        spec.id,
                        LocalAiConstants.getPartialModelFile(ctx, spec).length(),
                        spec.sizeBytes,
                        pct(LocalAiConstants.getPartialModelFile(ctx, spec).length(), spec.sizeBytes),
                        "Paused: waiting for Wi-Fi (Wi-Fi only is enabled).",
                        "WAITING_WIFI"
                );
                LevelUpLocalAiPlugin.emitDownloadSnapshot(ctx);
                return Result.retry();
            }
        }

        File partFile = LocalAiConstants.getPartialModelFile(ctx, spec);
        File finalFile = LocalAiConstants.getModelFile(ctx, spec);

        // If already present & valid checksum, mark installed immediately without re-downloading
        if (finalFile.exists() && finalFile.length() == spec.sizeBytes) {
            storage.setDownloadState("verifying", spec.id, spec.sizeBytes, spec.sizeBytes, 99, "", "");
            LevelUpLocalAiPlugin.emitDownloadSnapshot(ctx);
            if (verifySha256(finalFile, spec.sha256)) {
                storage.setInstalledModel(spec, finalFile.length(), true);
                storage.setDownloadState("ready", spec.id, finalFile.length(), spec.sizeBytes, 100, "", "");
                LevelUpLocalAiPlugin.emitStateSnapshot(ctx);
                return Result.success();
            } else {
                //noinspection ResultOfMethodCallIgnored
                finalFile.delete();
            }
        }

        long existingBytes = partFile.exists() ? partFile.length() : 0L;
        if (existingBytes > spec.sizeBytes) {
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
            storage.setDownloadState("failed", spec.id, existingBytes, spec.sizeBytes, pct(existingBytes, spec.sizeBytes), msg, "LOW_STORAGE");
            LevelUpLocalAiPlugin.emitDownloadSnapshot(ctx);
            return Result.failure(errorData("LOW_STORAGE", msg));
        }

        ensureChannel(ctx);
        storage.setDownloadState("downloading", spec.id, existingBytes, spec.sizeBytes, pct(existingBytes, spec.sizeBytes), "", "");
        LevelUpLocalAiPlugin.emitDownloadSnapshot(ctx);
        showNotification(ctx, spec.shortName, "Preparing download...", pct(existingBytes, spec.sizeBytes), true);

        HttpURLConnection conn = null;
        try {
            URL url = new URL(spec.url);
            int redirects = 0;
            while (true) {
                if (isStopped()) {
                    return handlePaused(ctx, storage, spec, partFile.length());
                }
                if (!"https".equalsIgnoreCase(url.getProtocol())
                        || !LocalAiConstants.isTrustedDownloadHost(url.getHost())) {
                    throw new SecurityException("Blocked untrusted download host: " + url.getHost());
                }
                conn = (HttpURLConnection) url.openConnection();
                conn.setInstanceFollowRedirects(false);
                conn.setConnectTimeout(CONNECT_TIMEOUT_MS);
                conn.setReadTimeout(READ_TIMEOUT_MS);
                conn.setRequestProperty("User-Agent", "LEVEL-UP-Android-LocalAI/1.0");
                if (existingBytes > 0L) {
                    conn.setRequestProperty("Range", "bytes=" + existingBytes + "-");
                }
                int code = conn.getResponseCode();
                if (code == HttpURLConnection.HTTP_MOVED_PERM
                        || code == HttpURLConnection.HTTP_MOVED_TEMP
                        || code == HttpURLConnection.HTTP_SEE_OTHER
                        || code == 307
                        || code == 308) {
                    String location = conn.getHeaderField("Location");
                    conn.disconnect();
                    conn = null;
                    if (location == null || location.isEmpty() || redirects++ >= MAX_REDIRECTS) {
                        throw new Exception("Too many redirects while contacting model host.");
                    }
                    url = new URL(url, location);
                    continue;
                }
                if (code == 416) {
                    // Range already satisfied — proceed to verify
                    conn.disconnect();
                    conn = null;
                    break;
                }
                if (code == HttpURLConnection.HTTP_OK && existingBytes > 0L) {
                    // Server ignored Range header; restart cleanly from 0
                    existingBytes = 0L;
                } else if (code != HttpURLConnection.HTTP_OK && code != HttpURLConnection.HTTP_PARTIAL) {
                    throw new Exception("Model server responded with HTTP " + code);
                }

                long totalExpected = spec.sizeBytes > 0L ? spec.sizeBytes : conn.getContentLengthLong() + existingBytes;
                boolean append = (code == HttpURLConnection.HTTP_PARTIAL && existingBytes > 0L);

                long written = existingBytes;
                long lastEmitMs = 0L;
                byte[] buffer = new byte[64 * 1024];

                try (InputStream in = new BufferedInputStream(conn.getInputStream());
                     OutputStream out = new FileOutputStream(partFile, append)) {
                    int read;
                    while ((read = in.read(buffer)) != -1) {
                        if (isStopped()) {
                            out.flush();
                            return handlePaused(ctx, storage, spec, written);
                        }
                        out.write(buffer, 0, read);
                        written += read;
                        long now = SystemClock.elapsedRealtime();
                        if (now - lastEmitMs >= PROGRESS_THROTTLE_MS) {
                            lastEmitMs = now;
                            int p = pct(written, totalExpected);
                            storage.setDownloadState("downloading", spec.id, written, totalExpected, p, "", "");
                            LevelUpLocalAiPlugin.emitDownloadSnapshot(ctx);
                            showNotification(
                                    ctx,
                                    spec.shortName,
                                    String.format(Locale.US, "%d%% · %.0f / %.0f MB", p, written / 1048576.0, totalExpected / 1048576.0),
                                    p,
                                    true
                            );
                        }
                    }
                    out.flush();
                }
                break;
            }

            if (isStopped()) {
                return handlePaused(ctx, storage, spec, partFile.length());
            }

            long downloadedLen = partFile.length();
            if (downloadedLen <= 0L || (spec.sizeBytes > 0L && downloadedLen != spec.sizeBytes)) {
                String msg = String.format(
                        Locale.US,
                        "Download incomplete (%.1f / %.1f MB). Tap Resume to continue.",
                        downloadedLen / 1048576.0,
                        spec.sizeBytes / 1048576.0
                );
                storage.setDownloadState("paused", spec.id, downloadedLen, spec.sizeBytes, pct(downloadedLen, spec.sizeBytes), msg, "INCOMPLETE");
                LevelUpLocalAiPlugin.emitDownloadSnapshot(ctx);
                showNotification(ctx, spec.shortName, "Download paused — tap to resume.", pct(downloadedLen, spec.sizeBytes), false);
                return Result.retry();
            }

            storage.setDownloadState("verifying", spec.id, downloadedLen, spec.sizeBytes, 99, "", "");
            LevelUpLocalAiPlugin.emitDownloadSnapshot(ctx);
            showNotification(ctx, spec.shortName, "Verifying model checksum (SHA-256)...", 99, true);

            if (!verifySha256(partFile, spec.sha256)) {
                //noinspection ResultOfMethodCallIgnored
                partFile.delete();
                String msg = "Downloaded model file failed SHA-256 integrity verification and was removed safely.";
                storage.setDownloadState("failed", spec.id, 0L, spec.sizeBytes, 0, msg, "CHECKSUM_MISMATCH");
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
                copyFile(partFile, finalFile);
                //noinspection ResultOfMethodCallIgnored
                partFile.delete();
            }

            storage.setInstalledModel(spec, finalFile.length(), true);
            storage.setDownloadState("ready", spec.id, finalFile.length(), spec.sizeBytes, 100, "", "");
            LevelUpLocalAiPlugin.emitStateSnapshot(ctx);
            showNotification(ctx, spec.shortName, "Ready for offline AI chat!", 100, false);
            return Result.success();
        } catch (Throwable t) {
            if (isStopped()) {
                return handlePaused(ctx, storage, spec, partFile.length());
            }
            String errMsg = t.getMessage() != null && !t.getMessage().isEmpty()
                    ? t.getMessage()
                    : "Download interrupted. Your progress is saved.";
            long savedBytes = partFile.exists() ? partFile.length() : 0L;
            boolean retryable = getRunAttemptCount() < 3 && !(t instanceof SecurityException);
            storage.setDownloadState(
                    retryable ? "paused" : "failed",
                    spec.id,
                    savedBytes,
                    spec.sizeBytes,
                    pct(savedBytes, spec.sizeBytes),
                    errMsg,
                    t instanceof SecurityException ? "UNTRUSTED_HOST" : "NETWORK_ERROR"
            );
            LevelUpLocalAiPlugin.emitDownloadSnapshot(ctx);
            showNotification(ctx, spec.shortName, retryable ? "Download interrupted — will retry." : "Download failed.", pct(savedBytes, spec.sizeBytes), false);
            return retryable ? Result.retry() : Result.failure(errorData("DOWNLOAD_FAILED", errMsg));
        } finally {
            if (conn != null) {
                conn.disconnect();
            }
        }
    }

    private Result handlePaused(Context ctx, LocalAiStorage storage, LocalAiConstants.ModelSpec spec, long savedBytes) {
        storage.setDownloadState("paused", spec.id, savedBytes, spec.sizeBytes, pct(savedBytes, spec.sizeBytes), "", "");
        LevelUpLocalAiPlugin.emitDownloadSnapshot(ctx);
        cancelNotification(ctx);
        return Result.failure(errorData("PAUSED", "Paused by user"));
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

    private static void showNotification(Context ctx, String title, String text, int progress, boolean ongoing) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                    && ContextCompat.checkSelfPermission(ctx, android.Manifest.permission.POST_NOTIFICATIONS)
                    != PackageManager.PERMISSION_GRANTED) {
                return;
            }
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm == null) return;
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
            nm.notify(LocalAiConstants.NOTIFICATION_DOWNLOAD_ID, b.build());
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
