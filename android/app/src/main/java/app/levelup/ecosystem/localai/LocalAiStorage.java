package app.levelup.ecosystem.localai;

import android.app.ActivityManager;
import android.content.Context;
import android.content.SharedPreferences;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.os.Build;
import android.os.StatFs;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import java.io.File;

/**
 * Isolated SharedPreferences store and hardware inspection helpers for on-device LEVEL UP AI.
 */
public final class LocalAiStorage {

    private static final String KEY_INSTALLED_MODEL_ID = "installed_model_id";
    private static final String KEY_INSTALLED_VERSION = "installed_version";
    private static final String KEY_INSTALLED_SHA256 = "installed_sha256";
    private static final String KEY_INSTALLED_SIZE = "installed_size_bytes";
    private static final String KEY_VERIFIED = "installed_verified";

    private static final String KEY_DL_STATUS = "dl_status";
    private static final String KEY_DL_MODEL_ID = "dl_model_id";
    private static final String KEY_DL_BYTES = "dl_bytes";
    private static final String KEY_DL_TOTAL = "dl_total";
    private static final String KEY_DL_PCT = "dl_pct";
    private static final String KEY_DL_ERROR = "dl_error";
    private static final String KEY_DL_ERROR_CODE = "dl_error_code";
    private static final String KEY_DL_SESSION_ID = "dl_session_id";
    private static final String KEY_DL_USER_PAUSED = "dl_user_paused";
    private static final String KEY_DL_SPEED_BPS = "dl_speed_bps";

    private static final String KEY_WIFI_ONLY = "pref_wifi_only";
    private static final String KEY_AUTO_UPDATE = "pref_auto_update";
    private static final String KEY_BACKEND_PREF = "pref_backend";
    private static final String KEY_MAX_TOKENS = "pref_max_tokens";
    private static final String KEY_TEMPERATURE = "pref_temperature";
    private static final String KEY_PERF_PROFILE = "pref_perf_profile";

    private static final String KEY_LAST_LOAD_MS = "metric_last_load_ms";
    private static final String KEY_LAST_FIRST_TOKEN_MS = "metric_last_first_token_ms";
    private static final String KEY_LAST_TPS = "metric_last_tps";
    private static final String KEY_LAST_BACKEND = "metric_last_backend";
    private static final String KEY_LAST_TOTAL_MS = "metric_last_total_ms";

    private final Context appContext;
    private final SharedPreferences prefs;

    public LocalAiStorage(Context context) {
        this.appContext = context.getApplicationContext();
        this.prefs = appContext.getSharedPreferences(LocalAiConstants.PREFS_NAME, Context.MODE_PRIVATE);
    }

    public String getInstalledModelId() {
        String id = prefs.getString(KEY_INSTALLED_MODEL_ID, "");
        if (id != null && !id.isEmpty()) {
            LocalAiConstants.ModelSpec spec = LocalAiConstants.findModelById(id);
            if (spec != null && LocalAiConstants.getModelFile(appContext, spec).exists()) {
                return id;
            }
        }
        return "";
    }

    public void setInstalledModel(LocalAiConstants.ModelSpec spec, long actualSizeBytes, boolean verified) {
        prefs.edit()
                .putString(KEY_INSTALLED_MODEL_ID, spec.id)
                .putString(KEY_INSTALLED_VERSION, spec.version)
                .putString(KEY_INSTALLED_SHA256, spec.sha256)
                .putLong(KEY_INSTALLED_SIZE, actualSizeBytes)
                .putBoolean(KEY_VERIFIED, verified)
                .apply();
    }

    public void clearInstalledModel(String modelId) {
        String current = prefs.getString(KEY_INSTALLED_MODEL_ID, "");
        if (modelId == null || modelId.isEmpty() || modelId.equals(current)) {
            prefs.edit()
                    .putString(KEY_INSTALLED_MODEL_ID, "")
                    .putString(KEY_INSTALLED_VERSION, "")
                    .putString(KEY_INSTALLED_SHA256, "")
                    .putLong(KEY_INSTALLED_SIZE, 0L)
                    .putBoolean(KEY_VERIFIED, false)
                    .putLong(KEY_LAST_LOAD_MS, 0L)
                    .putLong(KEY_LAST_FIRST_TOKEN_MS, 0L)
                    .putFloat(KEY_LAST_TPS, 0f)
                    .putString(KEY_LAST_BACKEND, "")
                    .putLong(KEY_LAST_TOTAL_MS, 0L)
                    .apply();
        }
    }

