package app.levelup.ecosystem.background;

import android.content.Context;
import androidx.core.app.NotificationCompat;
import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import java.util.TimeZone;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Uploads offline-queued LEVEL UP backups to Cloud Firestore using the REST API v1
 * with exact chunked schema compliance matching firestore.rules and conflict protection
 * so newer remote backups are never silently overwritten.
 */
public final class CloudSyncEngine {
    private static final int CHUNK_SIZE = 450_000;

    private CloudSyncEngine() {}

    public static boolean flushPendingBackup(Context rawCtx) {
        Context ctx = rawCtx.getApplicationContext();
        if (!BackgroundStorage.isSyncPending(ctx)) return true;

        String uid = BackgroundStorage.getSyncUid(ctx);
        String projectId = BackgroundStorage.getSyncProjectId(ctx);
        String databaseId = BackgroundStorage.getSyncDatabaseId(ctx);
        String apiKey = BackgroundStorage.getSyncApiKey(ctx);
        String payload = BackgroundStorage.readPendingBackupFile(ctx);

        if (uid.isEmpty() || projectId.isEmpty() || payload == null || payload.isEmpty()) {
            return true;
        }

        String idToken = BackgroundStorage.getSyncIdToken(ctx);
        String refreshToken = BackgroundStorage.getSyncRefreshToken(ctx);

        // Refresh expired ID tokens cleanly using Keystore-encrypted refresh token
        String freshToken = refreshIdTokenIfNeeded(ctx, apiKey, idToken, refreshToken);
        if (freshToken.isEmpty()) {
            BackgroundStorage.recordSyncResult(ctx, false, "auth_expired");
            return false;
        }

        String encodedDb = urlEncode(databaseId.isEmpty() ? "(default)" : databaseId);
        String docBase = "https://firestore.googleapis.com/v1/projects/"
                + urlEncode(projectId) + "/databases/" + encodedDb + "/documents";
        String commitUrl = docBase + ":commit";
        String latestUrl = docBase + "/users/" + urlEncode(uid) + "/backups/latest";
        String docPrefix = "projects/" + projectId + "/databases/"
                + (databaseId.isEmpty() ? "(default)" : databaseId) + "/documents";

        String localUpdatedAt = BackgroundStorage.getSyncClientUpdatedAt(ctx);

        // 1. Check remote latest backup first to prevent overwriting newer cloud edits
        RemoteMeta remote = fetchRemoteBackupMeta(latestUrl, freshToken);
        if (remote.authFailed && !refreshToken.isEmpty()) {
            freshToken = forceRefreshIdToken(ctx, apiKey, refreshToken);
            if (!freshToken.isEmpty()) {
                remote = fetchRemoteBackupMeta(latestUrl, freshToken);
            }
        }
        if (remote.authFailed) {
            BackgroundStorage.recordSyncResult(ctx, false, "auth_failed");
            return false;
        }

        if (remote.exists && !remote.clientUpdatedAt.isEmpty() && !localUpdatedAt.isEmpty()) {
            long remoteMs = parseIsoMillis(remote.clientUpdatedAt);
            long localMs = parseIsoMillis(localUpdatedAt);
            if (remoteMs > localMs && remoteMs > 0 && localMs > 0) {
                BackgroundStorage.recordSyncResult(ctx, false, "conflict");
                if (!BackgroundStorage.isQuietOrMutedNow(ctx, System.currentTimeMillis())) {
                    BackgroundNotifications.postSimple(
                            ctx,
                            BackgroundConstants.CHANNEL_SYNC,
                            BackgroundConstants.NOTIF_SYNC_CONFLICT,
                            "Cloud backup needs review",
                            "A newer backup exists on another device. Open LEVEL UP to merge safely.",
                            "settings",
                            NotificationCompat.PRIORITY_LOW
                    );
                }
                // Stop retrying automatically until user resolves in app
                BackgroundStorage.clearPendingBackupFile(ctx);
                return true;
            }
        }

        // 2. Upload JSON as compliant /backupChunks/chunk_i + /backups/latest pointer
        // (100% compatible with fetchCloudBackup() in src/lib/firebase.ts and firestore.rules)
        try {
            int totalBytes = payload.length();
            int chunkCount = (totalBytes + CHUNK_SIZE - 1) / CHUNK_SIZE;
            if (chunkCount <= 0 || chunkCount > 400) {
                BackgroundStorage.recordSyncResult(ctx, false, "payload_out_of_bounds");
                return false;
            }

            for (int i = 0; i < chunkCount; i++) {
                int start = i * CHUNK_SIZE;
                int end = Math.min(totalBytes, start + CHUNK_SIZE);
                String slice = payload.substring(start, end);
                String chunkId = "chunk_" + i;
                String chunkDocName = docPrefix + "/users/" + uid + "/backupChunks/" + chunkId;
                boolean chunkExists = documentExists(docBase + "/users/" + urlEncode(uid) + "/backupChunks/" + chunkId, freshToken);

                JSONObject fields = new JSONObject();
                fields.put("index", intVal(i));
                fields.put("data", strVal(slice));
                if (!chunkExists) {
                    fields.put("ownerId", strVal(uid));
                    fields.put("chunkId", strVal(chunkId));
                }

                JSONArray transforms = new JSONArray();
                if (!chunkExists) transforms.put(serverTimeTransform("createdAt"));
                transforms.put(serverTimeTransform("updatedAt"));

                if (!commitSingleWrite(commitUrl, freshToken, chunkDocName, fields, transforms, chunkExists)) {
                    BackgroundStorage.recordSyncResult(ctx, false, "chunk_write_failed_" + i);
                    return false;
                }
            }

            String latestDocName = docPrefix + "/users/" + uid + "/backups/latest";
            JSONObject payloadMap = new JSONObject();
            payloadMap.put("_chunked", boolVal(true));
            payloadMap.put("chunkCount", intVal(chunkCount));
            payloadMap.put("totalBytes", intVal(totalBytes));

            JSONObject latestFields = new JSONObject();
            latestFields.put("deviceId", strVal(limit(BackgroundStorage.getSyncDeviceId(ctx), 128)));
            latestFields.put("version", intVal(Math.max(1, BackgroundStorage.getSyncVersion(ctx))));
            latestFields.put("clientUpdatedAt", strVal(limit(localUpdatedAt, 64)));
            String summary = BackgroundStorage.getSyncSummary(ctx);
            if (!summary.isEmpty()) {
                latestFields.put("summary", strVal(limit(summary, 400)));
            }
            JSONObject mapWrap = new JSONObject();
            JSONObject fieldsObj = new JSONObject();
            fieldsObj.put("fields", payloadMap);
            mapWrap.put("mapValue", fieldsObj);
            latestFields.put("payload", mapWrap);
            if (!remote.exists) {
                latestFields.put("ownerId", strVal(uid));
            }

            JSONArray latestTransforms = new JSONArray();
            if (!remote.exists) latestTransforms.put(serverTimeTransform("createdAt"));
            latestTransforms.put(serverTimeTransform("updatedAt"));

            if (!commitSingleWrite(commitUrl, freshToken, latestDocName, latestFields, latestTransforms, remote.exists)) {
                BackgroundStorage.recordSyncResult(ctx, false, "latest_write_failed");
                return false;
            }

            BackgroundStorage.clearPendingBackupFile(ctx);
            BackgroundStorage.recordSyncResult(ctx, true, "");
            return true;
        } catch (Exception ignored) {
            BackgroundStorage.recordSyncResult(ctx, false, "exception");
            return false;
        }
    }

