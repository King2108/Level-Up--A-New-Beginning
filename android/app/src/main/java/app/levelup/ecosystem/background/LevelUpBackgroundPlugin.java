package app.levelup.ecosystem.background;

import android.content.Context;
import android.content.Intent;
import android.provider.Settings;
import android.text.TextUtils;
import androidx.core.app.NotificationCompat;
import app.levelup.ecosystem.discipline.PauseOverlayAccessibilityService;
import app.levelup.ecosystem.widget.LevelUpWidgetProvider;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Capacitor bridge exposing LEVEL UP's native Android background execution engine:
 * - Regular task alarms (AlarmManager exact/allow-while-idle)
 * - Smart reminder scheduling (daily brief, overdue, streak, study, reading, reports)
 * - Native notification delivery (achievements & foreground alerts)
 * - Discipline UsageStats monitoring (restricted windows, daily limits, reopen alerts)
 * - Pending AI job background polling
 * - Offline cloud backup sync queue (Firestore REST + Keystore-encrypted session)
 */
@CapacitorPlugin(name = "LevelUpBackground")
public class LevelUpBackgroundPlugin extends Plugin {
    private static final ExecutorService PLUGIN_EXECUTOR = Executors.newSingleThreadExecutor(r -> {
        Thread t = new Thread(r, "LevelUp-BgPlugin");
        t.setPriority(Thread.NORM_PRIORITY);
        return t;
    });

    public static void markOpenRouteFromIntent(Intent intent, Context ctx) {
        if (intent == null) return;
        String route = intent.getStringExtra(BackgroundConstants.EXTRA_OPEN_ROUTE);
        if (route != null && !route.trim().isEmpty()) {
            BackgroundStorage.setPendingOpenRoute(ctx, route.trim());
            intent.removeExtra(BackgroundConstants.EXTRA_OPEN_ROUTE);
        }
    }

    @Override
    public void load() {
        super.load();
        final Context appCtx = getContext().getApplicationContext();
        PLUGIN_EXECUTOR.execute(() -> {
            BackgroundNotifications.ensureChannels(appCtx);
            BackgroundScheduler.ensureHousekeepingWork(appCtx);
        });
    }

