package app.levelup.ecosystem.background;

import android.Manifest;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import app.levelup.ecosystem.MainActivity;
import app.levelup.ecosystem.R;

/**
 * Manages dedicated native Android notification channels and deep-linked alerts
 * for task alarms, smart reminders, achievements, Discipline interventions, AI replies, and sync conflicts.
 */
public final class BackgroundNotifications {
    private BackgroundNotifications() {}

    public static void ensureChannels(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        if (nm == null) return;

        // 1. Task & reminder alarms (high priority with alarm sound + vibration)
        NotificationChannel alarms = new NotificationChannel(
                BackgroundConstants.CHANNEL_TASK_ALARMS,
                "Task & Reminder Alarms",
                NotificationManager.IMPORTANCE_HIGH
        );
        alarms.setDescription("Scheduled activity alarms that ring even when LEVEL UP is closed.");
        alarms.enableVibration(true);
        alarms.setVibrationPattern(new long[]{0, 350, 150, 350, 150, 350});
        Uri alarmSound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
        if (alarmSound != null) {
            AudioAttributes attrs = new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ALARM)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .build();
            alarms.setSound(alarmSound, attrs);
        }
        nm.createNotificationChannel(alarms);

        // 2. Smart reminders (daily brief, overdue, streak, study, reading, reports)
        NotificationChannel reminders = new NotificationChannel(
                BackgroundConstants.CHANNEL_REMINDERS,
                "Smart Reminders & Insights",
                NotificationManager.IMPORTANCE_DEFAULT
        );
        reminders.setDescription("Daily planning, streak protection, overdue check-ins, and weekly/monthly reports.");
        nm.createNotificationChannel(reminders);

        // 3. Achievements
        NotificationChannel ach = new NotificationChannel(
                BackgroundConstants.CHANNEL_ACHIEVEMENTS,
                "Achievements & Milestones",
                NotificationManager.IMPORTANCE_DEFAULT
        );
        ach.setDescription("Celebrates unlocked milestones and personal records.");
        nm.createNotificationChannel(ach);

        // 4. Discipline / Doomscrolling interventions (heads-up alert)
        NotificationChannel disc = new NotificationChannel(
                BackgroundConstants.CHANNEL_DISCIPLINE,
                "Discipline Interventions",
                NotificationManager.IMPORTANCE_HIGH
        );
        disc.setDescription("Gentle pause alerts when tracked distraction apps exceed limits or restricted windows.");
        disc.enableVibration(true);
        nm.createNotificationChannel(disc);

        // 5. AI reply ready
        NotificationChannel ai = new NotificationChannel(
                BackgroundConstants.CHANNEL_AI_ALERTS,
                "LEVEL UP AI Replies",
                NotificationManager.IMPORTANCE_HIGH
        );
        ai.setDescription("Notifies when a background LEVEL UP AI reply is ready to read.");
        nm.createNotificationChannel(ai);

        // 6. Cloud backup sync alerts (only conflicts / persistent errors)
        NotificationChannel sync = new NotificationChannel(
                BackgroundConstants.CHANNEL_SYNC,
                "Cloud Backup Status",
                NotificationManager.IMPORTANCE_LOW
        );
        sync.setDescription("Alerts only when a background cloud backup needs review.");
        nm.createNotificationChannel(sync);
    }

    public static boolean hasPermission(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            return NotificationManagerCompat.from(ctx).areNotificationsEnabled();
        }
        return ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS)
                == PackageManager.PERMISSION_GRANTED
                && NotificationManagerCompat.from(ctx).areNotificationsEnabled();
    }

    public static boolean postTaskAlarm(
            Context ctx,
            String alarmId,
            String label,
            boolean vibrate,
            int snoozeMinutes
    ) {
        if (!hasPermission(ctx)) return false;
        ensureChannels(ctx);
        int notifId = BackgroundConstants.safeStableCode(BackgroundConstants.NOTIF_TASK_ALARM_BASE, alarmId, 900);
        int safeSnooze = Math.max(1, Math.min(60, snoozeMinutes > 0 ? snoozeMinutes : 10));

        Intent snoozeIntent = new Intent(ctx, BackgroundReceiver.class);
        snoozeIntent.setAction(BackgroundConstants.ACTION_TASK_ALARM_SNOOZE);
        snoozeIntent.putExtra(BackgroundConstants.EXTRA_ALARM_ID, alarmId);
        snoozeIntent.putExtra(BackgroundConstants.EXTRA_ALARM_LABEL, label);
        snoozeIntent.putExtra(BackgroundConstants.EXTRA_NOTIFICATION_ID, notifId);
        snoozeIntent.putExtra(BackgroundConstants.EXTRA_SNOOZE_MIN, safeSnooze);
        int snoozeFlags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0);
        PendingIntent snoozePi = PendingIntent.getBroadcast(
                ctx,
                BackgroundConstants.safeStableCode(BackgroundConstants.RC_SNOOZE_BASE, alarmId, 900),
                snoozeIntent,
                snoozeFlags
        );

        String title = (label != null && !label.trim().isEmpty()) ? label.trim() : "Scheduled Activity Alarm";
        String body = "Scheduled reminder. Dismissing does not mark the task complete.";

        NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, BackgroundConstants.CHANNEL_TASK_ALARMS)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle("LEVEL UP — " + title)
                .setContentText(body)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setCategory(NotificationCompat.CATEGORY_ALARM)
                .setAutoCancel(true)
                .setContentIntent(createOpenRouteIntent(ctx, "tasks"))
                .addAction(0, "Snooze " + safeSnooze + "m", snoozePi);

        if (vibrate) {
            b.setVibrate(new long[]{0, 350, 150, 350, 150, 350});
        }
        try {
            NotificationManagerCompat.from(ctx).notify(notifId, b.build());
            return true;
        } catch (SecurityException ignored) {
            return false;
        }
    }

    public static boolean postSimple(
            Context ctx,
            String channelId,
            int notifId,
            String title,
            String body,
            String routeTarget,
            int priority
    ) {
        if (!hasPermission(ctx)) return false;
        ensureChannels(ctx);
        String safeTitle = (title != null && !title.trim().isEmpty()) ? title.trim() : "LEVEL UP";
        String safeBody = body != null ? body.trim() : "";

        NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, channelId)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle(safeTitle)
                .setContentText(safeBody)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(safeBody))
                .setPriority(priority)
                .setAutoCancel(true)
                .setContentIntent(createOpenRouteIntent(ctx, routeTarget));

        try {
            NotificationManagerCompat.from(ctx).notify(notifId, b.build());
            return true;
        } catch (SecurityException ignored) {
            return false;
        }
    }

    public static void cancel(Context ctx, int notifId) {
        try {
            NotificationManagerCompat.from(ctx).cancel(notifId);
        } catch (Exception ignored) {
        }
    }

    private static PendingIntent createOpenRouteIntent(Context ctx, String route) {
        String safeRoute = (route != null && !route.trim().isEmpty()) ? route.trim() : "home";
        Intent intent = new Intent(ctx, MainActivity.class);
        intent.putExtra(BackgroundConstants.EXTRA_OPEN_ROUTE, safeRoute);
        intent.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getActivity(
                ctx,
                BackgroundConstants.safeStableCode(BackgroundConstants.RC_OPEN_ROUTE_BASE, safeRoute, 200),
                intent,
                flags
        );
    }
}
