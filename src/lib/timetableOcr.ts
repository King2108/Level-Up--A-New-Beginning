/**
 * On-device local OCR engine powered by Tesseract.js with bundled offline assets.
 *
 * Works 100% offline with zero backend URL, zero internet connection, and zero API key.
 * All image preprocessing happens strictly in memory; temporary canvases and object URLs
 * are released immediately after recognition completes or is cancelled.
 */

export type OcrStage =
  | 'validating'
  | 'preparing'
  | 'loading_ocr'
  | 'recognizing'
  | 'done';

export type OcrErrorCode =
  | 'unsupported_format'
  | 'file_too_large'
  | 'corrupted_image'
  | 'empty_ocr'
  | 'cancelled'
  | 'engine_error';

export class ScreenshotOcrError extends Error {
  code: OcrErrorCode;
  constructor(code: OcrErrorCode, message: string) {
    super(message);
    this.name = 'ScreenshotOcrError';
    this.code = code;
  }
}

export interface LocalOcrResult {
  text: string;
  confidence: number; // 0..100
  width: number;
  height: number;
  durationMs: number;
}

export interface LocalOcrOptions {
  signal?: AbortSignal;
  onProgress?: (stage: OcrStage, progress: number, message: string) => void;
  /** Optional custom asset base path (defaults to `${origin}/ocr`). */
  assetBaseUrl?: string;
}

const SUPPORTED_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

const SUPPORTED_EXTENSIONS = /\.(jpe?g|png|webp)$/i;

/** Maximum accepted raw file size (25 MB) to protect Android WebView memory. */
export const MAX_SCREENSHOT_FILE_BYTES = 25 * 1024 * 1024;
/** Maximum preprocessed canvas dimension before OCR (balances accuracy vs POCO F7 memory/speed). */
export const MAX_OCR_DIMENSION = 1800;

export function validateScreenshotFile(file: {
  name?: string;
  type?: string;
  size: number;
}): { ok: true } | { ok: false; code: OcrErrorCode; message: string } {
  const mime = (file.type || '').toLowerCase().trim();
  const name = (file.name || '').trim();

  const hasValidMime = mime ? SUPPORTED_MIME_TYPES.has(mime) : false;
  const hasValidExt = name ? SUPPORTED_EXTENSIONS.test(name) : false;

  if (!hasValidMime && !hasValidExt) {
    return {
      ok: false,
      code: 'unsupported_format',
      message: 'Please choose a JPG, JPEG, PNG, or WebP screenshot.',
    };
  }

  if (file.size <= 0) {
    return {
      ok: false,
      code: 'corrupted_image',
      message: 'The selected image file is empty or unreadable.',
    };
  }

  if (file.size > MAX_SCREENSHOT_FILE_BYTES) {
    return {
      ok: false,
      code: 'file_too_large',
      message: 'This image is over 25 MB. Please crop or choose a smaller screenshot.',
    };
  }

  return { ok: true };
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new ScreenshotOcrError('cancelled', 'Screenshot scan was cancelled.');
  }
}

async function loadImageFromBlob(blob: Blob, signal?: AbortSignal): Promise<{
  image: HTMLImageElement;
  cleanup: () => void;
}> {
  throwIfAborted(signal);
  const objectUrl = URL.createObjectURL(blob);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';

    const onAbort = () => {
      img.onload = null;
      img.onerror = null;
      img.src = '';
      URL.revokeObjectURL(objectUrl);
      reject(new ScreenshotOcrError('cancelled', 'Screenshot scan was cancelled.'));
    };

    if (signal) {
      signal.addEventListener('abort', onAbort, { once: true });
    }

    img.onload = () => {
      if (signal) signal.removeEventListener('abort', onAbort);
      const w = img.naturalWidth || img.width;
      const h = img.naturalHeight || img.height;
      if (w < 8 || h < 8) {
        URL.revokeObjectURL(objectUrl);
        reject(new ScreenshotOcrError('corrupted_image', 'This image appears corrupted or too small to read.'));
        return;
      }
      resolve({
        image: img,
        cleanup: () => {
          img.src = '';
          URL.revokeObjectURL(objectUrl);
        },
      });
    };

    img.onerror = () => {
      if (signal) signal.removeEventListener('abort', onAbort);
      URL.revokeObjectURL(objectUrl);
      reject(new ScreenshotOcrError('corrupted_image', 'Could not decode this screenshot. Try another JPG, PNG, or WebP image.'));
    };

    img.src = objectUrl;
  });
}

