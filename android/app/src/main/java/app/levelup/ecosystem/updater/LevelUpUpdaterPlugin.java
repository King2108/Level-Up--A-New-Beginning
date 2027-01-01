package app.levelup.ecosystem.updater;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import androidx.work.BackoffPolicy;
import androidx.work.Constraints;
import androidx.work.Data;
import androidx.work.ExistingWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.OneTimeWorkRequest;
import androidx.work.OutOfQuotaPolicy;
import androidx.work.WorkInfo;
import androidx.work.WorkManager;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.File;
import java.util.List;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;

/**
 * Capacitor 8 native Android plugin providing in-app APK downloads via WorkManager,
 * cryptographic verification, midnight scheduling, permission management, and
 * official Android package installer launching without any external browser.
 */
@CapacitorPlugin(
        name = "LevelUpUpdater",
        permissions = {
                @Permission(alias = "notifications", strings = { Manifest.permission.POST_NOTIFICATIONS })
        }
)
public class LevelUpUpdaterPlugin extends Plugin {
    private static volatile boolean openUpdateRequestedFromIntent = false;
    private static final AtomicLong lastInstallLaunchMs = new AtomicLong(0L);

    public static void markOpenUpdateFromIntent(Intent intent) {
        if (intent != null && intent.getBooleanExtra(UpdateConstants.EXTRA_OPEN_UPDATE, false)) {
            openUpdateRequestedFromIntent = true;
            intent.removeExtra(UpdateConstants.EXTRA_OPEN_UPDATE);
        }
    }

    @Override
    public void load() {
        super.load();
        Context ctx = getContext();
        UpdateNotifications.ensureChannels(ctx);
        UpdateStorage storage = new UpdateStorage(ctx);
        long installedCode = ApkVerifier.getInstalledVersionCode(ctx);
        storage.cleanupOlderFiles(ctx, installedCode);
        if (storage.getVersionCode() > 0L && storage.getVersionCode() <= installedCode) {
            storage.resetAfterUpgrade();
        } else if (("downloading".equals(storage.getStatus()) || "queued".equals(storage.getStatus()))
                && !storage.isVerified()
                && !storage.isUserCancelled()
                && !isDownloadWorkerActiveOrEnqueued(ctx)) {
            storage.updateStatus("cancelled", "Download paused by system. Tap Resume Update to continue.");
        }
        UpdateStorage.setListener(() -> {
            if (getBridge() != null) {
                getBridge().executeOnMainThread(() -> notifyListeners("updateStateChanged", buildSnapshot()));
            }
        });
    }

    @Override
    protected void handleOnDestroy() {
        UpdateStorage.setListener(null);
        super.handleOnDestroy();
    }

    @PluginMethod
    public void getState(PluginCall call) {
        call.resolve(buildSnapshot());
    }

    @PluginMethod
    public void consumePendingOpenUpdate(PluginCall call) {
        boolean pending = openUpdateRequestedFromIntent;
        openUpdateRequestedFromIntent = false;
        UpdateStorage storage = new UpdateStorage(getContext());
        if (storage.isPendingInstallPrompt()) {
            pending = true;
        }
        JSObject res = new JSObject();
        res.put("open", pending);
        call.resolve(res);
    }

    @PluginMethod
    public void setPreferences(PluginCall call) {
        UpdateStorage storage = new UpdateStorage(getContext());
        Boolean autoCheck = call.hasOption("autoCheckEnabled") ? call.getBoolean("autoCheckEnabled") : null;
        Boolean wifiOnly = call.hasOption("wifiOnlyDownload") ? call.getBoolean("wifiOnlyDownload") : null;
        Boolean notify = call.hasOption("notifyOnUpdate") ? call.getBoolean("notifyOnUpdate") : null;
        if (call.hasOption("manifestUrl")) {
            String url = call.getString("manifestUrl", "");
            if (url != null && !url.trim().isEmpty()) {
                storage.setManifestUrl(url.trim());
            }
        }
        storage.setPreferences(autoCheck, wifiOnly, notify);
        UpdateCheckWorker.syncSchedule(getContext());
        call.resolve(buildSnapshot());
    }

