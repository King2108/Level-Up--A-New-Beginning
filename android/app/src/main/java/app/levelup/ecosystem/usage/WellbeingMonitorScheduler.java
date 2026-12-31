package app.levelup.ecosystem.usage;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;
import java.util.concurrent.TimeUnit;

/**
 * Dual-layer background scheduler for Wellbeing monitoring:
 * 1. AlarmManager.setAndAllowWhileIdle for timely checks under Doze when unrestricted battery is granted.
 * 2. WorkManager periodic backup (15m) so checks survive app kills, OEM throttling, and device reboots.
 */
public final class WellbeingMonitorScheduler {
    public static final String ACTION_WELLBEING_CHECK = "app.levelup.ecosystem.ACTION_WELLBEING_CHECK";
    public static final String WORK_NAME = "levelup_wellbeing_periodic_monitor";
    private static final int ALARM_REQUEST_CODE = 54100;

    private WellbeingMonitorScheduler() {}

    public static void syncSchedule(Context ctx) {
        if (WellbeingMonitorStorage.isEnabled(ctx)) {
            int intervalMin = WellbeingMonitorStorage.getCheckIntervalMin(ctx);
            scheduleNextAlarm(ctx, intervalMin);
            schedulePeriodicWork(ctx, Math.max(15, intervalMin));
        } else {
            cancelAll(ctx);
        }
    }

    public static void scheduleNextAlarm(Context ctx, int intervalMin) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        long clampedMin = Math.max(5, Math.min(60, intervalMin));
        long triggerAtMs = System.currentTimeMillis() + (clampedMin * 60L * 1000L);
        PendingIntent pi = buildPendingIntent(ctx);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
            } else {
                am.set(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
            }
        } catch (Exception ignored) {
            // WorkManager backup remains active
        }
    }

    public static void schedulePeriodicWork(Context ctx, int intervalMin) {
        try {
            long clampedMin = Math.max(15, Math.min(60, intervalMin));
            android.content.SharedPreferences sp = ctx.getApplicationContext()
                    .getSharedPreferences("levelup_wellbeing_monitor", Context.MODE_PRIVATE);
            long prevInterval = sp.getLong("last_scheduled_work_min", -1L);
            ExistingPeriodicWorkPolicy policy = (prevInterval == clampedMin)
                    ? ExistingPeriodicWorkPolicy.KEEP
                    : ExistingPeriodicWorkPolicy.UPDATE;
            PeriodicWorkRequest req = new PeriodicWorkRequest.Builder(
                    WellbeingMonitorWorker.class,
                    clampedMin,
                    TimeUnit.MINUTES
            ).build();
            WorkManager.getInstance(ctx).enqueueUniquePeriodicWork(
                    WORK_NAME,
                    policy,
                    req
            );
            if (prevInterval != clampedMin) {
                sp.edit().putLong("last_scheduled_work_min", clampedMin).apply();
            }
        } catch (Exception ignored) {
            // AlarmManager path remains active
        }
    }

    public static void cancelAll(Context ctx) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am != null) {
            PendingIntent pi = buildPendingIntent(ctx);
            am.cancel(pi);
            pi.cancel();
        }
        try {
            WorkManager.getInstance(ctx).cancelUniqueWork(WORK_NAME);
        } catch (Exception ignored) {
            // Ignore shutdown races
        }
    }

    private static PendingIntent buildPendingIntent(Context ctx) {
        Intent intent = new Intent(ctx.getApplicationContext(), WellbeingMonitorReceiver.class);
        intent.setAction(ACTION_WELLBEING_CHECK);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getBroadcast(
                ctx.getApplicationContext(),
                ALARM_REQUEST_CODE,
                intent,
                flags
        );
    }
}
