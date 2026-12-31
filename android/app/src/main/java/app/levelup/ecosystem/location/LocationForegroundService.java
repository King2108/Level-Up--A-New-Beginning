package app.levelup.ecosystem.location;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import androidx.core.app.NotificationCompat;
import androidx.core.content.ContextCompat;
import app.levelup.ecosystem.MainActivity;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Genuine Android Foreground Service for GPS run tracking.
 * Keeps GPS route collection and moving-time clock active when the screen locks
 * or the user temporarily switches apps during an outdoor run.
 */
public class LocationForegroundService extends Service {
    public static final String ACTION_START = "app.levelup.ecosystem.location.START";
    public static final String ACTION_PAUSE = "app.levelup.ecosystem.location.PAUSE";
    public static final String ACTION_RESUME = "app.levelup.ecosystem.location.RESUME";
    public static final String ACTION_STOP = "app.levelup.ecosystem.location.STOP";

    public static final String EXTRA_RUN_TYPE = "runType";
    public static final String EXTRA_TITLE = "title";
    public static final String EXTRA_UNIT = "unit";
    public static final String EXTRA_AUTO_PAUSE = "autoPause";

    private static final String CHANNEL_ID = "levelup_run_tracking";
    private static final int NOTIFICATION_ID = 4401;

    public interface SnapshotListener {
        void onSnapshot(JSObject snapshot);
    }

    public static final class TrackPoint {
        public final double lat;
        public final double lng;
        public final Double alt;
        public final long ts;
        public final int accuracy;

        public TrackPoint(double lat, double lng, Double alt, long ts, int accuracy) {
            this.lat = lat;
            this.lng = lng;
            this.alt = alt;
            this.ts = ts;
            this.accuracy = accuracy;
        }
    }

    private static final Object LOCK = new Object();
    private static volatile SnapshotListener listener;
    private static boolean active = false;
    private static boolean paused = false;
    private static String runType = "easy";
    private static String runTitle = "Running Session";
    private static String unit = "km";
    private static boolean autoPause = true;
    private static long elapsedSec = 0;
    private static long movingSec = 0;
    private static double distanceM = 0;
    private static double elevationGainM = 0;
    private static Integer lastAccuracyM = null;
    private static long lastMoveTsMs = 0;
    private static final List<TrackPoint> points = new ArrayList<>();

    private LocationManager locationManager;
    private final Handler handler = new Handler(Looper.getMainLooper());
    private long tickCounter = 0;

    public static void setListener(SnapshotListener l) {
        listener = l;
    }

    public static JSObject getSnapshotObject() {
        synchronized (LOCK) {
            JSObject obj = new JSObject();
            obj.put("active", active);
            obj.put("paused", paused);
            obj.put("runType", runType);
            obj.put("title", runTitle);
            obj.put("unit", unit);
            obj.put("autoPause", autoPause);
            obj.put("elapsedSec", elapsedSec);
            obj.put("movingSec", movingSec);
            obj.put("distanceM", Math.round(distanceM * 10.0) / 10.0);
            obj.put("elevationGainM", Math.round(elevationGainM * 10.0) / 10.0);
            if (lastAccuracyM != null) {
                obj.put("lastAccuracyM", lastAccuracyM);
            }
            JSArray arr = new JSArray();
            for (TrackPoint p : points) {
                JSObject pt = new JSObject();
                pt.put("lat", p.lat);
                pt.put("lng", p.lng);
                if (p.alt != null) {
                    pt.put("alt", p.alt);
                } else {
                    pt.put("alt", JSObject.NULL);
                }
                pt.put("ts", p.ts);
                pt.put("accuracy", p.accuracy);
                arr.put(pt);
            }
            obj.put("points", arr);
            return obj;
        }
    }

    public static void resetSessionState() {
        synchronized (LOCK) {
            active = false;
            paused = false;
            elapsedSec = 0;
            movingSec = 0;
            distanceM = 0;
            elevationGainM = 0;
            lastAccuracyM = null;
            lastMoveTsMs = 0;
            points.clear();
        }
    }

