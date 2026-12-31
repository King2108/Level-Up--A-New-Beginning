package app.levelup.ecosystem.permissions;

import android.Manifest;
import android.app.Activity;
import android.app.AlarmManager;
import android.app.AppOpsManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.location.LocationManager;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.os.Process;
import android.provider.Settings;
import android.text.TextUtils;
import androidx.biometric.BiometricManager;
import androidx.core.app.ActivityCompat;
import androidx.core.app.NotificationManagerCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/**
 * Genuine Android permission inspection, just-in-time runtime requests,
 * and safe system Settings navigation for LEVEL UP.
 *
 * Strictly honest: never fakes granted states and never requests invasive
 * permissions that are not actively used by the current build.
 */
@CapacitorPlugin(
        name = "LevelUpPermissions",
        permissions = {
                @Permission(
                        alias = "location",
                        strings = {
                                Manifest.permission.ACCESS_FINE_LOCATION,
                                Manifest.permission.ACCESS_COARSE_LOCATION
                        }
                ),
                @Permission(
                        alias = "notifications",
                        strings = {
                                Manifest.permission.POST_NOTIFICATIONS
                        }
                ),
                @Permission(
                        alias = "camera",
                        strings = {
                                Manifest.permission.CAMERA
                        }
                )
        }
)
public class LevelUpPermissionsPlugin extends Plugin {
    private static final String PREFS_NAME = "levelup_permissions";
    private static final String KEY_ASKED_LOCATION = "asked_location";
    private static final String KEY_ASKED_NOTIFICATIONS = "asked_notifications";
    private static final String KEY_ASKED_CAMERA = "asked_camera";

    @PluginMethod
    public void getStatus(PluginCall call) {
        call.resolve(buildStatusSnapshot());
    }

    @PluginMethod
    public void requestLocation(PluginCall call) {
        Context ctx = getContext();
        if (hasPermission(ctx, Manifest.permission.ACCESS_FINE_LOCATION)) {
            call.resolve(buildStatusSnapshot());
            return;
        }
        prefs(ctx).edit().putBoolean(KEY_ASKED_LOCATION, true).apply();
        requestPermissionForAlias("location", call, "locationPermissionCallback");
    }

    @PermissionCallback
    private void locationPermissionCallback(PluginCall call) {
        call.resolve(buildStatusSnapshot());
    }

