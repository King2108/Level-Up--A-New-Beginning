package app.levelup.ecosystem.background;

import android.content.Context;
import androidx.annotation.NonNull;
import androidx.work.Worker;
import androidx.work.WorkerParameters;

/**
 * Periodic 15-minute WorkManager safety net that runs Discipline checks,
 * polls pending AI jobs, flushes offline cloud backups, and re-arms AlarmManager timers
 * after OEM throttling or process termination.
 */
public class BackgroundHousekeepingWorker extends Worker {
    public BackgroundHousekeepingWorker(@NonNull Context context, @NonNull WorkerParameters params) {
        super(context, params);
    }

    @NonNull
    @Override
    public Result doWork() {
        Context ctx = getApplicationContext();
        DisciplineMonitorEngine.evaluate(ctx);
        if (BackgroundStorage.getPendingAiJobs(ctx).length() > 0) {
            AiJobPoller.pollPendingJobs(ctx);
        }
        if (BackgroundStorage.isSyncPending(ctx)) {
            CloudSyncEngine.flushPendingBackup(ctx);
        }
        BackgroundScheduler.rescheduleTaskAlarms(ctx);
        BackgroundScheduler.rescheduleReminders(ctx);
        BackgroundScheduler.syncDisciplineTick(ctx);
        return Result.success();
    }
}
