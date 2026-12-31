package app.levelup.ecosystem.background;

import android.content.Context;
import android.content.SharedPreferences;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.nio.charset.StandardCharsets;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Isolated storage for LEVEL UP's native background engine:
 * regular task alarms, pre-scheduled smart reminders, Discipline rules,
 * pending AI job IDs, offline backup queue metadata, dedupe keys, and route launch flags.
 */
public final class BackgroundStorage {
    private static final String KEY_TASK_ALARMS = "task_alarms_json";
    private static final String KEY_REMINDERS = "reminders_json";
    private static final String KEY_SENT_KEYS = "sent_dedupe_keys_json";
    private static final String KEY_DISCIPLINE_CFG = "discipline_cfg_json";
    private static final String KEY_DISCIPLINE_COOLDOWNS = "discipline_cooldowns_json";
    private static final String KEY_DISCIPLINE_LAST_ALERT_MS = "discipline_last_alert_ms";
    private static final String KEY_PENDING_AI_JOBS = "pending_ai_jobs_json";
    private static final String KEY_AI_API_BASE = "ai_api_base";
    private static final String KEY_AI_CLIENT_ID = "ai_client_id";
    private static final String KEY_AI_ID_TOKEN_ENC = "ai_id_token_enc";
    private static final String KEY_AI_NOTIFY_ALLOWED = "ai_notify_allowed";
    private static final String KEY_QUIET_ENABLED = "quiet_enabled";
    private static final String KEY_QUIET_START = "quiet_start";
    private static final String KEY_QUIET_END = "quiet_end";
    private static final String KEY_DND_OR_PAUSED = "dnd_or_paused";
    private static final String KEY_PENDING_ROUTE = "pending_open_route";

    // Encrypted cloud sync session metadata
    private static final String KEY_SYNC_UID = "sync_uid";
    private static final String KEY_SYNC_PROJECT_ID = "sync_project_id";
    private static final String KEY_SYNC_DATABASE_ID = "sync_database_id";
    private static final String KEY_SYNC_API_KEY = "sync_api_key";
    private static final String KEY_SYNC_ID_TOKEN_ENC = "sync_id_token_enc";
    private static final String KEY_SYNC_REFRESH_TOKEN_ENC = "sync_refresh_token_enc";
    private static final String KEY_SYNC_CLIENT_UPDATED_AT = "sync_client_updated_at";
    private static final String KEY_SYNC_DEVICE_ID = "sync_device_id";
    private static final String KEY_SYNC_VERSION = "sync_version";
    private static final String KEY_SYNC_SUMMARY = "sync_summary";
    private static final String KEY_SYNC_PENDING = "sync_pending";
    private static final String KEY_SYNC_LAST_OK_MS = "sync_last_ok_ms";
    private static final String KEY_SYNC_LAST_ERROR = "sync_last_error";

    private static final int MAX_SENT_KEYS = 400;

    private BackgroundStorage() {}

    private static SharedPreferences prefs(Context ctx) {
        return ctx.getApplicationContext().getSharedPreferences(BackgroundConstants.PREFS_NAME, Context.MODE_PRIVATE);
    }

    // --- Quiet hours & global notification gating ---
    public static void saveQuietConfig(Context ctx, boolean quietEnabled, String quietStart, String quietEnd, boolean dndOrPaused) {
        prefs(ctx).edit()
                .putBoolean(KEY_QUIET_ENABLED, quietEnabled)
                .putString(KEY_QUIET_START, quietStart != null ? quietStart : "22:30")
                .putString(KEY_QUIET_END, quietEnd != null ? quietEnd : "06:30")
                .putBoolean(KEY_DND_OR_PAUSED, dndOrPaused)
                .apply();
    }

    public static boolean isQuietOrMutedNow(Context ctx, long nowMs) {
        SharedPreferences p = prefs(ctx);
        if (p.getBoolean(KEY_DND_OR_PAUSED, false)) return true;
        if (!p.getBoolean(KEY_QUIET_ENABLED, true)) return false;
        String start = p.getString(KEY_QUIET_START, "22:30");
        String end = p.getString(KEY_QUIET_END, "06:30");
        return BackgroundConstants.isInsideTimeWindow(nowMs, start, end);
    }

