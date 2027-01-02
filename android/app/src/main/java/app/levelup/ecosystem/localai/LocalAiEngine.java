package app.levelup.ecosystem.localai;

import android.content.Context;
import android.os.SystemClock;
import android.util.Log;
import com.google.mediapipe.tasks.genai.llminference.LlmInference;
import com.google.mediapipe.tasks.genai.llminference.LlmInferenceSession;
import java.io.File;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.ScheduledFuture;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicLong;

/**
 * Thread-safe singleton wrapping MediaPipe Tasks GenAI (LlmInference + LlmInferenceSession)
 * for real streaming on-device LLM inference with automatic GPU -> CPU fallback.
 */
public final class LocalAiEngine {

    private static final String TAG = "LevelUpLocalAI";
    private static final LocalAiEngine INSTANCE = new LocalAiEngine();

    public interface StreamCallback {
        void onToken(String requestId, String delta, boolean isFirstToken, long firstTokenMs, String backendUsed);
        void onComplete(String requestId, String fullText, long loadTimeMs, long firstTokenMs, long totalMs, float tokensPerSec, String backendUsed, boolean cancelled);
        void onError(String requestId, String code, String message);
    }

    private final ExecutorService executor = Executors.newSingleThreadExecutor(r -> {
        Thread t = new Thread(r, "LevelUpLocalAI-Worker");
        t.setPriority(Thread.NORM_PRIORITY);
        return t;
    });

    private final Object stateLock = new Object();
    private LlmInference inference = null;
    private LlmInferenceSession activeSession = null;
    private String loadedModelId = "";
    private String loadedBackend = "";
    private String loadedBackendPref = "";
    private long lastLoadMs = 0L;

    private final ScheduledExecutorService idleScheduler = Executors.newSingleThreadScheduledExecutor(r -> {
        Thread t = new Thread(r, "LevelUpLocalAI-Idle");
        t.setPriority(Thread.MIN_PRIORITY);
        return t;
    });
    private ScheduledFuture<?> pendingIdleUnload = null;

    private final AtomicBoolean generating = new AtomicBoolean(false);
    private final AtomicLong generationSeq = new AtomicLong(0L);
    private volatile String activeRequestId = "";

    private LocalAiEngine() {}

    public static LocalAiEngine getInstance() {
        return INSTANCE;
    }

    public boolean isLoaded() {
        synchronized (stateLock) {
            return inference != null;
        }
    }

    public String getLoadedModelId() {
        synchronized (stateLock) {
            return loadedModelId;
        }
    }

    public String getLoadedBackend() {
        synchronized (stateLock) {
            return loadedBackend;
        }
    }

    public boolean isGenerating() {
        return generating.get();
    }

    public void unloadModel() {
        executor.execute(() -> {
            synchronized (stateLock) {
                closeInternal();
            }
        });
    }

    public void unloadIfModel(String modelId) {
        synchronized (stateLock) {
            if (loadedModelId != null && loadedModelId.equals(modelId)) {
                generationSeq.incrementAndGet();
                if (activeSession != null) {
                    try {
                        activeSession.cancelGenerateResponseAsync();
                    } catch (Throwable ignored) {}
                }
            }
        }
        executor.execute(() -> {
            synchronized (stateLock) {
                if (loadedModelId != null && loadedModelId.equals(modelId)) {
                    closeInternal();
                }
            }
        });
    }

    public void releaseIfIdle() {
        cancelIdleUnload();
        if (!generating.get() && isLoaded()) {
            unloadModel();
        }
    }

    public void scheduleIdleUnload(long delayMs) {
        synchronized (stateLock) {
            if (inference == null || generating.get()) return;
            if (pendingIdleUnload != null) {
                pendingIdleUnload.cancel(false);
            }
            pendingIdleUnload = idleScheduler.schedule(this::releaseIfIdle, Math.max(5_000L, delayMs), TimeUnit.MILLISECONDS);
        }
    }

    public void cancelIdleUnload() {
        synchronized (stateLock) {
            if (pendingIdleUnload != null) {
                pendingIdleUnload.cancel(false);
                pendingIdleUnload = null;
            }
        }
    }

    public void cancelGeneration(String requestId) {
        generationSeq.incrementAndGet();
        synchronized (stateLock) {
            if (activeSession != null && (requestId == null || requestId.isEmpty() || requestId.equals(activeRequestId))) {
                try {
                    activeSession.cancelGenerateResponseAsync();
                } catch (Throwable t) {
                    Log.w(TAG, "cancelGenerateResponseAsync failed", t);
                }
            }
        }
    }

