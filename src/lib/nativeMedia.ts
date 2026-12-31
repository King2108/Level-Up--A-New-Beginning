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

export function isNativeMediaAvailable(): boolean {
  try {
    return (
      Capacitor.isNativePlatform() &&
      Capacitor.getPlatform() === 'android' &&
      Capacitor.isPluginAvailable('LevelUpMedia')
    );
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

export function buildCardFileName(
  title: string,
  template: string,
  theme: string,
  format: string,
  ext: 'png' | 'jpg' = 'png'
): string {
  const slug = (title || template || 'activity')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  const stamp = new Date()
    .toISOString()
    .replace(/[:T]/g, '-')
    .slice(0, 16);
  return `LEVEL-UP-${slug || template}-${theme}-${format}-${stamp}.${ext}`;
}

function canvasToDataUrl(
  canvas: HTMLCanvasElement,
  mimeType: 'image/png' | 'image/jpeg'
): string {
  if (!canvas.width || !canvas.height) {
    throw new Error('Activity card preview is empty. Please wait for rendering to finish.');
  }
  const url = canvas.toDataURL(mimeType, mimeType === 'image/jpeg' ? 0.94 : undefined);
  if (!url || !url.startsWith('data:image/')) {
    throw new Error('Could not export card image from canvas.');
  }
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

  if (isNativeMediaAvailable()) {
    const dataUrl = canvasToDataUrl(canvas, mimeType);
    const nativeRes = await LevelUpMedia.saveImageToGallery({
      base64Data: dataUrl,
      fileName: options.fileName,
      mimeType,
      albumName,
    });
    if (!nativeRes?.saved) {
      throw new Error('Android Gallery did not confirm saving this image.');
    }
    return {
      mode: 'android_mediastore',
      saved: true,
      displayName: nativeRes.displayName,
      albumName: nativeRes.albumName,
      path: nativeRes.path,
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

  if (isNativeMediaAvailable()) {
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