    @PluginMethod
    public void requestNotifications(PluginCall call) {
        Context ctx = getContext();
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            call.resolve(buildStatusSnapshot());
            return;
        }
        if (hasPermission(ctx, Manifest.permission.POST_NOTIFICATIONS)
                && NotificationManagerCompat.from(ctx).areNotificationsEnabled()) {
            call.resolve(buildStatusSnapshot());
            return;
        }
        prefs(ctx).edit().putBoolean(KEY_ASKED_NOTIFICATIONS, true).apply();
        requestPermissionForAlias("notifications", call, "notificationsPermissionCallback");
    }

    @PermissionCallback
    private void notificationsPermissionCallback(PluginCall call) {
        call.resolve(buildStatusSnapshot());
    }

    @PluginMethod
    public void requestCamera(PluginCall call) {
        Context ctx = getContext();
        if (hasPermission(ctx, Manifest.permission.CAMERA)) {
            call.resolve(buildStatusSnapshot());
            return;
        }
        prefs(ctx).edit().putBoolean(KEY_ASKED_CAMERA, true).apply();
        requestPermissionForAlias("camera", call, "cameraPermissionCallback");
    }

    @PermissionCallback
    private void cameraPermissionCallback(PluginCall call) {
        call.resolve(buildStatusSnapshot());
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        String target = call.getString("target", "app");
        if (target == null) target = "app";
        Context ctx = getContext();
        String pkg = ctx.getPackageName();
        Intent intent = null;

        switch (target) {
            case "notifications":
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                            .putExtra(Settings.EXTRA_APP_PACKAGE, pkg);
                } else {
                    intent = new Intent("android.settings.APP_NOTIFICATION_SETTINGS")
                            .putExtra("app_package", pkg)
                            .putExtra("app_uid", ctx.getApplicationInfo().uid);
                }
                break;
            case "location":
                intent = new Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS);
                break;
            case "battery":
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
                    if (pm != null && !pm.isIgnoringBatteryOptimizations(pkg)) {
                        intent = new Intent(
                                Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
                                Uri.parse("package:" + pkg)
                        );
                    } else {
                        intent = new Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS);
                    }
                }
                break;
            case "install_packages":
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    intent = new Intent(
                            Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                            Uri.parse("package:" + pkg)
                    );
                }
                break;
            case "usage_access":
                intent = new Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS);
                break;
            case "overlay":
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    intent = new Intent(
                            Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                            Uri.parse("package:" + pkg)
                    );
                }
                break;
            case "accessibility":
                intent = new Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS);
                break;
            case "exact_alarm":
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    intent = new Intent(
                            Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,
                            Uri.parse("package:" + pkg)
                    );
                } else {
                    intent = appDetailsIntent(pkg);
                }
                break;
            case "camera":
            case "app":
            default:
                intent = appDetailsIntent(pkg);
                break;
        }

        boolean opened = launchIntentSafely(intent);
        if (!opened) {
            opened = launchIntentSafely(appDetailsIntent(pkg));
        }
        if (!opened) {
            opened = launchIntentSafely(new Intent(Settings.ACTION_SETTINGS));
        }

        JSObject res = new JSObject();
        res.put("opened", opened);
        res.put("target", target);
        call.resolve(res);
    }

    private JSObject buildStatusSnapshot() {
        Context ctx = getContext();
        SharedPreferences sp = prefs(ctx);
        Activity activity = getActivity();

        // Location
        boolean fineGranted = hasPermission(ctx, Manifest.permission.ACCESS_FINE_LOCATION);
        boolean coarseGranted = hasPermission(ctx, Manifest.permission.ACCESS_COARSE_LOCATION);
        boolean askedLocation = sp.getBoolean(KEY_ASKED_LOCATION, false);
        String locationStatus;
        if (fineGranted) {
            locationStatus = "granted";
        } else if (coarseGranted) {
            locationStatus = "approximate";
        } else if (askedLocation && activity != null
                && !ActivityCompat.shouldShowRequestPermissionRationale(activity, Manifest.permission.ACCESS_FINE_LOCATION)
                && !ActivityCompat.shouldShowRequestPermissionRationale(activity, Manifest.permission.ACCESS_COARSE_LOCATION)) {
            locationStatus = "permanently_denied";
        } else if (askedLocation) {
            locationStatus = "denied";
        } else {
            locationStatus = "not_granted";
        }

        boolean locationServicesEnabled = isLocationServicesEnabled(ctx);

        // Notifications
        boolean notificationsEnabled = NotificationManagerCompat.from(ctx).areNotificationsEnabled();
        boolean postNotifGranted = Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU
                || hasPermission(ctx, Manifest.permission.POST_NOTIFICATIONS);
        boolean askedNotifs = sp.getBoolean(KEY_ASKED_NOTIFICATIONS, false);
        String notificationStatus;
        if (notificationsEnabled && postNotifGranted) {
            notificationStatus = "granted";
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && !postNotifGranted) {
            if (askedNotifs && activity != null
                    && !ActivityCompat.shouldShowRequestPermissionRationale(activity, Manifest.permission.POST_NOTIFICATIONS)) {
                notificationStatus = "permanently_denied";
            } else if (askedNotifs) {
                notificationStatus = "denied";
            } else {
                notificationStatus = "not_granted";
            }
        } else {
            // Disabled from Android system notification toggle
            notificationStatus = "permanently_denied";
        }

        // Battery optimization (unrestricted vs optimized)
        String batteryStatus = "granted";
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
            if (pm != null) {
                batteryStatus = pm.isIgnoringBatteryOptimizations(ctx.getPackageName())
                        ? "granted"
                        : "restricted";
            }
        }

        // Install unknown apps (for in-app APK updater)
        String installPackagesStatus = "granted";
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            installPackagesStatus = ctx.getPackageManager().canRequestPackageInstalls()
                    ? "granted"
                    : "not_granted";
        }

        // Special cross-app permissions — Usage Access is genuinely supported when user opts in; Overlay & Accessibility remain unused
        String usageAccessStatus = isUsageAccessGranted(ctx) ? "granted" : "not_granted";
        String overlayStatus = isOverlayGranted(ctx) ? "granted" : "not_required";
        String accessibilityStatus = isAccessibilityEnabledForPackage(ctx) ? "granted" : "not_required";

        // Biometrics readiness via AndroidX BiometricManager
        PackageManager pm = ctx.getPackageManager();
        BiometricManager bm = BiometricManager.from(ctx);
        int bioAuth = bm.canAuthenticate(
                BiometricManager.Authenticators.BIOMETRIC_STRONG
                        | BiometricManager.Authenticators.BIOMETRIC_WEAK
        );
        boolean hasBiometricHardware = pm.hasSystemFeature(PackageManager.FEATURE_FINGERPRINT)
                || (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && pm.hasSystemFeature(PackageManager.FEATURE_FACE))
                || (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && pm.hasSystemFeature(PackageManager.FEATURE_IRIS));
        String bioStatus = bioAuth == BiometricManager.BIOMETRIC_SUCCESS
                ? "available"
                : (hasBiometricHardware && bioAuth == BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED
                        ? "not_granted"
                        : "not_required");

        // Camera (Wake-Up Missions & Body/Outfit Scans)
        boolean cameraGranted = hasPermission(ctx, Manifest.permission.CAMERA);
        boolean askedCamera = sp.getBoolean(KEY_ASKED_CAMERA, false);
        String cameraStatus;
        if (!pm.hasSystemFeature(PackageManager.FEATURE_CAMERA_ANY)) {
            cameraStatus = "unsupported";
        } else if (cameraGranted) {
            cameraStatus = "granted";
        } else if (askedCamera && activity != null
                && !ActivityCompat.shouldShowRequestPermissionRationale(activity, Manifest.permission.CAMERA)) {
            cameraStatus = "permanently_denied";
        } else if (askedCamera) {
            cameraStatus = "denied";
        } else {
            cameraStatus = "not_granted";
        }

        // Exact alarm scheduling readiness (Android 12+)
        String exactAlarmStatus = "granted";
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            AlarmManager am = (AlarmManager) ctx.getSystemService(Context.ALARM_SERVICE);
            exactAlarmStatus = (am != null && am.canScheduleExactAlarms()) ? "granted" : "not_granted";
        }

        // Capacitor internal alias state (kept for diagnostic accuracy)
        PermissionState capLoc = getPermissionState("location");
        PermissionState capNotif = getPermissionState("notifications");

        JSObject out = new JSObject();
        out.put("platform", "android");
        out.put("sdkInt", Build.VERSION.SDK_INT);
        out.put("manufacturer", Build.MANUFACTURER != null ? Build.MANUFACTURER : "");
        out.put("model", Build.MODEL != null ? Build.MODEL : "");

        out.put("location", locationStatus);
        out.put("locationServicesEnabled", locationServicesEnabled);
        out.put("locationAliasState", capLoc != null ? capLoc.toString() : "PROMPT");

        out.put("notifications", notificationStatus);
        out.put("notificationsAliasState", capNotif != null ? capNotif.toString() : "PROMPT");
        out.put("camera", cameraStatus);
        out.put("exactAlarm", exactAlarmStatus);

        out.put("batteryOptimization", batteryStatus);
        out.put("installPackages", installPackagesStatus);

        out.put("usageAccess", usageAccessStatus);
        out.put("usageAccessSupportedByBuild", true);

        out.put("overlay", overlayStatus);
        out.put("overlaySupportedByBuild", false);

        out.put("accessibility", accessibilityStatus);
        out.put("accessibilitySupportedByBuild", true);

        out.put("biometrics", bioStatus);
        out.put("backgroundLocationSupportedByBuild", false);

        return out;
    }

    private boolean hasPermission(Context ctx, String perm) {
        return ContextCompat.checkSelfPermission(ctx, perm) == PackageManager.PERMISSION_GRANTED;
    }

    private SharedPreferences prefs(Context ctx) {
        return ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    private boolean isLocationServicesEnabled(Context ctx) {
        try {
            LocationManager lm = (LocationManager) ctx.getSystemService(Context.LOCATION_SERVICE);
            if (lm == null) return false;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                return lm.isLocationEnabled();
            }
            @SuppressWarnings("deprecation")
            int mode = Settings.Secure.getInt(
                    ctx.getContentResolver(),
                    Settings.Secure.LOCATION_MODE,
                    Settings.Secure.LOCATION_MODE_OFF
            );
            return mode != Settings.Secure.LOCATION_MODE_OFF;
        } catch (Exception e) {
            return true;
        }
    }

    @SuppressWarnings("deprecation")
    private boolean isUsageAccessGranted(Context ctx) {
        try {
            AppOpsManager appOps = (AppOpsManager) ctx.getSystemService(Context.APP_OPS_SERVICE);
            if (appOps == null) return false;
            int mode;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                mode = appOps.unsafeCheckOpNoThrow(
                        AppOpsManager.OPSTR_GET_USAGE_STATS,
                        Process.myUid(),
                        ctx.getPackageName()
                );
            } else {
                mode = appOps.checkOpNoThrow(
                        AppOpsManager.OPSTR_GET_USAGE_STATS,
                        Process.myUid(),
                        ctx.getPackageName()
                );
            }
            return mode == AppOpsManager.MODE_ALLOWED;
        } catch (Exception e) {
            return false;
        }
    }

    private boolean isOverlayGranted(Context ctx) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                return Settings.canDrawOverlays(ctx);
            }
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    private boolean isAccessibilityEnabledForPackage(Context ctx) {
        try {
            String enabled = Settings.Secure.getString(
                    ctx.getContentResolver(),
                    Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES
            );
            if (TextUtils.isEmpty(enabled)) return false;
            String pkgPrefix = ctx.getPackageName() + "/";
            for (String service : enabled.split(":")) {
                if (service.startsWith(pkgPrefix)) {
                    return true;
                }
            }
            return false;
        } catch (Exception e) {
            return false;
        }
    }

    private Intent appDetailsIntent(String pkg) {
        return new Intent(
                Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                Uri.parse("package:" + pkg)
        );
    }

    private boolean launchIntentSafely(Intent intent) {
        if (intent == null) return false;
        try {
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            Activity activity = getActivity();
            if (activity != null) {
                activity.startActivity(intent);
            } else {
                getContext().startActivity(intent);
            }
            return true;
        } catch (Exception e) {
            return false;
        }
    }
}
