package app.levelup.ecosystem.discipline;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.os.Bundle;
import android.os.CountDownTimer;
import android.view.Gravity;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;
import app.levelup.ecosystem.background.BackgroundStorage;

/**
 * Optional, calm breathing pause screen shown briefly before a tracked distraction app opens.
 * Never locks the user out permanently: offers "Go Back Home" immediately and unlocks
 * "Continue intentionally" right after the short countdown.
 */
public class PauseOverlayActivity extends Activity {
    public static final String EXTRA_PKG = "pause_target_pkg";
    public static final String EXTRA_APP_NAME = "pause_target_name";
    public static final String EXTRA_SECONDS = "pause_seconds";
    public static final String EXTRA_MESSAGE = "pause_message";

    private CountDownTimer timer;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);

        final String pkg = getIntent().getStringExtra(EXTRA_PKG);
        String appName = getIntent().getStringExtra(EXTRA_APP_NAME);
        int seconds = Math.max(3, Math.min(30, getIntent().getIntExtra(EXTRA_SECONDS, 10)));
        String message = getIntent().getStringExtra(EXTRA_MESSAGE);
        if (appName == null || appName.trim().isEmpty()) appName = "this app";
        if (message == null || message.trim().isEmpty()) {
            message = "Are you intentionally opening this app, or scrolling automatically?";
        }

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setGravity(Gravity.CENTER);
        root.setBackgroundColor(Color.parseColor("#08090C"));
        int pad = dp(28);
        root.setPadding(pad, pad, pad, pad);

        TextView kicker = new TextView(this);
        kicker.setText("LEVEL UP · PAUSE");
        kicker.setTextColor(Color.parseColor("#F97316"));
        kicker.setTextSize(12);
        kicker.setTypeface(null, Typeface.BOLD);
        kicker.setGravity(Gravity.CENTER);
        root.addView(kicker);

        TextView countdown = new TextView(this);
        countdown.setText(String.valueOf(seconds));
        countdown.setTextColor(Color.parseColor("#F8FAFC"));
        countdown.setTextSize(56);
        countdown.setTypeface(null, Typeface.BOLD);
        countdown.setGravity(Gravity.CENTER);
        countdown.setPadding(0, dp(24), 0, dp(10));
        root.addView(countdown);

        TextView heading = new TextView(this);
        heading.setText("Take one breath before " + appName);
        heading.setTextColor(Color.parseColor("#F8FAFC"));
        heading.setTextSize(18);
        heading.setTypeface(null, Typeface.BOLD);
        heading.setGravity(Gravity.CENTER);
        root.addView(heading);

        TextView body = new TextView(this);
        body.setText(message);
        body.setTextColor(Color.parseColor("#94A3B8"));
        body.setTextSize(14);
        body.setGravity(Gravity.CENTER);
        body.setPadding(0, dp(12), 0, dp(32));
        root.addView(body);

        Button homeBtn = new Button(this);
        homeBtn.setText("Go Back Home");
        homeBtn.setAllCaps(false);
        homeBtn.setTextColor(Color.WHITE);
        homeBtn.setBackgroundColor(Color.parseColor("#F97316"));
        homeBtn.setPadding(dp(24), dp(14), dp(24), dp(14));
        homeBtn.setOnClickListener(v -> {
            Intent home = new Intent(Intent.ACTION_MAIN);
            home.addCategory(Intent.CATEGORY_HOME);
            home.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(home);
            finish();
        });
        LinearLayout.LayoutParams btnParams = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
        );
        btnParams.bottomMargin = dp(12);
        root.addView(homeBtn, btnParams);

        Button continueBtn = new Button(this);
        continueBtn.setText("Continue in " + seconds + "s...");
        continueBtn.setAllCaps(false);
        continueBtn.setEnabled(false);
        continueBtn.setTextColor(Color.parseColor("#94A3B8"));
        continueBtn.setBackgroundColor(Color.parseColor("#181B22"));
        continueBtn.setPadding(dp(24), dp(12), dp(24), dp(12));
        continueBtn.setOnClickListener(v -> {
            if (pkg != null && !pkg.isEmpty()) {
                // Allow 15 minutes of uninterrupted intentional use before pausing again
                BackgroundStorage.setDisciplineCooldown(this, "pause_allow_" + pkg, System.currentTimeMillis());
            }
            finish();
        });
        root.addView(continueBtn, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
        ));

        setContentView(root);

        timer = new CountDownTimer(seconds * 1000L, 1000L) {
            @Override
            public void onTick(long msLeft) {
                int s = (int) Math.ceil(msLeft / 1000.0);
                countdown.setText(String.valueOf(s));
                continueBtn.setText("Continue in " + s + "s...");
            }

            @Override
            public void onFinish() {
                countdown.setText("0");
                continueBtn.setEnabled(true);
                continueBtn.setText("Continue intentionally");
                continueBtn.setTextColor(Color.parseColor("#F8FAFC"));
            }
        }.start();
    }

    @Override
    protected void onDestroy() {
        if (timer != null) timer.cancel();
        super.onDestroy();
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }
}