    @PluginMethod
    public void startDownload(PluginCall call) {
        Context ctx = getContext();
        UpdateStorage storage = new UpdateStorage(ctx);
        String apkUrl = call.getString("apkUrl", "");
        String manifestUrl = call.getString("manifestUrl", "");
        String trustedHost = UpdateConstants.extractHost(manifestUrl);
        if (!UpdateConstants.isTrustedHttpsUrl(apkUrl, trustedHost)) {
            call.reject("Untrusted or non-HTTPS APK download URL.");
            return;
        }

        long versionCode = readLongArg(call, "versionCode", 0L);
        long installedCode = ApkVerifier.getInstalledVersionCode(ctx);
        if (versionCode <= installedCode) {
            call.reject("Remote version (" + versionCode + ") is not newer than installed version (" + installedCode + ").");
            return;
        }

        String version = call.getString("version", "");
        String buildId = call.getString("buildId", "");
        String sha256 = call.getString("sha256", "");
        long sizeBytes = readLongArg(call, "sizeBytes", 0L);
        String releaseNotes = call.getString("releaseNotes", "");
        String expectedPkg = call.getString("expectedPackageName", ctx.getPackageName());
        String mode = call.getString("mode", "immediate");

        storage.saveCandidate(version, versionCode, buildId, apkUrl, trustedHost, sha256, sizeBytes, releaseNotes, expectedPkg);
        storage.setPendingInstallPrompt(false);

        // If already downloaded & verified on disk, short-circuit cleanly without redownloading
        File finalApk = UpdateStorage.getApkFile(ctx, versionCode);
        if (finalApk.exists()) {
            ApkVerifier.VerificationResult v = ApkVerifier.verify(ctx, finalApk, sha256, sizeBytes, expectedPkg);
            if (v.valid) {
                storage.markVerified(finalApk.getAbsolutePath(), v.archiveVersionCode, finalApk.length());
                if ("immediate".equals(mode)) {
                    storage.setPendingInstallPrompt(true);
                }
                call.resolve(buildSnapshot());
                return;
            } else {
                //noinspection ResultOfMethodCallIgnored
                finalApk.delete();
            }
        }

        // Check whether a download worker for this exact version is genuinely RUNNING right now
        // (avoids keeping a stuck/dead WorkManager entry when user taps Update Now / Resume)
        boolean sameRunning = storage.getVersionCode() == versionCode && isDownloadWorkerRunning(ctx);
        storage.setUserCancelled(false);
        enqueueDownload(ctx, storage, mode, sameRunning ? ExistingWorkPolicy.KEEP : ExistingWorkPolicy.REPLACE);
        if (!sameRunning) {
            storage.updateStatus("queued", "Preparing secure background download…");
        }
        call.resolve(buildSnapshot());
    }

    @PluginMethod
    public void cancelDownload(PluginCall call) {
        Context ctx = getContext();
        UpdateStorage storage = new UpdateStorage(ctx);
        storage.setUserCancelled(true);
        WorkManager.getInstance(ctx).cancelUniqueWork(UpdateConstants.WORK_DOWNLOAD);
        UpdateNotifications.cancelProgress(ctx);
        if (!storage.isVerified()) {
            storage.updateStatus("cancelled", "Download paused. Saved progress can be resumed anytime.");
        }
        call.resolve(buildSnapshot());
    }

