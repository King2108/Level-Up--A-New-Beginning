package app.levelup.ecosystem.usage;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONObject;

/**
 * Genuine, consent-gated Android UsageStatsManager integration for LEVEL UP Wellbeing.
 *
 * Security & honesty guarantees:
 * - Reads ONLY after explicit user grant of Android Usage Access (PACKAGE_USAGE_STATS).
 * - Never requests QUERY_ALL_PACKAGES, Accessibility Services, Device Admin, or Overlay.
 * - Clearly marks metrics as accumulated app foreground time (screenOnTimeExact: false),
 *   because UsageStatsManager does not guarantee exact hardware screen-on duration across OEMs.
 * - Runs all UsageStatsManager queries on a background thread via getBridge().execute(...).
 * - Supports opt-in background monitoring via AlarmManager + WorkManager so Wellbeing alerts
 *   continue firing reliably even when LEVEL UP is closed (especially with unrestricted battery).
 */
@CapacitorPlugin(name = "LevelUpUsageStats")
public class LevelUpUsageStatsPlugin extends Plugin {
    private static volatile boolean pendingOpenWellbeingInMemory = false;

    public static void markOpenWellbeingFromIntent(Intent intent) {
        if (intent == null) return;
        if (intent.getBooleanExtra(WellbeingMonitorNotifications.EXTRA_OPEN_WELLBEING, false)) {
            pendingOpenWellbeingInMemory = true;
            intent.removeExtra(WellbeingMonitorNotifications.EXTRA_OPEN_WELLBEING);
        }
    }

    @PluginMethod
    public void consumeOpenWellbeingFlag(PluginCall call) {
        boolean shouldOpen = pendingOpenWellbeingInMemory
                || WellbeingMonitorStorage.consumePendingOpenWellbeing(getContext());
        pendingOpenWellbeingInMemory = false;
        JSObject out = new JSObject();
        out.put("open", shouldOpen);
        call.resolve(out);
    }

    @PluginMethod
    public void getPermissionStatus(PluginCall call) {
        Context ctx = getContext();
        UsageStatsReader.AppOpsResult ops = UsageStatsReader.inspectAppOps(ctx);
        JSObject out = new JSObject();
        out.put("supported", true);
        out.put("platform", "android");
        out.put("sdkInt", Build.VERSION.SDK_INT);
        out.put("granted", ops.granted);
        out.put("appOpsMode", ops.modeLabel);
        out.put("batteryUnrestricted", isBatteryUnrestricted(ctx));
        out.put(
                "note",
                ops.granted
                        ? "Android Usage Access is granted. LEVEL UP reads accumulated app foreground durations locally on this device."
                        : "Usage Access is not granted. Enable it in Android Settings only if you want real app foreground usage insights."
        );
        call.resolve(out);
    }

    @PluginMethod
    public void configureBackgroundMonitor(PluginCall call) {
        Context ctx = getContext();
        boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", false));
        boolean notificationsEnabled = Boolean.TRUE.equals(call.getBoolean("notificationsEnabled", true));
        int dailyTargetMin = call.getInt("dailyTargetMin", 240);
        int checkIntervalMin = call.getInt("checkIntervalMin", 15);
        String eveningWindDownStart = call.getString("eveningWindDownStart", "22:00");
        boolean quietHoursEnabled = Boolean.TRUE.equals(call.getBoolean("quietHoursEnabled", true));
        String quietStart = call.getString("quietStart", "22:30");
        String quietEnd = call.getString("quietEnd", "06:30");
        JSONObject perAppGoals = call.getObject("perAppGoalsMin", new JSObject());
        JSONObject appLabels = call.getObject("appLabels", new JSObject());

        UsageStatsReader.AppOpsResult ops = UsageStatsReader.inspectAppOps(ctx);
        boolean active = enabled && ops.granted;

        WellbeingMonitorStorage.saveConfig(
                ctx,
                active,
                notificationsEnabled,
                dailyTargetMin,
                checkIntervalMin,
                eveningWindDownStart,
                quietHoursEnabled,
                quietStart,
                quietEnd,
                perAppGoals,
                appLabels
        );

        WellbeingMonitorScheduler.syncSchedule(ctx);

        call.resolve(buildBackgroundStatus(ctx));
    }

