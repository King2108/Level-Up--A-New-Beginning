package app.levelup.ecosystem.updater;

import java.net.URI;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

/**
 * Shared constants and strict HTTPS URL trust checks for the LEVEL UP native APK updater.
 */
public final class UpdateConstants {
    public static final String PREFS_NAME = "lu_native_updater_prefs";
    public static final String UPDATES_SUBDIR = "updates";

    public static final String WORK_DOWNLOAD = "levelup_apk_download_work";
    public static final String WORK_MIDNIGHT = "levelup_apk_midnight_work";
    public static final String WORK_AUTO_CHECK = "levelup_apk_auto_check_work";

    public static final String CHANNEL_PROGRESS = "levelup_update_progress";
    public static final String CHANNEL_ALERTS = "levelup_update_alerts";
    public static final int NOTIF_ID_PROGRESS = 9201;
    public static final int NOTIF_ID_READY = 9202;
    public static final int NOTIF_ID_AVAILABLE = 9203;

    public static final String EXTRA_OPEN_UPDATE = "levelup_open_update";

    public static final long MAX_APK_BYTES = 250L * 1024L * 1024L;
    public static final long DEFAULT_REMIND_DELAY_MS = 6L * 60L * 60L * 1000L; // 6 hours
    public static final int MAX_REDIRECTS = 6;
    public static final int MAX_DOWNLOAD_RETRIES = 10;
    public static final int MAX_IN_WORKER_RECONNECTS = 8;

    private static final Set<String> TRUSTED_HOSTS = new HashSet<>(Arrays.asList(
            "github.com",
            "api.github.com",
            "objects.githubusercontent.com",
            "release-assets.githubusercontent.com",
            "github-releases.githubusercontent.com"
    ));

    private UpdateConstants() {}

    /**
     * Allows only HTTPS URLs from trusted GitHub Release hosts or an exact caller-trusted origin host
     * (e.g. a user-configured self-hosted backend domain matching their manifest URL).
     */
    public static boolean isTrustedHttpsUrl(String rawUrl, String extraAllowedHost) {
        if (rawUrl == null || rawUrl.trim().isEmpty()) {
            return false;
        }
        try {
            URI uri = new URI(rawUrl.trim());
            String scheme = uri.getScheme();
            String host = uri.getHost();
            if (scheme == null || !"https".equalsIgnoreCase(scheme) || host == null) {
                return false;
            }
            String lowerHost = host.toLowerCase(Locale.US);
            if (TRUSTED_HOSTS.contains(lowerHost)) {
                return true;
            }
            if (extraAllowedHost != null && !extraAllowedHost.trim().isEmpty()) {
                return lowerHost.equals(extraAllowedHost.trim().toLowerCase(Locale.US));
            }
            return false;
        } catch (Exception e) {
            return false;
        }
    }

    public static String extractHost(String rawUrl) {
        if (rawUrl == null || rawUrl.trim().isEmpty()) {
            return null;
        }
        try {
            URI uri = new URI(rawUrl.trim());
            return uri.getHost();
        } catch (Exception e) {
            return null;
        }
    }

    public static long computeNextMidnightMillis(long nowMs) {
        java.util.Calendar cal = java.util.Calendar.getInstance();
        cal.setTimeInMillis(nowMs);
        cal.add(java.util.Calendar.DAY_OF_YEAR, 1);
        cal.set(java.util.Calendar.HOUR_OF_DAY, 0);
        cal.set(java.util.Calendar.MINUTE, 0);
        cal.set(java.util.Calendar.SECOND, 0);
        cal.set(java.util.Calendar.MILLISECOND, 0);
        return cal.getTimeInMillis();
    }
}
