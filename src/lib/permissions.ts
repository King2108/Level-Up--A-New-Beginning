import { Capacitor, registerPlugin } from '@capacitor/core';

export type PermissionValue =
  | 'granted'
  | 'approximate'
  | 'not_granted'
  | 'denied'
  | 'permanently_denied'
  | 'restricted'
  | 'available'
  | 'not_required'
  | 'unsupported';

export type PermissionSettingsTarget =
  | 'location'
  | 'notifications'
  | 'camera'
  | 'exact_alarm'
  | 'battery'
  | 'install_packages'
  | 'usage_access'
  | 'overlay'
  | 'accessibility'
  | 'app';

export interface PermissionSnapshot {
  platform: 'android' | 'web';
  sdkInt: number;
  manufacturer: string;
  model: string;
  location: PermissionValue;
  locationServicesEnabled: boolean;
  notifications: PermissionValue;
  camera: PermissionValue;
  exactAlarm: PermissionValue;
  batteryOptimization: PermissionValue;
  installPackages: PermissionValue;
  usageAccess: PermissionValue;
  usageAccessSupportedByBuild: boolean;
  overlay: PermissionValue;
  overlaySupportedByBuild: boolean;
  accessibility: PermissionValue;
  accessibilitySupportedByBuild: boolean;
  biometrics: PermissionValue;
  backgroundLocationSupportedByBuild: boolean;
}

interface LevelUpPermissionsNativePlugin {
  getStatus(): Promise<Partial<PermissionSnapshot>>;
  requestLocation(): Promise<Partial<PermissionSnapshot>>;
  requestNotifications(): Promise<Partial<PermissionSnapshot>>;
  requestCamera(): Promise<Partial<PermissionSnapshot>>;
  openSettings(options: { target: PermissionSettingsTarget }): Promise<{ opened: boolean; target: string }>;
}

const LevelUpPermissionsNative = registerPlugin<LevelUpPermissionsNativePlugin>('LevelUpPermissions');

export function isNativePermissionsAvailable(): boolean {
  try {
    return (
      Capacitor.isNativePlatform() &&
      Capacitor.getPlatform() === 'android' &&
      Capacitor.isPluginAvailable('LevelUpPermissions')
    );
  } catch {
    return false;
  }
}

export function normalizeSnapshot(raw?: Partial<PermissionSnapshot>): PermissionSnapshot {
  return {
    platform: raw?.platform === 'android' ? 'android' : 'web',
    sdkInt: typeof raw?.sdkInt === 'number' ? raw.sdkInt : 0,
    manufacturer: raw?.manufacturer || '',
    model: raw?.model || '',
    location: raw?.location || 'not_granted',
    locationServicesEnabled: raw?.locationServicesEnabled !== false,
    notifications: raw?.notifications || 'not_granted',
    camera: raw?.camera || 'not_granted',
    exactAlarm: raw?.exactAlarm || 'not_required',
    batteryOptimization: raw?.batteryOptimization || 'not_required',
    installPackages: raw?.installPackages || 'not_required',
    usageAccess: raw?.usageAccess || 'not_required',
    usageAccessSupportedByBuild: Boolean(raw?.usageAccessSupportedByBuild),
    overlay: raw?.overlay || 'not_required',
    overlaySupportedByBuild: Boolean(raw?.overlaySupportedByBuild),
    accessibility: raw?.accessibility || 'not_required',
    accessibilitySupportedByBuild: Boolean(raw?.accessibilitySupportedByBuild),
    biometrics: raw?.biometrics || 'not_required',
    backgroundLocationSupportedByBuild: Boolean(raw?.backgroundLocationSupportedByBuild),
  };
}

