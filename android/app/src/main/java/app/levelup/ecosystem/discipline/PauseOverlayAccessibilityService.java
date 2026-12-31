package app.levelup.ecosystem.discipline;

import android.accessibilityservice.AccessibilityService;
import android.content.Intent;
import android.view.accessibility.AccessibilityEvent;
import app.levelup.ecosystem.background.BackgroundConstants;
import app.levelup.ecosystem.background.BackgroundStorage;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Strictly opt-in AccessibilityService that checks ONLY the foreground package name
 * against the user's tracked distraction list (canRetrieveWindowContent=false: never reads
 * screen text, keystrokes, or messages). When enabled, briefly displays PauseOverlayActivity.
 */
public class PauseOverlayAccessibilityService extends AccessibilityService {
    private static final long INTENTIONAL_ALLOW_MS = 15L * 60L * 1000L;
    private String lastPkg = "";
    private long lastLaunchMs = 0L;

    @Override
    public void onAccessibilityEvent(AccessibilityEvent event) {
        if (event == null || event.getEventType() != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) return;
        CharSequence pkgSeq = event.getPackageName();
        if (pkgSeq == null) return;
        String pkg = pkgSeq.toString();
        if (pkg.isEmpty() || pkg.equals(getPackageName())) return;
        if (pkg.equals(lastPkg) && System.currentTimeMillis() - lastLaunchMs < 3_000L) return;

        JSONObject cfg = BackgroundStorage.getDisciplineConfig(this);
        if (!cfg.optBoolean("pauseOverlayEnabled", false)) return;

        long nowMs = System.currentTimeMillis();
        if (BackgroundStorage.isQuietOrMutedNow(this, nowMs)) return;

        JSONArray apps = cfg.optJSONArray("trackedApps");
        if (apps == null || apps.length() == 0) return;

        for (int i = 0; i < apps.length(); i++) {
            JSONObject rule = apps.optJSONObject(i);
            if (rule == null) continue;
            if (!rule.optBoolean("interventionEnabled", true)) continue;
            if (rule.optBoolean("isEntertainmentSafe", false)) continue;
            if (!pkg.equals(rule.optString("packageName", ""))) continue;

            long allowedAt = BackgroundStorage.getDisciplineCooldownMs(this, "pause_allow_" + pkg);
            if (nowMs - allowedAt < INTENTIONAL_ALLOW_MS) return;

            lastPkg = pkg;
            lastLaunchMs = nowMs;
            int pauseSec = Math.max(5, Math.min(20, cfg.optInt("pauseSeconds", 10)));
            String msg = cfg.optString(
                    "interruptionMessage",
                    "Are you intentionally using this app, or have you started scrolling automatically?"
            );

            Intent overlay = new Intent(this, PauseOverlayActivity.class);
            overlay.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_NO_HISTORY);
            overlay.putExtra(PauseOverlayActivity.EXTRA_PKG, pkg);
            overlay.putExtra(PauseOverlayActivity.EXTRA_APP_NAME, rule.optString("name", pkg));
            overlay.putExtra(PauseOverlayActivity.EXTRA_SECONDS, pauseSec);
            overlay.putExtra(PauseOverlayActivity.EXTRA_MESSAGE, msg);
            try {
                startActivity(overlay);
            } catch (Exception ignored) {
            }
            return;
        }
    }

    @Override
    public void onInterrupt() {
        // Nothing to release
    }
}
