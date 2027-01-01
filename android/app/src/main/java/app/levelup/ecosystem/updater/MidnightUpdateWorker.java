package app.levelup.ecosystem.updater;

import android.content.Context;
import androidx.annotation.NonNull;
import androidx.work.BackoffPolicy;
import androidx.work.Constraints;
import androidx.work.Data;
import androidx.work.ExistingWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.OneTimeWorkRequest;
import androidx.work.WorkManager;
import androidx.work.Worker;
import androidx.work.WorkerParameters;
import java.io.File;
import java.util.concurrent.TimeUnit;

/**
 * Fires around the user's scheduled midnight (12:00 AM) update window via WorkManager.
 * Respects Android's requirement for user confirmation — never attempts silent installation.
 */
public class MidnightUpdateWorker extends Worker {
    public MidnightUpdateWorker(@NonNull Context context, @NonNull WorkerParameters params) {
        super(context, params);
    }

    @NonNull
    @Override
    public Result doWork() {
        Context ctx = getApplicationContext();
        UpdateStorage storage = new UpdateStorage(ctx);

        if (!"tonight_midnight".equals(storage.getScheduledMode())) {
            return Result.success();
        }

        long targetCode = storage.getVersionCode();
        long installedCode = ApkVerifier.getInstalledVersionCode(ctx);
        if (targetCode <= 0L || targetCode <= installedCode) {
            storage.cleanupOlderFiles(ctx, installedCode);
            storage.resetAfterUpgrade();
            return Result.success();
        }

        // If already downloaded, re-verify before alerting the user
        File apkFile = UpdateStorage.getApkFile(ctx, targetCode);
        if (apkFile.exists()) {
            ApkVerifier.VerificationResult v = ApkVerifier.verify(
                    ctx,
                    apkFile,
                    storage.getSha256(),
                    storage.getSizeBytes(),
                    storage.getExpectedPackageName()
            );
            if (v.valid) {
                storage.markVerified(apkFile.getAbsolutePath(), v.archiveVersionCode, apkFile.length());
                storage.setPendingInstallPrompt(true);
                storage.setSchedule("none", 0L, 0L);
                UpdateNotifications.showReadyToInstall(ctx, storage.getVersion(), true);
                return Result.success();
            } else {
                //noinspection ResultOfMethodCallIgnored
                apkFile.delete();
                storage.clearDownloadedState("failed", v.errorMessage);
            }
        }

        // Not downloaded yet (e.g., offline earlier): queue resilient background download with alert on ready
        Constraints constraints = new Constraints.Builder()
                .setRequiredNetworkType(storage.isWifiOnlyDownload() ? NetworkType.UNMETERED : NetworkType.CONNECTED)
                .build();

        Data input = new Data.Builder()
                .putString(ApkDownloadWorker.KEY_MODE, "midnight_ready")
                .build();

        OneTimeWorkRequest downloadReq = new OneTimeWorkRequest.Builder(ApkDownloadWorker.class)
                .setConstraints(constraints)
                .setInputData(input)
                .setBackoffCriteria(BackoffPolicy.LINEAR, 10L, TimeUnit.SECONDS)
                .build();

        storage.setUserCancelled(false);
        storage.setSchedule("none", 0L, 0L);
        storage.updateStatus("queued", "Downloading your scheduled midnight update when online…");
        WorkManager.getInstance(ctx).enqueueUniqueWork(
                UpdateConstants.WORK_DOWNLOAD,
                ExistingWorkPolicy.KEEP,
                downloadReq
        );
        return Result.success();
    }
}
