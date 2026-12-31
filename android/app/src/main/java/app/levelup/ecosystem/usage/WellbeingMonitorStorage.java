package app.levelup.ecosystem.usage;

import android.content.Context;
import android.content.SharedPreferences;
import java.util.Iterator;
import org.json.JSONObject;

/**
 * Local SharedPreferences store for background Wellbeing monitoring configuration,
 * deduplicated alert keys, and last background check status.
 */
public final class WellbeingMonitorStorage {
    private static final String PREFS_NAME = "levelup_wellbeing_monitor";

    private static final String KEY_ENABLED = "enabled";
    private static final String KEY_NOTIFICATIONS_ENABLED = "notifications_enabled";
    private static final String KEY_DAILY_TARGET_MIN = "daily_target_min";
    private static final String KEY_CHECK_INTERVAL_MIN = "check_interval_min";
    private static final String KEY_EVENING_WIND_DOWN = "evening_wind_down";
    private static final String KEY_QUIET_HOURS_ENABLED = "quiet_hours_enabled";
    private static final String KEY_QUIET_START = "quiet_start";
    private static final String KEY_QUIET_END = "quiet_end";
    private static final String KEY_PER_APP_GOALS = "per_app_goals_json";
    private static final String KEY_APP_LABELS = "app_labels_json";
    private static final String KEY_DAILY_HISTORY = "daily_history_json";
    private static final String KEY_SENT_KEYS = "sent_keys_json";

    private static final String KEY_LAST_CHECK_MS = "last_check_ms";
    private static final String KEY_LAST_TODAY_MS = "last_today_ms";
    private static final String KEY_LAST_ALERT_MS = "last_alert_ms";
    private static final String KEY_LAST_ALERT_TITLE = "last_alert_title";
    private static final String KEY_PENDING_OPEN = "pending_open_wellbeing";

    private static final long SENT_KEY_TTL_MS = 3L * 24L * 60L * 60L * 1000L;

    private WellbeingMonitorStorage() {}

