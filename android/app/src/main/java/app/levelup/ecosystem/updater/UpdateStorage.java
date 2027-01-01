package app.levelup.ecosystem.updater;

import android.content.Context;
import android.content.SharedPreferences;
import com.getcapacitor.JSObject;
import java.io.File;

/**
 * Isolated SharedPreferences store for native update state and preferences.
 * Never touches WebView localStorage, IndexedDB, Firebase Auth, Secret Chamber, or user records.
 */
public final class UpdateStorage {
    private static final String KEY_STATUS = "status";
    private static final String KEY_VERSION = "version";
    private static final String KEY_VERSION_CODE = "version_code";
    private static final String KEY_BUILD_ID = "build_id";
    private static final String KEY_APK_URL = "apk_url";
    private static final String KEY_TRUSTED_HOST = "trusted_host";
    private static final String KEY_SHA256 = "sha256";
    private static final String KEY_SIZE_BYTES = "size_bytes";
    private static final String KEY_RELEASE_NOTES = "release_notes";
    private static final String KEY_EXPECTED_PKG = "expected_pkg";
    private static final String KEY_DOWNLOADED_BYTES = "downloaded_bytes";
    private static final String KEY_TOTAL_BYTES = "total_bytes";
    private static final String KEY_PROGRESS_PCT = "progress_pct";
    private static final String KEY_DOWNLOADED_PATH = "downloaded_path";
    private static final String KEY_VERIFIED = "verified";
    private static final String KEY_VERIFIED_VERSION_CODE = "verified_version_code";
    private static final String KEY_ERROR_MESSAGE = "error_message";
    private static final String KEY_SCHEDULED_MODE = "scheduled_mode";
    private static final String KEY_SCHEDULED_AT_MS = "scheduled_at_ms";
    private static final String KEY_REMIND_AFTER_MS = "remind_after_ms";
    private static final String KEY_PENDING_INSTALL_PROMPT = "pending_install_prompt";
    private static final String KEY_LAST_UPDATED_MS = "last_updated_ms";
    private static final String KEY_AUTO_CHECK = "pref_auto_check";
    private static final String KEY_WIFI_ONLY = "pref_wifi_only";
    private static final String KEY_NOTIFY_ON_UPDATE = "pref_notify_on_update";
    private static final String KEY_MANIFEST_URL = "manifest_url";
    private static final String KEY_LAST_NOTIFIED_CODE = "last_notified_version_code";
    private static final String KEY_USER_CANCELLED = "user_cancelled";

    public interface Listener {
        void onChanged();
    }

    private static volatile Listener activeListener;

    private final SharedPreferences prefs;

    public UpdateStorage(Context context) {
        this.prefs = context.getApplicationContext()
                .getSharedPreferences(UpdateConstants.PREFS_NAME, Context.MODE_PRIVATE);
    }

    public static void setListener(Listener listener) {
        activeListener = listener;
    }

    private static void notifyListener() {
        Listener listener = activeListener;
        if (listener != null) {
            listener.onChanged();
        }
    }

    public static File getUpdatesDir(Context context) {
        File dir = new File(context.getApplicationContext().getFilesDir(), UpdateConstants.UPDATES_SUBDIR);
        if (!dir.exists()) {
            //noinspection ResultOfMethodCallIgnored
            dir.mkdirs();
        }
        return dir;
    }

    public static File getApkFile(Context context, long versionCode) {
        return new File(getUpdatesDir(context), "levelup-update-" + versionCode + ".apk");
    }

    public static File getPartFile(Context context, long versionCode) {
        return new File(getUpdatesDir(context), "levelup-update-" + versionCode + ".apk.part");
    }

