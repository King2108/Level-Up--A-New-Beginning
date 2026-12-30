package app.levelup.ecosystem.localai;

import android.content.Context;
import java.io.File;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.Locale;

/**
 * Verified catalog of ungated, quantized MediaPipe (.task) LLM models
 * optimized for on-device Android inference (including POCO F7 / Snapdragon 8s Gen 4).
 */
public final class LocalAiConstants {

    public static final String PREFS_NAME = "lu_local_ai_prefs";
    public static final String MODELS_DIR_NAME = "local_ai_models";
    public static final String WORK_DOWNLOAD_NAME = "levelup_local_ai_model_download";
    public static final String CHANNEL_DOWNLOAD_ID = "levelup_local_ai_downloads";
    public static final int NOTIFICATION_DOWNLOAD_ID = 4810;

    public static final long STORAGE_SAFETY_BUFFER_BYTES = 500L * 1024L * 1024L; // 500 MB free headroom

    public static final class ModelSpec {
        public final String id;
        public final String name;
        public final String shortName;
        public final String fileName;
        public final String url;
        public final long sizeBytes;
        public final String sha256;
        public final int maxContextTokens;
        public final int defaultMaxOutputTokens;
        public final long minRamBytes;
        public final String quantization;
        public final String tier;
        public final String description;
        public final String version;
        public final boolean recommended;

        public ModelSpec(
                String id,
                String name,
                String shortName,
                String fileName,
                String url,
                long sizeBytes,
                String sha256,
                int maxContextTokens,
                int defaultMaxOutputTokens,
                long minRamBytes,
                String quantization,
                String tier,
                String description,
                String version,
                boolean recommended
        ) {
            this.id = id;
            this.name = name;
            this.shortName = shortName;
            this.fileName = fileName;
            this.url = url;
            this.sizeBytes = sizeBytes;
            this.sha256 = sha256;
            this.maxContextTokens = maxContextTokens;
            this.defaultMaxOutputTokens = defaultMaxOutputTokens;
            this.minRamBytes = minRamBytes;
            this.quantization = quantization;
            this.tier = tier;
            this.description = description;
            this.version = version;
            this.recommended = recommended;
        }
    }

    public static final List<ModelSpec> CATALOG = Collections.unmodifiableList(Arrays.asList(
            new ModelSpec(
                    "qwen2.5-1.5b-q8-4k",
                    "Qwen2.5 1.5B Instruct",
                    "Qwen2.5 1.5B",
                    "Qwen2.5-1.5B-Instruct_multi-prefill-seq_q8_ekv4096.task",
                    "https://huggingface.co/litert-community/Qwen2.5-1.5B-Instruct/resolve/main/Qwen2.5-1.5B-Instruct_multi-prefill-seq_q8_ekv4096.task",
                    1598556720L,
                    "82968d0a6c3872cf016fdbcfc591571605f4c7fd2b0f64d2533df502cc6596b3",
                    4096,
                    512,
                    5L * 1024L * 1024L * 1024L,
                    "Q8 (8-bit)",
                    "recommended",
                    "Best balance for POCO F7. Strong offline reasoning for BTech math, CS, study help, planning, and general knowledge with a 4,096-token context window.",
                    "2.5-q8-ekv4096",
                    true
            ),
            new ModelSpec(
                    "qwen2.5-0.5b-q8-1k",
                    "Qwen2.5 0.5B Instruct",
                    "Qwen2.5 0.5B",
                    "Qwen2.5-0.5B-Instruct_multi-prefill-seq_q8_ekv1280.task",
                    "https://huggingface.co/litert-community/Qwen2.5-0.5B-Instruct/resolve/main/Qwen2.5-0.5B-Instruct_multi-prefill-seq_q8_ekv1280.task",
                    546660344L,
                    "e608953f169aeb1bd7b9155fec2559825e08453fc209b84eda3a781ed0452fd2",
                    1280,
                    384,
                    3L * 1024L * 1024L * 1024L,
                    "Q8 (8-bit)",
                    "compact",
                    "Compact & fast download (~521 MiB). Good for lower storage or quick offline Q&A, with lighter reasoning depth than the 1.5B model.",
                    "2.5-q8-ekv1280",
                    false
            )
    ));

    private LocalAiConstants() {}

    public static ModelSpec findModelById(String modelId) {
        if (modelId == null || modelId.isEmpty()) return null;
        for (ModelSpec spec : CATALOG) {
            if (spec.id.equals(modelId)) {
                return spec;
            }
        }
        return null;
    }

    public static File getModelsDir(Context context) {
        File dir = new File(context.getFilesDir(), MODELS_DIR_NAME);
        if (!dir.exists()) {
            //noinspection ResultOfMethodCallIgnored
            dir.mkdirs();
        }
        return dir;
    }

    public static File getModelFile(Context context, ModelSpec spec) {
        return new File(getModelsDir(context), spec.fileName);
    }

    public static File getPartialModelFile(Context context, ModelSpec spec) {
        return new File(getModelsDir(context), spec.fileName + ".part");
    }

    public static boolean isTrustedDownloadHost(String host) {
        if (host == null || host.isEmpty()) return false;
        String lower = host.toLowerCase(Locale.US);
        return lower.equals("huggingface.co")
                || lower.endsWith(".huggingface.co")
                || lower.equals("hf.co")
                || lower.endsWith(".hf.co")
                || lower.endsWith(".cloudfront.net")
                || lower.endsWith(".amazonaws.com");
    }
}
