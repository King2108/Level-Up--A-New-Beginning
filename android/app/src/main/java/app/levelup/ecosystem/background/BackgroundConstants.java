package app.levelup.ecosystem.background;

import java.net.URI;
import java.util.Calendar;
import java.util.Locale;

/**
 * Shared constants, notification channel IDs, action strings, and strict HTTPS checks
 * for LEVEL UP's native Android background execution engine.
 */
public final class BackgroundConstants {
    public static final String PREFS_NAME = "levelup_bg_engine_prefs";
    public static final String SYNC_QUEUE_FILE = "levelup_pending_backup.json";

    // Broadcast actions
    public static final String ACTION_TASK_ALARM_FIRE = "app.levelup.ecosystem.ACTION_TASK_ALARM_FIRE";
    public static final String ACTION_TASK_ALARM_SNOOZE = "app.levelup.ecosystem.ACTION_TASK_ALARM_SNOOZE";
    public static final String ACTION_REMINDER_FIRE = "app.levelup.ecosystem.ACTION_REMINDER_FIRE";
    public static final String ACTION_DISCIPLINE_TICK = "app.levelup.ecosystem.ACTION_DISCIPLINE_TICK";
    public static final String ACTION_AI_POLL_TICK = "app.levelup.ecosystem.ACTION_AI_POLL_TICK";

    // Intent extras
    public static final String EXTRA_ALARM_ID = "lu_task_alarm_id";
    public static final String EXTRA_REMINDER_ID = "lu_reminder_id";
    public static final String EXTRA_NOTIFICATION_ID = "lu_notif_id";
    public static final String EXTRA_SNOOZE_MIN = "lu_snooze_min";
    public static final String EXTRA_ALARM_LABEL = "lu_alarm_label";
    public static final String EXTRA_OPEN_ROUTE = "levelup_open_route";

    // WorkManager unique work names
    public static final String WORK_HOUSEKEEPING = "levelup_bg_housekeeping_work";
    public static final String WORK_CLOUD_SYNC = "levelup_bg_cloud_sync_work";
    public static final String WORK_AI_POLL = "levelup_bg_ai_poll_work";

    // Notification channels
    public static final String CHANNEL_TASK_ALARMS = "levelup_task_alarms";
    public static final String CHANNEL_REMINDERS = "levelup_smart_reminders";
    public static final String CHANNEL_ACHIEVEMENTS = "levelup_achievements";
    public static final String CHANNEL_DISCIPLINE = "levelup_discipline_alerts";
    public static final String CHANNEL_AI_ALERTS = "levelup_ai_alerts";
    public static final String CHANNEL_SYNC = "levelup_sync_alerts";

    // Request code bases (non-overlapping with Wake-Up alarms 41xxx, Wellbeing 541xx, Updater 92xx)
    public static final int RC_TASK_ALARM_BASE = 61000;
    public static final int RC_REMINDER_BASE = 63000;
    public static final int RC_DISCIPLINE_TICK = 65001;
    public static final int RC_AI_POLL_TICK = 65002;
    public static final int RC_OPEN_ROUTE_BASE = 66000;
    public static final int RC_SNOOZE_BASE = 67000;

    // Notification ID bases
    public static final int NOTIF_TASK_ALARM_BASE = 71000;
    public static final int NOTIF_REMINDER_BASE = 72000;
    public static final int NOTIF_ACHIEVEMENT_BASE = 73000;
    public static final int NOTIF_DISCIPLINE_BASE = 74000;
    public static final int NOTIF_AI_BASE = 75000;
    public static final int NOTIF_SYNC_CONFLICT = 76001;

    private BackgroundConstants() {}

    public static boolean isSafeHttpsUrl(String rawUrl) {
        if (rawUrl == null || rawUrl.trim().isEmpty()) return false;
        try {
            URI uri = new URI(rawUrl.trim());
            String scheme = uri.getScheme();
            String host = uri.getHost();
            return scheme != null && "https".equalsIgnoreCase(scheme) && host != null && !host.trim().isEmpty();
        } catch (Exception e) {
            return false;
        }
    }

    public static int minutesOfDay(long ms) {
        Calendar cal = Calendar.getInstance();
        cal.setTimeInMillis(ms);
        return cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE);
    }

    public static int parseMinutes(String hhmm, int fallback) {
        if (hhmm == null || !hhmm.matches("^\\d{2}:\\d{2}$")) return fallback;
        try {
            int h = Integer.parseInt(hhmm.substring(0, 2));
            int m = Integer.parseInt(hhmm.substring(3, 5));
            if (h < 0 || h > 23 || m < 0 || m > 59) return fallback;
            return h * 60 + m;
        } catch (Exception ignored) {
            return fallback;
        }
    }

    public static boolean isInsideTimeWindow(long nowMs, String startStr, String endStr) {
        int nowMin = minutesOfDay(nowMs);
        int start = parseMinutes(startStr, 22 * 60 + 30);
        int end = parseMinutes(endStr, 6 * 60 + 30);
        if (start == end) return false;
        if (start < end) {
            return nowMin >= start && nowMin < end;
        }
        return nowMin >= start || nowMin < end;
    }

    public static String formatDateKey(long ms) {
        Calendar cal = Calendar.getInstance();
        cal.setTimeInMillis(ms);
        return String.format(
                Locale.US,
                "%04d-%02d-%02d",
                cal.get(Calendar.YEAR),
                cal.get(Calendar.MONTH) + 1,
                cal.get(Calendar.DAY_OF_MONTH)
        );
    }

    public static int safeStableCode(int base, String key, int span) {
        if (key == null) return base;
        return base + ((key.hashCode() & 0x7FFFFFFF) % Math.max(1, span));
    }
}
