package app.levelup.ecosystem.background;

import android.app.usage.UsageEvents;
import android.app.usage.UsageStatsManager;
import android.content.Context;
import android.os.Build;
import android.os.PowerManager;
import androidx.core.app.NotificationCompat;
import app.levelup.ecosystem.usage.UsageStatsReader;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Evaluates real Android foreground app activity and UsageStats totals in the background
 * for tracked Discipline distraction apps, sending heads-up intervention alerts when
 * restricted windows, daily limits, or reopen thresholds are crossed.
 */
public final class DisciplineMonitorEngine {
    private static final long GLOBAL_COOLDOWN_MS = 5L * 60L * 1000L; // Avoid alert spam across apps
    private static final long WINDOW_COOLDOWN_MS = 20L * 60L * 1000L;
    private static final long LIMIT_COOLDOWN_MS = 45L * 60L * 1000L;
    private static final long REOPEN_COOLDOWN_MS = 45L * 60L * 1000L;

    private DisciplineMonitorEngine() {}

    public static int evaluate(Context rawCtx) {
        Context ctx = rawCtx.getApplicationContext();
        PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
        if (pm != null && !pm.isInteractive()) return 0;

        JSONObject cfg = BackgroundStorage.getDisciplineConfig(ctx);
        if (!cfg.optBoolean("enabled", false)) return 0;
        JSONArray trackedApps = cfg.optJSONArray("trackedApps");
        if (trackedApps == null || trackedApps.length() == 0) return 0;

        long nowMs = System.currentTimeMillis();
        if (BackgroundStorage.isQuietOrMutedNow(ctx, nowMs)) return 0;
        if (!BackgroundNotifications.hasPermission(ctx)) return 0;

        UsageStatsReader.AppOpsResult ops = UsageStatsReader.inspectAppOps(ctx);
        if (!ops.granted) return 0;

        // Global cooldown to keep interventions calm and respectful
        if (nowMs - BackgroundStorage.getDisciplineLastAlertMs(ctx) < GLOBAL_COOLDOWN_MS) {
            return 0;
        }

        boolean needsDailySummary = false;
        for (int i = 0; i < trackedApps.length(); i++) {
            JSONObject rule = trackedApps.optJSONObject(i);
            if (rule == null) continue;
            if (!rule.optBoolean("interventionEnabled", true)) continue;
            if (rule.optBoolean("isEntertainmentSafe", false)) continue;
            if (rule.optInt("dailyLimitMin", 0) > 0 || rule.optInt("reopenAlertThreshold", 0) > 0) {
                needsDailySummary = true;
                break;
            }
        }

        String latestForegroundPkg = resolveRecentForegroundPackage(ctx, nowMs);
        if (latestForegroundPkg.isEmpty()) return 0;

        UsageStatsReader.UsageSummary summary = null;
        if (needsDailySummary) {
            try {
                summary = UsageStatsReader.querySummary(ctx, 1);
            } catch (Exception ignored) {
                return 0;
            }
        }

        String defaultMessage = cfg.optString(
                "interruptionMessage",
                "Are you intentionally using this app, or have you started scrolling automatically?"
        );
        String todayKey = BackgroundConstants.formatDateKey(nowMs);
        int sent = 0;

        for (int i = 0; i < trackedApps.length(); i++) {
            JSONObject rule = trackedApps.optJSONObject(i);
            if (rule == null) continue;
            if (!rule.optBoolean("interventionEnabled", true)) continue;
            if (rule.optBoolean("isEntertainmentSafe", false)) continue;

            String pkg = rule.optString("packageName", "").trim();
            if (pkg.isEmpty()) continue;

            String name = rule.optString("name", pkg);
            boolean isActiveNow = pkg.equals(latestForegroundPkg);
            if (!isActiveNow) continue;
            UsageStatsReader.AppAccum acc = summary != null ? summary.appByPackage.get(pkg) : null;
            long todayMs = acc != null ? acc.todayForegroundMs : 0L;
            int todayLaunches = acc != null ? acc.todayLaunchCount : 0;

            // 1. Currently inside a restricted time window while actively using the app
            if (isActiveNow) {
                JSONArray windows = rule.optJSONArray("restrictedWindows");
                if (windows != null) {
                    for (int w = 0; w < windows.length(); w++) {
                        JSONObject win = windows.optJSONObject(w);
                        if (win == null) continue;
                        String start = win.optString("start", "");
                        String end = win.optString("end", "");
                        if (BackgroundConstants.isInsideTimeWindow(nowMs, start, end)) {
                            String key = "win_" + pkg + "_" + todayKey;
                            if (nowMs - BackgroundStorage.getDisciplineCooldownMs(ctx, key) >= WINDOW_COOLDOWN_MS) {
                                int notifId = BackgroundConstants.safeStableCode(BackgroundConstants.NOTIF_DISCIPLINE_BASE, pkg + "_w", 400);
                                String title = "Pause — " + name + " restricted window";
                                String body = defaultMessage + " (" + start + "–" + end + " focus window)";
                                if (BackgroundNotifications.postSimple(
                                        ctx,
                                        BackgroundConstants.CHANNEL_DISCIPLINE,
                                        notifId,
                                        title,
                                        body,
                                        "discipline",
                                        NotificationCompat.PRIORITY_HIGH
                                )) {
                                    BackgroundStorage.setDisciplineCooldown(ctx, key, nowMs);
                                    sent++;
                                    return sent;
                                }
                            }
                        }
                    }
                }
            }

            // 2. Daily limit exceeded (alert while using it, or once if just crossed)
            int dailyLimitMin = rule.optInt("dailyLimitMin", 0);
            if (dailyLimitMin > 0 && todayMs >= dailyLimitMin * 60L * 1000L && isActiveNow) {
                String key = "lim_" + pkg + "_" + todayKey;
                if (nowMs - BackgroundStorage.getDisciplineCooldownMs(ctx, key) >= LIMIT_COOLDOWN_MS) {
                    int notifId = BackgroundConstants.safeStableCode(BackgroundConstants.NOTIF_DISCIPLINE_BASE, pkg + "_l", 400);
                    String title = name + " daily limit reached";
                    String body = "You've spent " + UsageStatsReader.formatDurationMs(todayMs)
                            + " on " + name + " (limit " + dailyLimitMin + "m). " + defaultMessage;
                    if (BackgroundNotifications.postSimple(
                            ctx,
                            BackgroundConstants.CHANNEL_DISCIPLINE,
                            notifId,
                            title,
                            body,
                            "discipline",
                            NotificationCompat.PRIORITY_HIGH
                    )) {
                        BackgroundStorage.setDisciplineCooldown(ctx, key, nowMs);
                        sent++;
                        return sent;
                    }
                }
            }

            // 3. Reopen threshold exceeded while actively reopening the app
            int reopenThreshold = rule.optInt("reopenAlertThreshold", 0);
            if (reopenThreshold > 0 && todayLaunches >= reopenThreshold && isActiveNow) {
                String key = "reo_" + pkg + "_" + todayKey;
                if (nowMs - BackgroundStorage.getDisciplineCooldownMs(ctx, key) >= REOPEN_COOLDOWN_MS) {
                    int notifId = BackgroundConstants.safeStableCode(BackgroundConstants.NOTIF_DISCIPLINE_BASE, pkg + "_r", 400);
                    String title = name + " opened " + todayLaunches + " times today";
                    String body = defaultMessage;
                    if (BackgroundNotifications.postSimple(
                            ctx,
                            BackgroundConstants.CHANNEL_DISCIPLINE,
                            notifId,
                            title,
                            body,
                            "discipline",
                            NotificationCompat.PRIORITY_HIGH
                    )) {
                        BackgroundStorage.setDisciplineCooldown(ctx, key, nowMs);
                        sent++;
                        return sent;
                    }
                }
            }
        }
        return sent;
    }

