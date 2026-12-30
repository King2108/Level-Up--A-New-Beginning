package app.levelup.ecosystem.updater;

import android.content.Context;
import androidx.annotation.NonNull;
import androidx.work.Data;
import androidx.work.Worker;
import androidx.work.WorkerParameters;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * WorkManager background APK downloader with strict HTTPS redirect validation,
 * HTTP Range resumable downloads, atomic move, and cryptographic verification.
 */
public class ApkDownloadWorker extends Worker {
    public static final String KEY_MODE = "mode"; // "immediate" | "prefetch" | "midnight_ready"

    private static final int CONNECT_TIMEOUT_MS = 20_000;
    private static final int READ_TIMEOUT_MS = 30_000;

    public ApkDownloadWorker(@NonNull Context context, @NonNull WorkerParameters params) {
        super(context, params);
    }

    @NonNull
    @Override
    public Result doWork() {
        Context ctx = getApplicationContext();
        UpdateStorage storage = new UpdateStorage(ctx);
        Data input = getInputData();
        String mode = input.getString(KEY_MODE);
        if (mode == null) mode = "immediate";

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
        if (existingBytes > UpdateConstants.MAX_APK_BYTES) {
            //noinspection ResultOfMethodCallIgnored
            partFile.delete();
            existingBytes = 0L;
        }

        storage.updateProgress(existingBytes, expectedSize);
        if (storage.isNotifyOnUpdate()) {
            int initPct = expectedSize > 0 ? (int) Math.min(99, (existingBytes * 100L) / expectedSize) : 0;
            UpdateNotifications.showProgress(ctx, version, initPct, existingBytes, expectedSize);
        }

        HttpURLConnection conn = null;
        try {
            conn = openTrustedConnection(apkUrl, trustedHost, existingBytes);
            int code = conn.getResponseCode();

            // Handle 416 Range Not Satisfiable by restarting cleanly from byte 0
            if (code == 416 && existingBytes > 0L) {
                conn.disconnect();
                //noinspection ResultOfMethodCallIgnored
                partFile.delete();
                existingBytes = 0L;
                conn = openTrustedConnection(apkUrl, trustedHost, 0L);
                code = conn.getResponseCode();
            }

            if (code != HttpURLConnection.HTTP_OK && code != HttpURLConnection.HTTP_PARTIAL) {
                throw new IOException("Server responded with HTTP " + code);
            }

            boolean append = (code == HttpURLConnection.HTTP_PARTIAL) && existingBytes > 0L;
            if (!append && partFile.exists()) {
                //noinspection ResultOfMethodCallIgnored
                partFile.delete();
                existingBytes = 0L;
            }

            long totalBytes = expectedSize;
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
            int lastEmitPct = -1;
            byte[] buffer = new byte[32 * 1024];

            try (InputStream in = conn.getInputStream();
                 FileOutputStream out = new FileOutputStream(partFile, append)) {
                int read;
                while ((read = in.read(buffer)) != -1) {
                    if (isStopped()) {
                        UpdateNotifications.cancelProgress(ctx);
                        storage.updateStatus("cancelled", "Download paused. Progress is saved so you can resume.");
                        return Result.failure();
                    }
                    out.write(buffer, 0, read);
                    downloaded += read;

                    if (downloaded > UpdateConstants.MAX_APK_BYTES) {
                        throw new IOException("Download exceeded safety size limit.");
                    }

                    long now = System.currentTimeMillis();
                    int pct = totalBytes > 0 ? (int) Math.min(99, (downloaded * 100L) / totalBytes) : 0;
                    if (now - lastEmitMs >= 250L || pct != lastEmitPct) {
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

            if (totalBytes > 0L && downloaded != totalBytes) {
                throw new IOException("Download interrupted (" + downloaded + " / " + totalBytes + " bytes). Will retry safely.");
            }

            // Atomically move .part to final .apk before verification
            if (finalApk.exists()) {
                //noinspection ResultOfMethodCallIgnored
                finalApk.delete();
            }
            if (!partFile.renameTo(finalApk)) {
                copyFile(partFile, finalApk);
                //noinspection ResultOfMethodCallIgnored
                partFile.delete();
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
        } catch (Exception e) {
            UpdateNotifications.cancelProgress(ctx);
            String reason = e.getMessage() != null ? e.getMessage() : "Network interrupted during download.";
            if (getRunAttemptCount() < UpdateConstants.MAX_DOWNLOAD_RETRIES && !isStopped()) {
                storage.updateStatus("queued", "Download interrupted. Waiting to resume automatically…");
                return Result.retry();
            }
            storage.updateStatus("failed", reason);
            if (!"prefetch".equals(mode)) {
                UpdateNotifications.showError(ctx, reason);
            }
            return Result.failure();
        } finally {
            if (conn != null) {
                conn.disconnect();
            }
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
            byte[] buf = new byte[32 * 1024];
            int n;
            while ((n = in.read(buf)) > 0) {
                out.write(buf, 0, n);
            }
            out.flush();
        }
    }
}
