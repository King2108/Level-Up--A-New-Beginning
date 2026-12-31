package app.levelup.ecosystem.usage;

import android.app.AppOpsManager;
import android.app.usage.UsageEvents;
import android.app.usage.UsageStats;
import android.app.usage.UsageStatsManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Process;
import android.provider.Settings;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Collections;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Genuine, consent-gated Android UsageStatsManager integration for LEVEL UP Wellbeing.
 *
 * Security & honesty guarantees:
 * - Reads ONLY after explicit user grant of Android Usage Access (PACKAGE_USAGE_STATS).
 * - Never requests QUERY_ALL_PACKAGES, Accessibility Services, Device Admin, or Overlay.
 * - Clearly marks metrics as accumulated app foreground time (screenOnTimeExact: false),
 *   because UsageStatsManager does not guarantee exact hardware screen-on duration across OEMs.
 * - Runs all UsageStatsManager queries on a background thread via getBridge().execute(...).
 * - Gracefully handles revoked permissions, Android 11+ package visibility restrictions,
 *   and OEM-specific Digital Wellbeing / Family Link settings intents.
 */
@CapacitorPlugin(name = "LevelUpUsageStats")
public class LevelUpUsageStatsPlugin extends Plugin {

    private static final int DEFAULT_RANGE_DAYS = 7;
    private static final int MAX_RANGE_DAYS = 14;
    private static final int MAX_APPS_RETURNED = 60;
    private static final long MIN_VALID_SESSION_MS = 1000L;
    private static final long MAX_SINGLE_SESSION_MS = 12L * 60L * 60L * 1000L;

    @PluginMethod
    public void getPermissionStatus(PluginCall call) {
        Context ctx = getContext();
        AppOpsResult ops = inspectAppOps(ctx);
        JSObject out = new JSObject();
        out.put("supported", true);
        out.put("platform", "android");
        out.put("sdkInt", Build.VERSION.SDK_INT);
        out.put("granted", ops.granted);
        out.put("appOpsMode", ops.modeLabel);
        out.put(
            "note",
            ops.granted
                ? "Android Usage Access is granted. LEVEL UP reads accumulated app foreground durations locally on this device."
                : "Usage Access is not granted. Enable it in Android Settings only if you want real app foreground usage insights."
        );
        call.resolve(out);
    }

