package app.levelup.ecosystem.background;

import android.app.AlarmManager;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.VibrationEffect;
import android.os.Vibrator;
import androidx.core.app.NotificationCompat;
import androidx.core.app.NotificationManagerCompat;
import app.levelup.ecosystem.MainActivity;
import app.levelup.ecosystem.R;

/**
 * Shows a live countdown chronometer notification in the Android shade during Gym rest
 * intervals and schedules an exact AlarmManager alert so the phone buzzes/rings when rest
 * ends even if the screen is locked.
 */
public final class RestTimerManager {
    public static final String CHANNEL_REST = "levelup_gym_rest";
    public static final String CHANNEL_REST_DONE = "levelup_gym_rest_done";
    public static final String ACTION_REST_DONE = "app.levelup.ecosystem.ACTION_GYM_REST_DONE";
    public static final String ACTION_REST_SKIP = "app.levelup.ecosystem.ACTION_GYM_REST_SKIP";

    private static final int NOTIF_REST_LIVE = 77001;
    private static final int NOTIF_REST_DONE = 77002;
    private static final int RC_REST_DONE = 68001;
    private static final int RC_REST_SKIP = 68002;
    private static final int RC_REST_OPEN = 68003;

    private RestTimerManager() {}

    public static void ensureChannels(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = ctx.getSystemService(NotificationManager.class);
        if (nm == null) return;

        NotificationChannel live = new NotificationChannel(
                CHANNEL_REST,
                "Gym Rest Countdown",
                NotificationManager.IMPORTANCE_LOW
        );
        live.setDescription("Live rest countdown timer in the notification shade during workouts.");
        live.setShowBadge(false);
        nm.createNotificationChannel(live);

        NotificationChannel done = new NotificationChannel(
                CHANNEL_REST_DONE,
                "Gym Rest Finished",
                NotificationManager.IMPORTANCE_HIGH
        );
        done.setDescription("Alerts when your gym rest interval finishes.");
        done.enableVibration(true);
        nm.createNotificationChannel(done);
    }

    public static void startOrUpdate(Context rawCtx, int remainingSeconds, String exerciseName) {
        Context ctx = rawCtx.getApplicationContext();
        if (remainingSeconds <= 0) {
            stop(ctx);
            return;
        }
        ensureChannels(ctx);
        long endMs = System.currentTimeMillis() + (remainingSeconds * 1000L);
        scheduleEndAlarm(ctx, endMs, exerciseName);

        if (!BackgroundNotifications.hasPermission(ctx)) return;

        Intent openIntent = new Intent(ctx, MainActivity.class);
        openIntent.putExtra(BackgroundConstants.EXTRA_OPEN_ROUTE, "tasks");
        openIntent.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0);
        PendingIntent openPi = PendingIntent.getActivity(ctx, RC_REST_OPEN, openIntent, flags);

        Intent skipIntent = new Intent(ctx, BackgroundReceiver.class);
        skipIntent.setAction(ACTION_REST_SKIP);
        PendingIntent skipPi = PendingIntent.getBroadcast(ctx, RC_REST_SKIP, skipIntent, flags);

        String title = (exerciseName != null && !exerciseName.trim().isEmpty())
                ? "Rest — " + exerciseName.trim()
                : "Gym Rest Timer";

        NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, CHANNEL_REST)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle(title)
                .setContentText("Next set starts when countdown finishes.")
                .setWhen(endMs)
                .setShowWhen(true)
                .setUsesChronometer(true)
                .setChronometerCountDown(true)
                .setOngoing(true)
                .setOnlyAlertOnce(true)
                .setPriority(NotificationCompat.PRIORITY_LOW)
                .setContentIntent(openPi)
                .addAction(0, "Skip Rest", skipPi);

        try {
            NotificationManagerCompat.from(ctx).notify(NOTIF_REST_LIVE, b.build());
        } catch (SecurityException ignored) {
        }
    }

    public static void stop(Context rawCtx) {
        Context ctx = rawCtx.getApplicationContext();
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am != null) {
            PendingIntent pi = buildDonePi(ctx, "");
            am.cancel(pi);
            pi.cancel();
        }
        try {
            NotificationManagerCompat.from(ctx).cancel(NOTIF_REST_LIVE);
        } catch (Exception ignored) {
        }
    }

    public static void onRestFinished(Context rawCtx, String exerciseName) {
        Context ctx = rawCtx.getApplicationContext();
        try {
            NotificationManagerCompat.from(ctx).cancel(NOTIF_REST_LIVE);
        } catch (Exception ignored) {
        }
        vibrateDone(ctx);
        if (!BackgroundNotifications.hasPermission(ctx)) return;
        ensureChannels(ctx);

        String title = "Rest complete — time for your next set";
        String body = (exerciseName != null && !exerciseName.trim().isEmpty())
                ? "Ready for " + exerciseName.trim() + "."
                : "Tap to return to your active workout.";

        Intent openIntent = new Intent(ctx, MainActivity.class);
        openIntent.putExtra(BackgroundConstants.EXTRA_OPEN_ROUTE, "tasks");
        openIntent.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0);
        PendingIntent openPi = PendingIntent.getActivity(ctx, RC_REST_OPEN, openIntent, flags);

        Uri sound = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
        NotificationCompat.Builder b = new NotificationCompat.Builder(ctx, CHANNEL_REST_DONE)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle(title)
                .setContentText(body)
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setAutoCancel(true)
                .setSound(sound)
                .setVibrate(new long[]{0, 220, 100, 220})
                .setContentIntent(openPi);

        try {
            NotificationManagerCompat.from(ctx).notify(NOTIF_REST_DONE, b.build());
        } catch (SecurityException ignored) {
        }
    }

    private static void scheduleEndAlarm(Context ctx, long endMs, String exerciseName) {
        AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        PendingIntent pi = buildDonePi(ctx, exerciseName);
        try {
            boolean canExact = Build.VERSION.SDK_INT < Build.VERSION_CODES.S || am.canScheduleExactAlarms();
            if (canExact && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, endMs, pi);
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, endMs, pi);
            } else {
                am.setExact(AlarmManager.RTC_WAKEUP, endMs, pi);
            }
        } catch (Exception ignored) {
        }
    }

    private static PendingIntent buildDonePi(Context ctx, String exerciseName) {
        Intent intent = new Intent(ctx, BackgroundReceiver.class);
        intent.setAction(ACTION_REST_DONE);
        intent.putExtra("exercise_name", exerciseName != null ? exerciseName : "");
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0);
        return PendingIntent.getBroadcast(ctx, RC_REST_DONE, intent, flags);
    }

    private static void vibrateDone(Context ctx) {
        try {
            Vibrator v = (Vibrator) ctx.getSystemService(Context.VIBRATOR_SERVICE);
            if (v == null || !v.hasVibrator()) return;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                v.vibrate(VibrationEffect.createWaveform(new long[]{0, 220, 100, 220}, -1));
            } else {
                v.vibrate(new long[]{0, 220, 100, 220}, -1);
            }
        } catch (Exception ignored) {
        }
    }
}