    private static SharedPreferences prefs(Context ctx) {
        return ctx.getApplicationContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    public static void saveConfig(
            Context ctx,
            boolean enabled,
            boolean notificationsEnabled,
            int dailyTargetMin,
            int checkIntervalMin,
            String eveningWindDownStart,
            boolean quietHoursEnabled,
            String quietStart,
            String quietEnd,
            JSONObject perAppGoals,
            JSONObject appLabels
    ) {
        int clampedTarget = Math.max(0, Math.min(1440, dailyTargetMin));
        int clampedInterval = Math.max(5, Math.min(60, checkIntervalMin));
        SharedPreferences.Editor editor = prefs(ctx).edit();
        editor.putBoolean(KEY_ENABLED, enabled);
        editor.putBoolean(KEY_NOTIFICATIONS_ENABLED, notificationsEnabled);
        editor.putInt(KEY_DAILY_TARGET_MIN, clampedTarget);
        editor.putInt(KEY_CHECK_INTERVAL_MIN, clampedInterval);
        editor.putString(KEY_EVENING_WIND_DOWN, sanitizeTime(eveningWindDownStart, "22:00"));
        editor.putBoolean(KEY_QUIET_HOURS_ENABLED, quietHoursEnabled);
        editor.putString(KEY_QUIET_START, sanitizeTime(quietStart, "22:30"));
        editor.putString(KEY_QUIET_END, sanitizeTime(quietEnd, "06:30"));
        if (perAppGoals != null) {
            editor.putString(KEY_PER_APP_GOALS, perAppGoals.toString());
        }
        if (appLabels != null) {
            editor.putString(KEY_APP_LABELS, appLabels.toString());
        }
        editor.apply();
    }

    public static boolean isEnabled(Context ctx) {
        return prefs(ctx).getBoolean(KEY_ENABLED, false);
    }

    public static boolean isNotificationsEnabled(Context ctx) {
        return prefs(ctx).getBoolean(KEY_NOTIFICATIONS_ENABLED, true);
    }

    public static int getDailyTargetMin(Context ctx) {
        return prefs(ctx).getInt(KEY_DAILY_TARGET_MIN, 240);
    }

    public static int getCheckIntervalMin(Context ctx) {
        return Math.max(5, Math.min(60, prefs(ctx).getInt(KEY_CHECK_INTERVAL_MIN, 15)));
    }

    public static String getEveningWindDownStart(Context ctx) {
        return prefs(ctx).getString(KEY_EVENING_WIND_DOWN, "22:00");
    }

    public static boolean isQuietHoursEnabled(Context ctx) {
        return prefs(ctx).getBoolean(KEY_QUIET_HOURS_ENABLED, true);
    }

    public static String getQuietStart(Context ctx) {
        return prefs(ctx).getString(KEY_QUIET_START, "22:30");
    }

    public static String getQuietEnd(Context ctx) {
        return prefs(ctx).getString(KEY_QUIET_END, "06:30");
    }

    public static JSONObject getPerAppGoals(Context ctx) {
        return readJson(prefs(ctx).getString(KEY_PER_APP_GOALS, "{}"));
    }

    public static JSONObject getAppLabels(Context ctx) {
        return readJson(prefs(ctx).getString(KEY_APP_LABELS, "{}"));
    }

    public static JSONObject getDailyHistory(Context ctx) {
        return readJson(prefs(ctx).getString(KEY_DAILY_HISTORY, "{}"));
    }

    public static void saveDailyHistory(Context ctx, JSONObject history) {
        if (history == null) return;
        prefs(ctx).edit().putString(KEY_DAILY_HISTORY, history.toString()).apply();
    }

    public static boolean hasSentKey(Context ctx, String key) {
        if (key == null || key.isEmpty()) return false;
        JSONObject map = readJson(prefs(ctx).getString(KEY_SENT_KEYS, "{}"));
        long sentAt = map.optLong(key, 0L);
        return sentAt > 0L && (System.currentTimeMillis() - sentAt) < SENT_KEY_TTL_MS;
    }

    public static void markSentKey(Context ctx, String key) {
        if (key == null || key.isEmpty()) return;
        long now = System.currentTimeMillis();
        JSONObject map = readJson(prefs(ctx).getString(KEY_SENT_KEYS, "{}"));
        JSONObject pruned = new JSONObject();
        try {
            Iterator<String> it = map.keys();
            while (it.hasNext()) {
                String k = it.next();
                long ts = map.optLong(k, 0L);
                if (ts > 0L && (now - ts) < SENT_KEY_TTL_MS) {
                    pruned.put(k, ts);
                }
            }
            pruned.put(key, now);
            prefs(ctx).edit().putString(KEY_SENT_KEYS, pruned.toString()).apply();
        } catch (Exception ignored) {
            // Keep preferences resilient
        }
    }

    public static void recordCheckResult(Context ctx, long checkedAtMs, long todayTotalMs) {
        prefs(ctx).edit()
                .putLong(KEY_LAST_CHECK_MS, checkedAtMs)
                .putLong(KEY_LAST_TODAY_MS, Math.max(0L, todayTotalMs))
                .apply();
    }

    public static void recordAlertSent(Context ctx, long sentAtMs, String title) {
        prefs(ctx).edit()
                .putLong(KEY_LAST_ALERT_MS, sentAtMs)
                .putString(KEY_LAST_ALERT_TITLE, title != null ? title : "")
                .apply();
    }

    public static long getLastCheckMs(Context ctx) {
        return prefs(ctx).getLong(KEY_LAST_CHECK_MS, 0L);
    }

    public static long getLastTodayMs(Context ctx) {
        return prefs(ctx).getLong(KEY_LAST_TODAY_MS, 0L);
    }

    public static long getLastAlertMs(Context ctx) {
        return prefs(ctx).getLong(KEY_LAST_ALERT_MS, 0L);
    }

    public static String getLastAlertTitle(Context ctx) {
        return prefs(ctx).getString(KEY_LAST_ALERT_TITLE, "");
    }

    public static void setPendingOpenWellbeing(Context ctx, boolean pending) {
        prefs(ctx).edit().putBoolean(KEY_PENDING_OPEN, pending).apply();
    }

    public static boolean consumePendingOpenWellbeing(Context ctx) {
        SharedPreferences sp = prefs(ctx);
        boolean pending = sp.getBoolean(KEY_PENDING_OPEN, false);
        if (pending) {
            sp.edit().putBoolean(KEY_PENDING_OPEN, false).apply();
        }
        return pending;
    }

    private static String sanitizeTime(String raw, String fallback) {
        if (raw != null && raw.matches("^\\d{2}:\\d{2}$")) {
            return raw;
        }
        return fallback;
    }

    private static JSONObject readJson(String raw) {
        if (raw == null || raw.isEmpty()) return new JSONObject();
        try {
            return new JSONObject(raw);
        } catch (Exception ignored) {
            return new JSONObject();
        }
    }
}