    public void preloadAsync(Context context, String modelId, Runnable onSuccess, java.util.function.Consumer<String> onError) {
        cancelIdleUnload();
        final Context appCtx = context.getApplicationContext();
        executor.execute(() -> {
            try {
                LocalAiStorage storage = new LocalAiStorage(appCtx);
                String targetId = (modelId != null && !modelId.isEmpty()) ? modelId : storage.getInstalledModelId();
                String pref = storage.getBackendPreference();
                synchronized (stateLock) {
                    if (inference != null && targetId.equals(loadedModelId) && pref.equals(loadedBackendPref)) {
                        if (onSuccess != null) onSuccess.run();
                        return;
                    }
                }
                ensureLoaded(appCtx, storage, targetId);
                if (onSuccess != null) onSuccess.run();
            } catch (OutOfMemoryError oom) {
                synchronized (stateLock) {
                    closeInternal();
                }
                System.gc();
                Log.e(TAG, "Model preload ran out of memory", oom);
                if (onError != null) onError.accept("Not enough free RAM to load this local model right now. Close heavy background apps or use the compact 0.5B model.");
            } catch (Throwable t) {
                String msg = t.getMessage() != null ? t.getMessage() : "Failed to initialize local model.";
                Log.e(TAG, "Model preload failed", t);
                if (onError != null) onError.accept(msg);
            }
        });
    }

