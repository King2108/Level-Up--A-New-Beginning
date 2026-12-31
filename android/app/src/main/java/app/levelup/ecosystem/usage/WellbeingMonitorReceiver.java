package app.levelup.ecosystem.usage;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Receives periodic AlarmManager triggers plus boot/update/time-change events
 * so Wellbeing background checks run reliably even when LEVEL UP is closed.
 */
public class WellbeingMonitorReceiver extends BroadcastReceiver {
    private static final ExecutorService EXECUTOR = Executors.newSingleThreadExecutor();

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null || intent.getAction() == null) return;
        final String action = intent.getAction();
        final Context appCtx = context.getApplicationContext();

        final PendingResult pending = goAsync();
        EXECUTOR.execute(() -> {
            try {
                if (!WellbeingMonitorStorage.isEnabled(appCtx)) {
                    WellbeingMonitorScheduler.cancelAll(appCtx);
                    return;
                }

                if (Intent.ACTION_BOOT_COMPLETED.equals(action)
                        || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)
                        || Intent.ACTION_TIME_CHANGED.equals(action)
                        || Intent.ACTION_TIMEZONE_CHANGED.equals(action)) {
                    WellbeingMonitorScheduler.syncSchedule(appCtx);
                    return;
                }

                if (WellbeingMonitorScheduler.ACTION_WELLBEING_CHECK.equals(action)) {
                    WellbeingMonitorEngine.evaluateAndNotify(appCtx);
                    if (WellbeingMonitorStorage.isEnabled(appCtx)) {
                        WellbeingMonitorScheduler.scheduleNextAlarm(
                                appCtx,
                                WellbeingMonitorStorage.getCheckIntervalMin(appCtx)
                        );
                    }
                }
            } finally {
                pending.finish();
            }
        });
    }
}
