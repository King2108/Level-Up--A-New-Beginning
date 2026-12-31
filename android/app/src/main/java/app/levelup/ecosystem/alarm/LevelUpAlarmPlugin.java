package app.levelup.ecosystem.alarm;

import android.Manifest;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import org.json.JSONArray;
import org.json.JSONObject;

import java.lang.ref.WeakReference;
import java.util.ArrayList;
import java.util.List;

/**
 * Capacitor JS <-> Android bridge for the independent Wake-Up Missions alarm engine.
 */
@CapacitorPlugin(name = "LevelUpAlarm")
public class LevelUpAlarmPlugin extends Plugin {
    private static WeakReference<LevelUpAlarmPlugin> activeInstance = new WeakReference<>(null);
    private MediaPlayer previewPlayer;

    @Override
    public void load() {
        super.load();
        activeInstance = new WeakReference<>(this);
    }

    @Override
    protected void handleOnDestroy() {
        stopPreviewInternal();
        activeInstance = new WeakReference<>(null);
        super.handleOnDestroy();
    }

    public static void onAlarmLaunchIntent(Intent intent) {
        if (intent == null) return;
        String alarmId = intent.getStringExtra(AlarmScheduler.EXTRA_ALARM_ID);
        if (alarmId == null || alarmId.isEmpty()) return;
        LevelUpAlarmPlugin plugin = activeInstance.get();
        if (plugin != null) {
            long triggeredAt = AlarmStorage.getActiveTriggeredMs(plugin.getContext());
            if (triggeredAt <= 0L) triggeredAt = System.currentTimeMillis();
            JSObject payload = new JSObject();
            payload.put("alarmId", alarmId);
            payload.put("triggeredAtMs", triggeredAt);
            payload.put("source", "intent");
            plugin.notifyListeners("wakeUpTriggered", payload, true);
        }
    }

    public static void notifyActiveTrigger(String alarmId, long triggeredAtMs) {
        LevelUpAlarmPlugin plugin = activeInstance.get();
        if (plugin == null || alarmId == null || alarmId.isEmpty()) return;
        JSObject payload = new JSObject();
        payload.put("alarmId", alarmId);
        payload.put("triggeredAtMs", triggeredAtMs > 0L ? triggeredAtMs : System.currentTimeMillis());
        payload.put("source", "service");
        plugin.notifyListeners("wakeUpTriggered", payload, true);
    }

    @PluginMethod
    public void upsertAlarm(PluginCall call) {
        String alarmJson = call.getString("alarmJson", "");
        if (alarmJson == null || alarmJson.isEmpty()) {
            call.reject("alarmJson is required");
            return;
        }
        try {
            JSONObject obj = new JSONObject(alarmJson);
            Context ctx = getContext().getApplicationContext();
            AlarmStorage.upsertAlarm(ctx, obj);
            long nextMs = AlarmScheduler.scheduleAlarm(ctx, obj);
            JSObject out = new JSObject();
            out.put("scheduled", nextMs > 0);
            out.put("nextTriggerAtMs", Math.max(0L, nextMs));
            call.resolve(out);
        } catch (Exception e) {
            call.reject("Failed to save alarm: " + e.getMessage());
        }
    }

    @PluginMethod
    public void deleteAlarm(PluginCall call) {
        String alarmId = call.getString("alarmId", "");
        Context ctx = getContext().getApplicationContext();
        if (alarmId != null && !alarmId.isEmpty()) {
            AlarmScheduler.cancelAlarm(ctx, alarmId);
            AlarmStorage.removeAlarm(ctx, alarmId);
        }
        JSObject out = new JSObject();
        out.put("deleted", true);
        call.resolve(out);
    }

    @PluginMethod
    public void syncAllAlarms(PluginCall call) {
        String alarmsJson = call.getString("alarmsJson", "[]");
        try {
            JSONArray arr = new JSONArray(alarmsJson != null ? alarmsJson : "[]");
            Context ctx = getContext().getApplicationContext();
            List<JSONObject> oldAlarms = AlarmStorage.loadAlarms(ctx);
            for (JSONObject old : oldAlarms) {
                AlarmScheduler.cancelAlarm(ctx, old.optString("id", ""));
            }
            List<JSONObject> next = new ArrayList<>();
            for (int i = 0; i < arr.length(); i++) {
                JSONObject obj = arr.optJSONObject(i);
                if (obj != null && obj.has("id")) next.add(obj);
            }
            AlarmStorage.saveAlarms(ctx, next);
            int synced = AlarmScheduler.rescheduleAll(ctx);
            JSObject out = new JSObject();
            out.put("syncedCount", synced);
            call.resolve(out);
        } catch (Exception e) {
            call.reject("Failed to sync alarms: " + e.getMessage());
        }
    }

    @PluginMethod
    public void getActiveTrigger(PluginCall call) {
        Context ctx = getContext().getApplicationContext();
        String activeId = AlarmStorage.getActiveAlarmId(ctx);
        String state = AlarmStorage.getActiveState(ctx);
        long triggeredAtMs = AlarmStorage.getActiveTriggeredMs(ctx);

        if (activeId.isEmpty() && getActivity() != null && getActivity().getIntent() != null) {
            String fromIntent = getActivity().getIntent().getStringExtra(AlarmScheduler.EXTRA_ALARM_ID);
            if (fromIntent != null && !fromIntent.isEmpty()) {
                activeId = fromIntent;
                triggeredAtMs = System.currentTimeMillis();
                state = "ringing";
            }
        }

        boolean isActive = !activeId.isEmpty()
                && ("triggered".equals(state) || "ringing".equals(state)
                || "mission_ready".equals(state) || "mission_in_progress".equals(state));

        JSObject out = new JSObject();
        out.put("active", isActive);
        if (isActive) {
            out.put("alarmId", activeId);
            out.put("triggeredAtMs", triggeredAtMs);
            out.put("state", state);
        }
        call.resolve(out);
    }