/**
 * Downscales large screenshots, preserves portrait/landscape aspect ratio,
 * and enhances contrast (auto-handling dark-mode phone screenshots!) for accurate offline OCR.
 * Also produces a compact JPEG data URL ONLY in memory if the user explicitly consents to online AI.
 */
export async function preprocessScreenshotInMemory(
  file: Blob,
  options?: { maxDimension?: number; forOnlineUpload?: boolean; signal?: AbortSignal }
): Promise<{
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  originalWidth: number;
  originalHeight: number;
  cleanup: () => void;
}> {
  const maxDim = options?.maxDimension ?? MAX_OCR_DIMENSION;
  const loaded = await loadImageFromBlob(file, options?.signal);

  try {
    throwIfAborted(options?.signal);
    const origW = loaded.image.naturalWidth || loaded.image.width;
    const origH = loaded.image.naturalHeight || loaded.image.height;

    const longest = Math.max(origW, origH);
    // Upscale tiny screenshots gently, downscale huge phone screenshots (e.g. 2712x1220 POCO F7 or taller stitched captures)
    let scale = 1;
    if (longest > maxDim) {
      scale = maxDim / longest;
    } else if (!options?.forOnlineUpload && longest < 700) {
      scale = Math.min(2, 900 / longest);
    }

    const width = Math.max(1, Math.round(origW * scale));
    const height = Math.max(1, Math.round(origH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: !options?.forOnlineUpload });
    if (!ctx) {
      throw new ScreenshotOcrError('engine_error', 'Could not prepare image canvas on this device.');
    }

    // Paint clean white background first in case a PNG/WebP has transparency
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(loaded.image, 0, 0, width, height);

    if (!options?.forOnlineUpload) {
      enhanceCanvasForOcr(ctx, width, height);
    }

    return {
      canvas,
      width,
      height,
      originalWidth: origW,
      originalHeight: origH,
      cleanup: () => {
        canvas.width = 0;
        canvas.height = 0;
      },
    };
  } finally {
    loaded.cleanup();
  }
}

/**
 * Converts to high-contrast grayscale and automatically inverts dark-mode screenshots
 * so Tesseract reads white-on-dark phone screenshots cleanly.
 */
function enhanceCanvasForOcr(ctx: CanvasRenderingContext2D, width: number, height: number): void {
  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;
  const pixelCount = width * height;
  if (pixelCount <= 0) return;

  // Sample average luminance quickly
  let lumSum = 0;
  const step = Math.max(1, Math.floor(pixelCount / 8000));
  let sampled = 0;
  for (let p = 0; p < pixelCount; p += step) {
    const i = p * 4;
    lumSum += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    sampled++;
  }
  const avgLum = sampled > 0 ? lumSum / sampled : 128;
  const invertDarkMode = avgLum < 105;

  for (let i = 0; i < data.length; i += 4) {
    let gray = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    if (invertDarkMode) {
      gray = 255 - gray;
    }
    // Mild contrast stretch around midpoint to sharpen thin fonts
    let adjusted = (gray - 128) * 1.35 + 128;
    if (adjusted < 0) adjusted = 0;
    else if (adjusted > 255) adjusted = 255;
    data[i] = adjusted;
    data[i + 1] = adjusted;
    data[i + 2] = adjusted;
  }

  ctx.putImageData(imageData, 0, 0);
}

/**
 * Encodes a preprocessed JPEG data URL in memory (max 1400px) ONLY for consented online AI requests.
 */
export async function buildConsentedUploadDataUrl(
  file: Blob,
  signal?: AbortSignal
): Promise<string> {
  const prep = await preprocessScreenshotInMemory(file, {
    maxDimension: 1400,
    forOnlineUpload: true,
    signal,
  });
  try {
    throwIfAborted(signal);
    return prep.canvas.toDataURL('image/jpeg', 0.82);
  } finally {
    prep.cleanup();
  }
}

function getDefaultOcrAssetBase(): string {
  if (typeof window !== 'undefined' && window.location && window.location.origin) {
    return `${window.location.origin}/ocr`;
  }
  return '/ocr';
}

