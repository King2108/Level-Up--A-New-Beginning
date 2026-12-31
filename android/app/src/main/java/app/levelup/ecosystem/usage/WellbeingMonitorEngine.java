package app.levelup.ecosystem.usage;

import android.content.Context;
import java.util.Calendar;
import java.util.Iterator;
import org.json.JSONObject;

/**
 * Evaluates real Android UsageStatsManager data in the background and dispatches
 * deduplicated, quiet-hour-aware Wellbeing notifications without opening LEVEL UP.
 */
public final class WellbeingMonitorEngine {
    private static final int NOTIF_ID_DAILY_85 = 9401;
    private static final int NOTIF_ID_DAILY_100 = 9402;
    private static final int NOTIF_ID_WIND_DOWN = 9403;
    private static final int NOTIF_ID_TREND_UP = 9404;
    private static final int NOTIF_ID_LATE_NIGHT = 9405;
    private static final int NOTIF_ID_APP_BASE = 9500;

    private WellbeingMonitorEngine() {}

    public static final class EvalResult {
        public final boolean ran;
        public final String reason;
        public final long todayTotalMs;
        public final int alertsSent;

        EvalResult(boolean ran, String reason, long todayTotalMs, int alertsSent) {
            this.ran = ran;
            this.reason = reason;
            this.todayTotalMs = todayTotalMs;
            this.alertsSent = alertsSent;
        }
    }

