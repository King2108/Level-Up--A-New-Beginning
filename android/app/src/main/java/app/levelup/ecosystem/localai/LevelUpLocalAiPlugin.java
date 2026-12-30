package app.levelup.ecosystem.localai;

import android.content.Context;
import androidx.work.BackoffPolicy;
import androidx.work.Constraints;
import androidx.work.Data;
import androidx.work.ExistingWorkPolicy;
import androidx.work.NetworkType;
import androidx.work.OneTimeWorkRequest;
import androidx.work.WorkInfo;
import androidx.work.WorkManager;
import java.util.List;
import java.util.concurrent.TimeUnit;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.lang.ref.WeakReference;
import java.util.Locale;

/**
 * Capacitor 8 plugin exposing real on-device MediaPipe LLM inference and
 * WorkManager-backed model downloads to LEVEL UP AI.
 */
@CapacitorPlugin(name = "LevelUpLocalAi")
public class LevelUpLocalAiPlugin extends Plugin {

    private static WeakReference<LevelUpLocalAiPlugin> activePluginRef = new WeakReference<>(null);
    private LocalAiStorage storage;

    @Override
    public void load() {
        super.load();
        storage = new LocalAiStorage(getContext());
        activePluginRef = new WeakReference<>(this);
    }

    @Override
    protected void handleOnDestroy() {
        super.handleOnDestroy();
        LevelUpLocalAiPlugin curr = activePluginRef.get();
        if (curr == this) {
            activePluginRef.clear();
        }
    }

    static void emitDownloadSnapshot(Context context) {
        LevelUpLocalAiPlugin plugin = activePluginRef.get();
        if (plugin == null) return;
        LocalAiStorage st = new LocalAiStorage(context);
        JSObject payload = new JSObject();
        payload.put("status", st.getDownloadStatus());
        payload.put("modelId", st.getDownloadingModelId());
        payload.put("downloadedBytes", st.getDownloadedBytes());
        payload.put("totalBytes", st.getDownloadTotalBytes());
        payload.put("progressPct", st.getDownloadPct());
        payload.put("error", st.getDownloadError());
        payload.put("errorCode", st.getDownloadErrorCode());
        payload.put("speedBytesPerSec", st.getDownloadSpeedBps());
        plugin.notifyListeners("localAiDownloadProgress", payload);
    }

    static void emitStateSnapshot(Context context) {
        LevelUpLocalAiPlugin plugin = activePluginRef.get();
        if (plugin == null) return;
        LocalAiStorage st = new LocalAiStorage(context);
        LocalAiEngine eng = LocalAiEngine.getInstance();
        JSObject snap = st.buildStateSnapshot(eng.isLoaded(), eng.getLoadedModelId(), eng.getLoadedBackend(), eng.isGenerating());
        plugin.notifyListeners("localAiStateChanged", snap);
    }

    private void reconcileDownloadStateWithWorkManager() {
        String status = storage.getDownloadStatus();
        if (!"downloading".equals(status) && !"queued".equals(status) && !"verifying".equals(status)) {
            return;
        }
        try {
            List<WorkInfo> infos = WorkManager.getInstance(getContext())
                    .getWorkInfosForUniqueWork(LocalAiConstants.WORK_DOWNLOAD_NAME)
                    .get(250L, TimeUnit.MILLISECONDS);
            boolean hasActiveWork = false;
            if (infos != null) {
                for (WorkInfo info : infos) {
                    WorkInfo.State ws = info.getState();
                    if (ws == WorkInfo.State.RUNNING
                            || ws == WorkInfo.State.ENQUEUED
                            || ws == WorkInfo.State.BLOCKED) {
                        hasActiveWork = true;
                        break;
                    }
                }
            }
            if (!hasActiveWork) {
                String dlId = storage.getDownloadingModelId();
                LocalAiConstants.ModelSpec spec = LocalAiConstants.findModelById(dlId);
                long saved = (spec != null) ? LocalAiConstants.getPartialModelFile(getContext(), spec).length() : storage.getDownloadedBytes();
                long total = (spec != null) ? spec.sizeBytes : storage.getDownloadTotalBytes();
                int pct = total > 0L ? (int) Math.max(0L, Math.min(100L, (saved * 100L) / total)) : 0;
                storage.setDownloadState("paused", dlId, saved, total, pct, "Paused — tap Resume to continue.", "INTERRUPTED", 0L);
            }
        } catch (Throwable ignored) {
            // Leave current state untouched if WorkManager lookup times out
        }
    }