    private final Runnable ticker = new Runnable() {
        @Override
        public void run() {
            boolean shouldSchedule = false;
            boolean shouldNotifyNotif = false;
            synchronized (LOCK) {
                if (active && !paused) {
                    elapsedSec += 1;
                    long now = System.currentTimeMillis();
                    if (!autoPause || (lastMoveTsMs > 0 && (now - lastMoveTsMs) < 8000)) {
                        movingSec += 1;
                    }
                    tickCounter += 1;
                    shouldNotifyNotif = (tickCounter % 2 == 0);
                    shouldSchedule = true;
                }
            }
            if (shouldSchedule) {
                if (shouldNotifyNotif) {
                    updateNotification();
                }
                notifyListener();
                handler.postDelayed(this, 1000L);
            }
        }
    };

    private final LocationListener gpsListener = new LocationListener() {
        @Override
        public void onLocationChanged(Location loc) {
            if (loc == null) return;
            synchronized (LOCK) {
                if (!active || paused) return;

                int acc = Math.round(loc.hasAccuracy() ? loc.getAccuracy() : 0f);
                lastAccuracyM = acc;

                if (!points.isEmpty() && acc > 60) {
                    return;
                }

                Double alt = loc.hasAltitude() ? loc.getAltitude() : null;
                long ts = loc.getTime() > 0 ? loc.getTime() : System.currentTimeMillis();
                TrackPoint next = new TrackPoint(loc.getLatitude(), loc.getLongitude(), alt, ts, acc);

                if (!points.isEmpty()) {
                    TrackPoint prev = points.get(points.size() - 1);
                    float[] results = new float[1];
                    Location.distanceBetween(prev.lat, prev.lng, next.lat, next.lng, results);
                    double delta = results[0];
                    if (delta < 2.5) {
                        notifyListener();
                        return;
                    }
                    distanceM += delta;
                    lastMoveTsMs = System.currentTimeMillis();
                    if (next.alt != null && prev.alt != null && next.alt > prev.alt) {
                        elevationGainM += (next.alt - prev.alt);
                    }
                } else {
                    lastMoveTsMs = System.currentTimeMillis();
                }

                points.add(next);
            }
            updateNotification();
            notifyListener();
        }

        @Override
        public void onStatusChanged(String provider, int status, Bundle extras) {}

        @Override
        public void onProviderEnabled(String provider) {}

        @Override
        public void onProviderDisabled(String provider) {}
    };

