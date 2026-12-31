package app.levelup.ecosystem.discipline;

import android.accessibilityservice.AccessibilityService;
import android.content.Context;
import android.content.Intent;
import android.os.PowerManager;
import android.view.accessibility.AccessibilityEvent;
import app.levelup.ecosystem.background.BackgroundStorage;

/**
 * Strictly opt-in AccessibilityService that checks ONLY the foreground package name
 * against the user's tracked distraction list (canRetrieveWindowContent=false: never reads
 * screen text, keystrokes, or messages). Uses an in-memory snapshot so every window switch
 * resolves in O(1) time with zero JSON allocation.
 */
public class PauseOverlayAccessibilityService extends AccessibilityService {
    private static final long INTENTIONAL_ALLOW_MS = 15L * 60L * 1000L;
    private String lastPkg = "";
    private long lastLaunchMs = 0L;

    @Override
    public void onAccessibilityEvent(AccessibilityEvent event) {
        if (event == null || event.getEventType() != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) return;

        BackgroundStorage.PauseConfigSnapshot snap = BackgroundStorage.getPauseConfigSnapshot(this);
        if (!snap.pauseOverlayEnabled || snap.trackedPauseApps.isEmpty()) return;

        CharSequence pkgSeq = event.getPackageName();
        if (pkgSeq == null) return;
        String pkg = pkgSeq.toString();
        if (pkg.isEmpty() || pkg.equals(getPackageName())) return;

        String appName = snap.trackedPauseApps.get(pkg);
        if (appName == null) return;

        long nowMs = System.currentTimeMillis();
        if (pkg.equals(lastPkg) && nowMs - lastLaunchMs < 3_000L) return;

        PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
        if (pm != null && !pm.isInteractive()) return;

        if (BackgroundStorage.isQuietOrMutedNow(this, nowMs)) return;

        long allowedAt = BackgroundStorage.getDisciplineCooldownMs(this, "pause_allow_" + pkg);
        if (nowMs - allowedAt < INTENTIONAL_ALLOW_MS) return;

        lastPkg = pkg;
        lastLaunchMs = nowMs;

        Intent overlay = new Intent(this, PauseOverlayActivity.class);
        overlay.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_NO_HISTORY);
        overlay.putExtra(PauseOverlayActivity.EXTRA_PKG, pkg);
        overlay.putExtra(PauseOverlayActivity.EXTRA_APP_NAME, appName);
        overlay.putExtra(PauseOverlayActivity.EXTRA_SECONDS, snap.pauseSeconds);
        overlay.putExtra(PauseOverlayActivity.EXTRA_MESSAGE, snap.interruptionMessage);
        try {
            startActivity(overlay);
        } catch (Exception ignored) {
        }
    }

    @Override
    public void onInterrupt() {
        // Nothing to release
    }
}