    public boolean isVerified() {
        return prefs.getBoolean(KEY_VERIFIED, false);
    }

    public void setVerified(boolean verified) {
        prefs.edit().putBoolean(KEY_VERIFIED, verified).apply();
    }

    public String getDownloadStatus() {
        return prefs.getString(KEY_DL_STATUS, "idle");
    }

    public String getDownloadingModelId() {
        return prefs.getString(KEY_DL_MODEL_ID, "");
    }

    public long getDownloadedBytes() {
        return prefs.getLong(KEY_DL_BYTES, 0L);
    }

    public long getDownloadTotalBytes() {
        return prefs.getLong(KEY_DL_TOTAL, 0L);
    }

    public int getDownloadPct() {
        return prefs.getInt(KEY_DL_PCT, 0);
    }

    public String getDownloadError() {
        return prefs.getString(KEY_DL_ERROR, "");
    }

    public String getDownloadErrorCode() {
        return prefs.getString(KEY_DL_ERROR_CODE, "");
    }

    public String getActiveDownloadSessionId() {
        return prefs.getString(KEY_DL_SESSION_ID, "");
    }

    public boolean isCurrentDownloadSession(String sessionId) {
        if (sessionId == null || sessionId.isEmpty()) return false;
        return sessionId.equals(prefs.getString(KEY_DL_SESSION_ID, ""));
    }

    public boolean isUserPaused() {
        return prefs.getBoolean(KEY_DL_USER_PAUSED, false);
    }

    public long getDownloadSpeedBps() {
        return prefs.getLong(KEY_DL_SPEED_BPS, 0L);
    }

    public String beginDownloadSession() {
        String id = "dl_" + System.currentTimeMillis() + "_" + System.nanoTime();
        prefs.edit()
                .putString(KEY_DL_SESSION_ID, id)
                .putBoolean(KEY_DL_USER_PAUSED, false)
                .putLong(KEY_DL_SPEED_BPS, 0L)
                .commit();
        return id;
    }

    public void markUserPaused() {
        prefs.edit()
                .putBoolean(KEY_DL_USER_PAUSED, true)
                .putLong(KEY_DL_SPEED_BPS, 0L)
                .commit();
    }

    public void invalidateDownloadSession() {
        prefs.edit()
                .putString(KEY_DL_SESSION_ID, "")
                .putBoolean(KEY_DL_USER_PAUSED, false)
                .putLong(KEY_DL_SPEED_BPS, 0L)
                .commit();
    }

    public void setDownloadState(
            String status,
            String modelId,
            long downloadedBytes,
            long totalBytes,
            int pct,
            String error,
            String errorCode
    ) {
        setDownloadState(status, modelId, downloadedBytes, totalBytes, pct, error, errorCode, 0L);
    }

    public void setDownloadState(
            String status,
            String modelId,
            long downloadedBytes,
            long totalBytes,
            int pct,
            String error,
            String errorCode,
            long speedBps
    ) {
        prefs.edit()
                .putString(KEY_DL_STATUS, safe(status))
                .putString(KEY_DL_MODEL_ID, safe(modelId))
                .putLong(KEY_DL_BYTES, Math.max(0L, downloadedBytes))
                .putLong(KEY_DL_TOTAL, Math.max(0L, totalBytes))
                .putInt(KEY_DL_PCT, Math.max(0, Math.min(100, pct)))
                .putString(KEY_DL_ERROR, safe(error))
                .putString(KEY_DL_ERROR_CODE, safe(errorCode))
                .putLong(KEY_DL_SPEED_BPS, Math.max(0L, speedBps))
                .commit();
    }

    public boolean isWifiOnly() {
        return prefs.getBoolean(KEY_WIFI_ONLY, true);
    }

    public boolean isAutoUpdateEnabled() {
        return prefs.getBoolean(KEY_AUTO_UPDATE, false);
    }

    public String getBackendPreference() {
        String b = prefs.getString(KEY_BACKEND_PREF, "auto");
        if ("gpu".equals(b) || "cpu".equals(b)) return b;
        return "auto";
    }

    public int getMaxResponseTokens() {
        int t = prefs.getInt(KEY_MAX_TOKENS, 512);
        return Math.max(128, Math.min(1024, t));
    }

    public float getTemperature() {
        float temp = prefs.getFloat(KEY_TEMPERATURE, 0.6f);
        if (Float.isNaN(temp) || Float.isInfinite(temp)) return 0.6f;
        return Math.max(0.05f, Math.min(1.2f, temp));
    }