    @Override
    public void onCreate() {
        super.onCreate();
        locationManager = (LocationManager) getSystemService(Context.LOCATION_SERVICE);
        createChannel();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String action = intent != null ? intent.getAction() : null;
        if (ACTION_START.equals(action)) {
            stopGpsUpdates();
            synchronized (LOCK) {
                active = true;
                paused = false;
                runType = intent.getStringExtra(EXTRA_RUN_TYPE) != null
                        ? intent.getStringExtra(EXTRA_RUN_TYPE) : "easy";
                runTitle = intent.getStringExtra(EXTRA_TITLE) != null
                        ? intent.getStringExtra(EXTRA_TITLE) : "Running Session";
                unit = "mi".equals(intent.getStringExtra(EXTRA_UNIT)) ? "mi" : "km";
                autoPause = intent.getBooleanExtra(EXTRA_AUTO_PAUSE, true);
                elapsedSec = 0;
                movingSec = 0;
                distanceM = 0;
                elevationGainM = 0;
                lastAccuracyM = null;
                lastMoveTsMs = System.currentTimeMillis();
                tickCounter = 0;
                points.clear();
            }
            if (!promoteToForeground()) {
                synchronized (LOCK) {
                    active = false;
                    paused = false;
                }
                stopSelf();
                return START_NOT_STICKY;
            }
            startGpsUpdates();
            handler.removeCallbacks(ticker);
            handler.postDelayed(ticker, 1000L);
            notifyListener();
        } else if (ACTION_PAUSE.equals(action)) {
            synchronized (LOCK) {
                if (!active) {
                    stopSelf();
                    return START_NOT_STICKY;
                }
                paused = true;
            }
            stopGpsUpdates();
            handler.removeCallbacks(ticker);
            updateNotification();
            notifyListener();
        } else if (ACTION_RESUME.equals(action)) {
            boolean isActive;
            synchronized (LOCK) {
                isActive = active;
                if (active) {
                    paused = false;
                    lastMoveTsMs = System.currentTimeMillis();
                }
            }
            if (!isActive) {
                stopSelf();
                return START_NOT_STICKY;
            }
            if (!promoteToForeground()) {
                synchronized (LOCK) {
                    paused = true;
                }
                notifyListener();
                return START_NOT_STICKY;
            }
            startGpsUpdates();
            handler.removeCallbacks(ticker);
            handler.postDelayed(ticker, 1000L);
            updateNotification();
            notifyListener();
        } else if (ACTION_STOP.equals(action)) {
            stopGpsUpdates();
            handler.removeCallbacks(ticker);
            synchronized (LOCK) {
                active = false;
                paused = false;
                tickCounter = 0;
            }
            notifyListener();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                stopForeground(STOP_FOREGROUND_REMOVE);
            } else {
                stopForeground(true);
            }
            stopSelf();
        }
        return START_NOT_STICKY;
    }

    @Override
    public void onDestroy() {
        stopGpsUpdates();
        handler.removeCallbacks(ticker);
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    private boolean promoteToForeground() {
        Notification notification = buildNotification();
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(
                        NOTIFICATION_ID,
                        notification,
                        ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION
                );
            } else {
                startForeground(NOTIFICATION_ID, notification);
            }
            return true;
        } catch (RuntimeException ignored) {
            return false;
        }
    }

    private void startGpsUpdates() {
        if (locationManager == null) return;
        boolean hasFine = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION)
                == PackageManager.PERMISSION_GRANTED;
        boolean hasCoarse = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_COARSE_LOCATION)
                == PackageManager.PERMISSION_GRANTED;
        if (!hasFine && !hasCoarse) return;

        try {
            if (locationManager.isProviderEnabled(LocationManager.GPS_PROVIDER)) {
                locationManager.requestLocationUpdates(
                        LocationManager.GPS_PROVIDER,
                        1000L,
                        1.0f,
                        gpsListener,
                        Looper.getMainLooper()
                );
            } else if (locationManager.isProviderEnabled(LocationManager.NETWORK_PROVIDER)) {
                locationManager.requestLocationUpdates(
                        LocationManager.NETWORK_PROVIDER,
                        2000L,
                        2.0f,
                        gpsListener,
                        Looper.getMainLooper()
                );
            }
        } catch (SecurityException ignored) {
            // Permission revoked mid-session
        } catch (Exception ignored) {
            // Ignore provider errors safely
        }
    }

    private void stopGpsUpdates() {
        if (locationManager == null) return;
        try {
            locationManager.removeUpdates(gpsListener);
        } catch (Exception ignored) {
            // Ignore
        }
    }

    private void createChannel() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        NotificationChannel ch = new NotificationChannel(
                CHANNEL_ID,
                "Running GPS Tracker",
                NotificationManager.IMPORTANCE_LOW
        );
        ch.setDescription("Live distance and time tracking while running");
        ch.setShowBadge(false);
        nm.createNotificationChannel(ch);
    }

    private Notification buildNotification() {
        Intent openIntent = new Intent(this, MainActivity.class);
        openIntent.addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int pendingFlags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.M
                ? PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
                : PendingIntent.FLAG_UPDATE_CURRENT;
        PendingIntent contentIntent = PendingIntent.getActivity(this, 0, openIntent, pendingFlags);

        double unitMeters = "mi".equals(unit) ? 1609.344 : 1000.0;
        double distVal;
        long sec;
        boolean isPaused;
        String label;
        synchronized (LOCK) {
            distVal = distanceM / unitMeters;
            sec = movingSec;
            isPaused = paused;
            label = runTitle;
        }
        long m = sec / 60;
        long s = sec % 60;
        String content = String.format(
                Locale.US,
                "%s · %.2f %s · %02d:%02d",
                isPaused ? "Paused" : "Tracking",
                distVal,
                unit,
                m,
                s
        );

        return new NotificationCompat.Builder(this, CHANNEL_ID)
                .setContentTitle("LEVEL UP · " + label)
                .setContentText(content)
                .setSmallIcon(android.R.drawable.ic_menu_mylocation)
                .setOngoing(!isPaused)
                .setOnlyAlertOnce(true)
                .setContentIntent(contentIntent)
                .build();
    }

    private void updateNotification() {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            nm.notify(NOTIFICATION_ID, buildNotification());
        }
    }

    private void notifyListener() {
        SnapshotListener l = listener;
        if (l != null) {
            l.onSnapshot(getSnapshotObject());
        }
    }
}