/**
 * Scans a screenshot locally on-device using bundled Tesseract.js OCR assets.
 * Never makes external network requests and never requires VITE_API_BASE_URL.
 */
export async function scanTimetableImageLocally(
  file: File | Blob,
  options?: LocalOcrOptions
): Promise<LocalOcrResult> {
  const startedAt = Date.now();
  const { signal, onProgress } = options || {};

  onProgress?.('validating', 0.05, 'Checking screenshot format...');
  if (file instanceof File || ('type' in file && 'size' in file)) {
    const check = validateScreenshotFile(file as File);
    if (!check.ok) {
      throw new ScreenshotOcrError(check.code, check.message);
    }
  }
  throwIfAborted(signal);

  onProgress?.('preparing', 0.14, 'Optimizing image on device...');
  const prep = await preprocessScreenshotInMemory(file, {
    maxDimension: MAX_OCR_DIMENSION,
    forOnlineUpload: false,
    signal,
  });

  let worker: Awaited<ReturnType<typeof import('tesseract.js')['createWorker']>> | null = null;
  const abortListener = () => {
    if (worker) {
      void worker.terminate().catch(() => {});
    }
  };

  if (signal) {
    signal.addEventListener('abort', abortListener, { once: true });
  }

  try {
    throwIfAborted(signal);
    onProgress?.('loading_ocr', 0.25, 'Starting offline text reader...');

    const tesseract = await import('tesseract.js');
    const baseUrl = (options?.assetBaseUrl || getDefaultOcrAssetBase()).replace(/\/+$/, '');

    worker = await tesseract.createWorker('eng', 1, {
      workerPath: `${baseUrl}/worker.min.js`,
      corePath: `${baseUrl}/tesseract-core-lstm.js`,
      langPath: baseUrl,
      workerBlobURL: false,
      gzip: true,
      cacheMethod: 'write',
      logger: (msg: { status?: string; progress?: number }) => {
        if (signal?.aborted) return;
        const p = typeof msg.progress === 'number' ? msg.progress : 0;
        if (msg.status === 'recognizing text') {
          onProgress?.(
            'recognizing',
            0.35 + p * 0.58,
            `Reading text on device... ${Math.round(p * 100)}%`
          );
        } else if (msg.status && msg.status.includes('loading')) {
          onProgress?.('loading_ocr', 0.25 + p * 0.1, 'Loading offline OCR language data...');
        }
      },
    });

    throwIfAborted(signal);

    // PSM 6 (uniform block of text) or PSM 3 (auto layout) — auto works best across timetables & checklists
    await worker.setParameters({
      tessedit_pageseg_mode: tesseract.PSM.AUTO,
      preserve_interword_spaces: '1',
    });

    onProgress?.('recognizing', 0.36, 'Reading text on device...');
    const result = await worker.recognize(prep.canvas);
    throwIfAborted(signal);

    const text = (result.data?.text || '').replace(/\r\n/g, '\n').trim();
    const confidence = Number.isFinite(result.data?.confidence)
      ? Math.max(0, Math.min(100, Math.round(result.data.confidence)))
      : 0;

    if (!text) {
      throw new ScreenshotOcrError(
        'empty_ocr',
        'No readable text was found in this screenshot. Try a clearer, higher-contrast image or paste the text directly.'
      );
    }

    onProgress?.('done', 1, 'Finished reading text.');
    return {
      text,
      confidence,
      width: prep.originalWidth,
      height: prep.originalHeight,
      durationMs: Date.now() - startedAt,
    };
  } catch (err) {
    if (err instanceof ScreenshotOcrError) {
      throw err;
    }
    if (signal?.aborted) {
      throw new ScreenshotOcrError('cancelled', 'Screenshot scan was cancelled.');
    }
    const detail = err instanceof Error ? err.message : '';
    if (/storage|quota/i.test(detail)) {
      throw new ScreenshotOcrError(
        'engine_error',
        'Not enough device storage available to run offline OCR. Free a little space and try again.'
      );
    }
    throw new ScreenshotOcrError(
      'engine_error',
      'Offline text reading encountered an error on this image. Try another screenshot or paste the text manually.'
    );
  } finally {
    if (signal) {
      signal.removeEventListener('abort', abortListener);
    }
    if (worker) {
      await worker.terminate().catch(() => {});
      worker = null;
    }
    prep.cleanup();
  }
}
