import { Capacitor, registerPlugin } from '@capacitor/core';

export interface SaveToGalleryResult {
  mode: 'android_mediastore' | 'web_download';
  saved: boolean;
  displayName: string;
  albumName?: string;
  path?: string;
  uri?: string;
  sizeBytes?: number;
}

export interface ShareCardResult {
  mode: 'android_share_sheet' | 'web_share' | 'web_download';
  shared: boolean;
  canceled?: boolean;
  fileName: string;
}

interface NativeMediaPlugin {
  saveImageToGallery(opts: {
    base64Data: string;
    fileName: string;
    mimeType: 'image/png' | 'image/jpeg';
    albumName?: string;
  }): Promise<{
    saved: boolean;
    uri: string;
    displayName: string;
    albumName: string;
    path: string;
    sizeBytes: number;
  }>;
  shareImage(opts: {
    base64Data: string;
    fileName: string;
    mimeType: 'image/png' | 'image/jpeg';
    title?: string;
    text?: string;
  }): Promise<{
    shared: boolean;
    fileName: string;
  }>;
  setSecureScreen(opts: { enabled: boolean }): Promise<{ enabled: boolean }>;
}

const LevelUpMedia = registerPlugin<NativeMediaPlugin>('LevelUpMedia');

export function isAndroidNativeApp(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

export function isNativeMediaAvailable(): boolean {
  try {
    return isAndroidNativeApp() && Capacitor.isPluginAvailable('LevelUpMedia');
  } catch {
    return false;
  }
}

let secureScreenRefCount = 0;

/**
 * Dynamically enables Android FLAG_SECURE while a private vault screen is mounted,
 * allowing normal screenshots on Home, Tasks, Plan, Stats, and Settings.
 */
export function acquireSecureScreen(): () => void {
  if (!isNativeMediaAvailable()) {
    return () => {};
  }
  secureScreenRefCount += 1;
  if (secureScreenRefCount === 1) {
    void LevelUpMedia.setSecureScreen({ enabled: true }).catch(() => {});
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    secureScreenRefCount = Math.max(0, secureScreenRefCount - 1);
    if (secureScreenRefCount === 0) {
      void LevelUpMedia.setSecureScreen({ enabled: false }).catch(() => {});
    }
  };
}

const dailyExportSeqMap = new Map<string, number>();

function formatLocalDateYmd(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function buildCardFileName(
  title: string,
  template: string,
  _theme: string,
  _format: string,
  ext: 'png' | 'jpg' = 'png',
  options?: { date?: Date; sequence?: number }
): string {
  const safeExt = ext === 'jpg' ? 'jpg' : 'png';
  const rawLabel = (title || template || 'Activity').trim();
  const slug = rawLabel
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 28);
  const label = slug || 'Activity';
  const localDate = formatLocalDateYmd(options?.date || new Date());

  let seqNum = options?.sequence;
  if (typeof seqNum !== 'number' || !Number.isFinite(seqNum) || seqNum < 1) {
    const key = `${label}_${localDate}_${safeExt}`;
    seqNum = (dailyExportSeqMap.get(key) || 0) + 1;
    dailyExportSeqMap.set(key, seqNum);
  }
  const seq = String(Math.floor(seqNum)).padStart(3, '0');
  return `LEVEL_UP_${label}_${localDate}_${seq}.${safeExt}`;
}

export function validateImageDataUrl(
  dataUrl: string,
  expectedMime: 'image/png' | 'image/jpeg'
): void {
  if (!dataUrl || typeof dataUrl !== 'string') {
    throw new Error('Could not export card image from canvas.');
  }
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/s);
  if (!match) {
    throw new Error('Generated card image data is invalid or incomplete.');
  }
  const embeddedMime = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
  if (embeddedMime !== expectedMime) {
    throw new Error(`Image format mismatch (${embeddedMime} vs ${expectedMime}).`);
  }
  const payload = match[2].replace(/\s+/g, '');
  if (payload.length < 48) {
    throw new Error('Generated card image is empty or incomplete.');
  }
}

