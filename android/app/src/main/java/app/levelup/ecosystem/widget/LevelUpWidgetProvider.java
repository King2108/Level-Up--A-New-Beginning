package app.levelup.ecosystem.widget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import android.widget.RemoteViews;
import app.levelup.ecosystem.MainActivity;
import app.levelup.ecosystem.R;
import app.levelup.ecosystem.background.BackgroundConstants;

/**
 * Native Android home-screen widget displaying today's tasks, streak, and water count
 * with one-tap +1 Water (queued offline until app opens) and Open Tasks actions.
 */
public class LevelUpWidgetProvider extends AppWidgetProvider {
    public static final String PREFS_NAME = "levelup_widget_prefs";
    public static final String ACTION_ADD_WATER = "app.levelup.ecosystem.ACTION_WIDGET_ADD_WATER";

    private static final String KEY_DONE = "tasks_done";
    private static final String KEY_LEFT = "tasks_left";
    private static final String KEY_STREAK = "streak_days";
    private static final String KEY_WATER = "water_glasses";
    private static final String KEY_WATER_DELTA = "water_pending_delta";
    private static final String KEY_DATE = "snapshot_date";

    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int widgetId : appWidgetIds) {
            appWidgetManager.updateAppWidget(widgetId, buildViews(context));
        }
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (intent != null && ACTION_ADD_WATER.equals(intent.getAction())) {
            SharedPreferences p = context.getApplicationContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            String today = BackgroundConstants.formatDateKey(System.currentTimeMillis());
            String savedDate = p.getString(KEY_DATE, today);
            int currentWater = today.equals(savedDate) ? p.getInt(KEY_WATER, 0) : 0;
            int pendingDelta = today.equals(savedDate) ? p.getInt(KEY_WATER_DELTA, 0) : 0;
            p.edit()
                    .putString(KEY_DATE, today)
                    .putInt(KEY_WATER, currentWater + 1)
                    .putInt(KEY_WATER_DELTA, pendingDelta + 1)
                    .apply();
            refreshAll(context);
        }
    }

    public static void saveSnapshot(Context ctx, String date, int done, int left, int streak, int water) {
        SharedPreferences p = ctx.getApplicationContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String targetDate = (date != null && !date.isEmpty()) ? date : BackgroundConstants.formatDateKey(System.currentTimeMillis());
        String prevDate = p.getString(KEY_DATE, "");
        int pendingDelta = targetDate.equals(prevDate) ? Math.max(0, p.getInt(KEY_WATER_DELTA, 0)) : 0;
        p.edit()
                .putString(KEY_DATE, targetDate)
                .putInt(KEY_DONE, Math.max(0, done))
                .putInt(KEY_LEFT, Math.max(0, left))
                .putInt(KEY_STREAK, Math.max(0, streak))
                .putInt(KEY_WATER, Math.max(0, water) + pendingDelta)
                .putInt(KEY_WATER_DELTA, pendingDelta)
                .apply();
        refreshAll(ctx);
    }

    public static int consumePendingWaterDelta(Context ctx) {
        SharedPreferences p = ctx.getApplicationContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String today = BackgroundConstants.formatDateKey(System.currentTimeMillis());
        if (!today.equals(p.getString(KEY_DATE, ""))) {
            p.edit().putInt(KEY_WATER_DELTA, 0).apply();
            return 0;
        }
        int delta = p.getInt(KEY_WATER_DELTA, 0);
        if (delta > 0) {
            p.edit().putInt(KEY_WATER_DELTA, 0).apply();
        }
        return delta;
    }

    public static void refreshAll(Context ctx) {
        try {
            AppWidgetManager mgr = AppWidgetManager.getInstance(ctx);
            int[] ids = mgr.getAppWidgetIds(new ComponentName(ctx, LevelUpWidgetProvider.class));
            if (ids != null && ids.length > 0) {
                RemoteViews views = buildViews(ctx);
                for (int id : ids) {
                    mgr.updateAppWidget(id, views);
                }
            }
        } catch (Exception ignored) {
        }
    }

    private static RemoteViews buildViews(Context ctx) {
        SharedPreferences p = ctx.getApplicationContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String today = BackgroundConstants.formatDateKey(System.currentTimeMillis());
        boolean sameDay = today.equals(p.getString(KEY_DATE, today));
        int done = sameDay ? p.getInt(KEY_DONE, 0) : 0;
        int left = sameDay ? p.getInt(KEY_LEFT, 0) : 0;
        int streak = p.getInt(KEY_STREAK, 0);
        int water = sameDay ? p.getInt(KEY_WATER, 0) : 0;

        RemoteViews views = new RemoteViews(ctx.getPackageName(), R.layout.widget_levelup);
        views.setTextViewText(R.id.widget_streak, streak + "d streak");
        views.setTextViewText(R.id.widget_tasks_summary, done + " done · " + left + " left today");
        views.setTextViewText(R.id.widget_water_summary, "Water: " + water + (water == 1 ? " glass" : " glasses"));

        int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0);

        Intent waterIntent = new Intent(ctx, LevelUpWidgetProvider.class);
        waterIntent.setAction(ACTION_ADD_WATER);
        views.setOnClickPendingIntent(R.id.widget_btn_water, PendingIntent.getBroadcast(ctx, 69001, waterIntent, flags));

        Intent openIntent = new Intent(ctx, MainActivity.class);
        openIntent.putExtra(BackgroundConstants.EXTRA_OPEN_ROUTE, "tasks");
        openIntent.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent openPi = PendingIntent.getActivity(ctx, 69002, openIntent, flags);
        views.setOnClickPendingIntent(R.id.widget_btn_tasks, openPi);
        views.setOnClickPendingIntent(R.id.widget_root, openPi);
        return views;
    }
}
