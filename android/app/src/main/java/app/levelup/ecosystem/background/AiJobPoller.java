package app.levelup.ecosystem.background;

import android.content.Context;
import androidx.core.app.NotificationCompat;
import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Polls pending LEVEL UP AI background jobs over HTTPS when the app is closed
 * and posts native Android notifications the moment a reply completes or fails.
 * Clears cached auth token immediately once the queue empties.
 */
public final class AiJobPoller {
    private AiJobPoller() {}

    public static boolean pollPendingJobs(Context rawCtx) {
        Context ctx = rawCtx.getApplicationContext();
        JSONArray pending = BackgroundStorage.getPendingAiJobs(ctx);
        if (pending.length() == 0) {
            BackgroundStorage.clearAiToken(ctx);
            return true;
        }

        String base = BackgroundStorage.getAiApiBase(ctx);
        if (!BackgroundConstants.isSafeHttpsUrl(base)) {
            return false;
        }
        String endpoint = base.replaceAll("/+$", "") + "/api/ai/chat/jobs/batch";
        String clientId = BackgroundStorage.getAiClientId(ctx);
        String idToken = BackgroundStorage.getAiIdToken(ctx);

        JSONArray slice = new JSONArray();
        for (int i = 0; i < Math.min(25, pending.length()); i++) {
            String id = pending.optString(i, "");
            if (!id.isEmpty()) slice.put(id);
        }
        if (slice.length() == 0) {
            BackgroundStorage.savePendingAiJobs(ctx, new JSONArray());
            return true;
        }

        HttpURLConnection conn = null;
        try {
            URL url = new URL(endpoint);
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("POST");
            conn.setConnectTimeout(12_000);
            conn.setReadTimeout(15_000);
            conn.setDoOutput(true);
            conn.setRequestProperty("Content-Type", "application/json");
            conn.setRequestProperty("Accept", "application/json");
            if (clientId != null && !clientId.isEmpty()) {
                conn.setRequestProperty("X-LevelUp-Client-Id", clientId);
            }
            if (idToken != null && !idToken.isEmpty()) {
                conn.setRequestProperty("Authorization", "Bearer " + idToken);
            }

            JSONObject body = new JSONObject();
            body.put("jobIds", slice);
            byte[] bytes = body.toString().getBytes(StandardCharsets.UTF_8);
            try (OutputStream os = conn.getOutputStream()) {
                os.write(bytes);
                os.flush();
            }

            int code = conn.getResponseCode();
            if (code == 401 || code == 403) {
                // Token expired or invalid; stop hammering endpoint until app reopens
                BackgroundStorage.clearAiToken(ctx);
                return false;
            }
            if (code < 200 || code >= 300) {
                return false;
            }

            String respText = readStream(conn.getInputStream());
            JSONObject resp = new JSONObject(respText);
            JSONArray jobs = resp.optJSONArray("jobs");
            if (jobs == null) return false;

            boolean notifyAllowed = BackgroundStorage.isAiNotifyAllowed(ctx)
                    && !BackgroundStorage.isQuietOrMutedNow(ctx, System.currentTimeMillis());

            JSONArray stillPending = new JSONArray();
            java.util.HashSet<String> seenReturned = new java.util.HashSet<>();

            for (int i = 0; i < jobs.length(); i++) {
                JSONObject job = jobs.optJSONObject(i);
                if (job == null) continue;
                String jobId = job.optString("jobId", "");
                String status = job.optString("status", "");
                if (jobId.isEmpty()) continue;
                seenReturned.add(jobId);

                if ("completed".equals(status)) {
                    String dedupe = "ai_job_done_" + jobId;
                    if (notifyAllowed && !BackgroundStorage.hasSentKey(ctx, dedupe)) {
                        int notifId = BackgroundConstants.safeStableCode(BackgroundConstants.NOTIF_AI_BASE, jobId, 400);
                        String content = job.optString("content", "").replaceAll("\\s+", " ").trim();
                        String preview = content.isEmpty()
                                ? "Your LEVEL UP AI reply is ready to read."
                                : (content.length() > 140 ? content.substring(0, 140) + "…" : content);
                        BackgroundNotifications.postSimple(
                                ctx,
                                BackgroundConstants.CHANNEL_AI_ALERTS,
                                notifId,
                                "LEVEL UP AI replied",
                                preview,
                                "ai",
                                NotificationCompat.PRIORITY_HIGH
                        );
                        BackgroundStorage.markSentKey(ctx, dedupe);
                    }
                } else if ("failed".equals(status)) {
                    String dedupe = "ai_job_fail_" + jobId;
                    if (notifyAllowed && !BackgroundStorage.hasSentKey(ctx, dedupe)) {
                        int notifId = BackgroundConstants.safeStableCode(BackgroundConstants.NOTIF_AI_BASE, jobId, 400);
                        BackgroundNotifications.postSimple(
                                ctx,
                                BackgroundConstants.CHANNEL_AI_ALERTS,
                                notifId,
                                "LEVEL UP AI reply paused",
                                "Open LEVEL UP AI to retry your message.",
                                "ai",
                                NotificationCompat.PRIORITY_DEFAULT
                        );
                        BackgroundStorage.markSentKey(ctx, dedupe);
                    }
                } else if ("cancelled".equals(status)) {
                    // Drop silently
                } else {
                    stillPending.put(jobId);
                }
            }

            // Preserve any IDs not yet returned if they weren't dropped by server expiration
            for (int i = 0; i < pending.length(); i++) {
                String id = pending.optString(i, "");
                if (!id.isEmpty() && !seenReturned.contains(id) && i >= 25) {
                    stillPending.put(id);
                }
            }

            BackgroundStorage.savePendingAiJobs(ctx, stillPending);
            return stillPending.length() == 0;
        } catch (Exception ignored) {
            return false;
        } finally {
            if (conn != null) conn.disconnect();
        }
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
