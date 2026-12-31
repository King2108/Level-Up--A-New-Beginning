package app.levelup.ecosystem.background;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.os.PowerManager;
import androidx.work.Constraints;
import androidx.work.ExistingPeriodicWorkPolicy;
import androidx.work.ExistingWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.OneTimeWorkRequest;
import androidx.work.PeriodicWorkRequest;
import androidx.work.WorkManager;
import java.util.Calendar;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Coordinates exact/allow-while-idle AlarmManager scheduling and WorkManager backups
 * for task alarms, smart reminders, Discipline checks, AI job polling, and offline cloud sync.
 */
public final class BackgroundScheduler {
    private static final AtomicBoolean HOUSEKEEPING_SCHEDULED = new AtomicBoolean(false);

    private BackgroundScheduler() {}

    public static void rescheduleAll(Context ctx) {
        rescheduleTaskAlarms(ctx);
        rescheduleReminders(ctx);
        syncDisciplineTick(ctx);
        syncAiPollSchedule(ctx);
        ensureHousekeepingWork(ctx);
        if (BackgroundStorage.isSyncPending(ctx)) {
            enqueueCloudSync(ctx);
        }
    }

    // --- 1. Regular Task Alarms ---
    public static void rescheduleTaskAlarms(Context ctx) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        JSONArray alarms = BackgroundStorage.getTaskAlarms(ctx);
        long nowMs = System.currentTimeMillis();
        for (int i = 0; i < alarms.length(); i++) {
            JSONObject alarm = alarms.optJSONObject(i);
            if (alarm == null) continue;
            String id = alarm.optString("id", "");
            if (id.isEmpty()) continue;
            if (!alarm.optBoolean("enabled", true)) {
                cancelTaskAlarm(ctx, id);
                continue;
            }
            long nextMs = computeNextTaskAlarmMillis(alarm, nowMs);
            if (nextMs > nowMs) {
                scheduleExactOrIdle(am, nextMs, buildTaskAlarmPi(ctx, id));
            } else {
                cancelTaskAlarm(ctx, id);
            }
        }
    }

    public static void scheduleTaskAlarmSnooze(Context ctx, String alarmId, String label, int snoozeMin) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        long triggerAtMs = System.currentTimeMillis() + (Math.max(1, Math.min(60, snoozeMin)) * 60L * 1000L);
        Intent intent = new Intent(ctx.getApplicationContext(), BackgroundReceiver.class);
        intent.setAction(BackgroundConstants.ACTION_TASK_ALARM_FIRE);
        intent.putExtra(BackgroundConstants.EXTRA_ALARM_ID, alarmId);
        intent.putExtra(BackgroundConstants.EXTRA_ALARM_LABEL, label);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0);
        PendingIntent pi = PendingIntent.getBroadcast(
                ctx.getApplicationContext(),
                BackgroundConstants.safeStableCode(BackgroundConstants.RC_TASK_ALARM_BASE, alarmId + "_snz", 1500),
                intent,
                flags
        );
        scheduleExactOrIdle(am, triggerAtMs, pi);
    }

    public static void cancelTaskAlarm(Context ctx, String alarmId) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null || alarmId == null) return;
        PendingIntent pi = buildTaskAlarmPi(ctx, alarmId);
        am.cancel(pi);
        pi.cancel();
    }

    public static long computeNextTaskAlarmMillis(JSONObject alarm, long nowMs) {
        String time = alarm.optString("time", "");
        if (!time.matches("^\\d{2}:\\d{2}$")) return -1L;
        int hour = Integer.parseInt(time.substring(0, 2));
        int minute = Integer.parseInt(time.substring(3, 5));
        if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return -1L;

        String recurrence = alarm.optString("recurrence", "none");
        String dateStr = alarm.optString("date", "");

        if ("none".equals(recurrence) && dateStr.matches("^\\d{4}-\\d{2}-\\d{2}$")) {
            Calendar cal = Calendar.getInstance();
            cal.set(Calendar.YEAR, Integer.parseInt(dateStr.substring(0, 4)));
            cal.set(Calendar.MONTH, Integer.parseInt(dateStr.substring(5, 7)) - 1);
            cal.set(Calendar.DAY_OF_MONTH, Integer.parseInt(dateStr.substring(8, 10)));
            cal.set(Calendar.HOUR_OF_DAY, hour);
            cal.set(Calendar.MINUTE, minute);
            cal.set(Calendar.SECOND, 0);
            cal.set(Calendar.MILLISECOND, 0);
            return cal.getTimeInMillis() > nowMs ? cal.getTimeInMillis() : -1L;
        }

        Calendar cal = Calendar.getInstance();
        cal.setTimeInMillis(nowMs);
        cal.set(Calendar.HOUR_OF_DAY, hour);
        cal.set(Calendar.MINUTE, minute);
        cal.set(Calendar.SECOND, 0);
        cal.set(Calendar.MILLISECOND, 0);
        if (cal.getTimeInMillis() <= nowMs + 1000L) {
            cal.add(Calendar.DAY_OF_YEAR, 1);
        }
        if ("weekdays".equals(recurrence)) {
            for (int i = 0; i < 7; i++) {
                int dow = cal.get(Calendar.DAY_OF_WEEK);
                if (dow != Calendar.SATURDAY && dow != Calendar.SUNDAY) {
                    return cal.getTimeInMillis();
                }
                cal.add(Calendar.DAY_OF_YEAR, 1);
            }
        }
        return cal.getTimeInMillis();
    }

    private static PendingIntent buildTaskAlarmPi(Context ctx, String alarmId) {
        Intent intent = new Intent(ctx.getApplicationContext(), BackgroundReceiver.class);
        intent.setAction(BackgroundConstants.ACTION_TASK_ALARM_FIRE);
        intent.putExtra(BackgroundConstants.EXTRA_ALARM_ID, alarmId);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0);
        return PendingIntent.getBroadcast(
                ctx.getApplicationContext(),
                BackgroundConstants.safeStableCode(BackgroundConstants.RC_TASK_ALARM_BASE, alarmId, 1500),
                intent,
                flags
        );
    }

    // --- 2. Pre-Scheduled Smart Reminders ---
    public static void rescheduleReminders(Context ctx) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        JSONArray reminders = BackgroundStorage.getReminders(ctx);
        long nowMs = System.currentTimeMillis();
        // Cancel nothing we don't track; cap active AlarmManager reminders to 45 to stay well under OEM limits
        int scheduled = 0;
        for (int i = 0; i < reminders.length() && scheduled < 45; i++) {
            JSONObject r = reminders.optJSONObject(i);
            if (r == null) continue;
            String id = r.optString("id", "");
            String dedupe = r.optString("dedupeKey", id);
            long triggerAtMs = r.optLong("triggerAtMs", 0L);
            if (id.isEmpty() || triggerAtMs <= nowMs - 60_000L) continue;
            if (BackgroundStorage.hasSentKey(ctx, dedupe)) continue;

            // If due within the past minute, bump slightly so AlarmManager fires cleanly
            long fireAt = Math.max(nowMs + 5_000L, triggerAtMs);
            scheduleAllowWhileIdle(am, fireAt, buildReminderPi(ctx, id));
            scheduled++;
        }
    }

    private static PendingIntent buildReminderPi(Context ctx, String reminderId) {
        Intent intent = new Intent(ctx.getApplicationContext(), BackgroundReceiver.class);
        intent.setAction(BackgroundConstants.ACTION_REMINDER_FIRE);
        intent.putExtra(BackgroundConstants.EXTRA_REMINDER_ID, reminderId);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0);
        return PendingIntent.getBroadcast(
                ctx.getApplicationContext(),
                BackgroundConstants.safeStableCode(BackgroundConstants.RC_REMINDER_BASE, reminderId, 1500),
                intent,
                flags
        );
    }

    // --- 3. Discipline Monitor Gentle Tick ---
    public static void syncDisciplineTick(Context ctx) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        PendingIntent pi = buildActionPi(ctx, BackgroundConstants.ACTION_DISCIPLINE_TICK, BackgroundConstants.RC_DISCIPLINE_TICK);
        if (!BackgroundStorage.isDisciplineMonitorEnabled(ctx)) {
            am.cancel(pi);
            pi.cancel();
            return;
        }
        PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
        boolean interactive = pm == null || pm.isInteractive();
        int intervalMin = interactive ? Math.max(3, BackgroundStorage.getDisciplineIntervalMin(ctx)) : 15;
        long triggerAtMs = System.currentTimeMillis() + (intervalMin * 60L * 1000L);
        scheduleAllowWhileIdle(am, triggerAtMs, pi);
    }

    // --- 4. AI Job Polling Tick ---
    public static void syncAiPollSchedule(Context ctx) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        PendingIntent pi = buildActionPi(ctx, BackgroundConstants.ACTION_AI_POLL_TICK, BackgroundConstants.RC_AI_POLL_TICK);
        if (BackgroundStorage.getPendingAiJobs(ctx).length() == 0) {
            if (am != null) {
                am.cancel(pi);
                pi.cancel();
            }
            try {
                WorkManager.getInstance(ctx).cancelUniqueWork(BackgroundConstants.WORK_AI_POLL);
            } catch (Exception ignored) {
            }
            return;
        }
        if (am != null) {
            // Poll quickly (45s) while an active AI job is running; stops automatically when drained
            scheduleAllowWhileIdle(am, System.currentTimeMillis() + 45_000L, pi);
        }
        try {
            Constraints c = new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build();
            OneTimeWorkRequest req = new OneTimeWorkRequest.Builder(AiJobPollWorker.class)
                    .setConstraints(c)
                    .setInitialDelay(15, TimeUnit.SECONDS)
                    .build();
            WorkManager.getInstance(ctx).enqueueUniqueWork(
                    BackgroundConstants.WORK_AI_POLL,
                    ExistingWorkPolicy.REPLACE,
                    req
            );
        } catch (Exception ignored) {
        }
    }

    // --- 5. Offline Cloud Backup Sync ---
    public static void enqueueCloudSync(Context ctx) {
        try {
            Constraints c = new Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build();
            OneTimeWorkRequest req = new OneTimeWorkRequest.Builder(CloudSyncWorker.class)
                    .setConstraints(c)
                    .build();
            WorkManager.getInstance(ctx).enqueueUniqueWork(
                    BackgroundConstants.WORK_CLOUD_SYNC,
                    ExistingWorkPolicy.REPLACE,
                    req
            );
        } catch (Exception ignored) {
        }
    }

    // --- 6. Periodic Housekeeping (keeps alarms/reminders/discipline/sync alive after OEM kills) ---
    public static void ensureHousekeepingWork(Context ctx) {
        if (!HOUSEKEEPING_SCHEDULED.compareAndSet(false, true)) {
            return;
        }
        try {
            PeriodicWorkRequest req = new PeriodicWorkRequest.Builder(
                    BackgroundHousekeepingWorker.class,
                    15,
                    TimeUnit.MINUTES
            ).build();
            WorkManager.getInstance(ctx).enqueueUniquePeriodicWork(
                    BackgroundConstants.WORK_HOUSEKEEPING,
                    ExistingPeriodicWorkPolicy.KEEP,
                    req
            );
        } catch (Exception ignored) {
            HOUSEKEEPING_SCHEDULED.set(false);
        }
    }

    private static PendingIntent buildActionPi(Context ctx, String action, int requestCode) {
        Intent intent = new Intent(ctx.getApplicationContext(), BackgroundReceiver.class);
        intent.setAction(action);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0);
        return PendingIntent.getBroadcast(ctx.getApplicationContext(), requestCode, intent, flags);
    }

    private static void scheduleExactOrIdle(AlarmManager am, long triggerAtMs, PendingIntent pi) {
        try {
            boolean canExact = true;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                canExact = am.canScheduleExactAlarms();
            }
            if (canExact && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
            } else {
                am.setExact(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
            }
        } catch (SecurityException se) {
            scheduleAllowWhileIdle(am, triggerAtMs, pi);
        } catch (Exception ignored) {
        }
    }

    private static void scheduleAllowWhileIdle(AlarmManager am, long triggerAtMs, PendingIntent pi) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
            } else {
                am.set(AlarmManager.RTC_WAKEUP, triggerAtMs, pi);
            }
        } catch (Exception ignored) {
        }
    }
}