    private static final class RemoteMeta {
        boolean exists;
        boolean authFailed;
        String clientUpdatedAt = "";
    }

    private static RemoteMeta fetchRemoteBackupMeta(String urlStr, String idToken) {
        RemoteMeta meta = new RemoteMeta();
        HttpURLConnection conn = null;
        try {
            conn = (HttpURLConnection) new URL(urlStr).openConnection();
            conn.setRequestMethod("GET");
            conn.setConnectTimeout(12_000);
            conn.setReadTimeout(15_000);
            conn.setRequestProperty("Authorization", "Bearer " + idToken);
            int code = conn.getResponseCode();
            if (code == 404) {
                meta.exists = false;
                return meta;
            }
            if (code == 401 || code == 403) {
                meta.authFailed = true;
                return meta;
            }
            if (code >= 200 && code < 300) {
                meta.exists = true;
                JSONObject doc = new JSONObject(readStream(conn.getInputStream()));
                JSONObject fields = doc.optJSONObject("fields");
                if (fields != null) {
                    JSONObject updated = fields.optJSONObject("clientUpdatedAt");
                    if (updated != null) meta.clientUpdatedAt = updated.optString("stringValue", "");
                }
            } else {
                meta.authFailed = true;
            }
        } catch (Exception ignored) {
            meta.authFailed = true;
        } finally {
            if (conn != null) conn.disconnect();
        }
        return meta;
    }

