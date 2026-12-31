package app.levelup.ecosystem.alarm;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import app.levelup.ecosystem.MainActivity;
import org.json.JSONObject;

import java.util.List;

/**
 * Reliable exact alarm scheduler built on Android AlarmManager.setAlarmClock
 * (the dedicated Android API for user-visible alarm clocks under Doze/lock).
 */
public final class AlarmScheduler {
    public static final String ACTION_WAKEUP_ALARM_FIRE = "app.levelup.ecosystem.ACTION_WAKEUP_ALARM_FIRE";
    public static final String EXTRA_ALARM_ID = "extra_wakeup_alarm_id";
    public static final String EXTRA_TRIGGER_KEY = "extra_wakeup_trigger_key";

    private AlarmScheduler() {}

    public static boolean canScheduleExactAlarms(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return true;
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        return am != null && am.canScheduleExactAlarms();
    }

    public static long scheduleAlarm(Context context, JSONObject alarmObj) {
        if (alarmObj == null) return -1L;
        String alarmId = alarmObj.optString("id", "");
        if (alarmId.isEmpty()) return -1L;

        cancelAlarm(context, alarmId);

        boolean enabled = alarmObj.optBoolean("enabled", false);
        if (!enabled) return -1L;

        long nowMs = System.currentTimeMillis();
        long triggerAtMs = AlarmStorage.computeNextTriggerMs(alarmObj, nowMs);
        if (triggerAtMs <= nowMs) return -1L;

        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return -1L;

        String triggerKey = AlarmStorage.currentMinuteTriggerKey(triggerAtMs);
        PendingIntent fireIntent = buildFirePendingIntent(context, alarmId, triggerKey);
        PendingIntent showIntent = buildShowAppPendingIntent(context, alarmId);

        try {
            if (canScheduleExactAlarms(context)) {
                AlarmManager.AlarmClockInfo clockInfo = new AlarmManager.AlarmClockInfo(triggerAtMs, showIntent);
                am.setAlarmClock(clockInfo, fireIntent);
                return triggerAtMs;
            }
            // Fallback when exact alarm permission is currently revoked on Android 12+
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, fireIntent);
            } else {
                am.set(AlarmManager.RTC_WAKEUP, triggerAtMs, fireIntent);
            }
            return triggerAtMs;
        } catch (SecurityException se) {
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, fireIntent);
                } else {
                    am.set(AlarmManager.RTC_WAKEUP, triggerAtMs, fireIntent);
                }
                return triggerAtMs;
            } catch (Exception ignored) {
                return -1L;
            }
        } catch (Exception e) {
            return -1L;
        }
    }

    public static void cancelAlarm(Context context, String alarmId) {
        if (alarmId == null || alarmId.isEmpty()) return;
        AlarmManager am = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        PendingIntent pi = buildFirePendingIntent(context, alarmId, "");
        am.cancel(pi);
        pi.cancel();
    }

    public static int rescheduleAll(Context context) {
        List<JSONObject> alarms = AlarmStorage.loadAlarms(context);
        int scheduled = 0;
        for (JSONObject alarm : alarms) {
            if (alarm.optBoolean("enabled", false)) {
                long ms = scheduleAlarm(context, alarm);
                if (ms > 0) scheduled++;
            } else {
                cancelAlarm(context, alarm.optString("id", ""));
            }
        }
        return scheduled;
    }

    private static int requestCodeForAlarm(String alarmId) {
        return 42000 + (alarmId.hashCode() & 0x0FFFFFFF);
    }

    private static PendingIntent buildFirePendingIntent(Context context, String alarmId, String triggerKey) {
        Intent intent = new Intent(context.getApplicationContext(), AlarmReceiver.class);
        intent.setAction(ACTION_WAKEUP_ALARM_FIRE);
        intent.putExtra(EXTRA_ALARM_ID, alarmId);
        if (triggerKey != null && !triggerKey.isEmpty()) {
            intent.putExtra(EXTRA_TRIGGER_KEY, triggerKey);
        }
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getBroadcast(
                context.getApplicationContext(),
                requestCodeForAlarm(alarmId),
                intent,
                flags
        );
    }

    private static PendingIntent buildShowAppPendingIntent(Context context, String alarmId) {
        Intent intent = new Intent(context.getApplicationContext(), MainActivity.class);
        intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        intent.putExtra(EXTRA_ALARM_ID, alarmId);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getActivity(
                context.getApplicationContext(),
                requestCodeForAlarm(alarmId) + 1,
                intent,
                flags
        );
    }
}
