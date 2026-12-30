package app.levelup.ecosystem;

import android.content.ComponentCallbacks2;
import android.content.Intent;
import android.graphics.Color;
import android.os.Bundle;
import android.webkit.WebSettings;
import android.webkit.WebView;
import app.levelup.ecosystem.localai.LevelUpLocalAiPlugin;
import app.levelup.ecosystem.localai.LocalAiEngine;
import app.levelup.ecosystem.location.LevelUpLocationPlugin;
import app.levelup.ecosystem.permissions.LevelUpPermissionsPlugin;
import app.levelup.ecosystem.updater.LevelUpUpdaterPlugin;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Must be registered before super.onCreate so Capacitor exposes plugins to the WebView immediately
        registerPlugin(LevelUpUpdaterPlugin.class);
        registerPlugin(LevelUpLocalAiPlugin.class);
        registerPlugin(LevelUpPermissionsPlugin.class);
        registerPlugin(LevelUpLocationPlugin.class);
        super.onCreate(savedInstanceState);

        LevelUpUpdaterPlugin.markOpenUpdateFromIntent(getIntent());

        // Match native window and WebView background to LEVEL UP dark theme to prevent white flashes
        getWindow().getDecorView().setBackgroundColor(Color.parseColor("#070914"));

        WebView webView = getBridge().getWebView();
        if (webView != null) {
            webView.setBackgroundColor(Color.parseColor("#070914"));
            WebSettings settings = webView.getSettings();
            settings.setDomStorageEnabled(true);
            settings.setDatabaseEnabled(true);
            settings.setGeolocationEnabled(true);
        }

        // Block screenshots, screen recordings, and recent-app previews on Android
        getWindow().setFlags(
            android.view.WindowManager.LayoutParams.FLAG_SECURE,
            android.view.WindowManager.LayoutParams.FLAG_SECURE
        );
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        LevelUpUpdaterPlugin.markOpenUpdateFromIntent(intent);
    }

    @Override
    public void onTrimMemory(int level) {
        super.onTrimMemory(level);
        if (level >= ComponentCallbacks2.TRIM_MEMORY_RUNNING_CRITICAL
                || level >= ComponentCallbacks2.TRIM_MEMORY_COMPLETE) {
            LocalAiEngine.getInstance().releaseIfIdle();
        }
    }
}