    private static boolean documentExists(String urlStr, String idToken) {
        HttpURLConnection conn = null;
        try {
            conn = (HttpURLConnection) new URL(urlStr).openConnection();
            conn.setRequestMethod("GET");
            conn.setConnectTimeout(10_000);
            conn.setReadTimeout(12_000);
            conn.setRequestProperty("Authorization", "Bearer " + idToken);
            return conn.getResponseCode() == 200;
        } catch (Exception ignored) {
            return false;
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private static boolean commitSingleWrite(
            String commitUrl,
            String idToken,
            String docName,
            JSONObject fields,
            JSONArray fieldTransforms,
            boolean isUpdate
    ) {
        HttpURLConnection conn = null;
        try {
            JSONObject write = new JSONObject();
            JSONObject updateDoc = new JSONObject();
            updateDoc.put("name", docName);
            updateDoc.put("fields", fields);
            write.put("update", updateDoc);
            write.put("updateTransforms", fieldTransforms);
            if (isUpdate) {
                JSONArray paths = new JSONArray();
                java.util.Iterator<String> it = fields.keys();
                while (it.hasNext()) {
                    paths.put(it.next());
                }
                JSONObject mask = new JSONObject();
                mask.put("fieldPaths", paths);
                write.put("updateMask", mask);
            }

            JSONObject body = new JSONObject();
            JSONArray writes = new JSONArray();
            writes.put(write);
            body.put("writes", writes);

            conn = (HttpURLConnection) new URL(commitUrl).openConnection();
            conn.setRequestMethod("POST");
            conn.setDoOutput(true);
            conn.setConnectTimeout(15_000);
            conn.setReadTimeout(20_000);
            conn.setRequestProperty("Authorization", "Bearer " + idToken);
            conn.setRequestProperty("Content-Type", "application/json");
            byte[] bytes = body.toString().getBytes(StandardCharsets.UTF_8);
            try (OutputStream os = conn.getOutputStream()) {
                os.write(bytes);
                os.flush();
            }
            int code = conn.getResponseCode();
            return code >= 200 && code < 300;
        } catch (Exception ignored) {
            return false;
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private static String refreshIdTokenIfNeeded(Context ctx, String apiKey, String idToken, String refreshToken) {
        if (idToken != null && !idToken.isEmpty()) return idToken;
        return forceRefreshIdToken(ctx, apiKey, refreshToken);
    }

    private static String forceRefreshIdToken(Context ctx, String apiKey, String refreshToken) {
        if (apiKey == null || apiKey.isEmpty() || refreshToken == null || refreshToken.isEmpty()) return "";
        HttpURLConnection conn = null;
        try {
            URL url = new URL("https://securetoken.googleapis.com/v1/token?key=" + urlEncode(apiKey));
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("POST");
            conn.setDoOutput(true);
            conn.setConnectTimeout(12_000);
            conn.setReadTimeout(12_000);
            conn.setRequestProperty("Content-Type", "application/x-www-form-urlencoded");
            String body = "grant_type=refresh_token&refresh_token=" + urlEncode(refreshToken);
            try (OutputStream os = conn.getOutputStream()) {
                os.write(body.getBytes(StandardCharsets.UTF_8));
                os.flush();
            }
            if (conn.getResponseCode() == 200) {
                JSONObject json = new JSONObject(readStream(conn.getInputStream()));
                String nextToken = json.optString("id_token", "");
                if (!nextToken.isEmpty()) {
                    BackgroundStorage.updateSyncIdToken(ctx, nextToken);
                    return nextToken;
                }
            }
        } catch (Exception ignored) {
        } finally {
            if (conn != null) conn.disconnect();
        }
        return "";
    }

    private static JSONObject strVal(String v) throws Exception {
        return new JSONObject().put("stringValue", v != null ? v : "");
    }

    private static JSONObject intVal(long v) throws Exception {
        return new JSONObject().put("integerValue", String.valueOf(v));
    }

    private static JSONObject boolVal(boolean v) throws Exception {
        return new JSONObject().put("booleanValue", v);
    }

    private static JSONObject serverTimeTransform(String fieldPath) throws Exception {
        return new JSONObject()
                .put("fieldPath", fieldPath)
                .put("setToServerValue", "REQUEST_TIME");
    }

    private static String limit(String s, int max) {
        if (s == null) return "";
        return s.length() > max ? s.substring(0, max) : s;
    }

    private static String urlEncode(String s) {
        try {
            return URLEncoder.encode(s, "UTF-8");
        } catch (Exception ignored) {
            return s;
        }
    }

    private static long parseIsoMillis(String iso) {
        if (iso == null || iso.isEmpty()) return 0L;
        String[] formats = {
                "yyyy-MM-dd'T'HH:mm:ss.SSS'Z'",
                "yyyy-MM-dd'T'HH:mm:ss'Z'"
        };
        for (String fmt : formats) {
            try {
                SimpleDateFormat sdf = new SimpleDateFormat(fmt, Locale.US);
                sdf.setTimeZone(TimeZone.getTimeZone("UTC"));
                Date d = sdf.parse(iso);
                if (d != null) return d.getTime();
            } catch (Exception ignored) {
            }
        }
        return 0L;
    }

    private static String readStream(InputStream is) throws Exception {
        if (is == null) return "{}";
        StringBuilder sb = new StringBuilder();
        try (BufferedReader br = new BufferedReader(new InputStreamReader(is, StandardCharsets.UTF_8))) {
            String line;
            while ((line = br.readLine()) != null) {
                sb.append(line);
            }
        }
        return sb.toString();
    }
}