    // --- Pending route deep link ---
    public static void setPendingOpenRoute(Context ctx, String route) {
        if (route == null || route.trim().isEmpty()) return;
        prefs(ctx).edit().putString(KEY_PENDING_ROUTE, route.trim()).apply();
    }

    public static String consumePendingOpenRoute(Context ctx) {
        SharedPreferences p = prefs(ctx);
        String route = p.getString(KEY_PENDING_ROUTE, "");
        if (route != null && !route.isEmpty()) {
            p.edit().remove(KEY_PENDING_ROUTE).apply();
            return route;
        }
        return "";
    }

    // --- Dedupe keys ---
    public static boolean hasSentKey(Context ctx, String key) {
        if (key == null || key.isEmpty()) return false;
        JSONArray arr = getSentKeys(ctx);
        for (int i = 0; i < arr.length(); i++) {
            if (key.equals(arr.optString(i))) return true;
        }
        return false;
    }

    public static void markSentKey(Context ctx, String key) {
        if (key == null || key.isEmpty()) return;
        JSONArray arr = getSentKeys(ctx);
        for (int i = 0; i < arr.length(); i++) {
            if (key.equals(arr.optString(i))) return;
        }
        arr.put(key);
        JSONArray trimmed = new JSONArray();
        int start = Math.max(0, arr.length() - MAX_SENT_KEYS);
        for (int i = start; i < arr.length(); i++) {
            trimmed.put(arr.optString(i));
        }
        prefs(ctx).edit().putString(KEY_SENT_KEYS, trimmed.toString()).apply();
    }

    private static JSONArray getSentKeys(Context ctx) {
        String raw = prefs(ctx).getString(KEY_SENT_KEYS, "[]");
        try {
            return new JSONArray(raw);
        } catch (Exception ignored) {
            return new JSONArray();
        }
    }

    // --- Regular Task Alarms ---
    public static void saveTaskAlarms(Context ctx, JSONArray alarms) {
        prefs(ctx).edit().putString(KEY_TASK_ALARMS, alarms != null ? alarms.toString() : "[]").apply();
    }

    public static JSONArray getTaskAlarms(Context ctx) {
        String raw = prefs(ctx).getString(KEY_TASK_ALARMS, "[]");
        try {
            return new JSONArray(raw);
        } catch (Exception ignored) {
            return new JSONArray();
        }
    }

    public static JSONObject findTaskAlarm(Context ctx, String alarmId) {
        if (alarmId == null || alarmId.isEmpty()) return null;
        JSONArray arr = getTaskAlarms(ctx);
        for (int i = 0; i < arr.length(); i++) {
            JSONObject obj = arr.optJSONObject(i);
            if (obj != null && alarmId.equals(obj.optString("id"))) {
                return obj;
            }
        }
        return null;
    }

    public static void upsertTaskAlarm(Context ctx, JSONObject alarm) {
        if (alarm == null) return;
        String id = alarm.optString("id", "");
        if (id.isEmpty()) return;
        JSONArray arr = getTaskAlarms(ctx);
        JSONArray next = new JSONArray();
        boolean replaced = false;
        for (int i = 0; i < arr.length(); i++) {
            JSONObject obj = arr.optJSONObject(i);
            if (obj != null && id.equals(obj.optString("id"))) {
                next.put(alarm);
                replaced = true;
            } else if (obj != null) {
                next.put(obj);
            }
        }
        if (!replaced) next.put(alarm);
        saveTaskAlarms(ctx, next);
    }

    // --- Smart Reminders ---
    public static void saveReminders(Context ctx, JSONArray reminders) {
        prefs(ctx).edit().putString(KEY_REMINDERS, reminders != null ? reminders.toString() : "[]").apply();
    }

    public static JSONArray getReminders(Context ctx) {
        String raw = prefs(ctx).getString(KEY_REMINDERS, "[]");
        try {
            return new JSONArray(raw);
        } catch (Exception ignored) {
            return new JSONArray();
        }
    }

