package app.levelup.ecosystem.alarm;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import android.os.VibrationAttributes;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import androidx.core.app.NotificationCompat;
import app.levelup.ecosystem.MainActivity;
import app.levelup.ecosystem.R;
import org.json.JSONObject;

/**
 * Dedicated Foreground Service (mediaPlayback) that handles audible alarm ringing
 * on USAGE_ALARM, vibration, WakeLock acquisition, and FullScreenIntent launch.
 * Properly releases all audio/vibration/WakeLock resources when stopped.
 */
public class AlarmForegroundService extends Service {
    public static final String CHANNEL_ID = "levelup_wakeup_alarm_v1";
    public static final int NOTIF_ID = 9401;
    public static final String ACTION_START_ALARM = "app.levelup.ecosystem.alarm.START";
    public static final String ACTION_STOP_ALARM = "app.levelup.ecosystem.alarm.STOP";
    private static final long MAX_WAKELOCK_MS = 12L * 60L * 1000L; // 12 minutes max

    private MediaPlayer mediaPlayer;
    private Vibrator vibrator;
    private PowerManager.WakeLock wakeLock;
    private String currentAlarmId = "";

    public static void startAlarmRinging(Context context, String alarmId) {
        Intent svc = new Intent(context.getApplicationContext(), AlarmForegroundService.class);
        svc.setAction(ACTION_START_ALARM);
        svc.putExtra(AlarmScheduler.EXTRA_ALARM_ID, alarmId);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            context.getApplicationContext().startForegroundService(svc);
        } else {
            context.getApplicationContext().startService(svc);
        }
    }

    public static void stopAlarmRinging(Context context) {
        Intent svc = new Intent(context.getApplicationContext(), AlarmForegroundService.class);
        svc.setAction(ACTION_STOP_ALARM);
        try {
            context.getApplicationContext().stopService(svc);
        } catch (Exception ignored) {
        }
    }

    @Override
    public void onCreate() {
        super.onCreate();
        ensureChannel();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent != null ? intent.getAction() : ACTION_START_ALARM;
        if (ACTION_STOP_ALARM.equals(action)) {
            releaseAllMedia();
            stopSelf();
            return START_NOT_STICKY;
        }

        String alarmId = intent != null ? intent.getStringExtra(AlarmScheduler.EXTRA_ALARM_ID) : "";
        String storedActiveId = AlarmStorage.getActiveAlarmId(this);
        String storedActiveState = AlarmStorage.getActiveState(this);
        if (alarmId == null || alarmId.isEmpty()) {
            alarmId = storedActiveId;
        }
        // Prevent redelivered intents from ringing a ghost alarm after dismissal/completion
        if (alarmId == null || alarmId.isEmpty() || !alarmId.equals(storedActiveId) || !"ringing".equals(storedActiveState)) {
            releaseAllMedia();
            stopSelf();
            return START_NOT_STICKY;
        }
        currentAlarmId = alarmId;

        JSONObject alarm = AlarmStorage.findAlarmById(this, currentAlarmId);
        int volumePct = alarm != null ? Math.min(100, Math.max(15, alarm.optInt("volumePct", 85))) : 85;
        boolean vibrate = alarm == null || alarm.optBoolean("vibrate", true);
        String soundUriStr = alarm != null ? alarm.optString("soundUri", "") : "";

        Notification notification = buildAlarmNotification(currentAlarmId);
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(NOTIF_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            } else {
                startForeground(NOTIF_ID, notification);
            }
        } catch (RuntimeException ignored) {
            releaseAllMedia();
            stopSelf();
            return START_NOT_STICKY;
        }

        acquireWakeLock();
        startAudioLoop(soundUriStr, volumePct / 100f);
        if (vibrate) {
            startVibration();
        }

        // Attempt immediate Activity presentation alongside FullScreenIntent
        launchAlarmActivity(currentAlarmId);
        LevelUpAlarmPlugin.notifyActiveTrigger(currentAlarmId, AlarmStorage.getActiveTriggeredMs(this));

        return START_REDELIVER_INTENT;
    }

    @Override
    public void onDestroy() {
        releaseAllMedia();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private void ensureChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        if (nm.getNotificationChannel(CHANNEL_ID) != null) return;
        NotificationChannel ch = new NotificationChannel(
                CHANNEL_ID,
                "Wake-Up Missions Alarms",
                NotificationManager.IMPORTANCE_HIGH
        );
        ch.setDescription("High-priority alarm notifications for Wake-Up Missions");
        ch.setBypassDnd(true);
        ch.enableVibration(true);
        ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        // Channel sound null because AlarmForegroundService plays the selected alarm tone directly with loop & volume
        ch.setSound(null, null);
        nm.createNotificationChannel(ch);
    }

    private Notification buildAlarmNotification(String alarmId) {
        Intent fullIntent = new Intent(this, MainActivity.class);
        fullIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        fullIntent.putExtra(AlarmScheduler.EXTRA_ALARM_ID, alarmId);

        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent fullPending = PendingIntent.getActivity(this, 9402, fullIntent, flags);

        // Intentionally generic lockscreen wording so no private data is exposed
        return new NotificationCompat.Builder(this, CHANNEL_ID)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle("Wake-Up Mission Active")
                .setContentText("Tap to open your wake-up mission and stop the alarm.")
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setCategory(NotificationCompat.CATEGORY_ALARM)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setOngoing(true)
                .setAutoCancel(false)
                .setContentIntent(fullPending)
                .setFullScreenIntent(fullPending, true)
                .build();
    }

    private void launchAlarmActivity(String alarmId) {
        try {
            Intent i = new Intent(this, MainActivity.class);
            i.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
            i.putExtra(AlarmScheduler.EXTRA_ALARM_ID, alarmId);
            startActivity(i);
        } catch (Exception ignored) {
            // FullScreenIntent notification handles background activity launch restrictions gracefully
        }
    }

    private void acquireWakeLock() {
        try {
            if (wakeLock != null && wakeLock.isHeld()) return;
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            if (pm != null) {
                wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "levelup:WakeUpAlarmLock");
                wakeLock.acquire(MAX_WAKELOCK_MS);
            }
        } catch (Exception ignored) {
        }
    }

    private void startAudioLoop(String customUriStr, float volume) {
        stopAudio();
        try {
            Uri uri = null;
            if (customUriStr != null && !customUriStr.isEmpty()) {
                uri = Uri.parse(customUriStr);
            }
            if (uri == null) {
                uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
            }
            if (uri == null) {
                uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
            }
            if (uri == null) return;

            mediaPlayer = new MediaPlayer();
            mediaPlayer.setDataSource(this, uri);
            mediaPlayer.setAudioAttributes(
                    new AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_ALARM)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                            .build()
            );
            mediaPlayer.setLooping(true);
            float clamped = Math.min(1.0f, Math.max(0.15f, volume));
            mediaPlayer.setVolume(clamped, clamped);
            mediaPlayer.prepare();
            mediaPlayer.start();
        } catch (Exception e) {
            // Fallback to default system alarm tone if selected URI becomes inaccessible
            try {
                stopAudio();
                Uri fallback = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM);
                if (fallback != null) {
                    mediaPlayer = new MediaPlayer();
                    mediaPlayer.setDataSource(this, fallback);
                    mediaPlayer.setAudioAttributes(
                            new AudioAttributes.Builder()
                                    .setUsage(AudioAttributes.USAGE_ALARM)
                                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                                    .build()
                    );
                    mediaPlayer.setLooping(true);
                    mediaPlayer.setVolume(0.85f, 0.85f);
                    mediaPlayer.prepare();
                    mediaPlayer.start();
                }
            } catch (Exception ignored) {
            }
        }
    }

    private void startVibration() {
        stopVibration();
        try {
            long[] pattern = new long[]{0L, 600L, 400L, 600L, 900L};
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                VibratorManager vm = (VibratorManager) getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                if (vm != null) vibrator = vm.getDefaultVibrator();
            } else {
                vibrator = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
            }
            if (vibrator == null || !vibrator.hasVibrator()) return;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                VibrationAttributes attrs = new VibrationAttributes.Builder()
                        .setUsage(VibrationAttributes.USAGE_ALARM)
                        .build();
                vibrator.vibrate(VibrationEffect.createWaveform(pattern, 0), attrs);
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                vibrator.vibrate(VibrationEffect.createWaveform(pattern, 0));
            } else {
                @SuppressWarnings("deprecation")
                long[] p = pattern;
                vibrator.vibrate(p, 0);
            }
        } catch (Exception ignored) {
        }
    }

    private void stopAudio() {
        if (mediaPlayer != null) {
            try {
                if (mediaPlayer.isPlaying()) mediaPlayer.stop();
            } catch (Exception ignored) {
            }
            try {
                mediaPlayer.release();
            } catch (Exception ignored) {
            }
            mediaPlayer = null;
        }
    }

    private void stopVibration() {
        if (vibrator != null) {
            try {
                vibrator.cancel();
            } catch (Exception ignored) {
            }
            vibrator = null;
        }
    }

    private void releaseAllMedia() {
        stopAudio();
        stopVibration();
        if (wakeLock != null) {
            try {
                if (wakeLock.isHeld()) wakeLock.release();
            } catch (Exception ignored) {
            }
            wakeLock = null;
        }
    }
}