    public String getPerformanceProfile() {
        String p = prefs.getString(KEY_PERF_PROFILE, "balanced");
        if ("fast".equals(p) || "quality".equals(p)) return p;
        return "balanced";
    }

    public void updatePreferences(
            Boolean wifiOnly,
            Boolean autoUpdate,
            String backendPref,
            Integer maxTokens,
            Float temperature,
            String perfProfile
    ) {
        SharedPreferences.Editor ed = prefs.edit();
        if (wifiOnly != null) ed.putBoolean(KEY_WIFI_ONLY, wifiOnly);
        if (autoUpdate != null) ed.putBoolean(KEY_AUTO_UPDATE, autoUpdate);
        if (backendPref != null) {
            if ("gpu".equals(backendPref) || "cpu".equals(backendPref) || "auto".equals(backendPref)) {
                ed.putString(KEY_BACKEND_PREF, backendPref);
            }
        }
        if (maxTokens != null) ed.putInt(KEY_MAX_TOKENS, Math.max(128, Math.min(1024, maxTokens)));
        if (temperature != null) {
            ed.putFloat(KEY_TEMPERATURE, Math.max(0.05f, Math.min(1.2f, temperature)));
        }
        if (perfProfile != null) {
            if ("fast".equals(perfProfile) || "quality".equals(perfProfile) || "balanced".equals(perfProfile)) {
                ed.putString(KEY_PERF_PROFILE, perfProfile);
            }
        }
        ed.apply();
    }

    public void recordLoadMetrics(long loadMs, String backendUsed) {
        prefs.edit()
                .putLong(KEY_LAST_LOAD_MS, Math.max(0L, loadMs))
                .putString(KEY_LAST_BACKEND, safe(backendUsed))
                .apply();
    }

    public void recordGenerationMetrics(long firstTokenMs, long totalMs, float tokensPerSec, String backendUsed) {
        prefs.edit()
                .putLong(KEY_LAST_FIRST_TOKEN_MS, Math.max(0L, firstTokenMs))
                .putLong(KEY_LAST_TOTAL_MS, Math.max(0L, totalMs))
                .putFloat(KEY_LAST_TPS, Float.isFinite(tokensPerSec) ? Math.max(0f, tokensPerSec) : 0f)
                .putString(KEY_LAST_BACKEND, safe(backendUsed))
                .apply();
    }

    public static long getAvailableStorageBytes(Context context) {
        try {
            File dir = LocalAiConstants.getModelsDir(context);
            StatFs stat = new StatFs(dir.getAbsolutePath());
            return stat.getAvailableBytes();
        } catch (Throwable t) {
            return 0L;
        }
    }

    public static long getTotalStorageBytes(Context context) {
        try {
            File dir = LocalAiConstants.getModelsDir(context);
            StatFs stat = new StatFs(dir.getAbsolutePath());
            return stat.getTotalBytes();
        } catch (Throwable t) {
            return 0L;
        }
    }

