package app.levelup.ecosystem.updater;

import android.content.Context;
import androidx.annotation.NonNull;
import androidx.work.Constraints;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;
import java.io.BufferedReader;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.TimeUnit;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Periodically checks the configured HTTPS update manifest in the background
 * (even when LEVEL UP is closed) and notifies once when a strictly newer APK version is published.
 */
public class UpdateCheckWorker extends androidx.work.Worker {
    public UpdateCheckWorker(@NonNull Context context, @NonNull androidx.work.WorkerParameters params) {
        super(context, params);
    }

    public static void syncSchedule(Context ctx) {
        UpdateStorage storage = new UpdateStorage(ctx);
        if (!storage.isAutoCheckEnabled() || storage.getManifestUrl().isEmpty()) {
            try {
                WorkManager.getInstance(ctx).cancelUniqueWork(UpdateConstants.WORK_AUTO_CHECK);
            } catch (Exception ignored) {
            }
            return;
        }
        try {
            Constraints c = new Constraints.Builder()
                    .setRequiredNetworkType(NetworkType.CONNECTED)
                    .build();
            PeriodicWorkRequest req = new PeriodicWorkRequest.Builder(
                    UpdateCheckWorker.class,
                    6,
                    TimeUnit.HOURS
            )
                    .setConstraints(c)
                    .build();
            WorkManager.getInstance(ctx).enqueueUniquePeriodicWork(
                    UpdateConstants.WORK_AUTO_CHECK,
                    ExistingPeriodicWorkPolicy.KEEP,
                    req
            );
        } catch (Exception ignored) {
        }
    }

    @NonNull
    @Override
    public Result doWork() {
        Context ctx = getApplicationContext();
        UpdateStorage storage = new UpdateStorage(ctx);
        if (!storage.isAutoCheckEnabled()) return Result.success();

        String manifestUrl = storage.getManifestUrl();
        String trustedHost = UpdateConstants.extractHost(manifestUrl);
        if (!UpdateConstants.isTrustedHttpsUrl(manifestUrl, trustedHost)) {
            return Result.success();
        }

        long installedCode = ApkVerifier.getInstalledVersionCode(ctx);
        HttpURLConnection conn = null;
        try {
            String sep = manifestUrl.contains("?") ? "&" : "?";
            conn = (HttpURLConnection) new URL(manifestUrl + sep + "t=" + System.currentTimeMillis()).openConnection();
            conn.setRequestMethod("GET");
            conn.setConnectTimeout(12_000);
            conn.setReadTimeout(15_000);
            conn.setRequestProperty("Accept", "application/json");
            if (conn.getResponseCode() < 200 || conn.getResponseCode() >= 300) {
                return Result.retry();
            }
            String text = readStream(conn);
            JSONObject raw = new JSONObject(text);

            String version = "";
            long versionCode = 0L;
            String buildId = "";
            String apkUrl = "";
            String sha256 = "";
            long sizeBytes = 0L;
            String releaseNotes = "";
            String expectedPkg = ctx.getPackageName();

            if (raw.has("tag_name") && raw.has("assets")) {
                version = raw.optString("tag_name", "").replaceFirst("^[vV]", "").trim();
                String[] parts = version.split("\\.");
                if (parts.length >= 3) {
                    try {
                        versionCode = Long.parseLong(parts[2]);
                    } catch (NumberFormatException ignored) {
                    }
                }
                buildId = version + "-" + raw.optString("target_commitish", "");
                releaseNotes = raw.optString("body", "").replaceAll("\\r?\\n", " ").trim();
                if (releaseNotes.length() > 180) releaseNotes = releaseNotes.substring(0, 180);

                JSONArray assets = raw.optJSONArray("assets");
                String metaUrl = "";
                if (assets != null) {
                    for (int i = 0; i < assets.length(); i++) {
                        JSONObject a = assets.optJSONObject(i);
                        if (a == null) continue;
                        String name = a.optString("name", "").toLowerCase(java.util.Locale.US);
                        if (name.endsWith(".apk")) {
                            apkUrl = a.optString("browser_download_url", "");
                            sizeBytes = a.optLong("size", 0L);
                        } else if ("version.json".equals(name)) {
                            metaUrl = a.optString("browser_download_url", "");
                        }
                    }
                }
                if (!metaUrl.isEmpty() && UpdateConstants.isTrustedHttpsUrl(metaUrl, trustedHost)) {
                    try {
                        HttpURLConnection mConn = (HttpURLConnection) new URL(metaUrl).openConnection();
                        mConn.setConnectTimeout(10_000);
                        mConn.setReadTimeout(12_000);
                        if (mConn.getResponseCode() == 200) {
                            JSONObject meta = new JSONObject(readStream(mConn));
                            if (meta.optLong("versionCode", 0L) > 0L) versionCode = meta.optLong("versionCode");
                            if (!meta.optString("sha256", "").isEmpty()) sha256 = meta.optString("sha256");
                            if (meta.optLong("sizeBytes", 0L) > 0L) sizeBytes = meta.optLong("sizeBytes");
                            if (!meta.optString("releaseNotes", "").isEmpty()) releaseNotes = meta.optString("releaseNotes");
                            if (!meta.optString("packageName", "").isEmpty()) expectedPkg = meta.optString("packageName");
                            if (!meta.optString("buildId", "").isEmpty()) buildId = meta.optString("buildId");
                        }
                        mConn.disconnect();
                    } catch (Exception ignored) {
                    }
                }
            } else {
                version = raw.optString("version", "");
                versionCode = raw.optLong("versionCode", 0L);
                buildId = raw.optString("buildId", "");
                apkUrl = raw.optString("apkUrl", "");
                sha256 = raw.optString("sha256", "");
                sizeBytes = raw.optLong("sizeBytes", 0L);
                releaseNotes = raw.optString("releaseNotes", "");
                if (!raw.optString("packageName", "").isEmpty()) expectedPkg = raw.optString("packageName");
            }

            if (versionCode > installedCode && UpdateConstants.isTrustedHttpsUrl(apkUrl, trustedHost)) {
                storage.saveCandidate(version, versionCode, buildId, apkUrl, trustedHost, sha256, sizeBytes, releaseNotes, expectedPkg);
                if (storage.isNotifyOnUpdate() && versionCode > storage.getLastNotifiedVersionCode()) {
                    UpdateNotifications.showUpdateAvailable(ctx, version, releaseNotes);
                    storage.setLastNotifiedVersionCode(versionCode);
                }
            }
            return Result.success();
        } catch (Exception ignored) {
            return Result.retry();
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private static String readStream(HttpURLConnection conn) throws Exception {
        StringBuilder sb = new StringBuilder();
        try (BufferedReader br = new BufferedReader(new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8))) {
            String line;
            while ((line = br.readLine()) != null) {
                sb.append(line);
            }
        }
        return sb.toString();
    }
}