    @PluginMethod
    public void getState(PluginCall call) {
        reconcileDownloadStateWithWorkManager();
        LocalAiEngine eng = LocalAiEngine.getInstance();
        JSObject snap = storage.buildStateSnapshot(eng.isLoaded(), eng.getLoadedModelId(), eng.getLoadedBackend(), eng.isGenerating());
        call.resolve(snap);
    }

    @PluginMethod
    public void getStorageInfo(PluginCall call) {
        JSObject obj = new JSObject();
        obj.put("totalStorageBytes", LocalAiStorage.getTotalStorageBytes(getContext()));
        obj.put("availableStorageBytes", LocalAiStorage.getAvailableStorageBytes(getContext()));
        obj.put("networkType", LocalAiStorage.getNetworkType(getContext()));
        call.resolve(obj);
    }

    @PluginMethod
    public void updatePreferences(PluginCall call) {
        Boolean wifiOnly = call.hasOption("wifiOnly") ? call.getBoolean("wifiOnly") : null;
        Boolean autoUpdate = call.hasOption("autoUpdateModels") ? call.getBoolean("autoUpdateModels") : null;
        String backendPref = call.hasOption("backendPreference") ? call.getString("backendPreference") : null;
        Integer maxTokens = call.hasOption("maxResponseTokens") ? (int) readLongArg(call, "maxResponseTokens", 512L) : null;
        Float temperature = call.hasOption("temperature") ? readFloatArg(call, "temperature", 0.6f) : null;
        String perfProfile = call.hasOption("performanceProfile") ? call.getString("performanceProfile") : null;

        storage.updatePreferences(wifiOnly, autoUpdate, backendPref, maxTokens, temperature, perfProfile);
        LocalAiEngine eng = LocalAiEngine.getInstance();
        call.resolve(storage.buildStateSnapshot(eng.isLoaded(), eng.getLoadedModelId(), eng.getLoadedBackend(), eng.isGenerating()));
    }

