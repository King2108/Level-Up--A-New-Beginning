package app.levelup.ecosystem.alarm;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * Persistent device-protected alarm store for Wake-Up Missions so alarms survive
 * app kills, device restarts (including Direct Boot), package updates, and time changes.
 */
public final class AlarmStorage {
    private static final String PREFS_NAME = "levelup_wakeup_alarms_v1";
    private static final String KEY_ALARMS_JSON = "alarms_json";
    private static final String KEY_ACTIVE_ALARM_ID = "active_alarm_id";
    private static final String KEY_ACTIVE_TRIGGERED_MS = "active_triggered_ms";
    private static final String KEY_ACTIVE_STATE = "active_state";
    private static final String KEY_LAST_TRIGGERED_MAP = "last_triggered_map";

    private AlarmStorage() {}

    public static SharedPreferences prefs(Context context) {
        Context storageCtx = context.getApplicationContext();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
            storageCtx = storageCtx.createDeviceProtectedStorageContext();
        }
        return storageCtx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    public static synchronized List<JSONObject> loadAlarms(Context context) {
        List<JSONObject> out = new ArrayList<>();
        try {
            String raw = prefs(context).getString(KEY_ALARMS_JSON, "[]");
            JSONArray arr = new JSONArray(raw != null ? raw : "[]");
            for (int i = 0; i < arr.length(); i++) {
                JSONObject obj = arr.optJSONObject(i);
                if (obj != null && obj.has("id")) {
                    out.add(obj);
                }
            }
        } catch (Exception ignored) {
        }
        return out;
    }

    public static synchronized void saveAlarms(Context context, List<JSONObject> alarms) {
        JSONArray arr = new JSONArray();
        for (JSONObject obj : alarms) {
            if (obj != null) arr.put(obj);
        }
        prefs(context).edit().putString(KEY_ALARMS_JSON, arr.toString()).commit();
    }

    public static synchronized void upsertAlarm(Context context, JSONObject alarmObj) {
        if (alarmObj == null) return;
        String id = alarmObj.optString("id", "");
        if (id.isEmpty()) return;
        List<JSONObject> current = loadAlarms(context);
        List<JSONObject> next = new ArrayList<>();
        boolean replaced = false;
        for (JSONObject item : current) {
            if (id.equals(item.optString("id", ""))) {
                next.add(alarmObj);
                replaced = true;
            } else {
                next.add(item);
            }
        }
        if (!replaced) next.add(alarmObj);
        saveAlarms(context, next);
    }

    public static synchronized void removeAlarm(Context context, String alarmId) {
        if (alarmId == null || alarmId.isEmpty()) return;
        List<JSONObject> current = loadAlarms(context);
        List<JSONObject> next = new ArrayList<>();
        for (JSONObject item : current) {
            if (!alarmId.equals(item.optString("id", ""))) {
                next.add(item);
            }
        }
        saveAlarms(context, next);
    }

    public static synchronized JSONObject findAlarmById(Context context, String alarmId) {
        if (alarmId == null || alarmId.isEmpty()) return null;
        for (JSONObject obj : loadAlarms(context)) {
            if (alarmId.equals(obj.optString("id", ""))) {
                return obj;
            }
        }
        return null;
    }

    public static synchronized void setActiveTrigger(Context context, String alarmId, long triggeredAtMs, String state) {
        prefs(context).edit()
                .putString(KEY_ACTIVE_ALARM_ID, alarmId != null ? alarmId : "")
                .putLong(KEY_ACTIVE_TRIGGERED_MS, triggeredAtMs)
                .putString(KEY_ACTIVE_STATE, state != null ? state : "ringing")
                .commit();
    }

    public static synchronized void setActiveState(Context context, String state) {
        prefs(context).edit().putString(KEY_ACTIVE_STATE, state != null ? state : "idle").commit();
    }

    public static synchronized void clearActiveTrigger(Context context) {
        prefs(context).edit()
                .remove(KEY_ACTIVE_ALARM_ID)
                .remove(KEY_ACTIVE_TRIGGERED_MS)
                .putString(KEY_ACTIVE_STATE, "idle")
                .commit();
    }

    public static synchronized String getActiveAlarmId(Context context) {
        String id = prefs(context).getString(KEY_ACTIVE_ALARM_ID, "");
        return id != null ? id : "";
    }

    public static synchronized long getActiveTriggeredMs(Context context) {
        return prefs(context).getLong(KEY_ACTIVE_TRIGGERED_MS, 0L);
    }