    private static String resolveRecentForegroundPackage(Context ctx, long nowMs) {
        UsageStatsManager usm = (UsageStatsManager) ctx.getSystemService(Context.USAGE_STATS_SERVICE);
        if (usm == null) return "";
        String selfPkg = ctx.getPackageName();
        long lookbackMs = Math.max(5L * 60L * 1000L, BackgroundStorage.getDisciplineIntervalMin(ctx) * 3L * 60L * 1000L);
        String latestPkg = "";
        long latestTs = 0L;
        try {
            UsageEvents events = usm.queryEvents(nowMs - lookbackMs, nowMs);
            UsageEvents.Event ev = new UsageEvents.Event();
            int fgType = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
                    ? UsageEvents.Event.ACTIVITY_RESUMED
                    : UsageEvents.Event.MOVE_TO_FOREGROUND;
            while (events.hasNextEvent()) {
                events.getNextEvent(ev);
                if (ev.getEventType() == fgType && ev.getTimeStamp() >= latestTs) {
                    String pkg = ev.getPackageName();
                    if (pkg != null && !pkg.isEmpty() && !pkg.equals(selfPkg)) {
                        latestTs = ev.getTimeStamp();
                        latestPkg = pkg;
                    }
                }
            }
        } catch (Exception ignored) {
        }
        return latestPkg;
    }
}
