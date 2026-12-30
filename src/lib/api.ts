import { Capacitor } from '@capacitor/core';

/**
 * True when running inside a native Capacitor wrapper (Android / iOS).
 * False in standard web browsers and installed PWAs.
 */
export function isNativeApp(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

/**
 * True when API requests have a usable backend origin:
 * - Always true on web/PWA (handled by the same-origin Express server).
 * - On native Capacitor Android/iOS builds, true only when `VITE_API_BASE_URL` is configured.
 */
export function hasConfiguredApiBase(): boolean {
  if (!isNativeApp()) return true;
  const rawBase = import.meta.env.VITE_API_BASE_URL;
  return typeof rawBase === 'string' && rawBase.trim().length > 0;
}

/**
 * Resolves relative `/api/...` routes cleanly for both web and native Android APK builds.
 * - On the web, returns the relative path unchanged (handled by the Vite/Express server).
 * - In Capacitor Android builds, prefixes `VITE_API_BASE_URL` when set (e.g. your deployed HTTPS backend URL).
 */
export function apiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const rawBase = import.meta.env.VITE_API_BASE_URL;
  const base = typeof rawBase === 'string' ? rawBase.trim().replace(/\/+$/, '') : '';
  if (base) {
    return `${base}${normalizedPath}`;
  }
  return normalizedPath;
}
