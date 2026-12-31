package app.levelup.ecosystem.updater;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import androidx.work.ExistingWorkPolicy;
import androidx.work.OneTimeWorkRequest;
import androidx.work.WorkManager;
import java.util.concurrent.TimeUnit;

/**
 * Cleans up old downloaded APK files after an in-place upgrade and restores
 * pending midnight update scheduling after a device reboot.
 */
public class UpdateBootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null || intent.getAction() == null) return;
        String action = intent.getAction();
        UpdateStorage storage = new UpdateStorage(context);
        long installedCode = ApkVerifier.getInstalledVersionCode(context);

        if (Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) {
            storage.cleanupOlderFiles(context, installedCode);
            UpdateNotifications.cancelProgress(context);
            if (storage.getVersionCode() <= installedCode) {
                storage.resetAfterUpgrade();
            }
            UpdateCheckWorker.syncSchedule(context);
            return;
        }

        if (Intent.ACTION_BOOT_COMPLETED.equals(action)) {
            UpdateCheckWorker.syncSchedule(context);
            if (!"tonight_midnight".equals(storage.getScheduledMode())) return;
            if (storage.getVersionCode() <= installedCode) {
                storage.cleanupOlderFiles(context, installedCode);
                storage.resetAfterUpgrade();
                return;
            }
            long delayMs = Math.max(0L, storage.getScheduledAtMs() - System.currentTimeMillis());
            OneTimeWorkRequest req = new OneTimeWorkRequest.Builder(MidnightUpdateWorker.class)
                    .setInitialDelay(delayMs, TimeUnit.MILLISECONDS)
                    .build();
            WorkManager.getInstance(context).enqueueUniqueWork(
                    UpdateConstants.WORK_MIDNIGHT,
                    ExistingWorkPolicy.REPLACE,
                    req
            );
        }
    }
}
