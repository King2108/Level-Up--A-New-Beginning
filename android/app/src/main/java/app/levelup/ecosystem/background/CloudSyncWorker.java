package app.levelup.ecosystem.background;

import android.content.Context;
import androidx.annotation.NonNull;
import androidx.work.Worker;
import androidx.work.WorkerParameters;

public class CloudSyncWorker extends Worker {
    public CloudSyncWorker(@NonNull Context context, @NonNull WorkerParameters params) {
        super(context, params);
    }

    @NonNull
    @Override
    public Result doWork() {
        boolean ok = CloudSyncEngine.flushPendingBackup(getApplicationContext());
        if (!ok && BackgroundStorage.isSyncPending(getApplicationContext())) {
            String err = BackgroundStorage.getSyncLastError(getApplicationContext());
            if ("auth_expired".equals(err) || "auth_failed".equals(err)) {
                return Result.failure();
            }
            return Result.retry();
        }
        return Result.success();
    }
}