    @PluginMethod
    public void scheduleMidnight(PluginCall call) {
        Context ctx = getContext();
        UpdateStorage storage = new UpdateStorage(ctx);
        String apkUrl = call.getString("apkUrl", storage.getApkUrl());
        String manifestUrl = call.getString("manifestUrl", "");
        String trustedHost = UpdateConstants.extractHost(manifestUrl);
        if (trustedHost == null || trustedHost.isEmpty()) trustedHost = storage.getTrustedHost();

        if (!UpdateConstants.isTrustedHttpsUrl(apkUrl, trustedHost)) {
            call.reject("Untrusted or non-HTTPS APK download URL.");
            return;
        }

        long versionCode = readLongArg(call, "versionCode", storage.getVersionCode());
        long installedCode = ApkVerifier.getInstalledVersionCode(ctx);
        if (versionCode <= installedCode) {
            call.reject("Remote version is not newer than installed version.");
            return;
        }

        storage.saveCandidate(
                call.getString("version", storage.getVersion()),
                versionCode,
                call.getString("buildId", storage.getBuildId()),
                apkUrl,
                trustedHost,
                call.getString("sha256", storage.getSha256()),
                readLongArg(call, "sizeBytes", storage.getSizeBytes()),
                call.getString("releaseNotes", storage.getReleaseNotes()),
                call.getString("expectedPackageName", ctx.getPackageName())
        );

        long now = System.currentTimeMillis();
        long midnightMs = UpdateConstants.computeNextMidnightMillis(now);
        long delayMs = Math.max(60_000L, midnightMs - now);

        storage.setSchedule("tonight_midnight", midnightMs, 0L);
        storage.setPendingInstallPrompt(false);

        // Pre-download in the background whenever network permits so it is ready by midnight
        File finalApk = UpdateStorage.getApkFile(ctx, versionCode);
        boolean alreadyVerified = false;
        if (finalApk.exists()) {
            ApkVerifier.VerificationResult v = ApkVerifier.verify(
                    ctx,
                    finalApk,
                    storage.getSha256(),
                    storage.getSizeBytes(),
                    storage.getExpectedPackageName()
            );
            if (v.valid) {
                storage.markVerified(finalApk.getAbsolutePath(), v.archiveVersionCode, finalApk.length());
                alreadyVerified = true;
            }
        }
        if (!alreadyVerified) {
            storage.setUserCancelled(false);
            enqueueDownload(ctx, storage, "prefetch", ExistingWorkPolicy.KEEP);
            storage.updateStatus("queued", "Scheduled for midnight — downloading ahead of time when online.");
        }

        OneTimeWorkRequest midnightReq = new OneTimeWorkRequest.Builder(MidnightUpdateWorker.class)
                .setInitialDelay(delayMs, TimeUnit.MILLISECONDS)
                .build();
        WorkManager.getInstance(ctx).enqueueUniqueWork(
                UpdateConstants.WORK_MIDNIGHT,
                ExistingWorkPolicy.REPLACE,
                midnightReq
        );

        call.resolve(buildSnapshot());
    }

    @PluginMethod
    public void postpone(PluginCall call) {
        int hours = call.getInt("hours", 6);
        long safeHours = Math.max(1L, Math.min(72L, hours));
        long remindAt = System.currentTimeMillis() + (safeHours * 60L * 60L * 1000L);
        UpdateStorage storage = new UpdateStorage(getContext());
        storage.setPendingInstallPrompt(false);
        // Keep any downloaded/verified APK intact on disk while cancelling midnight wake
        WorkManager.getInstance(getContext()).cancelUniqueWork(UpdateConstants.WORK_MIDNIGHT);
        storage.setSchedule("later", 0L, remindAt);
        call.resolve(buildSnapshot());
    }

    @PluginMethod
    public void deleteDownloadedApk(PluginCall call) {
        Context ctx = getContext();
        UpdateStorage storage = new UpdateStorage(ctx);
        storage.setUserCancelled(true);
        WorkManager.getInstance(ctx).cancelUniqueWork(UpdateConstants.WORK_DOWNLOAD);
        WorkManager.getInstance(ctx).cancelUniqueWork(UpdateConstants.WORK_MIDNIGHT);
        UpdateNotifications.cancelProgress(ctx);
        storage.cleanupOlderFiles(ctx, Long.MAX_VALUE);
        storage.clearDownloadedState("idle", "");
        storage.setSchedule("none", 0L, 0L);
        storage.setPendingInstallPrompt(false);
        call.resolve(buildSnapshot());
    }

