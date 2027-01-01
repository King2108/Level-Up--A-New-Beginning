import {
  parseTimetableText,
  type ImportedScheduleEntry,
} from './timetableImport';
import { todayISO } from './storage';

export interface OcrTimetableResult {
  rawText: string;
  entries: ImportedScheduleEntry[];
}

/**
 * Lightly normalizes common OCR glitches found in college timetable screenshots
 * (e.g. periods/semicolons instead of colons in times, pipe separators, fancy dashes).
 */
export function normalizeOcrTimetableText(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .replace(/[|•·]/g, ' ')
    .replace(/[–—~]/g, '-')
    // Fix common digit misreads inside time ranges like "O9:00" or "l0:00"
    .replace(/\b[Oo](\d:\d{2})\b/g, '0$1')
    .replace(/\b[Il](\d:\d{2})\b/g, '1$1')
    // Convert "09.00 - 10.00" -> "09:00 - 10:00"
    .replace(/(\b\d{1,2})\.(\d{2}\s*(?:am|pm)?\b)/gi, '$1:$2')
    // Ensure spaces around "to" inside ranges stay tidy
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .join('\n');
}

/**
 * Preprocesses a timetable screenshot onto an offscreen canvas with grayscale + mild
 * contrast boost so dark-mode and low-contrast college PDFs read more accurately in OCR.
 */
async function preprocessForOcr(dataUrl: string): Promise<string> {
  if (typeof document === 'undefined') return dataUrl;
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      try {
        const scale = img.naturalWidth < 1200 ? Math.min(2, 1600 / Math.max(1, img.naturalWidth)) : 1;
        const w = Math.max(1, Math.round(img.naturalWidth * scale));
        const h = Math.max(1, Math.round(img.naturalHeight * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        const imgData = ctx.getImageData(0, 0, w, h);
        const d = imgData.data;

        // Detect average luminance — invert dark-mode screenshots so OCR sees dark text on light background
        let lumSum = 0;
        const samples = Math.max(1, Math.floor(d.length / 40));
        for (let i = 0; i < d.length; i += 40) {
          lumSum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        }
        const avgLum = lumSum / samples;
        const invert = avgLum < 120;

        for (let i = 0; i < d.length; i += 4) {
          let lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
          if (invert) lum = 255 - lum;
          // Mild contrast stretch for crisper text edges
          const stretched = Math.max(0, Math.min(255, Math.round((lum - 128) * 1.45 + 128)));
          d[i] = stretched;
          d[i + 1] = stretched;
          d[i + 2] = stretched;
        }
        ctx.putImageData(imgData, 0, 0);
        resolve(canvas.toDataURL('image/png'));
      } catch {
        resolve(dataUrl);
      }
    };
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

/**
 * Runs real client-side OCR via Tesseract.js (dynamically loaded so it adds zero startup weight).
 * Works directly inside the standalone Android APK without requiring a backend URL or API key.
 */
export async function scanTimetableImageLocally(
  dataUrl: string,
  referenceDate = todayISO(),
  onProgress?: (label: string, progressPct: number) => void
): Promise<OcrTimetableResult> {
  onProgress?.('Preparing image...', 5);
  const processedUrl = await preprocessForOcr(dataUrl);

  const { createWorker } = await import('tesseract.js');
  const worker = await createWorker('eng', 1, {
    logger: (m) => {
      if (!onProgress) return;
      if (m.status === 'loading tesseract core' || m.status === 'loading language traineddata') {
        onProgress('Loading OCR reader...', Math.max(10, Math.round((m.progress || 0) * 45)));
      } else if (m.status === 'recognizing text') {
        onProgress('Reading timetable text...', 45 + Math.round((m.progress || 0) * 52));
      }
    },
  });

  try {
    const result = await worker.recognize(processedUrl);
    const cleaned = normalizeOcrTimetableText(result.data?.text || '');
    const entries = parseTimetableText(cleaned, referenceDate);
    onProgress?.('Done', 100);
    return { rawText: cleaned, entries };
  } finally {
    await worker.terminate();
  }
}
