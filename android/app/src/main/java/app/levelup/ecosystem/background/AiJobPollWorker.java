package app.levelup.ecosystem.background;

import android.content.Context;
import androidx.annotation.NonNull;
import androidx.work.Worker;
import androidx.work.WorkerParameters;

public class AiJobPollWorker extends Worker {
    public AiJobPollWorker(@NonNull Context context, @NonNull WorkerParameters params) {
        super(context, params);
    }

    @NonNull
    @Override
    public Result doWork() {
        boolean drained = AiJobPoller.pollPendingJobs(getApplicationContext());
        if (!drained && BackgroundStorage.getPendingAiJobs(getApplicationContext()).length() > 0) {
            BackgroundScheduler.syncAiPollSchedule(getApplicationContext());
        }
        return Result.success();
    }
}
