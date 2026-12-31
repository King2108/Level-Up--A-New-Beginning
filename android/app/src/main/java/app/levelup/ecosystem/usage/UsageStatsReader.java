package app.levelup.ecosystem.usage;

import android.app.AppOpsManager;
import android.app.usage.UsageEvents;
import android.app.usage.UsageStats;
import android.app.usage.UsageStatsManager;
import android.content.Context;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.os.Build;
import android.os.Process;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Shared, thread-safe Android UsageStatsManager reader used by both the Capacitor plugin
 * and the background Wellbeing monitoring worker/receiver so logic is never duplicated.
 */
public final class UsageStatsReader {
    public static final int DEFAULT_RANGE_DAYS = 7;
    public static final int MAX_RANGE_DAYS = 14;
    public static final int MAX_APPS_RETURNED = 60;
    private static final long MIN_VALID_SESSION_MS = 1000L;
    private static final long MAX_SINGLE_SESSION_MS = 12L * 60L * 60L * 1000L;

    private UsageStatsReader() {}

    public static final class AppOpsResult {
        public final boolean granted;
        public final String modeLabel;

        public AppOpsResult(boolean granted, String modeLabel) {
            this.granted = granted;
            this.modeLabel = modeLabel;
        }
    }

    public static final class AppAccum {
        public final String packageName;
        public final boolean isSelf;
        public String label = "App";
        public long totalForegroundMs = 0L;
        public long todayForegroundMs = 0L;
        public int launchCount = 0;
        public int todayLaunchCount = 0;
        public long lastTimeUsed = 0L;

        AppAccum(String packageName, boolean isSelf) {
            this.packageName = packageName;
            this.isSelf = isSelf;
        }
    }

    public static final class DayTotal {
        public final String date;
        public final long totalForegroundMs;
        public final int launchCount;

        public DayTotal(String date, long totalForegroundMs, int launchCount) {
            this.date = date;
            this.totalForegroundMs = totalForegroundMs;
            this.launchCount = launchCount;
        }
    }

    public static final class UsageSummary {
        public final long collectedAt;
        public final int rangeDays;
        public final String dataSource;
        public final String launchCountSource;
        public final long todayTotalForegroundMs;
        public final int todayLaunchCount;
        public final long todaySwitchCount;
        public final long todayLateNightMs;
        public final List<DayTotal> dailyTotals;
        public final long[] hourlyTodayMs;
        public final List<AppAccum> apps;
        public final Map<String, AppAccum> appByPackage;

        UsageSummary(
                long collectedAt,
                int rangeDays,
                String dataSource,
                String launchCountSource,
                long todayTotalForegroundMs,
                int todayLaunchCount,
                long todaySwitchCount,
                long todayLateNightMs,
                List<DayTotal> dailyTotals,
                long[] hourlyTodayMs,
                List<AppAccum> apps,
                Map<String, AppAccum> appByPackage
        ) {
            this.collectedAt = collectedAt;
            this.rangeDays = rangeDays;
            this.dataSource = dataSource;
            this.launchCountSource = launchCountSource;
            this.todayTotalForegroundMs = todayTotalForegroundMs;
            this.todayLaunchCount = todayLaunchCount;
            this.todaySwitchCount = todaySwitchCount;
            this.todayLateNightMs = todayLateNightMs;
            this.dailyTotals = dailyTotals;
            this.hourlyTodayMs = hourlyTodayMs;
            this.apps = apps;
            this.appByPackage = appByPackage;
        }
    }