    public void generateAsync(
            Context context,
            String requestId,
            String modelId,
            String prompt,
            int maxTokens,
            float temperature,
            int topK,
            StreamCallback callback
    ) {
        cancelIdleUnload();
        final Context appCtx = context.getApplicationContext();
        final long mySeq = generationSeq.incrementAndGet();

        // Cancel any previous in-flight session cleanly before queuing next turn
        synchronized (stateLock) {
            if (activeSession != null) {
                try {
                    activeSession.cancelGenerateResponseAsync();
                } catch (Throwable ignored) {}
            }
        }

        executor.execute(() -> {
            if (generationSeq.get() != mySeq) {
                callback.onComplete(requestId, "", 0L, 0L, 0L, 0f, "", true);
                return;
            }

            LocalAiStorage storage = new LocalAiStorage(appCtx);
            String targetId = (modelId != null && !modelId.isEmpty()) ? modelId : storage.getInstalledModelId();
            if (targetId.isEmpty()) {
                callback.onError(requestId, "MODEL_NOT_INSTALLED", "Local AI model is not installed yet. Download it in Local AI Settings to chat offline.");
                return;
            }

            long loadStart = SystemClock.elapsedRealtime();
            boolean didLoad;
            try {
                synchronized (stateLock) {
                    didLoad = (inference == null || !targetId.equals(loadedModelId) || !storage.getBackendPreference().equals(loadedBackendPref));
                }
                ensureLoaded(appCtx, storage, targetId);
            } catch (OutOfMemoryError oom) {
                synchronized (stateLock) {
                    closeInternal();
                }
                System.gc();
                Log.e(TAG, "OutOfMemoryError while loading model", oom);
                callback.onError(requestId, "OUT_OF_MEMORY", "Not enough free memory (RAM) to load this local model. Close background apps or switch to Qwen2.5 0.5B.");
                return;
            } catch (Throwable t) {
                String msg = t.getMessage() != null ? t.getMessage() : "Failed to load local AI model.";
                String code = msg.contains("corrupt") || msg.contains("missing") ? "MODEL_CORRUPTED" : "LOAD_FAILED";
                callback.onError(requestId, code, msg);
                return;
            }

            long effectiveLoadMs = didLoad ? (SystemClock.elapsedRealtime() - loadStart) : lastLoadMs;
            String backendUsed;
            LlmInference engineRef;
            synchronized (stateLock) {
                engineRef = inference;
                backendUsed = loadedBackend;
            }

            if (engineRef == null || generationSeq.get() != mySeq) {
                callback.onComplete(requestId, "", effectiveLoadMs, 0L, 0L, 0f, backendUsed, true);
                return;
            }

            final long genStart = SystemClock.elapsedRealtime();
            final AtomicLong firstTokenMs = new AtomicLong(-1L);
            final StringBuilder fullText = new StringBuilder();
            final AtomicBoolean finished = new AtomicBoolean(false);

            generating.set(true);
            activeRequestId = requestId;

            LlmInferenceSession session = null;
            try {
                LlmInferenceSession.LlmInferenceSessionOptions sessionOpts =
                        LlmInferenceSession.LlmInferenceSessionOptions.builder()
                                .setTopK(Math.max(1, Math.min(64, topK)))
                                .setTopP(0.92f)
                                .setTemperature(Math.max(0.05f, Math.min(1.2f, temperature)))
                                .build();

                session = LlmInferenceSession.createFromOptions(engineRef, sessionOpts);
                synchronized (stateLock) {
                    activeSession = session;
                }

                // Cap prompt conservatively relative to target model context while preserving the system header
                LocalAiConstants.ModelSpec spec = LocalAiConstants.findModelById(targetId);
                int maxPromptChars = (spec != null && spec.maxContextTokens >= 4096) ? 10500 : 3200;
                String safePrompt = prompt;
                if (prompt.length() > maxPromptChars) {
                    int sysEnd = prompt.indexOf("<|im_end|>\n");
                    if (prompt.startsWith("<|im_start|>system\n") && sysEnd > 0 && sysEnd + 11 < maxPromptChars - 200) {
                        String sysHeader = prompt.substring(0, sysEnd + 11);
                        int tailBudget = maxPromptChars - sysHeader.length();
                        safePrompt = sysHeader + prompt.substring(prompt.length() - tailBudget);
                    } else {
                        safePrompt = prompt.substring(prompt.length() - maxPromptChars);
                    }
                }

                session.addQueryChunk(safePrompt);

                final LlmInferenceSession sessionForCallback = session;
                final Object doneMonitor = new Object();

                session.generateResponseAsync((partialResult, done) -> {
                    if (generationSeq.get() != mySeq) {
                        if (done && finished.compareAndSet(false, true)) {
                            synchronized (doneMonitor) {
                                doneMonitor.notifyAll();
                            }
                        }
                        return;
                    }

                    if (partialResult != null && !partialResult.isEmpty()) {
                        boolean isFirst = false;
                        long ft = firstTokenMs.get();
                        if (ft < 0L) {
                            ft = Math.max(1L, SystemClock.elapsedRealtime() - genStart);
                            isFirst = firstTokenMs.compareAndSet(-1L, ft);
                        }
                        fullText.append(partialResult);
                        callback.onToken(requestId, partialResult, isFirst, firstTokenMs.get(), backendUsed);
                    }

                    if (done && finished.compareAndSet(false, true)) {
                        synchronized (doneMonitor) {
                            doneMonitor.notifyAll();
                        }
                    }
                });

                // Wait safely on worker thread (keeps single session serialized and prevents native race conditions)
                long deadline = SystemClock.elapsedRealtime() + 180_000L;
                synchronized (doneMonitor) {
                    while (!finished.get() && generationSeq.get() == mySeq) {
                        long remaining = deadline - SystemClock.elapsedRealtime();
                        if (remaining <= 0L) {
                            try {
                                sessionForCallback.cancelGenerateResponseAsync();
                            } catch (Throwable ignored) {}
                            break;
                        }
                        doneMonitor.wait(Math.min(remaining, 1000L));
                    }
                }

                boolean cancelled = generationSeq.get() != mySeq;
                long totalMs = Math.max(1L, SystemClock.elapsedRealtime() - genStart);
                long ftMs = Math.max(0L, firstTokenMs.get());
                String out = cleanOutput(fullText.toString());
                // Honest approximate token rate (~4 chars per token)
                float estTokens = out.length() / 4.0f;
                float decodeSec = Math.max(0.1f, (totalMs - ftMs) / 1000.0f);
                float tps = estTokens / decodeSec;

                if (!cancelled && out.length() > 0) {
                    storage.recordGenerationMetrics(ftMs, totalMs, tps, backendUsed);
                }

                callback.onComplete(requestId, out, effectiveLoadMs, ftMs, totalMs, tps, backendUsed, cancelled);
            } catch (OutOfMemoryError oom) {
                Log.e(TAG, "OutOfMemoryError during local inference", oom);
                synchronized (stateLock) {
                    closeInternal();
                }
                System.gc();
                callback.onError(requestId, "OUT_OF_MEMORY", "Device ran low on memory while generating locally. Try clearing background apps or switching to the compact 0.5B model.");
            } catch (Throwable t) {
                Log.e(TAG, "Local inference error", t);
                boolean cancelled = generationSeq.get() != mySeq;
                if (cancelled) {
                    callback.onComplete(requestId, cleanOutput(fullText.toString()), effectiveLoadMs, Math.max(0L, firstTokenMs.get()), Math.max(1L, SystemClock.elapsedRealtime() - genStart), 0f, backendUsed, true);
                } else {
                    String msg = t.getMessage() != null ? t.getMessage() : "On-device generation failed.";
                    callback.onError(requestId, "GENERATION_FAILED", msg);
                }
            } finally {
                synchronized (stateLock) {
                    if (activeSession == session) {
                        activeSession = null;
                    }
                    if (session != null) {
                        try {
                            session.close();
                        } catch (Throwable ignored) {}
                    }
                }
                if (activeRequestId.equals(requestId)) {
                    activeRequestId = "";
                }
                generating.set(false);
            }
        });
    }

