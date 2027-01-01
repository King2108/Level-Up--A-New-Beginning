package app.levelup.ecosystem.updater;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import app.levelup.ecosystem.MainActivity;
import app.levelup.ecosystem.R;

/**
 * Android notification channels and notifications for background APK downloads and midnight install prompts.
 */
public final class UpdateNotifications {
    private UpdateNotifications() {}

    public static void ensureChannels(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = context.getSystemService(NotificationManager.class);
        if (nm == null) return;

        NotificationChannel progress = new NotificationChannel(
                UpdateConstants.CHANNEL_PROGRESS,
                "App Update Downloads",
                NotificationManager.IMPORTANCE_LOW
        );
        progress.setDescription("Shows download progress while LEVEL UP fetches an app update.");
        progress.setShowBadge(false);
        nm.createNotificationChannel(progress);

        NotificationChannel alerts = new NotificationChannel(
                UpdateConstants.CHANNEL_ALERTS,
                "App Update Alerts",
                NotificationManager.IMPORTANCE_HIGH
        );
        alerts.setDescription("Notifies when a downloaded LEVEL UP update is ready for your confirmation.");
        nm.createNotificationChannel(alerts);
    }

    public static boolean hasNotificationPermission(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            return NotificationManagerCompat.from(context).areNotificationsEnabled();
        }
        return ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS)
                == PackageManager.PERMISSION_GRANTED
                && NotificationManagerCompat.from(context).areNotificationsEnabled();
    }

    public static android.app.Notification buildProgressNotification(
            Context context,
            String version,
            int pct,
            long downloadedBytes,
            long totalBytes
    ) {
        return buildProgressNotification(context, version, pct, downloadedBytes, totalBytes, null);
    }

    public static android.app.Notification buildProgressNotification(
            Context context,
            String version,
            int pct,
            long downloadedBytes,
            long totalBytes,
            String overrideText
    ) {
        ensureChannels(context);

        String label = version != null && !version.isEmpty() ? "LEVEL UP v" + version : "LEVEL UP Update";
        String sub;
        if (overrideText != null && !overrideText.trim().isEmpty()) {
            sub = overrideText.trim();
        } else if (totalBytes > 0) {
            sub = formatMb(downloadedBytes) + " / " + formatMb(totalBytes) + " (" + pct + "%)";
        } else {
            sub = "Downloading update… " + formatMb(downloadedBytes);
        }

        return new NotificationCompat.Builder(context, UpdateConstants.CHANNEL_PROGRESS)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle("Downloading " + label)
                .setContentText(sub)
                .setOnlyAlertOnce(true)
                .setOngoing(true)
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .setProgress(100, Math.max(0, Math.min(100, pct)), totalBytes <= 0)
                .setContentIntent(createOpenUpdateIntent(context))
                .build();
    }

    public static void showProgress(Context context, String version, int pct, long downloadedBytes, long totalBytes) {
        showProgress(context, version, pct, downloadedBytes, totalBytes, null);
    }

    public static void showProgress(
            Context context,
            String version,
            int pct,
            long downloadedBytes,
            long totalBytes,
            String overrideText
    ) {
        if (!hasNotificationPermission(context)) return;
        android.app.Notification notification =
                buildProgressNotification(context, version, pct, downloadedBytes, totalBytes, overrideText);
        NotificationManagerCompat.from(context).notify(UpdateConstants.NOTIF_ID_PROGRESS, notification);
    }

    public static void cancelProgress(Context context) {
        NotificationManagerCompat.from(context).cancel(UpdateConstants.NOTIF_ID_PROGRESS);
    }

    public static void showReadyToInstall(Context context, String version, boolean fromMidnightSchedule) {
        cancelProgress(context);
        if (!hasNotificationPermission(context)) return;
        ensureChannels(context);

        String title = version != null && !version.isEmpty()
                ? "LEVEL UP v" + version + " is ready to install"
                : "LEVEL UP update is ready to install";
        String body = fromMidnightSchedule
                ? "Your scheduled update is verified and ready. Tap to review and confirm in Android's installer."
                : "Download verified. Tap to confirm installation — your data and account stay untouched.";

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, UpdateConstants.CHANNEL_ALERTS)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
                .setAutoCancel(true)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setContentIntent(createOpenUpdateIntent(context));

        NotificationManagerCompat.from(context).notify(UpdateConstants.NOTIF_ID_READY, builder.build());
    }

    public static void showError(Context context, String message) {
        cancelProgress(context);
        if (!hasNotificationPermission(context)) return;
        ensureChannels(context);

        String body = (message != null && !message.isEmpty())
                ? message
                : "Update download failed. Your current app stays intact — open LEVEL UP to retry.";

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, UpdateConstants.CHANNEL_ALERTS)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle("LEVEL UP update paused")
                .setContentText(body)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
                .setAutoCancel(true)
                .setPriority(NotificationCompat.PRIORITY_DEFAULT)
                .setContentIntent(createOpenUpdateIntent(context));

        NotificationManagerCompat.from(context).notify(UpdateConstants.NOTIF_ID_READY, builder.build());
    }

    public static void showUpdateAvailable(Context context, String version, String releaseNotes) {
        if (!hasNotificationPermission(context)) return;
        ensureChannels(context);

        String title = version != null && !version.isEmpty()
                ? "LEVEL UP v" + version + " is available"
                : "A new LEVEL UP update is available";
        String body = (releaseNotes != null && !releaseNotes.trim().isEmpty())
                ? releaseNotes.trim()
                : "Tap to review changes and update safely without losing your data.";

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, UpdateConstants.CHANNEL_ALERTS)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
                .setAutoCancel(true)
                .setPriority(NotificationCompat.PRIORITY_DEFAULT)
                .setContentIntent(createOpenUpdateIntent(context));

        NotificationManagerCompat.from(context).notify(UpdateConstants.NOTIF_ID_AVAILABLE, builder.build());
    }

    private static PendingIntent createOpenUpdateIntent(Context context) {
        Intent intent = new Intent(context, MainActivity.class);
        intent.putExtra(UpdateConstants.EXTRA_OPEN_UPDATE, true);
        intent.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getActivity(context, 9200, intent, flags);
    }

    private static String formatMb(long bytes) {
        double mb = bytes / (1024.0 * 1024.0);
        return String.format(java.util.Locale.US, "%.1f MB", Math.max(0.0, mb));
    }
}