    public static JSONObject findReminder(Context ctx, String reminderId) {
        if (reminderId == null || reminderId.isEmpty()) return null;
        JSONArray arr = getReminders(ctx);
        for (int i = 0; i < arr.length(); i++) {
            JSONObject obj = arr.optJSONObject(i);
            if (obj != null && reminderId.equals(obj.optString("id"))) {
                return obj;
            }
        }
        return null;
    }

    // --- Discipline Monitor ---
    public static void saveDisciplineConfig(Context ctx, JSONObject cfg) {
        prefs(ctx).edit().putString(KEY_DISCIPLINE_CFG, cfg != null ? cfg.toString() : "{}").apply();
    }

    public static JSONObject getDisciplineConfig(Context ctx) {
        String raw = prefs(ctx).getString(KEY_DISCIPLINE_CFG, "{}");
        try {
            return new JSONObject(raw);
        } catch (Exception ignored) {
            return new JSONObject();
        }
    }

    public static boolean isDisciplineMonitorEnabled(Context ctx) {
        JSONObject cfg = getDisciplineConfig(ctx);
        if (!cfg.optBoolean("enabled", false)) return false;
        JSONArray apps = cfg.optJSONArray("trackedApps");
        return apps != null && apps.length() > 0;
    }

    public static int getDisciplineIntervalMin(Context ctx) {
        JSONObject cfg = getDisciplineConfig(ctx);
        return Math.max(1, Math.min(15, cfg.optInt("checkIntervalMin", 2)));
    }

    public static long getDisciplineCooldownMs(Context ctx, String key) {
        String raw = prefs(ctx).getString(KEY_DISCIPLINE_COOLDOWNS, "{}");
        try {
            return new JSONObject(raw).optLong(key, 0L);
        } catch (Exception ignored) {
            return 0L;
        }
    }

    public static void setDisciplineCooldown(Context ctx, String key, long nowMs) {
        try {
            JSONObject map = new JSONObject(prefs(ctx).getString(KEY_DISCIPLINE_COOLDOWNS, "{}"));
            map.put(key, nowMs);
            prefs(ctx).edit()
                    .putString(KEY_DISCIPLINE_COOLDOWNS, map.toString())
                    .putLong(KEY_DISCIPLINE_LAST_ALERT_MS, nowMs)
                    .apply();
        } catch (Exception ignored) {
        }
    }

    public static long getDisciplineLastAlertMs(Context ctx) {
        return prefs(ctx).getLong(KEY_DISCIPLINE_LAST_ALERT_MS, 0L);
    }

    // --- Pending AI Jobs ---
    public static void saveAiAuthAndBase(Context ctx, String apiBase, String clientId, String idToken, boolean notifyAllowed) {
        SharedPreferences.Editor ed = prefs(ctx).edit();
        if (apiBase != null) ed.putString(KEY_AI_API_BASE, apiBase.trim());
        if (clientId != null) ed.putString(KEY_AI_CLIENT_ID, clientId.trim());
        ed.putBoolean(KEY_AI_NOTIFY_ALLOWED, notifyAllowed);
        if (idToken != null && !idToken.trim().isEmpty()) {
            ed.putString(KEY_AI_ID_TOKEN_ENC, BackgroundCrypto.encrypt(idToken.trim()));
        } else if (idToken != null) {
            ed.remove(KEY_AI_ID_TOKEN_ENC);
        }
        ed.apply();
    }

    public static void clearAiToken(Context ctx) {
        prefs(ctx).edit().remove(KEY_AI_ID_TOKEN_ENC).apply();
    }

    public static String getAiApiBase(Context ctx) {
        return prefs(ctx).getString(KEY_AI_API_BASE, "");
    }

    public static String getAiClientId(Context ctx) {
        return prefs(ctx).getString(KEY_AI_CLIENT_ID, "");
    }

    public static String getAiIdToken(Context ctx) {
        return BackgroundCrypto.decrypt(prefs(ctx).getString(KEY_AI_ID_TOKEN_ENC, ""));
    }

    public static boolean isAiNotifyAllowed(Context ctx) {
        return prefs(ctx).getBoolean(KEY_AI_NOTIFY_ALLOWED, true);
    }

    public static JSONArray getPendingAiJobs(Context ctx) {
        String raw = prefs(ctx).getString(KEY_PENDING_AI_JOBS, "[]");
        try {
            return new JSONArray(raw);
        } catch (Exception ignored) {
            return new JSONArray();
        }
    }