    @PluginMethod
    public void installUpdate(PluginCall call) {
        Context ctx = getContext();
        UpdateStorage storage = new UpdateStorage(ctx);

        // Android 8+: requires per-app "Install unknown apps" permission
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !ctx.getPackageManager().canRequestPackageInstalls()) {
            storage.setPendingInstallPrompt(true);
            JSObject out = buildSnapshot();
            out.put("installResult", "permission_required");
            call.resolve(out);
            return;
        }

        // Prevent duplicate simultaneous installer launches
        long now = System.currentTimeMillis();
        long prev = lastInstallLaunchMs.get();
        if (now - prev < 2500L) {
            JSObject out = buildSnapshot();
            out.put("installResult", "already_launching");
            call.resolve(out);
            return;
        }

        long targetCode = storage.getVersionCode();
        File apkFile = UpdateStorage.getApkFile(ctx, targetCode);
        if (!apkFile.exists()) {
            storage.clearDownloadedState("failed", "Downloaded APK is no longer available. Tap Update Now to download it again.");
            call.reject("Downloaded APK file missing.");
            return;
        }

        // Always re-verify integrity, package identity, version monotonicity, and signing cert before launching installer
        ApkVerifier.VerificationResult v = ApkVerifier.verify(
                ctx,
                apkFile,
                storage.getSha256(),
                storage.getSizeBytes(),
                storage.getExpectedPackageName()
        );
        if (!v.valid) {
            //noinspection ResultOfMethodCallIgnored
            apkFile.delete();
            storage.clearDownloadedState("failed", v.errorMessage);
            call.reject(v.errorMessage);
            return;
        }

        lastInstallLaunchMs.set(now);
        storage.setPendingInstallPrompt(false);
        storage.markVerified(apkFile.getAbsolutePath(), v.archiveVersionCode, apkFile.length());
        storage.updateStatus("installing", "Opening Android’s package installer. Confirm to upgrade in place without losing your data.");