    @PluginMethod
    public void openUsageAccessSettings(PluginCall call) {
        Context ctx = getContext();
        boolean opened = false;
        String target = "usage_access";

        // Try package-specific Usage Access screen on Android 10+ first
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            try {
                Intent specific = new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS);
                specific.setData(Uri.parse("package:" + ctx.getPackageName()));
                specific.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(specific);
                opened = true;
                target = "usage_access_app";
            } catch (Exception ignored) {
                opened = false;
            }
        }

        if (!opened) {
            try {
                Intent global = new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS);
                global.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(global);
                opened = true;
            } catch (Exception ignored) {
                opened = false;
            }
        }

        if (!opened) {
            try {
                Intent appInfo = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                appInfo.setData(Uri.parse("package:" + ctx.getPackageName()));
                appInfo.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(appInfo);
                opened = true;
                target = "app_info_fallback";
            } catch (Exception ignored) {
                opened = false;
            }
        }

        JSObject out = new JSObject();
        out.put("opened", opened);
        out.put("target", target);
        out.put(
            "note",
            opened
                ? "Opened Android settings."
                : "Could not open Usage Access settings directly on this device."
        );
        call.resolve(out);
    }

    @PluginMethod
    public void openDigitalWellbeingSettings(PluginCall call) {
        Context ctx = getContext();
        PackageManager pm = ctx.getPackageManager();
        String[][] candidates = new String[][] {
            { "com.google.android.apps.wellbeing", "com.google.android.apps.wellbeing.settings.TopLevelSettingsActivity", "google_digital_wellbeing" },
            { "com.google.android.apps.wellbeing", "", "google_digital_wellbeing_app" },
            { "com.miui.securitycenter", "com.miui.screentime.ScreenTimeActivity", "xiaomi_screen_time" },
            { "com.samsung.android.forest", "", "samsung_digital_wellbeing" }
        };

        boolean opened = false;
        String target = "unavailable";

        for (String[] entry : candidates) {
            String pkg = entry[0];
            String cls = entry[1];
            String label = entry[2];
            try {
                Intent intent;
                if (!cls.isEmpty()) {
                    intent = new Intent();
                    intent.setClassName(pkg, cls);
                } else {
                    intent = pm.getLaunchIntentForPackage(pkg);
                }
                if (intent != null) {
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    ctx.startActivity(intent);
                    opened = true;
                    target = label;
                    break;
                }
            } catch (Exception ignored) {
                // Try next known Digital Wellbeing target
            }
        }

        if (!opened) {
            try {
                Intent settings = new Intent(Settings.ACTION_SETTINGS);
                settings.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(settings);
                opened = true;
                target = "android_settings_fallback";
            } catch (Exception ignored) {
                opened = false;
            }
        }

        JSObject out = new JSObject();
        out.put("opened", opened);
        out.put("target", target);
        out.put(
            "note",
            "android_settings_fallback".equals(target)
                ? "A dedicated Digital Wellbeing screen was not exposed directly. Opened Android Settings instead."
                : opened
                    ? "Opened device Digital Wellbeing controls."
                    : "Could not open Digital Wellbeing on this device."
        );
        call.resolve(out);
    }

    @PluginMethod
    public void openParentalControlsSettings(PluginCall call) {
        Context ctx = getContext();
        PackageManager pm = ctx.getPackageManager();
        String[][] candidates = new String[][] {
            { "com.google.android.apps.kids.familylink", "", "google_family_link" },
            { "com.google.android.apps.kids.familylinkhelper", "", "google_family_link_helper" },
            { "com.google.android.apps.wellbeing", "", "google_digital_wellbeing" }
        };

        boolean opened = false;
        String target = "unavailable";

        for (String[] entry : candidates) {
            try {
                Intent intent = pm.getLaunchIntentForPackage(entry[0]);
                if (intent != null) {
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    ctx.startActivity(intent);
                    opened = true;
                    target = entry[2];
                    break;
                }
            } catch (Exception ignored) {
                // Try next
            }
        }

        if (!opened) {
            try {
                Intent settings = new Intent(Settings.ACTION_SETTINGS);
                settings.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(settings);
                opened = true;
                target = "android_settings_fallback";
            } catch (Exception ignored) {
                opened = false;
            }
        }

        JSObject out = new JSObject();
        out.put("opened", opened);
        out.put("target", target);
        out.put(
            "note",
            "google_family_link".equals(target) || "google_family_link_helper".equals(target)
                ? "Opened Google Family Link."
                : "google_digital_wellbeing".equals(target)
                    ? "Google Family Link is not installed; opened Digital Wellbeing instead."
                    : opened
                        ? "Google Family Link is not installed; opened Android Settings so you can configure OS-level parental controls."
                        : "Could not open OS parental control settings on this device."
        );
        call.resolve(out);
    }

    @PluginMethod
    public void getUsageSummary(PluginCall call) {
        Context ctx = getContext();
        AppOpsResult ops = inspectAppOps(ctx);
        if (!ops.granted) {
            call.reject("Usage Access permission is not granted.", "permission_required");
            return;
        }

        int requestedDays = call.getInt("days", DEFAULT_RANGE_DAYS);
        final int rangeDays = Math.max(1, Math.min(MAX_RANGE_DAYS, requestedDays));

        getBridge().execute(() -> {
            try {
                UsageStatsManager usm = (UsageStatsManager) ctx.getSystemService(Context.USAGE_STATS_SERVICE);
                if (usm == null) {
                    call.reject("UsageStatsManager is unavailable on this device.", "unavailable");
                    return;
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
                long todaySwitchCount = 0;
                long todayLateNightMs = 0;
                boolean usedEvents = false;
                String launchCountSource = "unavailable";

                // Primary path: queryEvents for accurate foreground session pairing, hourly buckets, late-night & launch counts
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
                                || (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && type == UsageEvents.Event.ACTIVITY_RESUMED);
                            boolean isPause = (type == UsageEvents.Event.MOVE_TO_BACKGROUND)
                                || (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
                                    && (type == UsageEvents.Event.ACTIVITY_PAUSED || type == UsageEvents.Event.ACTIVITY_STOPPED));
                            boolean isScreenOff = (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
                                && (type == UsageEvents.Event.SCREEN_NON_INTERACTIVE || type == UsageEvents.Event.DEVICE_SHUTDOWN));

                            if (isScreenOff) {
                                // Close any open sessions when screen turns non-interactive so idle time is not counted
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
                                // Ignore duplicate consecutive resume on same package without closing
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

                        // Close sessions still active at query time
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
                } catch (Exception ignored) {
                    usedEvents = false;
                }

                // Fallback path: queryUsageStats daily buckets if event retention was empty/unavailable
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

                // Build sorted app list (descending totalForegroundMs)
                List<AppAccum> sorted = new ArrayList<>(appMap.values());
                Collections.sort(sorted, (a, b) -> {
                    int cmp = Long.compare(b.todayForegroundMs, a.todayForegroundMs);
                    if (cmp != 0) return cmp;
                    return Long.compare(b.totalForegroundMs, a.totalForegroundMs);
                });

                JSArray appsJson = new JSArray();
                int limit = Math.min(MAX_APPS_RETURNED, sorted.size());
                for (int i = 0; i < limit; i++) {
                    AppAccum a = sorted.get(i);
                    if (a.totalForegroundMs < MIN_VALID_SESSION_MS && a.todayForegroundMs < MIN_VALID_SESSION_MS) {
                        continue;
                    }
                    JSObject item = new JSObject();
                    item.put("packageName", a.packageName);
                    item.put("label", resolveAppLabel(pm, a.packageName));
                    item.put("totalForegroundMs", a.totalForegroundMs);
                    item.put("todayForegroundMs", a.todayForegroundMs);
                    item.put("launchCount", a.launchCount);
                    item.put("todayLaunchCount", a.todayLaunchCount);
                    item.put("lastTimeUsed", a.lastTimeUsed);
                    item.put("isSelf", a.isSelf);
                    appsJson.put(item);
                }

                JSArray dailyJson = new JSArray();
                for (int i = 0; i < rangeDays; i++) {
                    JSObject day = new JSObject();
                    day.put("date", dayKeys[i]);
                    day.put("totalForegroundMs", dailyTotalsMs[i]);
                    day.put("launchCount", dailyLaunches[i]);
                    dailyJson.put(day);
                }

                JSArray hourlyJson = new JSArray();
                for (int h = 0; h < 24; h++) {
                    hourlyJson.put(hourlyTodayMs[h]);
                }

                JSObject result = new JSObject();
                result.put("collectedAt", nowMs);
                result.put("rangeDays", rangeDays);
                result.put("dataSource", dataSource);
                result.put("launchCountSource", launchCountSource);
                result.put("screenOnTimeExact", false);
                result.put("todayTotalForegroundMs", todayTotalForegroundMs);
                result.put("todayLaunchCount", todayLaunchCount);
                result.put("todaySwitchCount", todaySwitchCount);
                result.put("todayLateNightMs", todayLateNightMs);
                result.put("dailyTotals", dailyJson);
                result.put("hourlyTodayMs", hourlyJson);
                result.put("apps", appsJson);
                result.put(
                    "disclaimer",
                    "Accumulated app foreground time measured by Android UsageStatsManager. It is not exact hardware screen-on time."
                );

                call.resolve(result);
            } catch (SecurityException se) {
                call.reject("Usage Access permission was revoked.", "permission_required");
            } catch (Exception ex) {
                call.reject("Failed to read Android usage statistics: " + ex.getMessage(), "query_failed");
            }
        });
    }

    private static class AppAccum {
        final String packageName;
        final boolean isSelf;
        long totalForegroundMs = 0;
        long todayForegroundMs = 0;
        int launchCount = 0;
        int todayLaunchCount = 0;
        long lastTimeUsed = 0;

        AppAccum(String packageName, boolean isSelf) {
            this.packageName = packageName;
            this.isSelf = isSelf;
        }
    }

    private static class AppOpsResult {
        final boolean granted;
        final String modeLabel;

        AppOpsResult(boolean granted, String modeLabel) {
            this.granted = granted;
            this.modeLabel = modeLabel;
        }
    }

    private AppOpsResult inspectAppOps(Context ctx) {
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

    private AppAccum getOrCreateAccum(Map<String, AppAccum> map, String pkg, String selfPkg) {
        AppAccum acc = map.get(pkg);
        if (acc == null) {
            acc = new AppAccum(pkg, pkg.equals(selfPkg));
            map.put(pkg, acc);
        }
        return acc;
    }

    private long recordSession(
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
            return 0;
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

    private void distributeHourly(long startMs, long endMs, long todayStartMs, long[] hourly) {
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

    private long computeLateNightOverlap(long startMs, long endMs, long todayStartMs) {
        // Late-night local window: 00:00-05:00 and 23:00-24:00 of today
        long total = 0;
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

    private int findDayIndex(long ts, long[] starts, long[] ends) {
        for (int i = 0; i < starts.length; i++) {
            if (ts >= starts[i] && ts < ends[i]) return i;
        }
        return -1;
    }

    private long startOfLocalDay(long ms) {
        Calendar cal = Calendar.getInstance();
        cal.setTimeInMillis(ms);
        cal.set(Calendar.HOUR_OF_DAY, 0);
        cal.set(Calendar.MINUTE, 0);
        cal.set(Calendar.SECOND, 0);
        cal.set(Calendar.MILLISECOND, 0);
        return cal.getTimeInMillis();
    }

    private long addLocalDays(long dayStartMs, int days) {
        Calendar cal = Calendar.getInstance();
        cal.setTimeInMillis(dayStartMs);
        cal.add(Calendar.DAY_OF_YEAR, days);
        return cal.getTimeInMillis();
    }

    private String formatDateKey(long ms) {
        Calendar cal = Calendar.getInstance();
        cal.setTimeInMillis(ms);
        int y = cal.get(Calendar.YEAR);
        int m = cal.get(Calendar.MONTH) + 1;
        int d = cal.get(Calendar.DAY_OF_MONTH);
        return String.format(Locale.US, "%04d-%02d-%02d", y, m, d);
    }

    /**
     * Resolves display label gracefully under Android 11+ package visibility restrictions
     * without requesting QUERY_ALL_PACKAGES. Falls back to readable package segment if hidden.
     */
    private String resolveAppLabel(PackageManager pm, String pkg) {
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

    private String prettifyPackageName(String pkg) {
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
}
