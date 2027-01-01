package app.levelup.ecosystem.updater;

import android.app.Notification;
import android.content.Context;
import android.content.pm.ServiceInfo;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.os.Build;
import android.os.SystemClock;
import androidx.annotation.NonNull;
import androidx.work.Data;
import androidx.work.ForegroundInfo;
import androidx.work.Worker;
import androidx.work.WorkerParameters;
import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Resilient WorkManager background APK downloader with dataSync foreground promotion,
 * in-worker HTTP Range auto-reconnects, strict HTTPS redirect validation, periodic disk
 * flushing, atomic move, and cryptographic verification.
 */
public class ApkDownloadWorker extends Worker {
    public static final String KEY_MODE = "mode"; // "immediate" | "prefetch" | "midnight_ready"

    private static final int CONNECT_TIMEOUT_MS = 25_000;
    private static final int READ_TIMEOUT_MS = 45_000;
    private static final long PROGRESS_THROTTLE_MS = 400L;
    private static final long FLUSH_INTERVAL_MS = 3_000L;

    public ApkDownloadWorker(@NonNull Context context, @NonNull WorkerParameters params) {
        super(context, params);
    }

    @NonNull
    @Override
    public ForegroundInfo getForegroundInfo() {
        Context ctx = getApplicationContext();
        UpdateStorage storage = new UpdateStorage(ctx);
        String version = storage.getVersion();
        long done = storage.getDownloadedBytes();
        long total = storage.getTotalBytes() > 0L ? storage.getTotalBytes() : storage.getSizeBytes();
        int pct = total > 0L ? (int) Math.min(99L, Math.max(0L, (done * 100L) / total)) : 0;
        Notification notif = UpdateNotifications.buildProgressNotification(ctx, version, pct, done, total);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            return new ForegroundInfo(
                    UpdateConstants.NOTIF_ID_PROGRESS,
                    notif,
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC
            );
        }
        return new ForegroundInfo(UpdateConstants.NOTIF_ID_PROGRESS, notif);
    }

    @NonNull
    @Override
    public Result doWork() {
        Context ctx = getApplicationContext();
        UpdateStorage storage = new UpdateStorage(ctx);
        Data input = getInputData();
        String mode = input.getString(KEY_MODE);
        if (mode == null) mode = "immediate";

        if (storage.isUserCancelled()) {
            UpdateNotifications.cancelProgress(ctx);
            return Result.success();
        }

        String apkUrl = storage.getApkUrl();
        String trustedHost = storage.getTrustedHost();
        long versionCode = storage.getVersionCode();
        String version = storage.getVersion();
        String expectedSha256 = storage.getSha256();
        long expectedSize = storage.getSizeBytes();
        String expectedPkg = storage.getExpectedPackageName();

        if (versionCode <= 0L || !UpdateConstants.isTrustedHttpsUrl(apkUrl, trustedHost)) {
            String msg = "Update download URL is missing or not from a trusted HTTPS source.";
            storage.clearDownloadedState("failed", msg);
            if (!"prefetch".equals(mode)) UpdateNotifications.showError(ctx, msg);
            return Result.failure();
        }

        long installedCode = ApkVerifier.getInstalledVersionCode(ctx);
        if (versionCode <= installedCode) {
            storage.cleanupOlderFiles(ctx, installedCode);
            storage.resetAfterUpgrade();
            return Result.success();
        }

        // Reuse already-verified APK if present on disk (prevents duplicate downloads)
        File finalApk = UpdateStorage.getApkFile(ctx, versionCode);
        if (finalApk.exists()) {
            ApkVerifier.VerificationResult existing =
                    ApkVerifier.verify(ctx, finalApk, expectedSha256, expectedSize, expectedPkg);
            if (existing.valid) {
                storage.markVerified(finalApk.getAbsolutePath(), existing.archiveVersionCode, finalApk.length());
                handleVerifiedCompletion(ctx, storage, version, mode);
                return Result.success();
            } else {
                //noinspection ResultOfMethodCallIgnored
                finalApk.delete();
            }
        }

        File partFile = UpdateStorage.getPartFile(ctx, versionCode);
        long existingBytes = partFile.exists() ? partFile.length() : 0L;
        if (existingBytes > UpdateConstants.MAX_APK_BYTES || (expectedSize > 0L && existingBytes > expectedSize)) {
            //noinspection ResultOfMethodCallIgnored
            partFile.delete();
            existingBytes = 0L;
        }

        // Promote to a dataSync foreground service so Android/OEM battery managers don't kill the download
        tryPromoteForeground(ctx, version, existingBytes, expectedSize);

        storage.updateProgress(existingBytes, expectedSize);
        if (storage.isNotifyOnUpdate()) {
            int initPct = expectedSize > 0 ? (int) Math.min(99, (existingBytes * 100L) / expectedSize) : 0;
            UpdateNotifications.showProgress(ctx, version, initPct, existingBytes, expectedSize);
        }

        int reconnectAttempt = 0;
        long totalBytes = expectedSize;
        String lastError = "";

        while (true) {
            if (storage.isUserCancelled()) {
                UpdateNotifications.cancelProgress(ctx);
                storage.updateStatus("cancelled", "Download paused. Progress is saved so you can resume.");
                return Result.success();
            }

            if (isStopped()) {
                return handleSystemStopped(ctx, storage, partFile.length(), totalBytes);
            }

            if (storage.isWifiOnlyDownload() && isOnMeteredNetwork(ctx)) {
                long saved = partFile.exists() ? partFile.length() : 0L;
                storage.updateProgress(saved, totalBytes);
                storage.updateStatus("queued", "Waiting for Wi-Fi (Wi-Fi only is enabled).");
                return Result.retry();
            }

            existingBytes = partFile.exists() ? partFile.length() : 0L;
            if (expectedSize > 0L && existingBytes == expectedSize) {
                break; // Fully downloaded on disk; proceed directly to verification
            }

            HttpURLConnection conn = null;
            boolean madeProgress = false;
            try {
                conn = openTrustedConnection(apkUrl, trustedHost, existingBytes);
                int code = conn.getResponseCode();

                // Handle 416 Range Not Satisfiable gracefully
                if (code == 416 && existingBytes > 0L) {
                    conn.disconnect();
                    conn = null;
                    if (expectedSize > 0L && existingBytes == expectedSize) {
                        break;
                    }
                    //noinspection ResultOfMethodCallIgnored
                    partFile.delete();
                    existingBytes = 0L;
                    reconnectAttempt++;
                    if (reconnectAttempt <= UpdateConstants.MAX_IN_WORKER_RECONNECTS) {
                        continue;
                    }
                    throw new IOException("Server could not resume partial download. Please retry.");
                }

                if (code != HttpURLConnection.HTTP_OK && code != HttpURLConnection.HTTP_PARTIAL) {
                    throw new IOException("Server responded with HTTP " + code);
                }

                boolean append = (code == HttpURLConnection.HTTP_PARTIAL) && existingBytes > 0L;
                if (!append && partFile.exists()) {
                    // Server ignored Range header; restart cleanly from byte 0
                    existingBytes = 0L;
                }

                long contentLength = conn.getContentLengthLong();
                if (append) {
                    String contentRange = conn.getHeaderField("Content-Range");
                    long parsedTotal = parseTotalFromContentRange(contentRange);
                    if (parsedTotal > 0L) {
                        totalBytes = parsedTotal;
                    } else if (contentLength > 0L) {
                        totalBytes = existingBytes + contentLength;
                    }
                } else if (contentLength > 0L) {
                    totalBytes = contentLength;
                }

                if (totalBytes > UpdateConstants.MAX_APK_BYTES) {
                    //noinspection ResultOfMethodCallIgnored
                    partFile.delete();
                    String msg = "APK exceeds maximum safe download size limit.";
                    storage.clearDownloadedState("failed", msg);
                    if (!"prefetch".equals(mode)) UpdateNotifications.showError(ctx, msg);
                    return Result.failure();
                }

                long downloaded = existingBytes;
                long lastEmitMs = 0L;
                long lastFlushMs = SystemClock.elapsedRealtime();
                int lastEmitPct = -1;
                byte[] buffer = new byte[32 * 1024];

                try (InputStream in = new BufferedInputStream(conn.getInputStream(), 64 * 1024);
                     FileOutputStream out = new FileOutputStream(partFile, append)) {
                    int read;
                    while ((read = in.read(buffer)) != -1) {
                        if (storage.isUserCancelled()) {
                            out.flush();
                            UpdateNotifications.cancelProgress(ctx);
                            storage.updateStatus("cancelled", "Download paused. Progress is saved so you can resume.");
                            return Result.success();
                        }
                        if (isStopped()) {
                            out.flush();
                            return handleSystemStopped(ctx, storage, downloaded, totalBytes);
                        }

                        out.write(buffer, 0, read);
                        downloaded += read;
                        if (downloaded > existingBytes) {
                            madeProgress = true;
                        }

                        if (downloaded > UpdateConstants.MAX_APK_BYTES) {
                            throw new IOException("Download exceeded safety size limit.");
                        }

                        long now = SystemClock.elapsedRealtime();
                        if (now - lastFlushMs >= FLUSH_INTERVAL_MS) {
                            out.flush();
                            lastFlushMs = now;
                        }

                        int pct = totalBytes > 0 ? (int) Math.min(99, (downloaded * 100L) / totalBytes) : 0;
                        if (now - lastEmitMs >= PROGRESS_THROTTLE_MS || pct != lastEmitPct) {
                            storage.updateProgress(downloaded, totalBytes);
                            if (storage.isNotifyOnUpdate()) {
                                UpdateNotifications.showProgress(ctx, version, pct, downloaded, totalBytes);
                            }
                            lastEmitMs = now;
                            lastEmitPct = pct;
                        }
                    }
                    out.flush();
                }

                if (totalBytes <= 0L || downloaded == totalBytes) {
                    break; // Download complete!
                }

                // Early EOF from CDN before reaching full byte length -> reconnect immediately via Range
                if (madeProgress) {
                    reconnectAttempt = Math.max(0, reconnectAttempt - 1);
                }
                reconnectAttempt++;
                lastError = "Connection reset (" + downloaded + " / " + totalBytes + " bytes).";
            } catch (Exception e) {
                if (storage.isUserCancelled()) {
                    UpdateNotifications.cancelProgress(ctx);
                    storage.updateStatus("cancelled", "Download paused. Progress is saved so you can resume.");
                    return Result.success();
                }
                if (isStopped()) {
                    return handleSystemStopped(ctx, storage, partFile.exists() ? partFile.length() : 0L, totalBytes);
                }
                if (e.getMessage() != null && e.getMessage().startsWith("Blocked untrusted redirect URL")) {
                    UpdateNotifications.cancelProgress(ctx);
                    storage.clearDownloadedState("failed", e.getMessage());
                    if (!"prefetch".equals(mode)) UpdateNotifications.showError(ctx, e.getMessage());
                    return Result.failure();
                }
                if (madeProgress) {
                    reconnectAttempt = Math.max(0, reconnectAttempt - 1);
                }
                reconnectAttempt++;
                lastError = e.getMessage() != null && !e.getMessage().isEmpty()
                        ? e.getMessage()
                        : "Network interrupted during download.";
            } finally {
                if (conn != null) {
                    conn.disconnect();
                }
            }

            if (reconnectAttempt > UpdateConstants.MAX_IN_WORKER_RECONNECTS) {
                if (getRunAttemptCount() < UpdateConstants.MAX_DOWNLOAD_RETRIES && !storage.isUserCancelled()) {
                    long savedBytes = partFile.exists() ? partFile.length() : 0L;
                    storage.updateProgress(savedBytes, totalBytes);
                    storage.updateStatus("queued", "Network unstable — resuming automatically when connected…");
                    if (storage.isNotifyOnUpdate()) {
                        int pct = totalBytes > 0 ? (int) Math.min(99, (savedBytes * 100L) / totalBytes) : 0;
                        UpdateNotifications.showProgress(
                                ctx,
                                version,
                                pct,
                                savedBytes,
                                totalBytes,
                                "Waiting to resume update download…"
                        );
                    }
                    return Result.retry();
                }
                UpdateNotifications.cancelProgress(ctx);
                String reason = lastError.isEmpty() ? "Download interrupted. Tap Retry Download to resume." : lastError;
                storage.updateStatus("failed", reason);
                if (!"prefetch".equals(mode)) {
                    UpdateNotifications.showError(ctx, reason);
                }
                return Result.failure();
            }

            long savedNow = partFile.exists() ? partFile.length() : 0L;
            int pctNow = totalBytes > 0 ? (int) Math.min(99, (savedNow * 100L) / totalBytes) : 0;
            String reconnectMsg = "Connection blip — reconnecting (" + reconnectAttempt + "/" + UpdateConstants.MAX_IN_WORKER_RECONNECTS + ")…";
            storage.updateProgress(savedNow, totalBytes);
            storage.updateStatus("downloading", reconnectMsg);
            if (storage.isNotifyOnUpdate()) {
                UpdateNotifications.showProgress(ctx, version, pctNow, savedNow, totalBytes, reconnectMsg);
            }
            try {
                long delayMs = Math.min(6_000L, 1_500L * reconnectAttempt);
                Thread.sleep(delayMs);
            } catch (InterruptedException ie) {
                Thread.currentThread().interrupt();
                if (storage.isUserCancelled()) {
                    UpdateNotifications.cancelProgress(ctx);
                    storage.updateStatus("cancelled", "Download paused. Progress is saved so you can resume.");
                    return Result.success();
                }
                return handleSystemStopped(ctx, storage, savedNow, totalBytes);
            }
        }

        if (storage.isUserCancelled()) {
            UpdateNotifications.cancelProgress(ctx);
            storage.updateStatus("cancelled", "Download paused. Progress is saved so you can resume.");
            return Result.success();
        }
        if (isStopped()) {
            return handleSystemStopped(ctx, storage, partFile.length(), totalBytes);
        }

        long downloadedLen = partFile.exists() ? partFile.length() : 0L;
        if (downloadedLen <= 0L || (totalBytes > 0L && downloadedLen != totalBytes)) {
            if (getRunAttemptCount() < UpdateConstants.MAX_DOWNLOAD_RETRIES) {
                storage.updateProgress(downloadedLen, totalBytes);
                storage.updateStatus("queued", "Download incomplete — resuming automatically…");
                return Result.retry();
            }
            UpdateNotifications.cancelProgress(ctx);
            String msg = "Download incomplete (" + downloadedLen + " / " + totalBytes + " bytes). Tap Retry Download to resume.";
            storage.updateStatus("failed", msg);
            if (!"prefetch".equals(mode)) UpdateNotifications.showError(ctx, msg);
            return Result.failure();
        }

        // Atomically move .part to final .apk before verification
        if (finalApk.exists()) {
            //noinspection ResultOfMethodCallIgnored
            finalApk.delete();
        }
        if (!partFile.renameTo(finalApk)) {
            try {
                copyFile(partFile, finalApk);
                //noinspection ResultOfMethodCallIgnored
                partFile.delete();
            } catch (IOException e) {
                UpdateNotifications.cancelProgress(ctx);
                String msg = "Could not finalize downloaded APK: " + e.getMessage();
                storage.updateStatus("failed", msg);
                if (!"prefetch".equals(mode)) UpdateNotifications.showError(ctx, msg);
                return Result.failure();
            }
        }

        storage.updateStatus("verifying", "");
        UpdateNotifications.cancelProgress(ctx);

        ApkVerifier.VerificationResult verification =
                ApkVerifier.verify(ctx, finalApk, expectedSha256, expectedSize, expectedPkg);
        if (!verification.valid) {
            // Reject and delete untrusted/corrupted APK immediately; installed app stays untouched
            //noinspection ResultOfMethodCallIgnored
            finalApk.delete();
            storage.clearDownloadedState("failed", verification.errorMessage);
            UpdateNotifications.showError(ctx, verification.errorMessage);
            return Result.failure();
        }

        // Clean up any older cached APK files safely
        storage.cleanupOlderFiles(ctx, verification.archiveVersionCode - 1);
        storage.markVerified(finalApk.getAbsolutePath(), verification.archiveVersionCode, finalApk.length());
        handleVerifiedCompletion(ctx, storage, version, mode);
        return Result.success();
    }

    private Result handleSystemStopped(Context ctx, UpdateStorage storage, long savedBytes, long totalBytes) {
        if (storage.isUserCancelled()) {
            UpdateNotifications.cancelProgress(ctx);
            storage.updateStatus("cancelled", "Download paused. Progress is saved so you can resume.");
            return Result.success();
        }
        // OS temporarily preempted the worker (background limit, Doze, or network switch).
        // Preserve progress and ask WorkManager to resume automatically instead of permanently failing.
        storage.updateProgress(savedBytes, totalBytes);
        storage.updateStatus("queued", "Paused briefly by Android — resuming automatically…");
        if (storage.isNotifyOnUpdate()) {
            int pct = totalBytes > 0 ? (int) Math.min(99, (savedBytes * 100L) / totalBytes) : 0;
            UpdateNotifications.showProgress(
                    ctx,
                    storage.getVersion(),
                    pct,
                    savedBytes,
                    totalBytes,
                    "Resuming update download…"
            );
        }
        return Result.retry();
    }

    private void tryPromoteForeground(Context ctx, String version, long done, long total) {
        try {
            int pct = total > 0L ? (int) Math.min(99L, Math.max(0L, (done * 100L) / total)) : 0;
            Notification notif = UpdateNotifications.buildProgressNotification(ctx, version, pct, done, total);
            ForegroundInfo info;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                info = new ForegroundInfo(
                        UpdateConstants.NOTIF_ID_PROGRESS,
                        notif,
                        ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC
                );
            } else {
                info = new ForegroundInfo(UpdateConstants.NOTIF_ID_PROGRESS, notif);
            }
            setForegroundAsync(info);
        } catch (Throwable ignored) {
            // Gracefully fall back to standard WorkManager execution if OS blocks foreground promotion
        }
    }

    private static boolean isOnMeteredNetwork(Context ctx) {
        try {
            ConnectivityManager cm = (ConnectivityManager) ctx.getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm == null) return false;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                Network active = cm.getActiveNetwork();
                if (active == null) return false;
                NetworkCapabilities caps = cm.getNetworkCapabilities(active);
                if (caps == null) return false;
                return !caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED);
            }
            return cm.isActiveNetworkMetered();
        } catch (Throwable ignored) {
            return false;
        }
    }

    private void handleVerifiedCompletion(Context ctx, UpdateStorage storage, String version, String mode) {
        if ("immediate".equals(mode)) {
            storage.setPendingInstallPrompt(true);
            if (storage.isNotifyOnUpdate()) {
                UpdateNotifications.showReadyToInstall(ctx, version, false);
            }
        } else if ("midnight_ready".equals(mode)) {
            storage.setPendingInstallPrompt(true);
            if (storage.isNotifyOnUpdate()) {
                UpdateNotifications.showReadyToInstall(ctx, version, true);
            }
        } else {
            // "prefetch": keep verified APK cached quietly until midnight schedule fires
            UpdateNotifications.cancelProgress(ctx);
        }
    }

    private HttpURLConnection openTrustedConnection(String startUrl, String trustedHost, long rangeStart)
            throws IOException {
        String currentUrl = startUrl;
        for (int hops = 0; hops <= UpdateConstants.MAX_REDIRECTS; hops++) {
            if (!UpdateConstants.isTrustedHttpsUrl(currentUrl, trustedHost)) {
                throw new IOException("Blocked untrusted redirect URL: " + currentUrl);
            }
            HttpURLConnection conn = (HttpURLConnection) new URL(currentUrl).openConnection();
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(CONNECT_TIMEOUT_MS);
            conn.setReadTimeout(READ_TIMEOUT_MS);
            conn.setRequestMethod("GET");
            conn.setRequestProperty("Accept", "application/vnd.android.package-archive, application/octet-stream, */*");
            conn.setRequestProperty("User-Agent", "LEVEL-UP-Android-Updater");
            if (rangeStart > 0L) {
                conn.setRequestProperty("Range", "bytes=" + rangeStart + "-");
            }
            conn.connect();

            int code = conn.getResponseCode();
            if (code == HttpURLConnection.HTTP_MOVED_PERM
                    || code == HttpURLConnection.HTTP_MOVED_TEMP
                    || code == HttpURLConnection.HTTP_SEE_OTHER
                    || code == 307
                    || code == 308) {
                String location = conn.getHeaderField("Location");
                conn.disconnect();
                if (location == null || location.trim().isEmpty()) {
                    throw new IOException("Redirect response missing Location header.");
                }
                currentUrl = new URL(new URL(currentUrl), location).toString();
                continue;
            }
            return conn;
        }
        throw new IOException("Too many redirects while downloading APK.");
    }

    private static long parseTotalFromContentRange(String header) {
        if (header == null) return -1L;
        int slash = header.lastIndexOf('/');
        if (slash < 0 || slash >= header.length() - 1) return -1L;
        String total = header.substring(slash + 1).trim();
        if ("*".equals(total)) return -1L;
        try {
            return Long.parseLong(total);
        } catch (NumberFormatException e) {
            return -1L;
        }
    }

    private static void copyFile(File src, File dst) throws IOException {
        try (FileInputStream in = new FileInputStream(src);
             FileOutputStream out = new FileOutputStream(dst, false)) {
            byte[] buf = new byte[64 * 1024];
            int n;
            while ((n = in.read(buf)) > 0) {
                out.write(buf, 0, n);
            }
            out.flush();
        }
    }
}