    @PluginMethod
    public void startModelDownload(PluginCall call) {
        String modelId = call.getString("modelId", "qwen2.5-1.5b-q8-4k");
        boolean allowMetered = Boolean.TRUE.equals(call.getBoolean("allowMetered", false));

        LocalAiConstants.ModelSpec spec = LocalAiConstants.findModelById(modelId);
        if (spec == null) {
            call.reject("Unknown model ID: " + modelId, "MODEL_UNKNOWN");
            return;
        }

        String netType = LocalAiStorage.getNetworkType(getContext());
        if ("none".equals(netType)) {
            call.reject("No internet connection. Connect to Wi-Fi or mobile data to download the local AI model.", "OFFLINE");
            return;
        }
        if ("cellular".equals(netType) && !allowMetered) {
            JSObject needsConfirm = new JSObject();
            needsConfirm.put("needsMobileDataConfirm", true);
            needsConfirm.put("modelId", spec.id);
            needsConfirm.put("sizeBytes", spec.sizeBytes);
            needsConfirm.put("networkType", netType);
            call.resolve(needsConfirm);
            return;
        }

        File partFile = LocalAiConstants.getPartialModelFile(getContext(), spec);
        long existing = partFile.exists() ? partFile.length() : 0L;
        long needed = Math.max(0L, spec.sizeBytes - existing) + LocalAiConstants.STORAGE_SAFETY_BUFFER_BYTES;
        long avail = LocalAiStorage.getAvailableStorageBytes(getContext());
        if (avail > 0L && avail < needed) {
            String msg = String.format(
                    Locale.US,
                    "Not enough free storage. Need ~%.1f GB free, currently %.1f GB available.",
                    needed / (1024.0 * 1024.0 * 1024.0),
                    avail / (1024.0 * 1024.0 * 1024.0)
            );
            call.reject(msg, "LOW_STORAGE");
            return;
        }

        Constraints.Builder cb = new Constraints.Builder()
                .setRequiredNetworkType((allowMetered || !storage.isWifiOnly()) ? NetworkType.CONNECTED : NetworkType.UNMETERED);

        String sessionId = storage.beginDownloadSession();
        storage.setDownloadState(
                "queued",
                spec.id,
                existing,
                spec.sizeBytes,
                spec.sizeBytes > 0L ? (int) ((existing * 100L) / spec.sizeBytes) : 0,
                "",
                "",
                0L
        );

        Data input = new Data.Builder()
                .putString(ModelDownloadWorker.KEY_MODEL_ID, spec.id)
                .putBoolean(ModelDownloadWorker.KEY_ALLOW_METERED, allowMetered)
                .putString(ModelDownloadWorker.KEY_SESSION_ID, sessionId)
                .build();

        OneTimeWorkRequest req = new OneTimeWorkRequest.Builder(ModelDownloadWorker.class)
                .setConstraints(cb.build())
                .setBackoffCriteria(BackoffPolicy.LINEAR, 10L, TimeUnit.SECONDS)
                .setInputData(input)
                .build();

        WorkManager.getInstance(getContext())
                .enqueueUniqueWork(LocalAiConstants.WORK_DOWNLOAD_NAME, ExistingWorkPolicy.REPLACE, req);

        emitDownloadSnapshot(getContext());
        JSObject out = new JSObject();
        out.put("started", true);
        out.put("modelId", spec.id);
        out.put("needsMobileDataConfirm", false);
        call.resolve(out);
    }

    @PluginMethod
    public void pauseModelDownload(PluginCall call) {
        storage.markUserPaused();
        WorkManager.getInstance(getContext()).cancelUniqueWork(LocalAiConstants.WORK_DOWNLOAD_NAME);
        String dlId = storage.getDownloadingModelId();
        LocalAiConstants.ModelSpec spec = LocalAiConstants.findModelById(dlId);
        long saved = (spec != null) ? LocalAiConstants.getPartialModelFile(getContext(), spec).length() : storage.getDownloadedBytes();
        long total = (spec != null) ? spec.sizeBytes : storage.getDownloadTotalBytes();
        int pct = total > 0L ? (int) Math.max(0L, Math.min(100L, (saved * 100L) / total)) : 0;
        storage.setDownloadState("paused", dlId, saved, total, pct, "", "", 0L);
        emitDownloadSnapshot(getContext());
        LocalAiEngine eng = LocalAiEngine.getInstance();
        call.resolve(storage.buildStateSnapshot(eng.isLoaded(), eng.getLoadedModelId(), eng.getLoadedBackend(), eng.isGenerating()));
    }

