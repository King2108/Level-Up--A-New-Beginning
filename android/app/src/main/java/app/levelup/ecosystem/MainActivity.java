package app.levelup.ecosystem;

import android.content.ComponentCallbacks2;
import android.content.Context;
import android.content.Intent;
import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.WindowManager;
import android.webkit.WebSettings;
import android.webkit.WebView;
import app.levelup.ecosystem.alarm.AlarmScheduler;
import app.levelup.ecosystem.alarm.LevelUpAlarmPlugin;
import app.levelup.ecosystem.background.BackgroundScheduler;
import app.levelup.ecosystem.background.LevelUpBackgroundPlugin;
import app.levelup.ecosystem.biometric.LevelUpBiometricPlugin;
import app.levelup.ecosystem.localai.LevelUpLocalAiPlugin;
import app.levelup.ecosystem.localai.LocalAiEngine;
import app.levelup.ecosystem.location.LevelUpLocationPlugin;
import app.levelup.ecosystem.media.LevelUpMediaPlugin;
import app.levelup.ecosystem.permissions.LevelUpPermissionsPlugin;
import app.levelup.ecosystem.updater.LevelUpUpdaterPlugin;
import app.levelup.ecosystem.updater.UpdateCheckWorker;
import app.levelup.ecosystem.usage.LevelUpUsageStatsPlugin;
import app.levelup.ecosystem.usage.WellbeingMonitorScheduler;
import com.getcapacitor.BridgeActivity;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MainActivity extends BridgeActivity {
    private static final ExecutorService STARTUP_EXECUTOR = Executors.newSingleThreadExecutor(r -> {
        Thread t = new Thread(r, "LevelUp-Startup");
        t.setPriority(Thread.MIN_PRIORITY);
        return t;
    });

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Must be registered before super.onCreate so Capacitor exposes plugins to the WebView immediately
        registerPlugin(LevelUpUpdaterPlugin.class);
        registerPlugin(LevelUpLocalAiPlugin.class);
        registerPlugin(LevelUpPermissionsPlugin.class);
        registerPlugin(LevelUpLocationPlugin.class);
        registerPlugin(LevelUpMediaPlugin.class);
        registerPlugin(LevelUpUsageStatsPlugin.class);
        registerPlugin(LevelUpAlarmPlugin.class);
        registerPlugin(LevelUpBackgroundPlugin.class);
        registerPlugin(LevelUpBiometricPlugin.class);
        super.onCreate(savedInstanceState);

        LevelUpUpdaterPlugin.markOpenUpdateFromIntent(getIntent());
        LevelUpUsageStatsPlugin.markOpenWellbeingFromIntent(getIntent());
        LevelUpBackgroundPlugin.markOpenRouteFromIntent(getIntent(), this);
        handleWakeUpLockScreenFlags(getIntent());
        LevelUpAlarmPlugin.onAlarmLaunchIntent(getIntent());

        // Match native window and WebView background to LEVEL UP dark theme to prevent white flashes
        getWindow().getDecorView().setBackgroundColor(Color.parseColor("#090A0F"));

        WebView webView = getBridge().getWebView();
        if (webView != null) {
            webView.setBackgroundColor(Color.parseColor("#090A0F"));
            WebSettings settings = webView.getSettings();
            settings.setDomStorageEnabled(true);
            settings.setDatabaseEnabled(true);
            settings.setGeolocationEnabled(true);
        }

        // Defer periodic AlarmManager/WorkManager synchronization off the UI thread so cold boot is instant
        final Context appCtx = getApplicationContext();
        STARTUP_EXECUTOR.execute(() -> {
            WellbeingMonitorScheduler.syncSchedule(appCtx);
            BackgroundScheduler.rescheduleAll(appCtx);
            UpdateCheckWorker.syncSchedule(appCtx);
        });

        // FLAG_SECURE is applied dynamically only while private screens (Secret Chamber / Urge Control) are open
    }

    @Override
    protected void onStart() {
        super.onStart();
        LocalAiEngine.getInstance().cancelIdleUnload();
    }

    @Override
    protected void onStop() {
        super.onStop();
        // Gently release large native LLM buffers if user leaves the app idle for 45s
        LocalAiEngine.getInstance().scheduleIdleUnload(45_000L);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        LevelUpUpdaterPlugin.markOpenUpdateFromIntent(intent);
        LevelUpUsageStatsPlugin.markOpenWellbeingFromIntent(intent);
        LevelUpBackgroundPlugin.markOpenRouteFromIntent(intent, this);
        handleWakeUpLockScreenFlags(intent);
        LevelUpAlarmPlugin.onAlarmLaunchIntent(intent);
    }

    private void handleWakeUpLockScreenFlags(Intent intent) {
        if (intent == null) return;
        String alarmId = intent.getStringExtra(AlarmScheduler.EXTRA_ALARM_ID);
        if (alarmId == null || alarmId.isEmpty()) return;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        } else {
            getWindow().addFlags(
                    WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                            | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
                            | WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
            );
        }
    }

    @Override
    public void onTrimMemory(int level) {
        super.onTrimMemory(level);
        if (level >= ComponentCallbacks2.TRIM_MEMORY_UI_HIDDEN
                || level >= ComponentCallbacks2.TRIM_MEMORY_RUNNING_LOW) {
            LocalAiEngine.getInstance().releaseIfIdle();
        }
    }
}