    public void saveCandidate(
            String version,
            long versionCode,
            String buildId,
            String apkUrl,
            String trustedHost,
            String sha256,
            long sizeBytes,
            String releaseNotes,
            String expectedPkg
    ) {
        long existingCode = prefs.getLong(KEY_VERSION_CODE, 0L);
        SharedPreferences.Editor ed = prefs.edit();
        ed.putString(KEY_VERSION, safe(version));
        ed.putLong(KEY_VERSION_CODE, versionCode);
        ed.putString(KEY_BUILD_ID, safe(buildId));
        ed.putString(KEY_APK_URL, safe(apkUrl));
        ed.putString(KEY_TRUSTED_HOST, safe(trustedHost));
        ed.putString(KEY_SHA256, safe(sha256));
        ed.putLong(KEY_SIZE_BYTES, Math.max(0L, sizeBytes));
        ed.putString(KEY_RELEASE_NOTES, safe(releaseNotes));
        ed.putString(KEY_EXPECTED_PKG, safe(expectedPkg));
        if (existingCode != versionCode) {
            ed.putLong(KEY_DOWNLOADED_BYTES, 0L);
            ed.putLong(KEY_TOTAL_BYTES, Math.max(0L, sizeBytes));
            ed.putInt(KEY_PROGRESS_PCT, 0);
            ed.putString(KEY_DOWNLOADED_PATH, "");
            ed.putBoolean(KEY_VERIFIED, false);
            ed.putLong(KEY_VERIFIED_VERSION_CODE, 0L);
            ed.putString(KEY_ERROR_MESSAGE, "");
            ed.putString(KEY_SCHEDULED_MODE, "none");
            ed.putLong(KEY_SCHEDULED_AT_MS, 0L);
            ed.putLong(KEY_REMIND_AFTER_MS, 0L);
            ed.putBoolean(KEY_PENDING_INSTALL_PROMPT, false);
        }
        ed.putBoolean(KEY_USER_CANCELLED, false);
        ed.putLong(KEY_LAST_UPDATED_MS, System.currentTimeMillis());
        ed.apply();
        notifyListener();
    }

    public void updateStatus(String status, String errorMessage) {
        prefs.edit()
                .putString(KEY_STATUS, safe(status))
                .putString(KEY_ERROR_MESSAGE, safe(errorMessage))
                .putLong(KEY_LAST_UPDATED_MS, System.currentTimeMillis())
                .apply();
        notifyListener();
    }

    public void updateProgress(long downloadedBytes, long totalBytes) {
        int pct = 0;
        if (totalBytes > 0L) {
            pct = (int) Math.min(100L, Math.max(0L, (downloadedBytes * 100L) / totalBytes));
        }
        prefs.edit()
                .putString(KEY_STATUS, "downloading")
                .putLong(KEY_DOWNLOADED_BYTES, Math.max(0L, downloadedBytes))
                .putLong(KEY_TOTAL_BYTES, Math.max(0L, totalBytes))
                .putInt(KEY_PROGRESS_PCT, pct)
                .putString(KEY_ERROR_MESSAGE, "")
                .putLong(KEY_LAST_UPDATED_MS, System.currentTimeMillis())
                .apply();
        notifyListener();
    }

    public void markVerified(String path, long versionCode, long sizeBytes) {
        prefs.edit()
                .putString(KEY_STATUS, "ready_to_install")
                .putString(KEY_DOWNLOADED_PATH, safe(path))
                .putBoolean(KEY_VERIFIED, true)
                .putLong(KEY_VERIFIED_VERSION_CODE, versionCode)
                .putLong(KEY_DOWNLOADED_BYTES, Math.max(0L, sizeBytes))
                .putLong(KEY_TOTAL_BYTES, Math.max(0L, sizeBytes))
                .putInt(KEY_PROGRESS_PCT, 100)
                .putString(KEY_ERROR_MESSAGE, "")
                .putLong(KEY_LAST_UPDATED_MS, System.currentTimeMillis())
                .apply();
        notifyListener();
    }

    public void clearDownloadedState(String newStatus, String errorMessage) {
        prefs.edit()
                .putString(KEY_STATUS, safe(newStatus))
                .putString(KEY_DOWNLOADED_PATH, "")
                .putBoolean(KEY_VERIFIED, false)
                .putLong(KEY_VERIFIED_VERSION_CODE, 0L)
                .putLong(KEY_DOWNLOADED_BYTES, 0L)
                .putInt(KEY_PROGRESS_PCT, 0)
                .putString(KEY_ERROR_MESSAGE, safe(errorMessage))
                .putLong(KEY_LAST_UPDATED_MS, System.currentTimeMillis())
                .apply();
        notifyListener();
    }

