package app.levelup.ecosystem.usage;

import android.content.Context;
import androidx.annotation.NonNull;
import androidx.work.Worker;
import androidx.work.WorkerParameters;

/**
 * WorkManager periodic backup worker that polls Android UsageStatsManager
 * and dispatches Wellbeing notifications even when LEVEL UP is closed.
 */
public class WellbeingMonitorWorker extends Worker {
    public WellbeingMonitorWorker(@NonNull Context context, @NonNull WorkerParameters params) {
        super(context, params);
    }

    @NonNull
    @Override
    public Result doWork() {
        Context ctx = getApplicationContext();
        WellbeingMonitorEngine.evaluateAndNotify(ctx);
        if (WellbeingMonitorStorage.isEnabled(ctx)) {
            WellbeingMonitorScheduler.scheduleNextAlarm(ctx, WellbeingMonitorStorage.getCheckIntervalMin(ctx));
        }
        return Result.success();
    }
}