    @PluginMethod
    public void setAlarmState(PluginCall call) {
        String state = call.getString("state", "");
        Context ctx = getContext().getApplicationContext();
        if (state != null && !state.isEmpty()) {
            AlarmStorage.setActiveState(ctx, state);
            if ("mission_completed".equals(state) || "emergency_dismissal".equals(state) || "cancelled".equals(state)) {
                AlarmStorage.clearActiveTrigger(ctx);
                AlarmForegroundService.stopAlarmRinging(ctx);
            }
        }
        JSObject out = new JSObject();
        out.put("ok", true);
        call.resolve(out);
    }

    @PluginMethod
    public void stopRinging(PluginCall call) {
        Context ctx = getContext().getApplicationContext();
        AlarmForegroundService.stopAlarmRinging(ctx);
        AlarmStorage.clearActiveTrigger(ctx);
        JSObject out = new JSObject();
        out.put("stopped", true);
        call.resolve(out);
    }

    @PluginMethod
    public void previewSound(PluginCall call) {
        stopPreviewInternal();
        String soundUriStr = call.getString("soundUri", "");
        int volumePct = call.getInt("volumePct", 80);
        try {
            Uri uri = (soundUriStr != null && !soundUriStr.isEmpty())
                    ? Uri.parse(soundUriStr)
                    : RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
            if (uri == null) {
                uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
            }
            if (uri == null) {
                JSObject out = new JSObject();
                out.put("playing", false);
                call.resolve(out);
                return;
            }
            previewPlayer = new MediaPlayer();
            previewPlayer.setDataSource(getContext(), uri);
            previewPlayer.setAudioAttributes(
                    new AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_ALARM)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                            .build()
            );
            float vol = Math.min(1.0f, Math.max(0.15f, volumePct / 100f));
            previewPlayer.setVolume(vol, vol);
            previewPlayer.setOnCompletionListener(mp -> stopPreviewInternal());
            previewPlayer.prepare();
            previewPlayer.start();
            JSObject out = new JSObject();
            out.put("playing", true);
            call.resolve(out);
        } catch (Exception e) {
            stopPreviewInternal();
            JSObject out = new JSObject();
            out.put("playing", false);
            call.resolve(out);
        }
    }

    @PluginMethod
    public void stopPreview(PluginCall call) {
        stopPreviewInternal();
        JSObject out = new JSObject();
        out.put("stopped", true);
        call.resolve(out);
    }

    @PluginMethod
    public void checkAlarmPermissions(PluginCall call) {
        Context ctx = getContext().getApplicationContext();
        boolean exactOk = AlarmScheduler.canScheduleExactAlarms(ctx);
        boolean notifOk = NotificationManagerCompat.from(ctx).areNotificationsEnabled()
                && (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU
                || ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED);
        boolean camOk = ContextCompat.checkSelfPermission(ctx, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED;
        boolean fsiOk = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            fsiOk = nm == null || nm.canUseFullScreenIntent();
        }

        JSObject out = new JSObject();
        out.put("supported", true);
        out.put("canScheduleExactAlarms", exactOk);
        out.put("notificationsGranted", notifOk);
        out.put("cameraGranted", camOk);
        out.put("fullScreenIntentGranted", fsiOk);
        call.resolve(out);
    }

    @PluginMethod
    public void openExactAlarmSettings(PluginCall call) {
        boolean opened = false;
        try {
            Context ctx = getContext();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                Intent i = new Intent(
                        Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,
                        Uri.parse("package:" + ctx.getPackageName())
                );
                i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                ctx.startActivity(i);
                opened = true;
            }
        } catch (Exception ignored) {
        }
        JSObject out = new JSObject();
        out.put("opened", opened);
        call.resolve(out);
    }

    @PluginMethod
    public void getAvailableAlarmSounds(PluginCall call) {
        JSArray arr = new JSArray();
        RingtoneManager mgr = new RingtoneManager(getContext());
        mgr.setType(RingtoneManager.TYPE_ALARM);
        Cursor cursor = null;
        try {
            cursor = mgr.getCursor();
            int count = 0;
            while (cursor != null && cursor.moveToNext() && count < 25) {
                String title = cursor.getString(RingtoneManager.TITLE_COLUMN_INDEX);
                Uri uri = mgr.getRingtoneUri(cursor.getPosition());
                if (title != null && uri != null) {
                    JSObject item = new JSObject();
                    item.put("id", "sys_" + cursor.getPosition());
                    item.put("title", title);
                    item.put("uri", uri.toString());
                    arr.put(item);
                    count++;
                }
            }
        } catch (Exception ignored) {
        } finally {
            if (cursor != null) {
                try {
                    cursor.close();
                } catch (Exception ignored) {
                }
            }
        }
        JSObject out = new JSObject();
        out.put("sounds", arr);
        call.resolve(out);
    }

    private void stopPreviewInternal() {
        if (previewPlayer != null) {
            try {
                if (previewPlayer.isPlaying()) previewPlayer.stop();
            } catch (Exception ignored) {
            }
            try {
                previewPlayer.release();
            } catch (Exception ignored) {
            }
            previewPlayer = null;
        }
    }
}