    public void setSchedule(String mode, long scheduledAtMs, long remindAfterMs) {
        prefs.edit()
                .putString(KEY_SCHEDULED_MODE, safe(mode))
                .putLong(KEY_SCHEDULED_AT_MS, scheduledAtMs)
                .putLong(KEY_REMIND_AFTER_MS, remindAfterMs)
                .putLong(KEY_LAST_UPDATED_MS, System.currentTimeMillis())
                .apply();
        notifyListener();
    }

    public void setPendingInstallPrompt(boolean pending) {
        prefs.edit().putBoolean(KEY_PENDING_INSTALL_PROMPT, pending).apply();
        notifyListener();
    }

    public void setPreferences(Boolean autoCheck, Boolean wifiOnly, Boolean notifyOnUpdate) {
        SharedPreferences.Editor ed = prefs.edit();
        if (autoCheck != null) ed.putBoolean(KEY_AUTO_CHECK, autoCheck);
        if (wifiOnly != null) ed.putBoolean(KEY_WIFI_ONLY, wifiOnly);
        if (notifyOnUpdate != null) ed.putBoolean(KEY_NOTIFY_ON_UPDATE, notifyOnUpdate);
        ed.putLong(KEY_LAST_UPDATED_MS, System.currentTimeMillis());
        ed.apply();
        notifyListener();
    }

    public void resetAfterUpgrade() {
        prefs.edit()
                .putString(KEY_STATUS, "idle")
                .putString(KEY_VERSION, "")
                .putLong(KEY_VERSION_CODE, 0L)
                .putString(KEY_BUILD_ID, "")
                .putString(KEY_APK_URL, "")
                .putString(KEY_SHA256, "")
                .putLong(KEY_SIZE_BYTES, 0L)
                .putString(KEY_RELEASE_NOTES, "")
                .putString(KEY_DOWNLOADED_PATH, "")
                .putBoolean(KEY_VERIFIED, false)
                .putLong(KEY_VERIFIED_VERSION_CODE, 0L)
                .putLong(KEY_DOWNLOADED_BYTES, 0L)
                .putLong(KEY_TOTAL_BYTES, 0L)
                .putInt(KEY_PROGRESS_PCT, 0)
                .putString(KEY_ERROR_MESSAGE, "")
                .putString(KEY_SCHEDULED_MODE, "none")
                .putLong(KEY_SCHEDULED_AT_MS, 0L)
                .putLong(KEY_REMIND_AFTER_MS, 0L)
                .putBoolean(KEY_PENDING_INSTALL_PROMPT, false)
                .putBoolean(KEY_USER_CANCELLED, false)
                .putLong(KEY_LAST_UPDATED_MS, System.currentTimeMillis())
                .apply();
        notifyListener();
    }

    public void cleanupOlderFiles(Context context, long currentInstalledVersionCode) {
        File dir = getUpdatesDir(context);
        File[] files = dir.listFiles();
        if (files == null) return;
        for (File f : files) {
            String name = f.getName();
            if (name.startsWith("levelup-update-")) {
                String tail = name.substring("levelup-update-".length());
                int dot = tail.indexOf('.');
                if (dot > 0) {
                    try {
                        long code = Long.parseLong(tail.substring(0, dot));
                        if (code <= currentInstalledVersionCode) {
                            //noinspection ResultOfMethodCallIgnored
                            f.delete();
                        }
                    } catch (NumberFormatException ignored) {
                    }
                }
            }
        }
    }