        try {
            Uri contentUri = FileProvider.getUriForFile(
                    ctx,
                    ctx.getPackageName() + ".fileprovider",
                    apkFile
            );
            Intent installIntent = new Intent(Intent.ACTION_VIEW);
            installIntent.setDataAndType(contentUri, "application/vnd.android.package-archive");
            installIntent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(installIntent);

            // Return status back to ready_to_install shortly so if user cancels Android prompt they can retry
            if (getBridge() != null && getBridge().getWebView() != null) {
                getBridge().getWebView().postDelayed(() -> {
                    if ("installing".equals(storage.getStatus())) {
                        storage.updateStatus("ready_to_install", "");
                    }
                }, 3000L);
            }

            JSObject out = buildSnapshot();
            out.put("installResult", "launched");
            call.resolve(out);
        } catch (Exception e) {
            storage.updateStatus("ready_to_install", "Could not launch Android installer: " + e.getMessage());
            call.reject("Failed to launch Android package installer: " + e.getMessage());
        }
    }

    @PluginMethod
    public void openInstallPermissionSettings(PluginCall call) {
        Context ctx = getContext();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Intent intent = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES);
            intent.setData(Uri.parse("package:" + ctx.getPackageName()));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(intent);
        }
        call.resolve(buildSnapshot());
    }

    @PluginMethod
    public void requestNotificationPermission(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            JSObject out = buildSnapshot();
            out.put("granted", UpdateNotifications.hasNotificationPermission(getContext()));
            call.resolve(out);
            return;
        }
        if (getPermissionState("notifications") == PermissionState.GRANTED) {
            JSObject out = buildSnapshot();
            out.put("granted", true);
            call.resolve(out);
            return;
        }
        requestPermissionForAlias("notifications", call, "notificationsPermissionCallback");
    }

    @PermissionCallback
    private void notificationsPermissionCallback(PluginCall call) {
        JSObject out = buildSnapshot();
        out.put("granted", getPermissionState("notifications") == PermissionState.GRANTED);
        call.resolve(out);
    }

    private void enqueueDownload(Context ctx, UpdateStorage storage, String mode, ExistingWorkPolicy policy) {
        Constraints constraints = new Constraints.Builder()
                .setRequiredNetworkType(storage.isWifiOnlyDownload() ? NetworkType.UNMETERED : NetworkType.CONNECTED)
                .build();

        Data input = new Data.Builder()
                .putString(ApkDownloadWorker.KEY_MODE, mode)
                .build();

        OneTimeWorkRequest.Builder builder = new OneTimeWorkRequest.Builder(ApkDownloadWorker.class)
                .setConstraints(constraints)
                .setInputData(input)
                .setBackoffCriteria(BackoffPolicy.LINEAR, 10L, TimeUnit.SECONDS);

        if ("immediate".equals(mode)) {
            builder.setExpedited(OutOfQuotaPolicy.RUN_AS_NON_EXPEDITED_WORK_REQUEST);
        }

        WorkManager.getInstance(ctx).enqueueUniqueWork(UpdateConstants.WORK_DOWNLOAD, policy, builder.build());
    }

    private boolean isDownloadWorkerRunning(Context ctx) {
        try {
            List<WorkInfo> infos = WorkManager.getInstance(ctx)
                    .getWorkInfosForUniqueWork(UpdateConstants.WORK_DOWNLOAD)
                    .get(400L, TimeUnit.MILLISECONDS);
            if (infos == null) return false;
            for (WorkInfo info : infos) {
                if (info.getState() == WorkInfo.State.RUNNING) {
                    return true;
                }
            }
        } catch (Exception ignored) {
        }
        return false;
    }

    private boolean isDownloadWorkerActiveOrEnqueued(Context ctx) {
        try {
            List<WorkInfo> infos = WorkManager.getInstance(ctx)
                    .getWorkInfosForUniqueWork(UpdateConstants.WORK_DOWNLOAD)
                    .get(400L, TimeUnit.MILLISECONDS);
            if (infos == null) return false;
            for (WorkInfo info : infos) {
                WorkInfo.State st = info.getState();
                if (st == WorkInfo.State.RUNNING || st == WorkInfo.State.ENQUEUED || st == WorkInfo.State.BLOCKED) {
                    return true;
                }
            }
        } catch (Exception ignored) {
        }
        return false;
    }

    private JSObject buildSnapshot() {
        Context ctx = getContext();
        UpdateStorage storage = new UpdateStorage(ctx);
        JSObject obj = storage.toJSObject();
        obj.put("packageName", ctx.getPackageName());
        obj.put("installedVersionName", ApkVerifier.getInstalledVersionName(ctx));
        obj.put("installedVersionCode", ApkVerifier.getInstalledVersionCode(ctx));
        obj.put("signingCertShort", ApkVerifier.getInstalledSigningCertShort(ctx));
        boolean canInstall = Build.VERSION.SDK_INT < Build.VERSION_CODES.O
                || ctx.getPackageManager().canRequestPackageInstalls();
        obj.put("canRequestPackageInstalls", canInstall);
        obj.put("notificationsEnabled", UpdateNotifications.hasNotificationPermission(ctx));
        return obj;
    }

    /**
     * Capacitor's PluginCall.getLong() returns defaultValue when org.json parses small numbers
     * like versionCode=5 or APK sizeBytes as Integer instead of Long.
     */
    private static long readLongArg(PluginCall call, String name, long defaultValue) {
        try {
            Object raw = call.getData().opt(name);
            if (raw == null) return defaultValue;
            if (raw instanceof Number) return ((Number) raw).longValue();
            if (raw instanceof String) {
                String s = ((String) raw).trim();
                if (!s.isEmpty()) return Long.parseLong(s);
            }
        } catch (Exception ignored) {
        }
        return defaultValue;
    }
}