    @PluginMethod
    public void deleteModel(PluginCall call) {
        String modelId = call.getString("modelId", "");
        storage.invalidateDownloadSession();
        WorkManager.getInstance(getContext()).cancelUniqueWork(LocalAiConstants.WORK_DOWNLOAD_NAME);
        if (modelId == null || modelId.isEmpty()) {
            for (LocalAiConstants.ModelSpec spec : LocalAiConstants.CATALOG) {
                LocalAiEngine.getInstance().unloadIfModel(spec.id);
                //noinspection ResultOfMethodCallIgnored
                LocalAiConstants.getModelFile(getContext(), spec).delete();
                //noinspection ResultOfMethodCallIgnored
                LocalAiConstants.getPartialModelFile(getContext(), spec).delete();
            }
            storage.clearInstalledModel("");
            storage.setDownloadState("idle", "", 0L, 0L, 0, "", "");
        } else {
            LocalAiConstants.ModelSpec spec = LocalAiConstants.findModelById(modelId);
            if (spec != null) {
                LocalAiEngine.getInstance().unloadIfModel(spec.id);
                //noinspection ResultOfMethodCallIgnored
                LocalAiConstants.getModelFile(getContext(), spec).delete();
                //noinspection ResultOfMethodCallIgnored
                LocalAiConstants.getPartialModelFile(getContext(), spec).delete();
                storage.clearInstalledModel(spec.id);
                if (spec.id.equals(storage.getDownloadingModelId())) {
                    storage.setDownloadState("idle", "", 0L, 0L, 0, "", "");
                }
            }
        }
        emitStateSnapshot(getContext());
        LocalAiEngine eng = LocalAiEngine.getInstance();
        call.resolve(storage.buildStateSnapshot(eng.isLoaded(), eng.getLoadedModelId(), eng.getLoadedBackend(), eng.isGenerating()));
    }

    @PluginMethod
    public void setActiveModel(PluginCall call) {
        String modelId = call.getString("modelId", "");
        LocalAiConstants.ModelSpec spec = LocalAiConstants.findModelById(modelId);
        if (spec == null) {
            call.reject("Unknown model ID.", "MODEL_UNKNOWN");
            return;
        }
        File f = LocalAiConstants.getModelFile(getContext(), spec);
        if (!f.exists() || f.length() == 0L) {
            call.reject("Model is not installed yet.", "MODEL_NOT_INSTALLED");
            return;
        }
        storage.setInstalledModel(spec, f.length(), f.length() == spec.sizeBytes);
        emitStateSnapshot(getContext());
        LocalAiEngine eng = LocalAiEngine.getInstance();
        call.resolve(storage.buildStateSnapshot(eng.isLoaded(), eng.getLoadedModelId(), eng.getLoadedBackend(), eng.isGenerating()));
    }

    @PluginMethod
    public void verifyInstalledModel(PluginCall call) {
        final String modelId = storage.getInstalledModelId();
        final LocalAiConstants.ModelSpec spec = LocalAiConstants.findModelById(modelId);
        if (spec == null) {
            call.reject("No local model installed.", "MODEL_NOT_INSTALLED");
            return;
        }
        final File f = LocalAiConstants.getModelFile(getContext(), spec);
        new Thread(() -> {
            boolean ok = f.exists() && f.length() == spec.sizeBytes && ModelDownloadWorker.verifySha256(f, spec.sha256);
            storage.setVerified(ok);
            emitStateSnapshot(getContext());
            JSObject out = new JSObject();
            out.put("verified", ok);
            out.put("modelId", spec.id);
            out.put("sizeBytes", f.exists() ? f.length() : 0L);
            call.resolve(out);
        }, "LevelUpLocalAI-Verify").start();
    }

    @PluginMethod
    public void loadModel(PluginCall call) {
        String modelId = call.getString("modelId", storage.getInstalledModelId());
        if (modelId == null || modelId.isEmpty()) {
            call.reject("No local model installed.", "MODEL_NOT_INSTALLED");
            return;
        }
        LocalAiEngine.getInstance().preloadAsync(
                getContext(),
                modelId,
                () -> {
                    emitStateSnapshot(getContext());
                    LocalAiEngine eng = LocalAiEngine.getInstance();
                    call.resolve(storage.buildStateSnapshot(eng.isLoaded(), eng.getLoadedModelId(), eng.getLoadedBackend(), eng.isGenerating()));
                },
                err -> call.reject(err, "LOAD_FAILED")
        );
    }

    @PluginMethod
    public void unloadModel(PluginCall call) {
        LocalAiEngine.getInstance().unloadModel();
        JSObject out = new JSObject();
        out.put("unloaded", true);
        call.resolve(out);
        emitStateSnapshot(getContext());
    }

