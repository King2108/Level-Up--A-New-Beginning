import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core';

export type NativeUpdateStatus =
  | 'idle'
  | 'queued'
  | 'downloading'
  | 'verifying'
  | 'ready_to_install'
  | 'installing'
  | 'cancelled'
  | 'failed';

export type NativeScheduleMode = 'none' | 'tonight_midnight' | 'later';

export interface NativeUpdaterSnapshot {
  status: NativeUpdateStatus;
  version: string;
  versionCode: number;
  buildId: string;
  apkUrl: string;
  sha256: string;
  sizeBytes: number;
  releaseNotes: string;
  downloadedPath: string;
  verified: boolean;
  verifiedVersionCode: number;
  downloadedBytes: number;
  totalBytes: number;
  progressPct: number;
  errorMessage: string;
  scheduledMode: NativeScheduleMode;
  scheduledAtMs: number;
  remindAfterMs: number;
  pendingInstallPrompt: boolean;
  autoCheckEnabled: boolean;
  wifiOnlyDownload: boolean;
  notifyOnUpdate: boolean;
  packageName: string;
  installedVersionName: string;
  installedVersionCode: number;
  signingCertShort: string;
  canRequestPackageInstalls: boolean;
  notificationsEnabled: boolean;
  installResult?: 'launched' | 'permission_required' | 'already_launching';
  granted?: boolean;
}

export interface NativeDownloadOptions {
  version: string;
  versionCode: number;
  buildId: string;
  apkUrl: string;
  manifestUrl?: string;
  sha256?: string;
  sizeBytes?: number;
  releaseNotes?: string;
  expectedPackageName?: string;
  mode?: 'immediate' | 'prefetch' | 'midnight_ready';
}

export interface NativePreferencesPatch {
  autoCheckEnabled?: boolean;
  wifiOnlyDownload?: boolean;
  notifyOnUpdate?: boolean;
  manifestUrl?: string;
}

export interface LevelUpUpdaterPluginInterface {
  getState(): Promise<NativeUpdaterSnapshot>;
  consumePendingOpenUpdate(): Promise<{ open: boolean }>;
  setPreferences(patch: NativePreferencesPatch): Promise<NativeUpdaterSnapshot>;
  startDownload(opts: NativeDownloadOptions): Promise<NativeUpdaterSnapshot>;
  cancelDownload(): Promise<NativeUpdaterSnapshot>;
  scheduleMidnight(opts: NativeDownloadOptions): Promise<NativeUpdaterSnapshot>;
  postpone(opts?: { hours?: number }): Promise<NativeUpdaterSnapshot>;
  deleteDownloadedApk(): Promise<NativeUpdaterSnapshot>;
  installUpdate(): Promise<NativeUpdaterSnapshot>;
  openInstallPermissionSettings(): Promise<NativeUpdaterSnapshot>;
  requestNotificationPermission(): Promise<NativeUpdaterSnapshot>;
  addListener(
    eventName: 'updateStateChanged',
    listenerFunc: (snapshot: NativeUpdaterSnapshot) => void
  ): Promise<PluginListenerHandle>;
}

export const LevelUpUpdater = registerPlugin<LevelUpUpdaterPluginInterface>('LevelUpUpdater');

export function isNativeUpdaterAvailable(): boolean {
  try {
    return (
      Capacitor.isNativePlatform() &&
      Capacitor.getPlatform() === 'android' &&
      Capacitor.isPluginAvailable('LevelUpUpdater')
    );
  } catch {
    return false;
  }
}