    @SuppressWarnings("deprecation")
    public static AppOpsResult inspectAppOps(Context ctx) {
        try {
            AppOpsManager appOps = (AppOpsManager) ctx.getSystemService(Context.APP_OPS_SERVICE);
            if (appOps == null) {
                return new AppOpsResult(false, "unavailable");
            }
            int mode;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                mode = appOps.unsafeCheckOpNoThrow(
                        AppOpsManager.OPSTR_GET_USAGE_STATS,
                        Process.myUid(),
                        ctx.getPackageName()
                );
            } else {
                mode = appOps.checkOpNoThrow(
                        AppOpsManager.OPSTR_GET_USAGE_STATS,
                        Process.myUid(),
                        ctx.getPackageName()
                );
            }
            if (mode == AppOpsManager.MODE_ALLOWED) {
                return new AppOpsResult(true, "allowed");
            }
            if (mode == AppOpsManager.MODE_DEFAULT) {
                boolean hasPerm = ctx.checkCallingOrSelfPermission(
                        android.Manifest.permission.PACKAGE_USAGE_STATS
                ) == PackageManager.PERMISSION_GRANTED;
                return new AppOpsResult(hasPerm, hasPerm ? "allowed_default" : "default_denied");
            }
            if (mode == AppOpsManager.MODE_IGNORED) {
                return new AppOpsResult(false, "ignored");
            }
            if (mode == AppOpsManager.MODE_ERRORED) {
                return new AppOpsResult(false, "errored");
            }
            return new AppOpsResult(false, "unknown_" + mode);
        } catch (Exception ex) {
            return new AppOpsResult(false, "error");
        }
    }

    public static UsageSummary querySummary(Context ctx, int requestedDays) throws SecurityException {
        int rangeDays = Math.max(1, Math.min(MAX_RANGE_DAYS, requestedDays));
        UsageStatsManager usm = (UsageStatsManager) ctx.getSystemService(Context.USAGE_STATS_SERVICE);
        if (usm == null) {
            throw new IllegalStateException("UsageStatsManager is unavailable on this device.");
        }

        long nowMs = System.currentTimeMillis();
        long todayStartMs = startOfLocalDay(nowMs);
        long rangeStartMs = addLocalDays(todayStartMs, -(rangeDays - 1));

        String selfPkg = ctx.getPackageName();
        PackageManager pm = ctx.getPackageManager();

        String[] dayKeys = new String[rangeDays];
        long[] dayStarts = new long[rangeDays];
        long[] dayEnds = new long[rangeDays];
        long[] dailyTotalsMs = new long[rangeDays];
        int[] dailyLaunches = new int[rangeDays];
        long[] hourlyTodayMs = new long[24];

        for (int i = 0; i < rangeDays; i++) {
            long ds = addLocalDays(rangeStartMs, i);
            long de = (i == rangeDays - 1) ? nowMs : addLocalDays(ds, 1);
            dayStarts[i] = ds;
            dayEnds[i] = de;
            dayKeys[i] = formatDateKey(ds);
        }

        Map<String, AppAccum> appMap = new HashMap<>();
        long todaySwitchCount = 0L;
        long todayLateNightMs = 0L;
        boolean usedEvents = false;
        String launchCountSource = "unavailable";

        try {
            UsageEvents events = usm.queryEvents(rangeStartMs, nowMs);
            if (events != null) {
                Map<String, Long> openStartByPkg = new HashMap<>();
                String lastForegroundPkg = null;
                int eventCount = 0;
                UsageEvents.Event ev = new UsageEvents.Event();

                while (events.hasNextEvent()) {
                    events.getNextEvent(ev);
                    eventCount++;
                    String pkg = ev.getPackageName();
                    if (pkg == null || pkg.isEmpty()) continue;

                    int type = ev.getEventType();
                    long ts = ev.getTimeStamp();

                    boolean isResume = (type == UsageEvents.Event.MOVE_TO_FOREGROUND)
                            || (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
                                && type == UsageEvents.Event.ACTIVITY_RESUMED);
                    boolean isPause = (type == UsageEvents.Event.MOVE_TO_BACKGROUND)
                            || (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
                                && (type == UsageEvents.Event.ACTIVITY_PAUSED
                                    || type == UsageEvents.Event.ACTIVITY_STOPPED));
                    boolean isScreenOff = (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
                            && (type == UsageEvents.Event.SCREEN_NON_INTERACTIVE
                                || type == UsageEvents.Event.DEVICE_SHUTDOWN));

                    if (isScreenOff) {
                        for (Map.Entry<String, Long> open : new ArrayList<>(openStartByPkg.entrySet())) {
                            long dur = recordSession(
                                    open.getKey(),
                                    open.getValue(),
                                    ts,
                                    todayStartMs,
                                    nowMs,
                                    dayStarts,
                                    dayEnds,
                                    dailyTotalsMs,
                                    hourlyTodayMs,
                                    appMap,
                                    selfPkg
                            );
                            if (ts >= todayStartMs && !open.getKey().equals(selfPkg)) {
                                todayLateNightMs += computeLateNightOverlap(open.getValue(), ts, todayStartMs);
                            }
                            if (dur > 0) usedEvents = true;
                        }
                        openStartByPkg.clear();
                        continue;
                    }

                    if (isResume) {
                        if (!openStartByPkg.containsKey(pkg)) {
                            openStartByPkg.put(pkg, ts);
                            AppAccum acc = getOrCreateAccum(appMap, pkg, selfPkg);
                            acc.launchCount++;
                            acc.lastTimeUsed = Math.max(acc.lastTimeUsed, ts);
                            int dayIdx = findDayIndex(ts, dayStarts, dayEnds);
                            if (dayIdx >= 0) {
                                dailyLaunches[dayIdx]++;
                            }
                            if (ts >= todayStartMs) {
                                acc.todayLaunchCount++;
                                if (lastForegroundPkg != null && !lastForegroundPkg.equals(pkg)) {
                                    todaySwitchCount++;
                                }
                            }
                            lastForegroundPkg = pkg;
                        }
                    } else if (isPause) {
                        Long startTs = openStartByPkg.remove(pkg);
                        if (startTs != null && ts > startTs) {
                            long dur = recordSession(
                                    pkg,
                                    startTs,
                                    ts,
                                    todayStartMs,
                                    nowMs,
                                    dayStarts,
                                    dayEnds,
                                    dailyTotalsMs,
                                    hourlyTodayMs,
                                    appMap,
                                    selfPkg
                            );
                            if (ts >= todayStartMs && !pkg.equals(selfPkg)) {
                                todayLateNightMs += computeLateNightOverlap(startTs, ts, todayStartMs);
                            }
                            if (dur > 0) usedEvents = true;
                        }
                    }
                }

                for (Map.Entry<String, Long> open : openStartByPkg.entrySet()) {
                    long startTs = open.getValue();
                    if (nowMs > startTs && (nowMs - startTs) < MAX_SINGLE_SESSION_MS) {
                        long dur = recordSession(
                                open.getKey(),
                                startTs,
                                nowMs,
                                todayStartMs,
                                nowMs,
                                dayStarts,
                                dayEnds,
                                dailyTotalsMs,
                                hourlyTodayMs,
                                appMap,
                                selfPkg
                        );
                        if (nowMs >= todayStartMs && !open.getKey().equals(selfPkg)) {
                            todayLateNightMs += computeLateNightOverlap(startTs, nowMs, todayStartMs);
                        }
                        if (dur > 0) usedEvents = true;
                    }
                }

                if (eventCount > 0 && usedEvents) {
                    launchCountSource = "events";
                }
            }
        } catch (SecurityException se) {
            throw se;
        } catch (Exception ignored) {
            usedEvents = false;
        }

        String dataSource = usedEvents ? "events" : "daily_buckets";
        if (!usedEvents) {
            appMap.clear();
            for (int i = 0; i < rangeDays; i++) {
                long ds = dayStarts[i];
                long de = dayEnds[i];
                List<UsageStats> bucket = usm.queryUsageStats(UsageStatsManager.INTERVAL_DAILY, ds, de);
                if (bucket == null) continue;
                for (UsageStats stat : bucket) {
                    if (stat == null) continue;
                    String pkg = stat.getPackageName();
                    long fg = stat.getTotalTimeInForeground();
                    if (pkg == null || fg <= 0) continue;
                    AppAccum acc = getOrCreateAccum(appMap, pkg, selfPkg);
                    acc.totalForegroundMs += fg;
                    if (i == rangeDays - 1) {
                        acc.todayForegroundMs += fg;
                    }
                    acc.lastTimeUsed = Math.max(acc.lastTimeUsed, stat.getLastTimeUsed());
                    dailyTotalsMs[i] += fg;
                }
                dailyLaunches[i] = 0;
            }
        }

        long todayTotalForegroundMs = dailyTotalsMs[rangeDays - 1];
        int todayLaunchCount = dailyLaunches[rangeDays - 1];

        List<AppAccum> sorted = new ArrayList<>(appMap.values());
        Collections.sort(sorted, (a, b) -> {
            int cmp = Long.compare(b.todayForegroundMs, a.todayForegroundMs);
            if (cmp != 0) return cmp;
            return Long.compare(b.totalForegroundMs, a.totalForegroundMs);
        });

        List<AppAccum> filtered = new ArrayList<>();
        int limit = Math.min(MAX_APPS_RETURNED, sorted.size());
        for (int i = 0; i < limit; i++) {
            AppAccum a = sorted.get(i);
            if (a.totalForegroundMs < MIN_VALID_SESSION_MS && a.todayForegroundMs < MIN_VALID_SESSION_MS) {
                continue;
            }
            a.label = resolveAppLabel(pm, a.packageName);
            filtered.add(a);
        }

        List<DayTotal> dailyList = new ArrayList<>(rangeDays);
        for (int i = 0; i < rangeDays; i++) {
            dailyList.add(new DayTotal(dayKeys[i], dailyTotalsMs[i], dailyLaunches[i]));
        }

        return new UsageSummary(
                nowMs,
                rangeDays,
                dataSource,
                launchCountSource,
                todayTotalForegroundMs,
                todayLaunchCount,
                todaySwitchCount,
                todayLateNightMs,
                dailyList,
                hourlyTodayMs,
                filtered,
                appMap
        );
    }

    public static String resolveAppLabel(PackageManager pm, String pkg) {
        try {
            ApplicationInfo info = pm.getApplicationInfo(pkg, 0);
            CharSequence label = pm.getApplicationLabel(info);
            if (label != null && label.length() > 0) {
                return label.toString();
            }
        } catch (PackageManager.NameNotFoundException | SecurityException ignored) {
            // Expected on Android 11+ for packages outside default visibility
        }
        return prettifyPackageName(pkg);
    }

    public static String prettifyPackageName(String pkg) {
        if (pkg == null || pkg.isEmpty()) return "App";
        String[] parts = pkg.split("\\.");
        String tail = parts[parts.length - 1];
        if (tail.isEmpty() || "android".equalsIgnoreCase(tail) || "app".equalsIgnoreCase(tail)) {
            if (parts.length >= 2) {
                tail = parts[parts.length - 2];
            }
        }
        if (tail.isEmpty()) return pkg;
        return Character.toUpperCase(tail.charAt(0)) + tail.substring(1);
    }

    public static String formatDurationMs(long ms) {
        long safe = Math.max(0L, ms);
        long totalMin = safe / 60000L;
        if (totalMin < 1L) return "0m";
        long h = totalMin / 60L;
        long m = totalMin % 60L;
        if (h == 0L) return m + "m";
        if (m == 0L) return h + "h";
        return h + "h " + m + "m";
    }

    public static String formatDateKey(long ms) {
        Calendar cal = Calendar.getInstance();
        cal.setTimeInMillis(ms);
        int y = cal.get(Calendar.YEAR);
        int m = cal.get(Calendar.MONTH) + 1;
        int d = cal.get(Calendar.DAY_OF_MONTH);
        return String.format(Locale.US, "%04d-%02d-%02d", y, m, d);
    }

    private static AppAccum getOrCreateAccum(Map<String, AppAccum> map, String pkg, String selfPkg) {
        AppAccum acc = map.get(pkg);
        if (acc == null) {
            acc = new AppAccum(pkg, pkg.equals(selfPkg));
            map.put(pkg, acc);
        }
        return acc;
    }

    private static long recordSession(
            String pkg,
            long startTs,
            long endTs,
            long todayStartMs,
            long nowMs,
            long[] dayStarts,
            long[] dayEnds,
            long[] dailyTotalsMs,
            long[] hourlyTodayMs,
            Map<String, AppAccum> appMap,
            String selfPkg
    ) {
        long clampedStart = Math.max(startTs, dayStarts[0]);
        long clampedEnd = Math.min(endTs, nowMs);
        long dur = clampedEnd - clampedStart;
        if (dur < MIN_VALID_SESSION_MS || dur > MAX_SINGLE_SESSION_MS) {
            return 0L;
        }

        AppAccum acc = getOrCreateAccum(appMap, pkg, selfPkg);
        acc.totalForegroundMs += dur;
        acc.lastTimeUsed = Math.max(acc.lastTimeUsed, clampedEnd);

        for (int i = 0; i < dayStarts.length; i++) {
            long ovStart = Math.max(clampedStart, dayStarts[i]);
            long ovEnd = Math.min(clampedEnd, dayEnds[i]);
            if (ovEnd > ovStart) {
                long ovDur = ovEnd - ovStart;
                dailyTotalsMs[i] += ovDur;
                if (dayStarts[i] == todayStartMs) {
                    acc.todayForegroundMs += ovDur;
                    distributeHourly(ovStart, ovEnd, todayStartMs, hourlyTodayMs);
                }
            }
        }
        return dur;
    }

    private static void distributeHourly(long startMs, long endMs, long todayStartMs, long[] hourly) {
        long cursor = Math.max(startMs, todayStartMs);
        while (cursor < endMs) {
            Calendar cal = Calendar.getInstance();
            cal.setTimeInMillis(cursor);
            int hour = cal.get(Calendar.HOUR_OF_DAY);
            cal.set(Calendar.MINUTE, 0);
            cal.set(Calendar.SECOND, 0);
            cal.set(Calendar.MILLISECOND, 0);
            cal.add(Calendar.HOUR_OF_DAY, 1);
            long nextHour = cal.getTimeInMillis();
            long sliceEnd = Math.min(endMs, nextHour);
            if (hour >= 0 && hour < 24 && sliceEnd > cursor) {
                hourly[hour] += (sliceEnd - cursor);
            }
            if (sliceEnd <= cursor) break;
            cursor = sliceEnd;
        }
    }

    private static long computeLateNightOverlap(long startMs, long endMs, long todayStartMs) {
        long total = 0L;
        long earlyEnd = todayStartMs + 5L * 60L * 60L * 1000L;
        long lateStart = todayStartMs + 23L * 60L * 60L * 1000L;
        long lateEnd = todayStartMs + 24L * 60L * 60L * 1000L;

        long s1 = Math.max(startMs, todayStartMs);
        long e1 = Math.min(endMs, earlyEnd);
        if (e1 > s1) total += (e1 - s1);

        long s2 = Math.max(startMs, lateStart);
        long e2 = Math.min(endMs, lateEnd);
        if (e2 > s2) total += (e2 - s2);

        return total;
    }

    private static int findDayIndex(long ts, long[] starts, long[] ends) {
        for (int i = 0; i < starts.length; i++) {
            if (ts >= starts[i] && ts < ends[i]) return i;
        }
        return -1;
    }

    private static long startOfLocalDay(long ms) {
        Calendar cal = Calendar.getInstance();
        cal.setTimeInMillis(ms);
        cal.set(Calendar.HOUR_OF_DAY, 0);
        cal.set(Calendar.MINUTE, 0);
        cal.set(Calendar.SECOND, 0);
        cal.set(Calendar.MILLISECOND, 0);
        return cal.getTimeInMillis();
    }

    private static long addLocalDays(long dayStartMs, int days) {
        Calendar cal = Calendar.getInstance();
        cal.setTimeInMillis(dayStartMs);
        cal.add(Calendar.DAY_OF_YEAR, days);
        return cal.getTimeInMillis();
    }
}