    @PluginMethod
    public void generate(PluginCall call) {
        String requestId = call.getString("requestId", "req_" + System.currentTimeMillis());
        String prompt = call.getString("prompt", "");
        String modelId = call.getString("modelId", storage.getInstalledModelId());
        int maxTokens = (int) readLongArg(call, "maxTokens", storage.getMaxResponseTokens());
        float temperature = readFloatArg(call, "temperature", storage.getTemperature());
        int topK = (int) readLongArg(call, "topK", 40L);

        if (prompt == null || prompt.trim().isEmpty()) {
            call.reject("Prompt cannot be empty.", "INVALID_PROMPT");
            return;
        }

        JSObject accepted = new JSObject();
        accepted.put("requestId", requestId);
        accepted.put("accepted", true);
        call.resolve(accepted);

        LocalAiEngine.getInstance().generateAsync(
                getContext(),
                requestId,
                modelId,
                prompt,
                maxTokens,
                temperature,
                topK,
                new LocalAiEngine.StreamCallback() {
                    @Override
                    public void onToken(String reqId, String delta, boolean isFirstToken, long firstTokenMs, String backendUsed) {
                        JSObject evt = new JSObject();
                        evt.put("requestId", reqId);
                        evt.put("delta", delta);
                        evt.put("isFirstToken", isFirstToken);
                        evt.put("firstTokenMs", firstTokenMs);
                        evt.put("backendUsed", backendUsed);
                        notifyListeners("localAiToken", evt);
                    }

                    @Override
                    public void onComplete(
                            String reqId,
                            String fullText,
                            long loadTimeMs,
                            long firstTokenMs,
                            long totalMs,
                            float tokensPerSec,
                            String backendUsed,
                            boolean cancelled
                    ) {
                        JSObject evt = new JSObject();
                        evt.put("requestId", reqId);
                        evt.put("text", fullText);
                        evt.put("loadTimeMs", loadTimeMs);
                        evt.put("firstTokenMs", firstTokenMs);
                        evt.put("totalMs", totalMs);
                        evt.put("tokensPerSec", (double) tokensPerSec);
                        evt.put("backendUsed", backendUsed);
                        evt.put("cancelled", cancelled);
                        notifyListeners("localAiDone", evt);
                        emitStateSnapshot(getContext());
                    }

                    @Override
                    public void onError(String reqId, String code, String message) {
                        JSObject evt = new JSObject();
                        evt.put("requestId", reqId);
                        evt.put("errorCode", code);
                        evt.put("error", message);
                        notifyListeners("localAiDone", evt);
                        emitStateSnapshot(getContext());
                    }
                }
        );
    }

    @PluginMethod
    public void cancelGeneration(PluginCall call) {
        String requestId = call.getString("requestId", "");
        LocalAiEngine.getInstance().cancelGeneration(requestId);
        JSObject out = new JSObject();
        out.put("cancelled", true);
        call.resolve(out);
    }

    /**
     * Safe numeric reader avoiding Capacitor PluginCall.getLong()'s org.json Integer trap.
     */
    private static long readLongArg(PluginCall call, String name, long defaultValue) {
        if (!call.hasOption(name)) return defaultValue;
        try {
            Object raw = call.getData().opt(name);
            if (raw instanceof Number) {
                return ((Number) raw).longValue();
            }
            if (raw instanceof String) {
                return Long.parseLong(((String) raw).trim());
            }
        } catch (Throwable ignored) {}
        return defaultValue;
    }

    private static float readFloatArg(PluginCall call, String name, float defaultValue) {
        if (!call.hasOption(name)) return defaultValue;
        try {
            Object raw = call.getData().opt(name);
            if (raw instanceof Number) {
                return ((Number) raw).floatValue();
            }
            if (raw instanceof String) {
                return Float.parseFloat(((String) raw).trim());
            }
        } catch (Throwable ignored) {}
        return defaultValue;
    }
}