function canvasToDataUrl(
  canvas: HTMLCanvasElement,
  mimeType: 'image/png' | 'image/jpeg'
): string {
  if (!canvas.width || !canvas.height) {
    throw new Error('Activity card preview is empty. Please wait for rendering to finish.');
  }
  let url: string;
  try {
    url = canvas.toDataURL(mimeType, mimeType === 'image/jpeg' ? 0.94 : undefined);
  } catch (err) {
    if (err instanceof Error && err.name === 'SecurityError') {
      throw new Error('Could not export this card because the background photo blocked canvas access. Please pick a local photo and try again.');
    }
    throw new Error('Could not encode card image from preview.');
  }
  validateImageDataUrl(url, mimeType);
  return url;
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: 'image/png' | 'image/jpeg'
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob(
        (blob) => {
          if (!blob || blob.size === 0) {
            reject(new Error('Could not generate card image file.'));
          } else {
            resolve(blob);
          }
        },
        mimeType,
        mimeType === 'image/jpeg' ? 0.94 : undefined
      );
    } catch (err) {
      reject(err instanceof Error ? err : new Error('Failed to encode card image.'));
    }
  });
}

function triggerWebDownload(blob: Blob, fileName: string): void {
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = objectUrl;
  link.download = fileName;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
}

/**
 * Save a rendered Activity Card canvas to the real Android Gallery (MediaStore -> Pictures/LEVEL UP)
 * when running inside the Capacitor Android app. On desktop/mobile web browsers, downloads the PNG file.
 */
export async function saveCanvasToGallery(
  canvas: HTMLCanvasElement,
  options: {
    fileName: string;
    mimeType?: 'image/png' | 'image/jpeg';
    albumName?: string;
  }
): Promise<SaveToGalleryResult> {
  const mimeType = options.mimeType || 'image/png';
  const albumName = options.albumName || 'LEVEL UP';

  if (isAndroidNativeApp()) {
    if (!isNativeMediaAvailable()) {
      throw new Error('Native Android Gallery saving is unavailable in this app build. Please reinstall or update LEVEL UP.');
    }
    const dataUrl = canvasToDataUrl(canvas, mimeType);
    const nativeRes = await LevelUpMedia.saveImageToGallery({
      base64Data: dataUrl,
      fileName: options.fileName,
      mimeType,
      albumName,
    });
    if (!nativeRes?.saved || !nativeRes?.uri || !nativeRes?.displayName) {
      throw new Error('Android Gallery did not confirm saving this image.');
    }
    return {
      mode: 'android_mediastore',
      saved: true,
      displayName: nativeRes.displayName,
      albumName: nativeRes.albumName,
      path: nativeRes.path || `Pictures/${albumName}/${nativeRes.displayName}`,
      uri: nativeRes.uri,
      sizeBytes: nativeRes.sizeBytes,
    };
  }

  const blob = await canvasToBlob(canvas, mimeType);
  triggerWebDownload(blob, options.fileName);
  return {
    mode: 'web_download',
    saved: true,
    displayName: options.fileName,
    sizeBytes: blob.size,
  };
}

/**
 * Share a rendered Activity Card image through the native Android share sheet (FileProvider + ACTION_SEND)
 * when inside the APK, or Web Share API / download fallback in browsers.
 */
export async function shareCanvasImage(
  canvas: HTMLCanvasElement,
  options: {
    fileName: string;
    title: string;
    text?: string;
    mimeType?: 'image/png' | 'image/jpeg';
  }
): Promise<ShareCardResult> {
  const mimeType = options.mimeType || 'image/png';

  if (isAndroidNativeApp()) {
    if (!isNativeMediaAvailable()) {
      throw new Error('Native Android sharing is unavailable in this app build.');
    }
    const dataUrl = canvasToDataUrl(canvas, mimeType);
    const res = await LevelUpMedia.shareImage({
      base64Data: dataUrl,
      fileName: options.fileName,
      mimeType,
      title: options.title,
      text: options.text || `${options.title} — LEVEL UP`,
    });
    return {
      mode: 'android_share_sheet',
      shared: Boolean(res?.shared),
      fileName: res?.fileName || options.fileName,
    };
  }

  const blob = await canvasToBlob(canvas, mimeType);
  const file = new File([blob], options.fileName, { type: mimeType });
  if (typeof navigator !== 'undefined' && navigator.share && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({
        files: [file],
        title: options.title,
        text: options.text || `${options.title} — LEVEL UP`,
      });
      return { mode: 'web_share', shared: true, fileName: options.fileName };
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return { mode: 'web_share', shared: false, canceled: true, fileName: options.fileName };
      }
      throw err;
    }
  }

  triggerWebDownload(blob, options.fileName);
  return { mode: 'web_download', shared: true, fileName: options.fileName };
}