    public String getStatus() { return prefs.getString(KEY_STATUS, "idle"); }
    public String getVersion() { return prefs.getString(KEY_VERSION, ""); }
    public long getVersionCode() { return prefs.getLong(KEY_VERSION_CODE, 0L); }
    public String getBuildId() { return prefs.getString(KEY_BUILD_ID, ""); }
    public String getApkUrl() { return prefs.getString(KEY_APK_URL, ""); }
    public String getTrustedHost() { return prefs.getString(KEY_TRUSTED_HOST, ""); }
    public String getSha256() { return prefs.getString(KEY_SHA256, ""); }
    public long getSizeBytes() { return prefs.getLong(KEY_SIZE_BYTES, 0L); }
    public String getReleaseNotes() { return prefs.getString(KEY_RELEASE_NOTES, ""); }
    public String getExpectedPackageName() { return prefs.getString(KEY_EXPECTED_PKG, ""); }
    public String getDownloadedPath() { return prefs.getString(KEY_DOWNLOADED_PATH, ""); }
    public boolean isVerified() { return prefs.getBoolean(KEY_VERIFIED, false); }
    public long getVerifiedVersionCode() { return prefs.getLong(KEY_VERIFIED_VERSION_CODE, 0L); }
    public long getDownloadedBytes() { return prefs.getLong(KEY_DOWNLOADED_BYTES, 0L); }
    public long getTotalBytes() { return prefs.getLong(KEY_TOTAL_BYTES, 0L); }
    public int getProgressPct() { return prefs.getInt(KEY_PROGRESS_PCT, 0); }
    public String getErrorMessage() { return prefs.getString(KEY_ERROR_MESSAGE, ""); }
    public String getScheduledMode() { return prefs.getString(KEY_SCHEDULED_MODE, "none"); }
    public long getScheduledAtMs() { return prefs.getLong(KEY_SCHEDULED_AT_MS, 0L); }
    public long getRemindAfterMs() { return prefs.getLong(KEY_REMIND_AFTER_MS, 0L); }
    public boolean isPendingInstallPrompt() { return prefs.getBoolean(KEY_PENDING_INSTALL_PROMPT, false); }
    public boolean isAutoCheckEnabled() { return prefs.getBoolean(KEY_AUTO_CHECK, true); }
    public boolean isWifiOnlyDownload() { return prefs.getBoolean(KEY_WIFI_ONLY, false); }
    public boolean isNotifyOnUpdate() { return prefs.getBoolean(KEY_NOTIFY_ON_UPDATE, true); }
    public String getManifestUrl() { return prefs.getString(KEY_MANIFEST_URL, ""); }
    public long getLastNotifiedVersionCode() { return prefs.getLong(KEY_LAST_NOTIFIED_CODE, 0L); }
    public boolean isUserCancelled() { return prefs.getBoolean(KEY_USER_CANCELLED, false); }

    public void setManifestUrl(String url) {
        prefs.edit().putString(KEY_MANIFEST_URL, safe(url).trim()).apply();
    }

    public void setLastNotifiedVersionCode(long versionCode) {
        prefs.edit().putLong(KEY_LAST_NOTIFIED_CODE, versionCode).apply();
    }

    public void setUserCancelled(boolean cancelled) {
        prefs.edit().putBoolean(KEY_USER_CANCELLED, cancelled).apply();
    }

    public JSObject toJSObject() {
        JSObject obj = new JSObject();
        obj.put("status", getStatus());
        obj.put("version", getVersion());
        obj.put("versionCode", getVersionCode());
        obj.put("buildId", getBuildId());
        obj.put("apkUrl", getApkUrl());
        obj.put("sha256", getSha256());
        obj.put("sizeBytes", getSizeBytes());
        obj.put("releaseNotes", getReleaseNotes());
        obj.put("downloadedPath", getDownloadedPath());
        obj.put("verified", isVerified());
        obj.put("verifiedVersionCode", getVerifiedVersionCode());
        obj.put("downloadedBytes", getDownloadedBytes());
        obj.put("totalBytes", getTotalBytes());
        obj.put("progressPct", getProgressPct());
        obj.put("errorMessage", getErrorMessage());
        obj.put("scheduledMode", getScheduledMode());
        obj.put("scheduledAtMs", getScheduledAtMs());
        obj.put("remindAfterMs", getRemindAfterMs());
        obj.put("pendingInstallPrompt", isPendingInstallPrompt());
        obj.put("autoCheckEnabled", isAutoCheckEnabled());
        obj.put("wifiOnlyDownload", isWifiOnlyDownload());
        obj.put("notifyOnUpdate", isNotifyOnUpdate());
        return obj;
    }

    private static String safe(String value) {
        return value == null ? "" : value;
    }
}