    public static void savePendingAiJobs(Context ctx, JSONArray jobs) {
        JSONArray safe = jobs != null ? jobs : new JSONArray();
        prefs(ctx).edit().putString(KEY_PENDING_AI_JOBS, safe.toString()).apply();
        if (safe.length() == 0) {
            clearAiToken(ctx);
        }
    }

    public static void addPendingAiJob(Context ctx, String jobId) {
        if (jobId == null || jobId.trim().isEmpty()) return;
        JSONArray arr = getPendingAiJobs(ctx);
        for (int i = 0; i < arr.length(); i++) {
            if (jobId.equals(arr.optString(i))) return;
        }
        arr.put(jobId.trim());
        savePendingAiJobs(ctx, arr);
    }

    public static void removePendingAiJob(Context ctx, String jobId) {
        if (jobId == null || jobId.trim().isEmpty()) return;
        JSONArray arr = getPendingAiJobs(ctx);
        JSONArray next = new JSONArray();
        for (int i = 0; i < arr.length(); i++) {
            String id = arr.optString(i);
            if (!jobId.equals(id) && !id.isEmpty()) next.put(id);
        }
        savePendingAiJobs(ctx, next);
    }

    // --- Offline Cloud Sync Queue ---
    public static void saveCloudSyncSession(
            Context ctx,
            String uid,
            String projectId,
            String databaseId,
            String apiKey,
            String idToken,
            String refreshToken
    ) {
        SharedPreferences.Editor ed = prefs(ctx).edit();
        ed.putString(KEY_SYNC_UID, uid != null ? uid : "");
        ed.putString(KEY_SYNC_PROJECT_ID, projectId != null ? projectId : "");
        ed.putString(KEY_SYNC_DATABASE_ID, databaseId != null ? databaseId : "(default)");
        ed.putString(KEY_SYNC_API_KEY, apiKey != null ? apiKey : "");
        if (idToken != null && !idToken.isEmpty()) {
            ed.putString(KEY_SYNC_ID_TOKEN_ENC, BackgroundCrypto.encrypt(idToken));
        }
        if (refreshToken != null && !refreshToken.isEmpty()) {
            ed.putString(KEY_SYNC_REFRESH_TOKEN_ENC, BackgroundCrypto.encrypt(refreshToken));
        }
        ed.apply();
    }

    public static void clearCloudSyncSession(Context ctx) {
        prefs(ctx).edit()
                .remove(KEY_SYNC_UID)
                .remove(KEY_SYNC_ID_TOKEN_ENC)
                .remove(KEY_SYNC_REFRESH_TOKEN_ENC)
                .putBoolean(KEY_SYNC_PENDING, false)
                .apply();
        clearPendingBackupFile(ctx);
    }

    public static boolean writePendingBackupFile(
            Context ctx,
            String jsonPayload,
            String clientUpdatedAt,
            String deviceId,
            int version,
            String summary
    ) {
        if (jsonPayload == null || jsonPayload.isEmpty()) return false;
        File out = new File(ctx.getApplicationContext().getFilesDir(), BackgroundConstants.SYNC_QUEUE_FILE);
        File tmp = new File(ctx.getApplicationContext().getFilesDir(), BackgroundConstants.SYNC_QUEUE_FILE + ".tmp");
        try (FileOutputStream fos = new FileOutputStream(tmp)) {
            fos.write(jsonPayload.getBytes(StandardCharsets.UTF_8));
            fos.flush();
            if (out.exists()) {
                //noinspection ResultOfMethodCallIgnored
                out.delete();
            }
            if (!tmp.renameTo(out)) {
                try (FileOutputStream direct = new FileOutputStream(out)) {
                    direct.write(jsonPayload.getBytes(StandardCharsets.UTF_8));
                }
                //noinspection ResultOfMethodCallIgnored
                tmp.delete();
            }
            prefs(ctx).edit()
                    .putBoolean(KEY_SYNC_PENDING, true)
                    .putString(KEY_SYNC_CLIENT_UPDATED_AT, clientUpdatedAt != null ? clientUpdatedAt : "")
                    .putString(KEY_SYNC_DEVICE_ID, deviceId != null ? deviceId : "android")
                    .putInt(KEY_SYNC_VERSION, Math.max(1, version))
                    .putString(KEY_SYNC_SUMMARY, summary != null ? summary : "")
                    .apply();
            return true;
        } catch (Exception ignored) {
            //noinspection ResultOfMethodCallIgnored
            tmp.delete();
            return false;
        }
    }

