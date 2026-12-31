package app.levelup.ecosystem.background;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import androidx.core.app.NotificationCompat;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONObject;

/**
 * Handles native background AlarmManager broadcasts and system lifecycle events:
 * - Regular task alarms + inline Snooze button
 * - Pre-scheduled smart reminders (daily brief, overdue, streak, study, reading, reports)
 * - Discipline foreground-app ticks (UsageStatsManager)
 * - Active AI job polling ticks
 * - BOOT_COMPLETED / MY_PACKAGE_REPLACED / TIME_SET / TIMEZONE_CHANGED
 */
public class BackgroundReceiver extends BroadcastReceiver {
    private static final ExecutorService EXECUTOR = Executors.newSingleThreadExecutor();

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null || intent.getAction() == null) return;
        final String action = intent.getAction();
        final Context appCtx = context.getApplicationContext();

        if (RestTimerManager.ACTION_REST_SKIP.equals(action)) {
            RestTimerManager.stop(appCtx);
            return;
        }

        if (RestTimerManager.ACTION_REST_DONE.equals(action)) {
            String exerciseName = intent.getStringExtra("exercise_name");
            RestTimerManager.onRestFinished(appCtx, exerciseName);
            return;
        }

        if (BackgroundConstants.ACTION_TASK_ALARM_SNOOZE.equals(action)) {
            String alarmId = intent.getStringExtra(BackgroundConstants.EXTRA_ALARM_ID);
            String label = intent.getStringExtra(BackgroundConstants.EXTRA_ALARM_LABEL);
            int notifId = intent.getIntExtra(BackgroundConstants.EXTRA_NOTIFICATION_ID, -1);
            int snoozeMin = intent.getIntExtra(BackgroundConstants.EXTRA_SNOOZE_MIN, 10);
            if (notifId > 0) BackgroundNotifications.cancel(appCtx, notifId);
            if (alarmId != null && !alarmId.isEmpty()) {
                BackgroundScheduler.scheduleTaskAlarmSnooze(appCtx, alarmId, label, snoozeMin);
            }
            return;
        }

        final PendingResult pending = goAsync();
        final Intent intentSnapshot = new Intent(intent);
        EXECUTOR.execute(() -> {
            try {
                if (Intent.ACTION_BOOT_COMPLETED.equals(action)
                        || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)
                        || Intent.ACTION_TIME_CHANGED.equals(action)
                        || Intent.ACTION_TIMEZONE_CHANGED.equals(action)) {
                    BackgroundScheduler.rescheduleAll(appCtx);
                    return;
                }

                if (BackgroundConstants.ACTION_TASK_ALARM_FIRE.equals(action)) {
                    String alarmId = intentSnapshot.getStringExtra(BackgroundConstants.EXTRA_ALARM_ID);
                    if (alarmId == null || alarmId.isEmpty()) return;
                    JSONObject alarm = BackgroundStorage.findTaskAlarm(appCtx, alarmId);
                    String label = intentSnapshot.getStringExtra(BackgroundConstants.EXTRA_ALARM_LABEL);
                    boolean vibrate = true;
                    int snoozeMin = 10;
                    if (alarm != null) {
                        if (label == null || label.isEmpty()) label = alarm.optString("label", "Scheduled Activity");
                        vibrate = alarm.optBoolean("vibrate", true);
                        snoozeMin = alarm.optInt("snoozeMinutes", 10);
                        String recurrence = alarm.optString("recurrence", "none");
                        if ("none".equals(recurrence) && label.equals(alarm.optString("label", ""))) {
                            try {
                                alarm.put("enabled", false);
                                BackgroundStorage.upsertTaskAlarm(appCtx, alarm);
                            } catch (Exception ignored) {
                            }
                        }
                    }
                    BackgroundNotifications.postTaskAlarm(appCtx, alarmId, label, vibrate, snoozeMin);
                    BackgroundScheduler.rescheduleTaskAlarms(appCtx);
                    return;
                }

                if (BackgroundConstants.ACTION_REMINDER_FIRE.equals(action)) {
                    String reminderId = intentSnapshot.getStringExtra(BackgroundConstants.EXTRA_REMINDER_ID);
                    if (reminderId == null || reminderId.isEmpty()) return;
                    JSONObject r = BackgroundStorage.findReminder(appCtx, reminderId);
                    if (r == null) return;
                    String dedupe = r.optString("dedupeKey", reminderId);
                    long nowMs = System.currentTimeMillis();
                    if (!BackgroundStorage.hasSentKey(appCtx, dedupe) && !BackgroundStorage.isQuietOrMutedNow(appCtx, nowMs)) {
                        String title = r.optString("title", "LEVEL UP");
                        String body = r.optString("body", "");
                        String route = r.optString("route", "home");
                        String category = r.optString("category", "reminders");
                        int priority = "high".equals(r.optString("priority"))
                                ? NotificationCompat.PRIORITY_HIGH
                                : NotificationCompat.PRIORITY_DEFAULT;
                        String channel = "achievements".equals(category)
                                ? BackgroundConstants.CHANNEL_ACHIEVEMENTS
                                : BackgroundConstants.CHANNEL_REMINDERS;
                        int notifId = BackgroundConstants.safeStableCode(
                                "achievements".equals(category)
                                        ? BackgroundConstants.NOTIF_ACHIEVEMENT_BASE
                                        : BackgroundConstants.NOTIF_REMINDER_BASE,
                                dedupe,
                                900
                        );
                        if (BackgroundNotifications.postSimple(appCtx, channel, notifId, title, body, route, priority)) {
                            BackgroundStorage.markSentKey(appCtx, dedupe);
                        }
                    }
                    return;
                }

                if (BackgroundConstants.ACTION_DISCIPLINE_TICK.equals(action)) {
                    DisciplineMonitorEngine.evaluate(appCtx);
                    BackgroundScheduler.syncDisciplineTick(appCtx);
                } else if (BackgroundConstants.ACTION_AI_POLL_TICK.equals(action)) {
                    boolean drained = AiJobPoller.pollPendingJobs(appCtx);
                    if (!drained) {
                        BackgroundScheduler.syncAiPollSchedule(appCtx);
                    }
                }
            } finally {
                pending.finish();
            }
        });
    }
}