    public static EvalResult evaluateAndNotify(Context rawCtx) {
        Context ctx = rawCtx.getApplicationContext();
        if (!WellbeingMonitorStorage.isEnabled(ctx)) {
            return new EvalResult(false, "disabled", 0L, 0);
        }

        UsageStatsReader.AppOpsResult ops = UsageStatsReader.inspectAppOps(ctx);
        if (!ops.granted) {
            return new EvalResult(false, "permission_required", 0L, 0);
        }

        final UsageStatsReader.UsageSummary summary;
        try {
            summary = UsageStatsReader.querySummary(ctx, 7);
        } catch (SecurityException se) {
            return new EvalResult(false, "permission_required", 0L, 0);
        } catch (Exception ex) {
            return new EvalResult(false, "query_failed", 0L, 0);
        }

        long nowMs = summary.collectedAt;
        String todayKey = UsageStatsReader.formatDateKey(nowMs);
        long todayTotalMs = summary.todayTotalForegroundMs;

        // Persist updated daily history locally so background baselines stay fresh
        JSONObject history = WellbeingMonitorStorage.getDailyHistory(ctx);
        try {
            for (UsageStatsReader.DayTotal day : summary.dailyTotals) {
                if (day.date != null && !day.date.isEmpty()) {
                    history.put(day.date, day.totalForegroundMs);
                }
            }
            WellbeingMonitorStorage.saveDailyHistory(ctx, history);
        } catch (Exception ignored) {
            // Keep evaluation alive even if JSON write hits an edge case
        }

        WellbeingMonitorStorage.recordCheckResult(ctx, nowMs, todayTotalMs);

        if (!WellbeingMonitorStorage.isNotificationsEnabled(ctx)) {
            return new EvalResult(true, "notifications_muted", todayTotalMs, 0);
        }

        if (!WellbeingMonitorNotifications.hasNotificationPermission(ctx)) {
            return new EvalResult(true, "notification_permission_missing", todayTotalMs, 0);
        }

        if (WellbeingMonitorStorage.isQuietHoursEnabled(ctx)
                && isInsideTimeWindow(
                        nowMs,
                        WellbeingMonitorStorage.getQuietStart(ctx),
                        WellbeingMonitorStorage.getQuietEnd(ctx)
                )) {
            return new EvalResult(true, "quiet_hours", todayTotalMs, 0);
        }

        int alertsSent = 0;

        // 1. Per-app daily foreground goals
        JSONObject appGoals = WellbeingMonitorStorage.getPerAppGoals(ctx);
        JSONObject customLabels = WellbeingMonitorStorage.getAppLabels(ctx);
        Iterator<String> pkgIter = appGoals.keys();
        while (pkgIter.hasNext()) {
            String pkg = pkgIter.next();
            int goalMin = appGoals.optInt(pkg, 0);
            if (goalMin <= 0) continue;
            UsageStatsReader.AppAccum acc = summary.appByPackage.get(pkg);
            if (acc == null) continue;
            long goalMs = goalMin * 60L * 1000L;
            if (acc.todayForegroundMs >= goalMs) {
                String dedupe = "app_goal_" + pkg + "_" + todayKey;
                if (!WellbeingMonitorStorage.hasSentKey(ctx, dedupe)) {
                    String label = customLabels.optString(pkg, "");
                    if (label.isEmpty()) {
                        label = UsageStatsReader.resolveAppLabel(ctx.getPackageManager(), pkg);
                    }
                    String title = label + " daily limit reached";
                    String body = "You've spent "
                            + UsageStatsReader.formatDurationMs(acc.todayForegroundMs)
                            + " on " + label + " today (goal: " + goalMin + "m). Time for a quick reset?";
                    int notifId = NOTIF_ID_APP_BASE + (pkg.hashCode() & 0x03FF);
                    if (WellbeingMonitorNotifications.postAlert(ctx, notifId, title, body)) {
                        WellbeingMonitorStorage.markSentKey(ctx, dedupe);
                        WellbeingMonitorStorage.recordAlertSent(ctx, nowMs, title);
                        alertsSent++;
                    }
                }
            }
        }

        // 2. Daily foreground target (85% heads-up + 100% reached)
        int dailyTargetMin = WellbeingMonitorStorage.getDailyTargetMin(ctx);
        if (dailyTargetMin > 0) {
            long targetMs = dailyTargetMin * 60L * 1000L;
            if (todayTotalMs >= targetMs) {
                String dedupe = "daily_target_100_" + todayKey;
                if (!WellbeingMonitorStorage.hasSentKey(ctx, dedupe)) {
                    String title = "Daily screen-time target reached";
                    String body = "You reached "
                            + UsageStatsReader.formatDurationMs(todayTotalMs)
                            + " today (target: " + UsageStatsReader.formatDurationMs(targetMs)
                            + "). Consider stepping away for a break.";
                    if (WellbeingMonitorNotifications.postAlert(ctx, NOTIF_ID_DAILY_100, title, body)) {
                        WellbeingMonitorStorage.markSentKey(ctx, dedupe);
                        WellbeingMonitorStorage.recordAlertSent(ctx, nowMs, title);
                        alertsSent++;
                    }
                }
            } else if (dailyTargetMin >= 60 && todayTotalMs >= (targetMs * 85L) / 100L) {
                String dedupe = "daily_target_85_" + todayKey;
                if (!WellbeingMonitorStorage.hasSentKey(ctx, dedupe)) {
                    long remainingMs = Math.max(60000L, targetMs - todayTotalMs);
                    String title = "Approaching your screen-time target";
                    String body = "Today's usage is "
                            + UsageStatsReader.formatDurationMs(todayTotalMs)
                            + " — about " + UsageStatsReader.formatDurationMs(remainingMs)
                            + " left before your daily goal.";
                    if (WellbeingMonitorNotifications.postAlert(ctx, NOTIF_ID_DAILY_85, title, body)) {
                        WellbeingMonitorStorage.markSentKey(ctx, dedupe);
                        WellbeingMonitorStorage.recordAlertSent(ctx, nowMs, title);
                        alertsSent++;
                    }
                }
            }
        }

        // 3. Evening wind-down window (within 90 min of configured start)
        int nowMin = minutesOfDay(nowMs);
        int windMin = parseMinutes(WellbeingMonitorStorage.getEveningWindDownStart(ctx), 22 * 60);
        if (nowMin >= windMin && nowMin <= windMin + 90 && todayTotalMs >= 15L * 60L * 1000L) {
            String dedupe = "winddown_" + todayKey;
            if (!WellbeingMonitorStorage.hasSentKey(ctx, dedupe)) {
                String title = "Evening Wind-Down Window";
                String body = "You recorded "
                        + UsageStatsReader.formatDurationMs(todayTotalMs)
                        + " of app foreground time today. Wrapping up bright screens helps tomorrow start clearer.";
                if (WellbeingMonitorNotifications.postAlert(ctx, NOTIF_ID_WIND_DOWN, title, body)) {
                    WellbeingMonitorStorage.markSentKey(ctx, dedupe);
                    WellbeingMonitorStorage.recordAlertSent(ctx, nowMs, title);
                    alertsSent++;
                }
            }
        }

        // 4. Higher screen rhythm vs recent baseline (>= 3 prior days with data)
        long priorSum = 0L;
        int priorDays = 0;
        for (UsageStatsReader.DayTotal day : summary.dailyTotals) {
            if (todayKey.equals(day.date)) continue;
            if (day.totalForegroundMs > 0L) {
                priorSum += day.totalForegroundMs;
                priorDays++;
            }
        }
        if (priorDays >= 3 && todayTotalMs >= 45L * 60L * 1000L) {
            long avgMs = priorSum / priorDays;
            if (avgMs > 0L && todayTotalMs >= (avgMs * 125L) / 100L) {
                String dedupe = "trend_up_" + todayKey;
                if (!WellbeingMonitorStorage.hasSentKey(ctx, dedupe)) {
                    int pct = (int) Math.round(((todayTotalMs - avgMs) * 100.0) / avgMs);
                    String title = "Higher Screen Rhythm Today";
                    String body = "You're at "
                            + UsageStatsReader.formatDurationMs(todayTotalMs)
                            + " today (" + pct + "% above your recent average). A short offline pause could feel refreshing.";
                    if (WellbeingMonitorNotifications.postAlert(ctx, NOTIF_ID_TREND_UP, title, body)) {
                        WellbeingMonitorStorage.markSentKey(ctx, dedupe);
                        WellbeingMonitorStorage.recordAlertSent(ctx, nowMs, title);
                        alertsSent++;
                    }
                }
            }
        }

        // 5. Late-night usage (23:00–05:00) when outside quiet hours
        if ((nowMin >= 23 * 60 || nowMin < 5 * 60) && summary.todayLateNightMs >= 30L * 60L * 1000L) {
            String dedupe = "late_night_" + todayKey;
            if (!WellbeingMonitorStorage.hasSentKey(ctx, dedupe)) {
                String title = "Late-night screen check-in";
                String body = "You logged "
                        + UsageStatsReader.formatDurationMs(summary.todayLateNightMs)
                        + " during late-night hours today. Resting your eyes now can protect tomorrow's energy.";
                if (WellbeingMonitorNotifications.postAlert(ctx, NOTIF_ID_LATE_NIGHT, title, body)) {
                    WellbeingMonitorStorage.markSentKey(ctx, dedupe);
                    WellbeingMonitorStorage.recordAlertSent(ctx, nowMs, title);
                    alertsSent++;
                }
            }
        }

        return new EvalResult(true, "ok", todayTotalMs, alertsSent);
    }

    private static int minutesOfDay(long ms) {
        Calendar cal = Calendar.getInstance();
        cal.setTimeInMillis(ms);
        return cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE);
    }

    private static int parseMinutes(String hhmm, int fallback) {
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

    private static boolean isInsideTimeWindow(long nowMs, String startStr, String endStr) {
        int nowMin = minutesOfDay(nowMs);
        int start = parseMinutes(startStr, 22 * 60 + 30);
        int end = parseMinutes(endStr, 6 * 60 + 30);
        if (start == end) return false;
        if (start < end) {
            return nowMin >= start && nowMin < end;
        }
        // Overnight window (e.g., 22:30 -> 06:30)
        return nowMin >= start || nowMin < end;
    }
}
