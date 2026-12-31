package app.levelup.ecosystem.usage;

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
 * Posts clean, non-shaming Wellbeing background notifications that open directly
 * to the Wellbeing screen when tapped.
 */
public final class WellbeingMonitorNotifications {
    public static final String CHANNEL_ID = "levelup_wellbeing_alerts";
    public static final String EXTRA_OPEN_WELLBEING = "levelup_open_wellbeing";

    private WellbeingMonitorNotifications() {}

    public static void ensureChannel(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        if (nm == null) return;
        NotificationChannel ch = new NotificationChannel(
                CHANNEL_ID,
                "Wellbeing & Screen-Time Alerts",
                NotificationManager.IMPORTANCE_DEFAULT
        );
        ch.setDescription("Background alerts for daily screen-time goals, per-app limits, wind-down windows, and usage trends.");
        nm.createNotificationChannel(ch);
    }

    public static boolean hasNotificationPermission(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            return NotificationManagerCompat.from(ctx).areNotificationsEnabled();
        }
        return ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS)
                == PackageManager.PERMISSION_GRANTED
                && NotificationManagerCompat.from(ctx).areNotificationsEnabled();
    }

    public static boolean postAlert(Context ctx, int notificationId, String title, String body) {
        if (!hasNotificationPermission(ctx)) return false;
        ensureChannel(ctx);

        Intent openIntent = new Intent(ctx, MainActivity.class);
        openIntent.putExtra(EXTRA_OPEN_WELLBEING, true);
        openIntent.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent pi = PendingIntent.getActivity(ctx, notificationId, openIntent, flags);

        NotificationCompat.Builder builder = new NotificationCompat.Builder(ctx, CHANNEL_ID)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
                .setAutoCancel(true)
                .setPriority(NotificationCompat.PRIORITY_DEFAULT)
                .setContentIntent(pi);

        NotificationManagerCompat.from(ctx).notify(notificationId, builder.build());
        return true;
    }
}
