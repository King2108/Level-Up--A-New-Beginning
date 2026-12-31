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
        Context ctx = getContext();
        BackgroundNotifications.ensureChannels(ctx);
        BackgroundScheduler.ensureHousekeepingWork(ctx);
    }

    @PluginMethod
    public void syncTaskAlarms(PluginCall call) {
        Context ctx = getContext();
        String alarmsJson = call.getString("alarmsJson", "[]");
        try {
            JSONArray arr = new JSONArray(alarmsJson);
            BackgroundStorage.saveTaskAlarms(ctx, arr);
            BackgroundScheduler.rescheduleTaskAlarms(ctx);
            JSObject res = new JSObject();
            res.put("syncedCount", arr.length());
            call.resolve(res);
        } catch (Exception e) {
            call.reject("Failed to sync task alarms: " + e.getMessage());
        }
    }

    @PluginMethod
    public void syncReminders(PluginCall call) {
        Context ctx = getContext();
        String remindersJson = call.getString("remindersJson", "[]");
        boolean quietEnabled = Boolean.TRUE.equals(call.getBoolean("quietHoursEnabled", true));
        String quietStart = call.getString("quietStart", "22:30");
        String quietEnd = call.getString("quietEnd", "06:30");
        boolean dndOrPaused = Boolean.TRUE.equals(call.getBoolean("dndOrPaused", false));
        try {
            BackgroundStorage.saveQuietConfig(ctx, quietEnabled, quietStart, quietEnd, dndOrPaused);
            JSONArray arr = new JSONArray(remindersJson);
            BackgroundStorage.saveReminders(ctx, arr);
            BackgroundScheduler.rescheduleReminders(ctx);
            JSObject res = new JSObject();
            res.put("scheduledCount", arr.length());
            call.resolve(res);
        } catch (Exception e) {
            call.reject("Failed to sync reminders: " + e.getMessage());
        }
    }

    @PluginMethod
    public void postNativeNotification(PluginCall call) {
        Context ctx = getContext();
        String category = call.getString("category", "reminders");
        String title = call.getString("title", "LEVEL UP");
        String body = call.getString("body", "");
        String route = call.getString("route", "home");
        String dedupeKey = call.getString("dedupeKey", String.valueOf(System.currentTimeMillis()));
        String priorityStr = call.getString("priority", "normal");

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
        boolean posted = BackgroundNotifications.postSimple(ctx, channel, notifId, title, body, route, priority);
        if (posted && dedupeKey != null && !dedupeKey.isEmpty()) {
            BackgroundStorage.markSentKey(ctx, dedupeKey);
        }
        JSObject res = new JSObject();
        res.put("posted", posted);
        call.resolve(res);
    }

    @PluginMethod
    public void configureDisciplineMonitor(PluginCall call) {
        Context ctx = getContext();
        String configJson = call.getString("configJson", "{}");
        try {
            JSONObject cfg = new JSONObject(configJson);
            BackgroundStorage.saveDisciplineConfig(ctx, cfg);
            BackgroundScheduler.syncDisciplineTick(ctx);
            JSObject res = new JSObject();
            res.put("enabled", BackgroundStorage.isDisciplineMonitorEnabled(ctx));
            call.resolve(res);
        } catch (Exception e) {
            call.reject("Invalid discipline config: " + e.getMessage());
        }
    }

    @PluginMethod
    public void registerPendingAiJobs(PluginCall call) {
        Context ctx = getContext();
        String apiBase = call.getString("apiBaseUrl", "");
        String clientId = call.getString("clientId", "");
        String idToken = call.getString("idToken", "");
        boolean notifyAllowed = Boolean.TRUE.equals(call.getBoolean("notifyAllowed", true));
        JSArray jobIds = call.getArray("jobIds");

        BackgroundStorage.saveAiAuthAndBase(ctx, apiBase, clientId, idToken, notifyAllowed);
        if (jobIds != null) {
            for (int i = 0; i < jobIds.length(); i++) {
                try {
                    String id = jobIds.getString(i);
                    BackgroundStorage.addPendingAiJob(ctx, id);
                } catch (Exception ignored) {
                }
            }
        }
        BackgroundScheduler.syncAiPollSchedule(ctx);
        JSObject res = new JSObject();
        res.put("pendingCount", BackgroundStorage.getPendingAiJobs(ctx).length());
        call.resolve(res);
    }

    @PluginMethod
    public void clearPendingAiJobs(PluginCall call) {
        Context ctx = getContext();
        JSArray jobIds = call.getArray("jobIds");
        if (jobIds == null || jobIds.length() == 0) {
            BackgroundStorage.savePendingAiJobs(ctx, new JSONArray());
        } else {
            for (int i = 0; i < jobIds.length(); i++) {
                try {
                    BackgroundStorage.removePendingAiJob(ctx, jobIds.getString(i));
                } catch (Exception ignored) {
                }
            }
        }
        BackgroundScheduler.syncAiPollSchedule(ctx);
        JSObject res = new JSObject();
        res.put("pendingCount", BackgroundStorage.getPendingAiJobs(ctx).length());
        call.resolve(res);
    }

    @PluginMethod
    public void saveCloudSyncSession(PluginCall call) {
        Context ctx = getContext();
        BackgroundStorage.saveCloudSyncSession(
                ctx,
                call.getString("uid", ""),
                call.getString("projectId", ""),
                call.getString("databaseId", "(default)"),
                call.getString("apiKey", ""),
                call.getString("idToken", ""),
                call.getString("refreshToken", "")
        );
        JSObject res = new JSObject();
        res.put("saved", true);
        call.resolve(res);
    }

    @PluginMethod
    public void clearCloudSyncSession(PluginCall call) {
        BackgroundStorage.clearCloudSyncSession(getContext());
        JSObject res = new JSObject();
        res.put("cleared", true);
        call.resolve(res);
    }

    @PluginMethod
    public void queuePendingBackup(PluginCall call) {
        Context ctx = getContext();
        String payloadJson = call.getString("payloadJson", "");
        String clientUpdatedAt = call.getString("clientUpdatedAt", "");
        String deviceId = call.getString("deviceId", "android");
        int version = call.getInt("version", 1);
        String summary = call.getString("summary", "");
        boolean saved = BackgroundStorage.writePendingBackupFile(
                ctx, payloadJson, clientUpdatedAt, deviceId, version, summary
        );
        if (saved) {
            BackgroundScheduler.enqueueCloudSync(ctx);
        }
        JSObject res = new JSObject();
        res.put("queued", saved);
        call.resolve(res);
    }

    @PluginMethod
    public void clearPendingBackup(PluginCall call) {
        BackgroundStorage.clearPendingBackupFile(getContext());
        JSObject res = new JSObject();
        res.put("cleared", true);
        call.resolve(res);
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
        Context ctx = getContext();
        JSObject res = new JSObject();
        res.put("taskAlarmCount", BackgroundStorage.getTaskAlarms(ctx).length());
        res.put("reminderCount", BackgroundStorage.getReminders(ctx).length());
        res.put("disciplineMonitorEnabled", BackgroundStorage.isDisciplineMonitorEnabled(ctx));
        res.put("pendingAiJobCount", BackgroundStorage.getPendingAiJobs(ctx).length());
        res.put("cloudSyncPending", BackgroundStorage.isSyncPending(ctx));
        res.put("cloudSyncLastOkMs", BackgroundStorage.getSyncLastOkMs(ctx));
        res.put("cloudSyncLastError", BackgroundStorage.getSyncLastError(ctx));
        res.put("pauseAccessibilityEnabled", isPauseServiceEnabled(ctx));
        call.resolve(res);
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
        String date = call.getString("date", "");
        int done = call.getInt("done", 0);
        int left = call.getInt("left", 0);
        int streak = call.getInt("streak", 0);
        int water = call.getInt("water", 0);
        LevelUpWidgetProvider.saveSnapshot(getContext(), date, done, left, streak, water);
        JSObject res = new JSObject();
        res.put("updated", true);
        call.resolve(res);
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