    public static String readPendingBackupFile(Context ctx) {
        File file = new File(ctx.getApplicationContext().getFilesDir(), BackgroundConstants.SYNC_QUEUE_FILE);
        if (!file.exists()) return null;
        try (FileInputStream fis = new FileInputStream(file); ByteArrayOutputStream bos = new ByteArrayOutputStream()) {
            byte[] buf = new byte[16384];
            int n;
            while ((n = fis.read(buf)) != -1) {
                bos.write(buf, 0, n);
            }
            return new String(bos.toByteArray(), StandardCharsets.UTF_8);
        } catch (Exception ignored) {
            return null;
        }
    }

    public static void clearPendingBackupFile(Context ctx) {
        File file = new File(ctx.getApplicationContext().getFilesDir(), BackgroundConstants.SYNC_QUEUE_FILE);
        if (file.exists()) {
            //noinspection ResultOfMethodCallIgnored
            file.delete();
        }
        prefs(ctx).edit().putBoolean(KEY_SYNC_PENDING, false).apply();
    }

    public static boolean isSyncPending(Context ctx) {
        return prefs(ctx).getBoolean(KEY_SYNC_PENDING, false);
    }

    public static String getSyncUid(Context ctx) { return prefs(ctx).getString(KEY_SYNC_UID, ""); }
    public static String getSyncProjectId(Context ctx) { return prefs(ctx).getString(KEY_SYNC_PROJECT_ID, ""); }
    public static String getSyncDatabaseId(Context ctx) { return prefs(ctx).getString(KEY_SYNC_DATABASE_ID, "(default)"); }
    public static String getSyncApiKey(Context ctx) { return prefs(ctx).getString(KEY_SYNC_API_KEY, ""); }
    public static String getSyncIdToken(Context ctx) { return BackgroundCrypto.decrypt(prefs(ctx).getString(KEY_SYNC_ID_TOKEN_ENC, "")); }
    public static String getSyncRefreshToken(Context ctx) { return BackgroundCrypto.decrypt(prefs(ctx).getString(KEY_SYNC_REFRESH_TOKEN_ENC, "")); }
    public static String getSyncClientUpdatedAt(Context ctx) { return prefs(ctx).getString(KEY_SYNC_CLIENT_UPDATED_AT, ""); }
    public static String getSyncDeviceId(Context ctx) { return prefs(ctx).getString(KEY_SYNC_DEVICE_ID, "android"); }
    public static int getSyncVersion(Context ctx) { return prefs(ctx).getInt(KEY_SYNC_VERSION, 1); }
    public static String getSyncSummary(Context ctx) { return prefs(ctx).getString(KEY_SYNC_SUMMARY, ""); }
    public static long getSyncLastOkMs(Context ctx) { return prefs(ctx).getLong(KEY_SYNC_LAST_OK_MS, 0L); }
    public static String getSyncLastError(Context ctx) { return prefs(ctx).getString(KEY_SYNC_LAST_ERROR, ""); }

    public static void updateSyncIdToken(Context ctx, String newIdToken) {
        if (newIdToken != null && !newIdToken.isEmpty()) {
            prefs(ctx).edit().putString(KEY_SYNC_ID_TOKEN_ENC, BackgroundCrypto.encrypt(newIdToken)).apply();
        }
    }

    public static void recordSyncResult(Context ctx, boolean ok, String error) {
        SharedPreferences.Editor ed = prefs(ctx).edit();
        if (ok) {
            ed.putLong(KEY_SYNC_LAST_OK_MS, System.currentTimeMillis());
            ed.putString(KEY_SYNC_LAST_ERROR, "");
        } else {
            ed.putString(KEY_SYNC_LAST_ERROR, error != null ? error : "sync_failed");
        }
        ed.apply();
    }
}
