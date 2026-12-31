package app.levelup.ecosystem.alarm;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Receives exact alarm triggers plus BOOT_COMPLETED / LOCKED_BOOT_COMPLETED /
 * TIME_SET / TIMEZONE_CHANGED / MY_PACKAGE_REPLACED to re-schedule active alarms.
 */
public class AlarmReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        Context appCtx = context.getApplicationContext();

        if (AlarmScheduler.ACTION_WAKEUP_ALARM_FIRE.equals(action)) {
            String alarmId = intent.getStringExtra(AlarmScheduler.EXTRA_ALARM_ID);
            if (alarmId == null || alarmId.isEmpty()) return;

            String triggerKey = intent.getStringExtra(AlarmScheduler.EXTRA_TRIGGER_KEY);
            if (triggerKey == null || triggerKey.isEmpty()) {
                triggerKey = AlarmStorage.currentMinuteTriggerKey(System.currentTimeMillis());
            }

            // Duplicate-trigger guard so an alarm never fires twice within the same minute
            if (!AlarmStorage.markTriggeredIfFresh(appCtx, alarmId, triggerKey)) {
                return;
            }

            long nowMs = System.currentTimeMillis();
            JSONObject alarm = AlarmStorage.findAlarmById(appCtx, alarmId);
            if (alarm != null) {
                boolean wasSnoozed = alarm.optLong("snoozeUntilMs", 0L) > 0L;
                if (wasSnoozed) {
                    alarm.remove("snoozeUntilMs");
                    AlarmStorage.upsertAlarm(appCtx, alarm);
                }
                // Re-schedule repeating alarms automatically for next weekday occurrence;
                // disable one-time alarms after triggering so reboot won't refire them
                JSONArray repeat = alarm.optJSONArray("repeatDays");
                boolean isRepeating = repeat != null && repeat.length() > 0;
                if (isRepeating) {
                    AlarmScheduler.scheduleAlarm(appCtx, alarm);
                } else {
                    try {
                        alarm.put("enabled", false);
                        alarm.put("state", "ringing");
                        if (!wasSnoozed) {
                            alarm.put("snoozeCount", 0);
                        }
                        AlarmStorage.upsertAlarm(appCtx, alarm);
                    } catch (Exception ignored) {
                    }
                }
            }

            AlarmStorage.setActiveTrigger(appCtx, alarmId, nowMs, "ringing");
            AlarmForegroundService.startAlarmRinging(appCtx, alarmId);
            return;
        }

        if (Intent.ACTION_BOOT_COMPLETED.equals(action)
                || Intent.ACTION_LOCKED_BOOT_COMPLETED.equals(action)
                || Intent.ACTION_TIME_CHANGED.equals(action)
                || Intent.ACTION_TIMEZONE_CHANGED.equals(action)
                || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) {
            AlarmScheduler.rescheduleAll(appCtx);
        }
    }
}