    @PluginMethod
    public void getBackgroundMonitorStatus(PluginCall call) {
        call.resolve(buildBackgroundStatus(getContext()));
    }

    @PluginMethod
    public void runBackgroundCheckNow(PluginCall call) {
        Context ctx = getContext();
        getBridge().execute(() -> {
            try {
                WellbeingMonitorEngine.EvalResult res = WellbeingMonitorEngine.evaluateAndNotify(ctx);
                if (WellbeingMonitorStorage.isEnabled(ctx)) {
                    WellbeingMonitorScheduler.scheduleNextAlarm(
                            ctx,
                            WellbeingMonitorStorage.getCheckIntervalMin(ctx)
                    );
                }
                JSObject out = buildBackgroundStatus(ctx);
                out.put("ran", res.ran);
                out.put("reason", res.reason);
                out.put("todayTotalMs", res.todayTotalMs);
                out.put("alertsSent", res.alertsSent);
                call.resolve(out);
            } catch (Exception ex) {
                call.reject("Background wellbeing check failed: " + ex.getMessage(), "check_failed");
            }
        });
    }

    @PluginMethod
    public void requestIgnoreBatteryOptimizations(PluginCall call) {
        Context ctx = getContext();
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M || isBatteryUnrestricted(ctx)) {
            JSObject out = new JSObject();
            out.put("opened", false);
            out.put("alreadyUnrestricted", true);
            out.put("target", "already_unrestricted");
            out.put("note", "Battery optimization is already set to unrestricted for LEVEL UP.");
            call.resolve(out);
            return;
        }