    public static String getNetworkType(Context context) {
        try {
            ConnectivityManager cm = (ConnectivityManager) context.getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm == null) return "none";
            Network net = cm.getActiveNetwork();
            if (net == null) return "none";
            NetworkCapabilities caps = cm.getNetworkCapabilities(net);
            if (caps == null) return "none";
            if (!caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)) return "none";
            if (caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)
                    || caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET)) {
                return "wifi";
            }
            if (caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR)) {
                return "cellular";
            }
            return "other";
        } catch (Throwable t) {
            return "unknown";
        }
    }

    public JSObject buildDeviceInfo() {
        JSObject obj = new JSObject();
        obj.put("manufacturer", safe(Build.MANUFACTURER));
        obj.put("model", safe(Build.MODEL));
        obj.put("device", safe(Build.DEVICE));
        obj.put("hardware", safe(Build.HARDWARE));
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            obj.put("socModel", safe(Build.SOC_MODEL));
        } else {
            obj.put("socModel", safe(Build.HARDWARE));
        }
        obj.put("androidVersion", safe(Build.VERSION.RELEASE));
        obj.put("sdkInt", Build.VERSION.SDK_INT);
        String abi = (Build.SUPPORTED_ABIS != null && Build.SUPPORTED_ABIS.length > 0)
                ? Build.SUPPORTED_ABIS[0]
                : "unknown";
        obj.put("abi", abi);

        long totalRam = 0L;
        long availRam = 0L;
        try {
            ActivityManager am = (ActivityManager) appContext.getSystemService(Context.ACTIVITY_SERVICE);
            if (am != null) {
                ActivityManager.MemoryInfo mi = new ActivityManager.MemoryInfo();
                am.getMemoryInfo(mi);
                totalRam = mi.totalMem;
                availRam = mi.availMem;
            }
        } catch (Throwable ignored) {}
        obj.put("totalRamBytes", totalRam);
        obj.put("availableRamBytes", availRam);
        obj.put("totalStorageBytes", getTotalStorageBytes(appContext));
        obj.put("availableStorageBytes", getAvailableStorageBytes(appContext));
        obj.put("networkType", getNetworkType(appContext));
        return obj;
    }

    public JSObject buildStateSnapshot(boolean modelLoaded, String loadedModelId, String loadedBackend, boolean generating) {
        JSObject out = new JSObject();
        out.put("supported", true);
        out.put("device", buildDeviceInfo());

        String installedId = getInstalledModelId();
        long installedSize = 0L;
        long totalModelsBytes = 0L;
        JSArray catalogArr = new JSArray();

        for (LocalAiConstants.ModelSpec spec : LocalAiConstants.CATALOG) {
            File f = LocalAiConstants.getModelFile(appContext, spec);
            File part = LocalAiConstants.getPartialModelFile(appContext, spec);
            boolean fileExists = f.exists() && f.length() > 0L;
            if (fileExists) totalModelsBytes += f.length();
            if (part.exists() && part.length() > 0L) totalModelsBytes += part.length();
            if (spec.id.equals(installedId) && fileExists) {
                installedSize = f.length();
            }

            JSObject m = new JSObject();
            m.put("id", spec.id);
            m.put("name", spec.name);
            m.put("shortName", spec.shortName);
            m.put("fileName", spec.fileName);
            m.put("url", spec.url);
            m.put("sizeBytes", spec.sizeBytes);
            m.put("sha256", spec.sha256);
            m.put("maxContextTokens", spec.maxContextTokens);
            m.put("defaultMaxOutputTokens", spec.defaultMaxOutputTokens);
            m.put("minRamBytes", spec.minRamBytes);
            m.put("quantization", spec.quantization);
            m.put("tier", spec.tier);
            m.put("description", spec.description);
            m.put("version", spec.version);
            m.put("recommended", spec.recommended);
            m.put("installed", fileExists);
            m.put("installedBytes", fileExists ? f.length() : 0L);
            m.put("partialBytes", part.exists() ? part.length() : 0L);
            catalogArr.put(m);
        }

        out.put("catalog", catalogArr);
        out.put("installedModelId", installedId);
        out.put("installedSizeBytes", installedSize);
        out.put("totalStorageUsedBytes", totalModelsBytes);
        out.put("verified", isVerified());
        out.put("modelLoaded", modelLoaded);
        out.put("loadedModelId", safe(loadedModelId));
        out.put("loadedBackend", safe(loadedBackend));
        out.put("generating", generating);

        JSObject dl = new JSObject();
        dl.put("status", getDownloadStatus());
        dl.put("modelId", getDownloadingModelId());
        dl.put("downloadedBytes", getDownloadedBytes());
        dl.put("totalBytes", getDownloadTotalBytes());
        dl.put("progressPct", getDownloadPct());
        dl.put("error", getDownloadError());
        dl.put("errorCode", getDownloadErrorCode());
        dl.put("speedBytesPerSec", getDownloadSpeedBps());
        out.put("download", dl);

        JSObject prefObj = new JSObject();
        prefObj.put("wifiOnly", isWifiOnly());
        prefObj.put("autoUpdateModels", isAutoUpdateEnabled());
        prefObj.put("backendPreference", getBackendPreference());
        prefObj.put("maxResponseTokens", getMaxResponseTokens());
        prefObj.put("temperature", (double) getTemperature());
        prefObj.put("performanceProfile", getPerformanceProfile());
        out.put("preferences", prefObj);

        JSObject metrics = new JSObject();
        metrics.put("lastLoadTimeMs", prefs.getLong(KEY_LAST_LOAD_MS, 0L));
        metrics.put("lastFirstTokenMs", prefs.getLong(KEY_LAST_FIRST_TOKEN_MS, 0L));
        metrics.put("lastTokensPerSec", (double) prefs.getFloat(KEY_LAST_TPS, 0f));
        metrics.put("lastTotalMs", prefs.getLong(KEY_LAST_TOTAL_MS, 0L));
        metrics.put("lastBackendUsed", prefs.getString(KEY_LAST_BACKEND, ""));
        out.put("metrics", metrics);

        return out;
    }

    private static String safe(String s) {
        return s == null ? "" : s;
    }
}