export async function getPermissionsSnapshot(): Promise<PermissionSnapshot> {
  if (isNativePermissionsAvailable()) {
    try {
      const raw = await LevelUpPermissionsNative.getStatus();
      return normalizeSnapshot({ ...raw, platform: 'android' });
    } catch {
      // Fall through to web check safely
    }
  }

  let location: PermissionValue = 'not_granted';
  if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
    location = 'unsupported';
  } else if ('permissions' in navigator && typeof navigator.permissions.query === 'function') {
    try {
      const res = await navigator.permissions.query({ name: 'geolocation' as PermissionName });
      if (res.state === 'granted') location = 'granted';
      else if (res.state === 'denied') location = 'permanently_denied';
      else location = 'not_granted';
    } catch {
      location = 'not_granted';
    }
  }

  let notifications: PermissionValue = 'unsupported';
  if (typeof Notification !== 'undefined') {
    if (Notification.permission === 'granted') notifications = 'granted';
    else if (Notification.permission === 'denied') notifications = 'permanently_denied';
    else notifications = 'not_granted';
  }

  let camera: PermissionValue = 'not_granted';
  if (typeof navigator === 'undefined' || !navigator.mediaDevices || typeof navigator.mediaDevices.getUserMedia !== 'function') {
    camera = 'unsupported';
  } else if ('permissions' in navigator && typeof navigator.permissions.query === 'function') {
    try {
      const res = await navigator.permissions.query({ name: 'camera' as PermissionName });
      if (res.state === 'granted') camera = 'granted';
      else if (res.state === 'denied') camera = 'permanently_denied';
      else camera = 'not_granted';
    } catch {
      camera = 'not_granted';
    }
  }

  const biometrics: PermissionValue =
    typeof window !== 'undefined' && 'PublicKeyCredential' in window
      ? 'available'
      : 'not_required';

  return normalizeSnapshot({
    platform: 'web',
    location,
    locationServicesEnabled: true,
    notifications,
    camera,
    exactAlarm: 'not_required',
    batteryOptimization: 'not_required',
    installPackages: 'not_required',
    usageAccess: 'not_required',
    overlay: 'not_required',
    accessibility: 'not_required',
    biometrics,
  });
}

export async function requestLocationPermission(): Promise<PermissionSnapshot> {
  if (isNativePermissionsAvailable()) {
    try {
      const raw = await LevelUpPermissionsNative.requestLocation();
      return normalizeSnapshot({ ...raw, platform: 'android' });
    } catch {
      return getPermissionsSnapshot();
    }
  }
  // On web/PWA, actual geolocation prompt is triggered when starting geolocation watchPosition.
  return getPermissionsSnapshot();
}

export async function requestNotificationPermission(): Promise<PermissionSnapshot> {
  if (isNativePermissionsAvailable()) {
    try {
      const raw = await LevelUpPermissionsNative.requestNotifications();
      return normalizeSnapshot({ ...raw, platform: 'android' });
    } catch {
      return getPermissionsSnapshot();
    }
  }

  if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
    try {
      await Notification.requestPermission();
    } catch {
      // Ignore user cancellation/browser restriction
    }
  }
  return getPermissionsSnapshot();
}

export async function requestCameraPermission(): Promise<PermissionSnapshot> {
  if (isNativePermissionsAvailable()) {
    try {
      const raw = await LevelUpPermissionsNative.requestCamera();
      return normalizeSnapshot({ ...raw, platform: 'android' });
    } catch {
      return getPermissionsSnapshot();
    }
  }

  if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false });
      stream.getTracks().forEach((t) => t.stop());
    } catch {
      // Denied or unavailable; snapshot below will reflect browser state
    }
  }
  return getPermissionsSnapshot();
}

export async function openSystemPermissionSettings(
  target: PermissionSettingsTarget
): Promise<boolean> {
  if (isNativePermissionsAvailable()) {
    try {
      const res = await LevelUpPermissionsNative.openSettings({ target });
      return Boolean(res?.opened);
    } catch {
      return false;
    }
  }
  return false;
}

export function getPermissionDisplay(status: PermissionValue): {
  label: string;
  tone: 'emerald' | 'amber' | 'muted';
} {
  switch (status) {
    case 'granted':
      return { label: 'Granted', tone: 'emerald' };
    case 'available':
      return { label: 'Available', tone: 'emerald' };
    case 'approximate':
      return { label: 'Needs attention', tone: 'amber' };
    case 'permanently_denied':
      return { label: 'Denied in Settings', tone: 'amber' };
    case 'denied':
      return { label: 'Not granted', tone: 'amber' };
    case 'restricted':
      return { label: 'Restricted by Android', tone: 'amber' };
    case 'not_granted':
      return { label: 'Not granted', tone: 'muted' };
    case 'not_required':
      return { label: 'Not required', tone: 'muted' };
    case 'unsupported':
    default:
      return { label: 'Not supported', tone: 'muted' };
  }
}

const NOTIF_PROMPT_KEY = 'lu_notif_prompt_dismissed_v1';

export function hasDismissedNotificationPrompt(): boolean {
  try {
    return localStorage.getItem(NOTIF_PROMPT_KEY) === '1';
  } catch {
    return false;
  }
}

export function markNotificationPromptDismissed(): void {
  try {
    localStorage.setItem(NOTIF_PROMPT_KEY, '1');
  } catch {
    // Ignore storage error
  }
}