        boolean opened = false;
        String target = "unavailable";
        try {
            Intent direct = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS);
            direct.setData(Uri.parse("package:" + ctx.getPackageName()));
            direct.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(direct);
            opened = true;
            target = "request_dialog";
        } catch (Exception ignored) {
            opened = false;
        }

        if (!opened) {
            try {
                Intent list = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
                list.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(list);
                opened = true;
                target = "optimization_list";
            } catch (Exception ignored) {
                opened = false;
            }
        }

        if (!opened) {
            try {
                Intent info = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                info.setData(Uri.parse("package:" + ctx.getPackageName()));
                info.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(info);
                opened = true;
                target = "app_info_fallback";
            } catch (Exception ignored) {
                opened = false;
            }
        }

        JSObject out = new JSObject();
        out.put("opened", opened);
        out.put("alreadyUnrestricted", false);
        out.put("target", target);
        out.put(
                "note",
                opened
                        ? "Opened Android battery restriction setting. Choose Unrestricted / Allow so background wellbeing alerts stay reliable."
                        : "Could not open battery optimization settings on this device."
        );
        call.resolve(out);
    }

    @PluginMethod
    public void openUsageAccessSettings(PluginCall call) {
        Context ctx = getContext();
        boolean opened = false;
        String target = "usage_access";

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
        UsageStatsReader.AppOpsResult ops = UsageStatsReader.inspectAppOps(ctx);
        if (!ops.granted) {
            call.reject("Usage Access permission is not granted.", "permission_required");
            return;
        }

        int requestedDays = call.getInt("days", UsageStatsReader.DEFAULT_RANGE_DAYS);
        final int rangeDays = Math.max(1, Math.min(UsageStatsReader.MAX_RANGE_DAYS, requestedDays));

        getBridge().execute(() -> {
            try {
                UsageStatsReader.UsageSummary summary = UsageStatsReader.querySummary(ctx, rangeDays);

                JSArray appsJson = new JSArray();
                for (UsageStatsReader.AppAccum a : summary.apps) {
                    JSObject item = new JSObject();
                    item.put("packageName", a.packageName);
                    item.put("label", a.label);
                    item.put("totalForegroundMs", a.totalForegroundMs);
                    item.put("todayForegroundMs", a.todayForegroundMs);
                    item.put("launchCount", a.launchCount);
                    item.put("todayLaunchCount", a.todayLaunchCount);
                    item.put("lastTimeUsed", a.lastTimeUsed);
                    item.put("isSelf", a.isSelf);
                    appsJson.put(item);
                }

                JSArray dailyJson = new JSArray();
                for (UsageStatsReader.DayTotal day : summary.dailyTotals) {
                    JSObject obj = new JSObject();
                    obj.put("date", day.date);
                    obj.put("totalForegroundMs", day.totalForegroundMs);
                    obj.put("launchCount", day.launchCount);
                    dailyJson.put(obj);
                }

                JSArray hourlyJson = new JSArray();
                for (int h = 0; h < 24; h++) {
                    hourlyJson.put(summary.hourlyTodayMs[h]);
                }

                JSObject result = new JSObject();
                result.put("collectedAt", summary.collectedAt);
                result.put("rangeDays", summary.rangeDays);
                result.put("dataSource", summary.dataSource);
                result.put("launchCountSource", summary.launchCountSource);
                result.put("screenOnTimeExact", false);
                result.put("todayTotalForegroundMs", summary.todayTotalForegroundMs);
                result.put("todayLaunchCount", summary.todayLaunchCount);
                result.put("todaySwitchCount", summary.todaySwitchCount);
                result.put("todayLateNightMs", summary.todayLateNightMs);
                result.put("dailyTotals", dailyJson);
                result.put("hourlyTodayMs", hourlyJson);
                result.put("apps", appsJson);
                result.put(
                        "disclaimer",
                        "Accumulated app foreground time measured by Android UsageStatsManager. It is not exact hardware screen-on time."
                );

                // Keep last check timestamp fresh when queried directly inside app
                WellbeingMonitorStorage.recordCheckResult(ctx, summary.collectedAt, summary.todayTotalForegroundMs);

                call.resolve(result);
            } catch (SecurityException se) {
                call.reject("Usage Access permission was revoked.", "permission_required");
            } catch (Exception ex) {
                call.reject("Failed to read Android usage statistics: " + ex.getMessage(), "query_failed");
            }
        });
    }

    private JSObject buildBackgroundStatus(Context ctx) {
        UsageStatsReader.AppOpsResult ops = UsageStatsReader.inspectAppOps(ctx);
        boolean enabled = WellbeingMonitorStorage.isEnabled(ctx);
        boolean notifGranted = WellbeingMonitorNotifications.hasNotificationPermission(ctx);
        boolean batteryUnrestricted = isBatteryUnrestricted(ctx);
        JSObject out = new JSObject();
        out.put("supported", true);
        out.put("enabled", enabled);
        out.put("active", enabled && ops.granted);
        out.put("usageGranted", ops.granted);
        out.put("notificationsGranted", notifGranted);
        out.put("batteryUnrestricted", batteryUnrestricted);
        out.put("intervalMin", WellbeingMonitorStorage.getCheckIntervalMin(ctx));
        out.put("lastCheckMs", WellbeingMonitorStorage.getLastCheckMs(ctx));
        out.put("lastTodayMs", WellbeingMonitorStorage.getLastTodayMs(ctx));
        out.put("lastAlertMs", WellbeingMonitorStorage.getLastAlertMs(ctx));
        out.put("lastAlertTitle", WellbeingMonitorStorage.getLastAlertTitle(ctx));
        return out;
    }

    private boolean isBatteryUnrestricted(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return true;
        try {
            PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
            return pm != null && pm.isIgnoringBatteryOptimizations(ctx.getPackageName());
        } catch (Exception ignored) {
            return false;
        }
    }
}