    private void ensureLoaded(Context appCtx, LocalAiStorage storage, String modelId) throws Exception {
        LocalAiConstants.ModelSpec spec = LocalAiConstants.findModelById(modelId);
        if (spec == null) {
            throw new IllegalArgumentException("Unknown local model: " + modelId);
        }
        File modelFile = LocalAiConstants.getModelFile(appCtx, spec);
        if (!modelFile.exists() || modelFile.length() == 0L) {
            storage.clearInstalledModel(modelId);
            throw new IllegalStateException("Local model file is missing. Please re-download it.");
        }
        if (spec.sizeBytes > 0L && modelFile.length() != spec.sizeBytes) {
            storage.setVerified(false);
            throw new IllegalStateException("Local model file appears corrupted or incomplete. Please re-download it.");
        }

        String pref = storage.getBackendPreference();
        synchronized (stateLock) {
            if (inference != null && modelId.equals(loadedModelId) && pref.equals(loadedBackendPref)) {
                return;
            }
            closeInternal();
        }

        long t0 = SystemClock.elapsedRealtime();
        LlmInference created = null;
        String usedBackend = "CPU";
        int maxTotalTokens = Math.min(spec.maxContextTokens, Math.max(1024, spec.maxContextTokens));

        if ("auto".equals(pref) || "gpu".equals(pref)) {
            try {
                LlmInference.LlmInferenceOptions gpuOpts = LlmInference.LlmInferenceOptions.builder()
                        .setModelPath(modelFile.getAbsolutePath())
                        .setMaxTokens(maxTotalTokens)
                        .setMaxTopK(64)
                        .setPreferredBackend(LlmInference.Backend.GPU)
                        .build();
                created = LlmInference.createFromOptions(appCtx, gpuOpts);
                usedBackend = "GPU";
            } catch (Throwable gpuErr) {
                Log.w(TAG, "GPU backend failed to initialize; falling back to CPU.", gpuErr);
                if ("gpu".equals(pref)) {
                    throw new IllegalStateException("GPU acceleration could not initialize on this device (" + gpuErr.getMessage() + "). Switch backend to Auto or CPU.");
                }
            }
        }

        if (created == null) {
            LlmInference.LlmInferenceOptions cpuOpts = LlmInference.LlmInferenceOptions.builder()
                    .setModelPath(modelFile.getAbsolutePath())
                    .setMaxTokens(maxTotalTokens)
                    .setMaxTopK(64)
                    .setPreferredBackend(LlmInference.Backend.CPU)
                    .build();
            created = LlmInference.createFromOptions(appCtx, cpuOpts);
            usedBackend = "CPU";
        }

        long elapsed = SystemClock.elapsedRealtime() - t0;
        synchronized (stateLock) {
            inference = created;
            loadedModelId = modelId;
            loadedBackend = usedBackend;
            loadedBackendPref = pref;
            lastLoadMs = elapsed;
        }
        storage.recordLoadMetrics(elapsed, usedBackend);
    }

    private void closeInternal() {
        if (activeSession != null) {
            try {
                activeSession.close();
            } catch (Throwable ignored) {}
            activeSession = null;
        }
        if (inference != null) {
            try {
                inference.close();
            } catch (Throwable ignored) {}
            inference = null;
        }
        loadedModelId = "";
        loadedBackend = "";
        loadedBackendPref = "";
    }

    private static String cleanOutput(String raw) {
        if (raw == null) return "";
        String s = raw
                .replace("<|im_end|>", "")
                .replace("<|endoftext|>", "")
                .replace("<|end_of_text|>", "")
                .trim();
        return s;
    }
}