    public static synchronized String getActiveState(Context context) {
        String s = prefs(context).getString(KEY_ACTIVE_STATE, "idle");
        return s != null ? s : "idle";
    }

    public static synchronized String currentMinuteTriggerKey(long timeMs) {
        SimpleDateFormat fmt = new SimpleDateFormat("yyyy-MM-dd_HH:mm", Locale.US);
        return fmt.format(timeMs);
    }

    public static synchronized boolean markTriggeredIfFresh(Context context, String alarmId, String triggerKey) {
        if (alarmId == null || alarmId.isEmpty() || triggerKey == null || triggerKey.isEmpty()) {
            return false;
        }
        try {
            String raw = prefs(context).getString(KEY_LAST_TRIGGERED_MAP, "{}");
            JSONObject map = new JSONObject(raw != null ? raw : "{}");
            String prev = map.optString(alarmId, "");
            if (triggerKey.equals(prev)) {
                return false;
            }
            map.put(alarmId, triggerKey);
            prefs(context).edit().putString(KEY_LAST_TRIGGERED_MAP, map.toString()).commit();
            return true;
        } catch (Exception e) {
            return true;
        }
    }

    /**
     * Computes next local trigger epoch ms matching JS wakeupEngine.ts logic.
     * repeatDays stores JS day numbers: 0=Sunday .. 6=Saturday.
     */
    public static long computeNextTriggerMs(JSONObject alarm, long nowMs) {
        if (alarm == null || !alarm.optBoolean("enabled", false)) return -1L;
        long snoozeUntilMs = alarm.optLong("snoozeUntilMs", 0L);
        if (snoozeUntilMs > nowMs) {
            return snoozeUntilMs;
        }
        String timeStr = alarm.optString("time", "");
        String[] parts = timeStr.split(":");
        if (parts.length != 2) return -1L;
        int hour;
        int minute;
        try {
            hour = Integer.parseInt(parts[0]);
            minute = Integer.parseInt(parts[1]);
        } catch (NumberFormatException e) {
            return -1L;
        }
        if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return -1L;

        JSONArray repeatArr = alarm.optJSONArray("repeatDays");
        Set<Integer> repeatSet = new HashSet<>();
        if (repeatArr != null) {
            for (int i = 0; i < repeatArr.length(); i++) {
                int d = repeatArr.optInt(i, -1);
                if (d >= 0 && d <= 6) repeatSet.add(d);
            }
        }

        if (repeatSet.isEmpty()) {
            String oneTimeDate = alarm.optString("oneTimeDate", "");
            if (!oneTimeDate.isEmpty() && oneTimeDate.matches("^\\d{4}-\\d{2}-\\d{2}$")) {
                String[] ymd = oneTimeDate.split("-");
                Calendar specific = Calendar.getInstance();
                specific.set(
                        Integer.parseInt(ymd[0]),
                        Integer.parseInt(ymd[1]) - 1,
                        Integer.parseInt(ymd[2]),
                        hour,
                        minute,
                        0
                );
                specific.set(Calendar.MILLISECOND, 0);
                if (specific.getTimeInMillis() > nowMs) {
                    return specific.getTimeInMillis();
                }
            }
            Calendar today = Calendar.getInstance();
            today.setTimeInMillis(nowMs);
            today.set(Calendar.HOUR_OF_DAY, hour);
            today.set(Calendar.MINUTE, minute);
            today.set(Calendar.SECOND, 0);
            today.set(Calendar.MILLISECOND, 0);
            if (today.getTimeInMillis() > nowMs) {
                return today.getTimeInMillis();
            }
            today.add(Calendar.DAY_OF_YEAR, 1);
            return today.getTimeInMillis();
        }

        for (int offset = 0; offset <= 7; offset++) {
            Calendar cand = Calendar.getInstance();
            cand.setTimeInMillis(nowMs);
            cand.add(Calendar.DAY_OF_YEAR, offset);
            cand.set(Calendar.HOUR_OF_DAY, hour);
            cand.set(Calendar.MINUTE, minute);
            cand.set(Calendar.SECOND, 0);
            cand.set(Calendar.MILLISECOND, 0);
            // Calendar.SUNDAY == 1 .. Calendar.SATURDAY == 7 -> JS 0..6
            int jsDay = cand.get(Calendar.DAY_OF_WEEK) - 1;
            if (repeatSet.contains(jsDay) && cand.getTimeInMillis() > nowMs) {
                return cand.getTimeInMillis();
            }
        }
        return -1L;
    }
}