    @PluginMethod
    public void syncTaskAlarms(PluginCall call) {
        final Context appCtx = getContext().getApplicationContext();
        final String alarmsJson = call.getString("alarmsJson", "[]");
        PLUGIN_EXECUTOR.execute(() -> {
            try {
                JSONArray arr = new JSONArray(alarmsJson);
                if (BackgroundStorage.saveTaskAlarmsIfChanged(appCtx, arr.toString())) {
                    BackgroundScheduler.rescheduleTaskAlarms(appCtx);
                }
                JSObject res = new JSObject();
                res.put("syncedCount", arr.length());
                call.resolve(res);
            } catch (Exception e) {
                call.reject("Failed to sync task alarms: " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void syncReminders(PluginCall call) {
        final Context appCtx = getContext().getApplicationContext();
        final String remindersJson = call.getString("remindersJson", "[]");
        final boolean quietEnabled = Boolean.TRUE.equals(call.getBoolean("quietHoursEnabled", true));
        final String quietStart = call.getString("quietStart", "22:30");
        final String quietEnd = call.getString("quietEnd", "06:30");
        final boolean dndOrPaused = Boolean.TRUE.equals(call.getBoolean("dndOrPaused", false));
        PLUGIN_EXECUTOR.execute(() -> {
            try {
                BackgroundStorage.saveQuietConfigIfChanged(appCtx, quietEnabled, quietStart, quietEnd, dndOrPaused);
                JSONArray arr = new JSONArray(remindersJson);
                if (BackgroundStorage.saveRemindersIfChanged(appCtx, arr.toString())) {
                    BackgroundScheduler.rescheduleReminders(appCtx);
                }
                JSObject res = new JSObject();
                res.put("scheduledCount", arr.length());
                call.resolve(res);
            } catch (Exception e) {
                call.reject("Failed to sync reminders: " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void postNativeNotification(PluginCall call) {
        final Context appCtx = getContext().getApplicationContext();
        final String category = call.getString("category", "reminders");
        final String title = call.getString("title", "LEVEL UP");
        final String body = call.getString("body", "");
        final String route = call.getString("route", "home");
        final String dedupeKey = call.getString("dedupeKey", String.valueOf(System.currentTimeMillis()));
        final String priorityStr = call.getString("priority", "normal");

        PLUGIN_EXECUTOR.execute(() -> {
            String channel = BackgroundConstants.CHANNEL_REMINDERS;
            int base = BackgroundConstants.NOTIF_REMINDER_BASE;
            int priority = "high".equals(priorityStr) ? NotificationCompat.PRIORITY_HIGH : NotificationCompat.PRIORITY_DEFAULT;

            if ("achievements".equals(category)) {
                channel = BackgroundConstants.CHANNEL_ACHIEVEMENTS;
                base = BackgroundConstants.NOTIF_ACHIEVEMENT_BASE;
            } else if ("discipline".equals(category)) {
                channel = BackgroundConstants.CHANNEL_DISCIPLINE;
                base = BackgroundConstants.NOTIF_DISCIPLINE_BASE;
                priority = NotificationCompat.PRIORITY_HIGH;
            } else if ("ai".equals(category)) {
                channel = BackgroundConstants.CHANNEL_AI_ALERTS;
                base = BackgroundConstants.NOTIF_AI_BASE;
                priority = NotificationCompat.PRIORITY_HIGH;
            }

            int notifId = BackgroundConstants.safeStableCode(base, dedupeKey, 900);
            boolean posted = BackgroundNotifications.postSimple(appCtx, channel, notifId, title, body, route, priority);
            if (posted && dedupeKey != null && !dedupeKey.isEmpty()) {
                BackgroundStorage.markSentKey(appCtx, dedupeKey);
            }
            JSObject res = new JSObject();
            res.put("posted", posted);
            call.resolve(res);
        });
    }

    @PluginMethod
    public void configureDisciplineMonitor(PluginCall call) {
        final Context appCtx = getContext().getApplicationContext();
        final String configJson = call.getString("configJson", "{}");
        PLUGIN_EXECUTOR.execute(() -> {
            try {
                if (BackgroundStorage.saveDisciplineConfigIfChanged(appCtx, configJson)) {
                    BackgroundScheduler.syncDisciplineTick(appCtx);
                }
                JSObject res = new JSObject();
                res.put("enabled", BackgroundStorage.isDisciplineMonitorEnabled(appCtx));
                call.resolve(res);
            } catch (Exception e) {
                call.reject("Invalid discipline config: " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void registerPendingAiJobs(PluginCall call) {
        final Context appCtx = getContext().getApplicationContext();
        final String apiBase = call.getString("apiBaseUrl", "");
        final String clientId = call.getString("clientId", "");
        final String idToken = call.getString("idToken", "");
        final boolean notifyAllowed = Boolean.TRUE.equals(call.getBoolean("notifyAllowed", true));
        final JSArray jobIds = call.getArray("jobIds");

        PLUGIN_EXECUTOR.execute(() -> {
            BackgroundStorage.saveAiAuthAndBase(appCtx, apiBase, clientId, idToken, notifyAllowed);
            if (jobIds != null) {
                for (int i = 0; i < jobIds.length(); i++) {
                    try {
                        String id = jobIds.getString(i);
                        BackgroundStorage.addPendingAiJob(appCtx, id);
                    } catch (Exception ignored) {
                    }
                }
            }
            BackgroundScheduler.syncAiPollSchedule(appCtx);
            JSObject res = new JSObject();
            res.put("pendingCount", BackgroundStorage.getPendingAiJobs(appCtx).length());
            call.resolve(res);
        });
    }

    @PluginMethod
    public void clearPendingAiJobs(PluginCall call) {
        final Context appCtx = getContext().getApplicationContext();
        final JSArray jobIds = call.getArray("jobIds");
        PLUGIN_EXECUTOR.execute(() -> {
            if (jobIds == null || jobIds.length() == 0) {
                BackgroundStorage.savePendingAiJobs(appCtx, new JSONArray());
            } else {
                for (int i = 0; i < jobIds.length(); i++) {
                    try {
                        BackgroundStorage.removePendingAiJob(appCtx, jobIds.getString(i));
                    } catch (Exception ignored) {
                    }
                }
            }
            BackgroundScheduler.syncAiPollSchedule(appCtx);
            JSObject res = new JSObject();
            res.put("pendingCount", BackgroundStorage.getPendingAiJobs(appCtx).length());
            call.resolve(res);
        });
    }

    @PluginMethod
    public void saveCloudSyncSession(PluginCall call) {
        final Context appCtx = getContext().getApplicationContext();
        final String uid = call.getString("uid", "");
        final String projectId = call.getString("projectId", "");
        final String databaseId = call.getString("databaseId", "(default)");
        final String apiKey = call.getString("apiKey", "");
        final String idToken = call.getString("idToken", "");
        final String refreshToken = call.getString("refreshToken", "");
        PLUGIN_EXECUTOR.execute(() -> {
            BackgroundStorage.saveCloudSyncSession(
                    appCtx, uid, projectId, databaseId, apiKey, idToken, refreshToken
            );
            JSObject res = new JSObject();
            res.put("saved", true);
            call.resolve(res);
        });
    }

    @PluginMethod
    public void clearCloudSyncSession(PluginCall call) {
        final Context appCtx = getContext().getApplicationContext();
        PLUGIN_EXECUTOR.execute(() -> {
            BackgroundStorage.clearCloudSyncSession(appCtx);
            JSObject res = new JSObject();
            res.put("cleared", true);
            call.resolve(res);
        });
    }

    @PluginMethod
    public void queuePendingBackup(PluginCall call) {
        final Context appCtx = getContext().getApplicationContext();
        final String payloadJson = call.getString("payloadJson", "");
        final String clientUpdatedAt = call.getString("clientUpdatedAt", "");
        final String deviceId = call.getString("deviceId", "android");
        final int version = call.getInt("version", 1);
        final String summary = call.getString("summary", "");
        PLUGIN_EXECUTOR.execute(() -> {
            boolean saved = BackgroundStorage.writePendingBackupFile(
                    appCtx, payloadJson, clientUpdatedAt, deviceId, version, summary
            );
            if (saved) {
                BackgroundScheduler.enqueueCloudSync(appCtx);
            }
            JSObject res = new JSObject();
            res.put("queued", saved);
            call.resolve(res);
        });
    }

    @PluginMethod
    public void clearPendingBackup(PluginCall call) {
        final Context appCtx = getContext().getApplicationContext();
        PLUGIN_EXECUTOR.execute(() -> {
            BackgroundStorage.clearPendingBackupFile(appCtx);
            JSObject res = new JSObject();
            res.put("cleared", true);
            call.resolve(res);
        });
    }

    @PluginMethod
    public void consumePendingOpenRoute(PluginCall call) {
        String route = BackgroundStorage.consumePendingOpenRoute(getContext());
        JSObject res = new JSObject();
        res.put("route", route);
        call.resolve(res);
    }

    @PluginMethod
    public void getBackgroundStatus(PluginCall call) {
        final Context appCtx = getContext().getApplicationContext();
        PLUGIN_EXECUTOR.execute(() -> {
            JSObject res = new JSObject();
            res.put("taskAlarmCount", BackgroundStorage.getTaskAlarms(appCtx).length());
            res.put("reminderCount", BackgroundStorage.getReminders(appCtx).length());
            res.put("disciplineMonitorEnabled", BackgroundStorage.isDisciplineMonitorEnabled(appCtx));
            res.put("pendingAiJobCount", BackgroundStorage.getPendingAiJobs(appCtx).length());
            res.put("cloudSyncPending", BackgroundStorage.isSyncPending(appCtx));
            res.put("cloudSyncLastOkMs", BackgroundStorage.getSyncLastOkMs(appCtx));
            res.put("cloudSyncLastError", BackgroundStorage.getSyncLastError(appCtx));
            res.put("pauseAccessibilityEnabled", isPauseServiceEnabled(appCtx));
            call.resolve(res);
        });
    }

    @PluginMethod
    public void startRestTimer(PluginCall call) {
        int seconds = call.getInt("seconds", 0);
        String exerciseName = call.getString("exerciseName", "");
        RestTimerManager.startOrUpdate(getContext(), seconds, exerciseName);
        JSObject res = new JSObject();
        res.put("started", seconds > 0);
        call.resolve(res);
    }

    @PluginMethod
    public void stopRestTimer(PluginCall call) {
        RestTimerManager.stop(getContext());
        JSObject res = new JSObject();
        res.put("stopped", true);
        call.resolve(res);
    }

    @PluginMethod
    public void updateWidgetSnapshot(PluginCall call) {
        final Context appCtx = getContext().getApplicationContext();
        final String date = call.getString("date", "");
        final int done = call.getInt("done", 0);
        final int left = call.getInt("left", 0);
        final int streak = call.getInt("streak", 0);
        final int water = call.getInt("water", 0);
        PLUGIN_EXECUTOR.execute(() -> {
            LevelUpWidgetProvider.saveSnapshot(appCtx, date, done, left, streak, water);
            JSObject res = new JSObject();
            res.put("updated", true);
            call.resolve(res);
        });
    }

    @PluginMethod
    public void consumeWidgetWaterDelta(PluginCall call) {
        int delta = LevelUpWidgetProvider.consumePendingWaterDelta(getContext());
        JSObject res = new JSObject();
        res.put("delta", delta);
        call.resolve(res);
    }

    @PluginMethod
    public void getPauseOverlayStatus(PluginCall call) {
        Context ctx = getContext();
        JSObject res = new JSObject();
        res.put("accessibilityEnabled", isPauseServiceEnabled(ctx));
        call.resolve(res);
    }

    @PluginMethod
    public void openAccessibilitySettings(PluginCall call) {
        Context ctx = getContext();
        boolean opened = false;
        try {
            Intent intent = new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS);
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            ctx.startActivity(intent);
            opened = true;
        } catch (Exception ignored) {
        }
        JSObject res = new JSObject();
        res.put("opened", opened);
        call.resolve(res);
    }

    private static boolean isPauseServiceEnabled(Context ctx) {
        try {
            String expected = ctx.getPackageName() + "/" + PauseOverlayAccessibilityService.class.getName();
            String enabled = Settings.Secure.getString(
                    ctx.getContentResolver(),
                    Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES
            );
            if (TextUtils.isEmpty(enabled)) return false;
            for (String item : enabled.split(":")) {
                if (expected.equalsIgnoreCase(item)) return true;
            }
        } catch (Exception ignored) {
        }
        return false;
    }
}
