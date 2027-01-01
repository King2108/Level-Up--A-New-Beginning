import { apiUrl, isNativeApp } from './api';
import {
  isNativeUpdaterAvailable,
  LevelUpUpdater,
  type NativeScheduleMode,
  type NativeUpdaterSnapshot,
} from './nativeUpdater';
import {
  mergeReleaseHistory,
  normalizeStructuredNotes,
  parseMarkdownReleaseNotes,
  persistReleaseHistory,
  type StructuredReleaseNotes,
} from './releaseNotes';

export interface BuildMetadata {
  version: string;
  versionCode: number;
  buildId: string;
  builtAt: string;
  updateManifestUrl: string;
}

export interface RemoteVersionManifest {
  version: string;
  versionCode?: number;
  buildId: string;
  builtAt?: string;
  releaseNotes?: string;
  structuredReleaseNotes?: StructuredReleaseNotes;
  releaseHistory?: StructuredReleaseNotes[];
  apkUrl?: string;
  sha256?: string;
  sizeBytes?: number;
  packageName?: string;
}

export interface UpdatePreferences {
  autoCheckEnabled: boolean;
  wifiOnlyDownload: boolean;
  notifyOnUpdate: boolean;
}

export interface AppUpdateState {
  status:
    | 'idle'
    | 'checking'
    | 'up_to_date'
    | 'available'
    | 'queued'
    | 'downloading'
    | 'verifying'
    | 'ready_to_install'
    | 'installing'
    | 'cancelled'
    | 'permission_required'
    | 'unconfigured'
    | 'error';
  kind?: 'pwa' | 'apk';
  nativeSupported?: boolean;
  remoteVersion?: string;
  remoteVersionCode?: number;
  remoteBuildId?: string;
  releaseNotes?: string;
  structuredReleaseNotes?: StructuredReleaseNotes;
  releaseHistory?: StructuredReleaseNotes[];
  apkUrl?: string;
  sha256?: string;
  sizeBytes?: number;
  packageName?: string;
  downloadedBytes?: number;
  totalBytes?: number;
  progressPct?: number;
  verified?: boolean;
  scheduledMode?: NativeScheduleMode;
  scheduledAtMs?: number;
  remindAfterMs?: number;
  canRequestPackageInstalls?: boolean;
  notificationsEnabled?: boolean;
  signingCertShort?: string;
  installedVersionCode?: number;
  installedVersionName?: string;
  preferences?: UpdatePreferences;
  bannerDismissed?: boolean;
  lastCheckedAt?: string;
  message?: string;
}

const PREF_AUTO_CHECK_KEY = 'lu_update_auto_check_v1';

const FALLBACK_BUILD: BuildMetadata = {
  version: '1.0.1',
  versionCode: 1,
  buildId: 'dev',
  builtAt: new Date().toISOString(),
  updateManifestUrl: '',
};

export function getCurrentBuild(): BuildMetadata {
  try {
    if (typeof __LEVELUP_BUILD__ !== 'undefined' && __LEVELUP_BUILD__) {
      return __LEVELUP_BUILD__;
    }
  } catch {
    // Fallback outside Vite bundle (e.g. unit tests)
  }
  return FALLBACK_BUILD;
}

function readLocalAutoCheckPref(): boolean {
  try {
    const raw = localStorage.getItem(PREF_AUTO_CHECK_KEY);
    if (raw === '0' || raw === 'false') return false;
  } catch {
    // Ignore storage access errors
  }
  return true;
}

function writeLocalAutoCheckPref(enabled: boolean): void {
  try {
    localStorage.setItem(PREF_AUTO_CHECK_KEY, enabled ? '1' : '0');
  } catch {
    // Ignore storage access errors
  }
}

type UpdateListener = (state: AppUpdateState) => void;
const listeners = new Set<UpdateListener>();
let swApplyFn: ((reloadPage?: boolean) => Promise<void>) | null = null;
let swUpdateWaiting = false;
let nativeBridgeInitialized = false;
let pendingAutoInstallAfterDownload = false;
let nativeBannerHiddenThisSession = false;

let currentState: AppUpdateState = {
  status: 'idle',
  nativeSupported: false,
  preferences: {
    autoCheckEnabled: readLocalAutoCheckPref(),
    wifiOnlyDownload: false,
    notifyOnUpdate: true,
  },
};

function emit(next: AppUpdateState) {
  currentState = next;
  for (const fn of listeners) {
    fn(next);
  }
}

export function getAppUpdateState(): AppUpdateState {
  return currentState;
}

export function subscribeAppUpdates(listener: UpdateListener): () => void {
  listeners.add(listener);
  listener(currentState);
  return () => {
    listeners.delete(listener);
  };
}

export function registerServiceWorkerUpdater(
  applyFn: (reloadPage?: boolean) => Promise<void>
): void {
  swApplyFn = applyFn;
}

export function notifyServiceWorkerUpdateReady(): void {
  swUpdateWaiting = true;
  emit({
    ...currentState,
    status: 'available',
    kind: 'pwa',
    bannerDismissed: false,
    releaseNotes: 'A new version of LEVEL UP is ready to install without clearing your data.',
    lastCheckedAt: new Date().toISOString(),
  });
}

function isSafeHttpsUrl(raw: unknown): raw is string {
  if (typeof raw !== 'string') return false;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function isRemoteNewer(
  localVersionCode: number,
  localBuildId: string,
  remote: RemoteVersionManifest,
  isNativeApk: boolean
): boolean {
  const remoteCode =
    typeof remote.versionCode === 'number' && Number.isFinite(remote.versionCode)
      ? Math.floor(remote.versionCode)
      : 0;
  const localCode =
    typeof localVersionCode === 'number' && Number.isFinite(localVersionCode)
      ? Math.floor(localVersionCode)
      : 0;

  // When both version codes are known, versionCode is strictly authoritative
  // (prevents false positives from GitHub target_commitish "main" vs commit-SHA buildId)
  if (remoteCode > 0 && localCode > 0) {
    return remoteCode > localCode;
  }

  // On native Android APKs, never show an update without a strictly newer positive versionCode
  if (isNativeApk) {
    return false;
  }

  // Web/PWA fallback when version codes are unavailable
  if (remote.buildId && localBuildId && remote.buildId !== localBuildId) {
    if (localBuildId === 'dev') return false;
    return true;
  }
  return false;
}

export function resolveUpdateManifestUrl(): string {
  const cur = getCurrentBuild();
  if (cur.updateManifestUrl && isSafeHttpsUrl(cur.updateManifestUrl)) {
    return cur.updateManifestUrl;
  }
  if (isNativeApp()) {
    const apiBase = import.meta.env.VITE_API_BASE_URL;
    if (typeof apiBase === 'string' && apiBase.trim().startsWith('https://')) {
      return apiUrl('/version.json');
    }
    return '';
  }
  return '/version.json';
}

function mergeNativeSnapshot(snap: NativeUpdaterSnapshot, opts?: { forceShowBanner?: boolean }): AppUpdateState {
  const hasCandidate =
    snap.versionCode > 0 &&
    snap.versionCode > snap.installedVersionCode &&
    Boolean(snap.apkUrl);

  const now = Date.now();
  const snoozed =
    snap.scheduledMode === 'later' &&
    snap.remindAfterMs > now &&
    !opts?.forceShowBanner &&
    !snap.pendingInstallPrompt &&
    snap.status !== 'downloading' &&
    snap.status !== 'verifying';

  let mappedStatus: AppUpdateState['status'] = currentState.status;
  let message = snap.errorMessage || currentState.message;

  if (snap.status === 'queued') {
    mappedStatus = 'queued';
    message = snap.errorMessage || 'Queued for background download…';
  } else if (snap.status === 'downloading') {
    mappedStatus = 'downloading';
    message = snap.errorMessage || undefined;
  } else if (snap.status === 'verifying') {
    mappedStatus = 'verifying';
    message = 'Verifying package identity, version, and signing certificate…';
  } else if (snap.status === 'ready_to_install') {
    mappedStatus = snap.canRequestPackageInstalls ? 'ready_to_install' : 'permission_required';
    message = snap.canRequestPackageInstalls
      ? 'Verified and ready. Tap Update Now to confirm installation in Android.'
      : 'Allow “Install unknown apps” for LEVEL UP so Android can open the verified installer.';
  } else if (snap.status === 'installing') {
    mappedStatus = 'installing';
    message = 'Opening Android’s package installer. Confirm to upgrade in place.';
  } else if (snap.status === 'cancelled') {
    mappedStatus = 'cancelled';
    message = snap.errorMessage || 'Download paused. Tap Update Now to resume.';
  } else if (snap.status === 'failed' && hasCandidate) {
    mappedStatus = 'error';
    message = snap.errorMessage || 'Update failed. Your current installed app stays intact.';
  } else if (hasCandidate) {
    mappedStatus = 'available';
    message = undefined;
  } else if (currentState.status !== 'checking' && currentState.status !== 'up_to_date') {
    mappedStatus = 'idle';
    message = undefined;
  }

  if (snap.autoCheckEnabled !== currentState.preferences?.autoCheckEnabled) {
    writeLocalAutoCheckPref(snap.autoCheckEnabled);
  }

  const clearStale = !hasCandidate && (snap.status === 'idle' || snap.status === 'failed');

  return {
    ...currentState,
    status: mappedStatus,
    kind: hasCandidate ? 'apk' : clearStale ? undefined : currentState.kind,
    nativeSupported: true,
    remoteVersion: hasCandidate ? snap.version || `${snap.versionCode}` : clearStale ? undefined : currentState.remoteVersion,
    remoteVersionCode: hasCandidate ? snap.versionCode : clearStale ? undefined : currentState.remoteVersionCode,
    remoteBuildId: hasCandidate ? snap.buildId : clearStale ? undefined : currentState.remoteBuildId,
    releaseNotes: hasCandidate ? snap.releaseNotes || currentState.releaseNotes : clearStale ? undefined : currentState.releaseNotes,
    structuredReleaseNotes: hasCandidate
      ? currentState.structuredReleaseNotes?.versionCode &&
        snap.versionCode &&
        currentState.structuredReleaseNotes.versionCode !== snap.versionCode
        ? undefined
        : currentState.structuredReleaseNotes
      : clearStale
        ? undefined
        : currentState.structuredReleaseNotes,
    apkUrl: hasCandidate ? snap.apkUrl : clearStale ? undefined : currentState.apkUrl,
    sha256: hasCandidate ? snap.sha256 || currentState.sha256 : clearStale ? undefined : currentState.sha256,
    sizeBytes: hasCandidate ? snap.sizeBytes || currentState.sizeBytes : clearStale ? undefined : currentState.sizeBytes,
    packageName: snap.packageName,
    installedVersionName: snap.installedVersionName,
    installedVersionCode: snap.installedVersionCode,
    signingCertShort: snap.signingCertShort,
    downloadedBytes: clearStale ? 0 : snap.downloadedBytes,
    totalBytes: clearStale ? 0 : snap.totalBytes,
    progressPct: clearStale ? 0 : snap.progressPct,
    verified: clearStale ? false : snap.verified && snap.verifiedVersionCode === snap.versionCode,
    scheduledMode: snap.scheduledMode,
    scheduledAtMs: snap.scheduledAtMs,
    remindAfterMs: snap.remindAfterMs,
    canRequestPackageInstalls: snap.canRequestPackageInstalls,
    notificationsEnabled: snap.notificationsEnabled,
    preferences: {
      autoCheckEnabled: snap.autoCheckEnabled,
      wifiOnlyDownload: snap.wifiOnlyDownload,
      notifyOnUpdate: snap.notifyOnUpdate,
    },
    bannerDismissed:
      clearStale || snoozed || (nativeBannerHiddenThisSession && !opts?.forceShowBanner && !snap.pendingInstallPrompt),
    message,
  };
}

/**
 * Initializes the native Android Capacitor updater listener once at app boot.
 * Restores any in-progress, verified, or midnight-scheduled update across restarts.
 */
export async function initNativeUpdaterBridge(): Promise<void> {
  if (nativeBridgeInitialized) return;
  if (!isNativeUpdaterAvailable()) return;
  nativeBridgeInitialized = true;

  try {
    await LevelUpUpdater.addListener('updateStateChanged', (snap) => {
      const next = mergeNativeSnapshot(snap);
      emit(next);
      // If user clicked "Update Now" while downloading, automatically open Android's installer once verified
      if (
        pendingAutoInstallAfterDownload &&
        snap.status === 'ready_to_install' &&
        snap.verified &&
        snap.verifiedVersionCode === snap.versionCode
      ) {
        pendingAutoInstallAfterDownload = false;
        void launchNativeInstaller();
      }
      if (snap.status === 'failed' || snap.status === 'cancelled') {
        pendingAutoInstallAfterDownload = false;
      }
    });

    const [snap, openFlag] = await Promise.all([
      LevelUpUpdater.getState(),
      LevelUpUpdater.consumePendingOpenUpdate(),
    ]);
    const manifestUrl = resolveUpdateManifestUrl();
    if (manifestUrl && manifestUrl.startsWith('https://')) {
      void LevelUpUpdater.setPreferences({ manifestUrl }).catch(() => {});
    }
    emit(mergeNativeSnapshot(snap, { forceShowBanner: openFlag.open }));
  } catch {
    // Never break app startup if native plugin call fails unexpectedly
  }
}

export async function refreshNativeUpdaterState(): Promise<void> {
  if (!isNativeUpdaterAvailable()) return;
  try {
    const snap = await LevelUpUpdater.getState();
    emit(mergeNativeSnapshot(snap));
  } catch {
    // Ignore transient bridge errors
  }
}

export async function setUpdatePreferences(patch: Partial<UpdatePreferences>): Promise<void> {
  const prev = currentState.preferences || {
    autoCheckEnabled: readLocalAutoCheckPref(),
    wifiOnlyDownload: false,
    notifyOnUpdate: true,
  };
  const nextPrefs = { ...prev, ...patch };
  if (typeof patch.autoCheckEnabled === 'boolean') {
    writeLocalAutoCheckPref(patch.autoCheckEnabled);
  }
  emit({ ...currentState, preferences: nextPrefs });

  if (isNativeUpdaterAvailable()) {
    try {
      const manifestUrl = resolveUpdateManifestUrl();
      const snap = await LevelUpUpdater.setPreferences({
        ...patch,
        ...(manifestUrl && manifestUrl.startsWith('https://') ? { manifestUrl } : {}),
      });
      emit(mergeNativeSnapshot(snap));
    } catch {
      // Keep local mirror
    }
  }
}

async function fetchRemoteManifest(manifestUrl: string): Promise<RemoteVersionManifest> {
  const sep = manifestUrl.includes('?') ? '&' : '?';
  const res = await fetch(`${manifestUrl}${sep}t=${Date.now()}`, {
    cache: 'no-store',
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`Update check returned HTTP ${res.status}`);
  }
  const raw = (await res.json()) as Record<string, unknown>;

  if (typeof raw.tag_name === 'string' && Array.isArray(raw.assets)) {
    const tag = raw.tag_name.replace(/^v/i, '').trim();
    const parts = tag.split('.');
    const parsedCode = parts.length >= 3 ? Number(parts[2]) : undefined;
    const validCode =
      typeof parsedCode === 'number' && Number.isInteger(parsedCode) && parsedCode > 0
        ? parsedCode
        : undefined;
    const assets = raw.assets as { name?: string; browser_download_url?: string; size?: number }[];
    const apkAsset = assets.find(
      (a) => typeof a.name === 'string' && a.name.toLowerCase().endsWith('.apk')
    );
    const manifestAsset = assets.find(
      (a) => typeof a.name === 'string' && a.name.toLowerCase() === 'version.json'
    );

    const base: RemoteVersionManifest = {
      version: tag,
      versionCode: validCode,
      buildId:
        typeof raw.target_commitish === 'string'
          ? `${tag}-${raw.target_commitish.slice(0, 7)}`
          : tag,
      builtAt: typeof raw.published_at === 'string' ? raw.published_at : undefined,
      releaseNotes:
        typeof raw.body === 'string'
          ? raw.body.replace(/\r?\n/g, ' ').trim().slice(0, 220)
          : undefined,
      structuredReleaseNotes:
        typeof raw.body === 'string'
          ? parseMarkdownReleaseNotes(raw.body, {
              version: tag,
              versionCode: parsedCode && Number.isFinite(parsedCode) ? parsedCode : undefined,
              date: typeof raw.published_at === 'string' ? raw.published_at : undefined,
            }) || undefined
          : undefined,
      apkUrl:
        apkAsset && isSafeHttpsUrl(apkAsset.browser_download_url)
          ? apkAsset.browser_download_url
          : undefined,
      sizeBytes: typeof apkAsset?.size === 'number' ? apkAsset.size : undefined,
    };

    // Enrich with exact SHA-256 checksum, sizeBytes & structured release notes from attached version.json if readable
    if (manifestAsset && isSafeHttpsUrl(manifestAsset.browser_download_url)) {
      try {
        const metaRes = await fetch(`${manifestAsset.browser_download_url}?t=${Date.now()}`, {
          cache: 'no-store',
        });
        if (metaRes.ok) {
          const meta = (await metaRes.json()) as Record<string, unknown>;
          if (typeof meta.sha256 === 'string' && /^[a-f0-9]{64}$/i.test(meta.sha256.trim())) {
            base.sha256 = meta.sha256.trim().toLowerCase();
          }
          if (typeof meta.sizeBytes === 'number' && meta.sizeBytes > 0) {
            base.sizeBytes = meta.sizeBytes;
          }
          if (typeof meta.versionCode === 'number' && meta.versionCode > 0) {
            base.versionCode = meta.versionCode;
          }
          if (typeof meta.packageName === 'string' && meta.packageName.trim()) {
            base.packageName = meta.packageName.trim();
          }
          if (typeof meta.releaseNotes === 'string' && meta.releaseNotes.trim()) {
            const cleaned = meta.releaseNotes.trim();
            base.releaseNotes =
              cleaned.length > 420
                ? `${cleaned.slice(0, 417).replace(/\s+\S*$/, '')}…`
                : cleaned;
          }
          if (typeof meta.buildId === 'string' && meta.buildId.trim()) {
            base.buildId = meta.buildId.trim();
          }
          const structured = normalizeStructuredNotes(meta.structuredReleaseNotes);
          if (structured) {
            base.structuredReleaseNotes = {
              ...structured,
              version: structured.version || base.version,
              versionCode: structured.versionCode || base.versionCode,
            };
          }
          if (Array.isArray(meta.releaseHistory)) {
            const parsedHistory = meta.releaseHistory
              .map(normalizeStructuredNotes)
              .filter((item): item is StructuredReleaseNotes => item !== null);
            if (parsedHistory.length > 0) {
              base.releaseHistory = parsedHistory;
              persistReleaseHistory(mergeReleaseHistory(base.structuredReleaseNotes || null, parsedHistory));
            }
          }
        }
      } catch {
        // Optional enrichment may be blocked by CORS on redirects; Android native PackageManager checks still run
      }
    }
    return base;
  }

  const structuredDirect = normalizeStructuredNotes(raw.structuredReleaseNotes);
  const directHistory = Array.isArray(raw.releaseHistory)
    ? raw.releaseHistory
        .map(normalizeStructuredNotes)
        .filter((item): item is StructuredReleaseNotes => item !== null)
    : undefined;
  if (structuredDirect || (directHistory && directHistory.length > 0)) {
    persistReleaseHistory(mergeReleaseHistory(structuredDirect || null, directHistory || []));
  }

  return {
    version: typeof raw.version === 'string' ? raw.version : '',
    versionCode: typeof raw.versionCode === 'number' ? raw.versionCode : undefined,
    buildId: typeof raw.buildId === 'string' ? raw.buildId : '',
    builtAt: typeof raw.builtAt === 'string' ? raw.builtAt : undefined,
    releaseNotes: typeof raw.releaseNotes === 'string' ? raw.releaseNotes : undefined,
    structuredReleaseNotes: structuredDirect || undefined,
    releaseHistory: directHistory,
    apkUrl: isSafeHttpsUrl(raw.apkUrl) ? raw.apkUrl : undefined,
    sha256:
      typeof raw.sha256 === 'string' && /^[a-f0-9]{64}$/i.test(raw.sha256.trim())
        ? raw.sha256.trim().toLowerCase()
        : undefined,
    sizeBytes: typeof raw.sizeBytes === 'number' && raw.sizeBytes > 0 ? raw.sizeBytes : undefined,
    packageName: typeof raw.packageName === 'string' ? raw.packageName.trim() : undefined,
  };
}

export async function checkForAppUpdate(opts?: { silent?: boolean }): Promise<AppUpdateState> {
  const local = getCurrentBuild();
  const native = isNativeApp();
  const nativePlugin = isNativeUpdaterAvailable();

  // Respect user's auto-check preference during silent background checks
  if (opts?.silent) {
    const autoEnabled = currentState.preferences?.autoCheckEnabled ?? readLocalAutoCheckPref();
    if (!autoEnabled) {
      return currentState;
    }
  }

  // Never interrupt an active native download or verification
  if (
    nativePlugin &&
    (currentState.status === 'downloading' ||
      currentState.status === 'verifying' ||
      currentState.status === 'installing')
  ) {
    return currentState;
  }

  if (swUpdateWaiting && !native) {
    const ready: AppUpdateState = {
      ...currentState,
      status: 'available',
      kind: 'pwa',
      bannerDismissed: false,
      releaseNotes: 'A new version of LEVEL UP is ready. Restart to apply.',
      lastCheckedAt: new Date().toISOString(),
    };
    emit(ready);
    return ready;
  }

  const manifestUrl = resolveUpdateManifestUrl();
  if (!manifestUrl) {
    const unconf: AppUpdateState = {
      ...currentState,
      status: 'unconfigured',
      lastCheckedAt: new Date().toISOString(),
      message:
        'Connect GitHub Releases (VITE_UPDATE_MANIFEST_URL) or a hosted backend URL to enable automatic APK update checks.',
    };
    if (!opts?.silent) emit(unconf);
    return unconf;
  }

  if (!opts?.silent) {
    nativeBannerHiddenThisSession = false;
    emit({ ...currentState, status: 'checking', message: undefined });
  }

  try {
    const remote = await fetchRemoteManifest(manifestUrl);

    let localCode = local.versionCode;
    if (nativePlugin) {
      try {
        const snap = await LevelUpUpdater.getState();
        if (snap.installedVersionCode > 0) {
          localCode = snap.installedVersionCode;
        }
        // If this exact remote version is already verified/downloaded/scheduled natively, keep its state
        if (
          remote.versionCode &&
          snap.versionCode === remote.versionCode &&
          (snap.verified ||
            snap.status === 'downloading' ||
            snap.status === 'queued' ||
            snap.scheduledMode === 'tonight_midnight')
        ) {
          const merged = mergeNativeSnapshot(snap, { forceShowBanner: !opts?.silent });
          merged.lastCheckedAt = new Date().toISOString();
          merged.sha256 = remote.sha256 || merged.sha256;
          merged.sizeBytes = remote.sizeBytes || merged.sizeBytes;
          merged.structuredReleaseNotes = remote.structuredReleaseNotes || merged.structuredReleaseNotes;
          merged.releaseHistory = remote.releaseHistory || merged.releaseHistory;
          emit(merged);
          return merged;
        }
      } catch {
        // Fallback to compiled build metadata
      }
    }

    if (isRemoteNewer(localCode, local.buildId, remote, native && Boolean(remote.apkUrl))) {
      // Respect snooze window on silent checks ("Later")
      const now = Date.now();
      const snoozed =
        Boolean(opts?.silent) &&
        currentState.scheduledMode === 'later' &&
        (currentState.remindAfterMs || 0) > now &&
        currentState.remoteVersionCode === remote.versionCode;

      const next: AppUpdateState = {
        ...currentState,
        status: 'available',
        kind: native && remote.apkUrl ? 'apk' : 'pwa',
        nativeSupported: nativePlugin,
        remoteVersion: remote.version || remote.buildId,
        remoteVersionCode: remote.versionCode,
        remoteBuildId: remote.buildId,
        releaseNotes:
          remote.structuredReleaseNotes?.summary ||
          remote.releaseNotes ||
          'New updates and fixes are ready to install while keeping all your data.',
        structuredReleaseNotes: remote.structuredReleaseNotes,
        releaseHistory: remote.releaseHistory,
        apkUrl: remote.apkUrl,
        sha256: remote.sha256,
        sizeBytes: remote.sizeBytes,
        packageName: remote.packageName || 'app.levelup.ecosystem',
        bannerDismissed: snoozed,
        lastCheckedAt: new Date().toISOString(),
        message: undefined,
      };
      emit(next);
      return next;
    }

    const ok: AppUpdateState = {
      ...currentState,
      status: 'up_to_date',
      remoteVersion: undefined,
      remoteVersionCode: undefined,
      remoteBuildId: undefined,
      apkUrl: undefined,
      sha256: undefined,
      sizeBytes: undefined,
      bannerDismissed: true,
      lastCheckedAt: new Date().toISOString(),
      message: `LEVEL UP v${currentState.installedVersionName || local.version} is up to date.`,
    };
    emit(ok);
    return ok;
  } catch (err) {
    const failed: AppUpdateState = {
      ...currentState,
      status: 'error',
      lastCheckedAt: new Date().toISOString(),
      message: err instanceof Error ? err.message : 'Could not reach update server.',
    };
    if (!opts?.silent) emit(failed);
    return failed;
  }
}

function buildNativeOptions(state: AppUpdateState, mode: 'immediate' | 'prefetch' | 'midnight_ready') {
  return {
    version: state.remoteVersion || '',
    versionCode: state.remoteVersionCode || 0,
    buildId: state.remoteBuildId || '',
    apkUrl: state.apkUrl || '',
    manifestUrl: resolveUpdateManifestUrl(),
    sha256: state.sha256 || '',
    sizeBytes: state.sizeBytes || 0,
    releaseNotes: state.releaseNotes || '',
    expectedPackageName: state.packageName || 'app.levelup.ecosystem',
    mode,
  };
}

export async function launchNativeInstaller(): Promise<void> {
  if (!isNativeUpdaterAvailable()) return;
  try {
    const snap = await LevelUpUpdater.installUpdate();
    if (snap.installResult === 'permission_required') {
      emit({
        ...mergeNativeSnapshot(snap, { forceShowBanner: true }),
        status: 'permission_required',
        message:
          'Allow “Install unknown apps” for LEVEL UP so Android can open the verified package installer.',
      });
      return;
    }
    emit(mergeNativeSnapshot(snap, { forceShowBanner: true }));
  } catch (err) {
    emit({
      ...currentState,
      status: 'error',
      bannerDismissed: false,
      message: err instanceof Error ? err.message : 'Could not start Android package installer.',
    });
  }
}

/**
 * Handles "Update Now":
 * - On Web/PWA: activates the waiting Service Worker and reloads cleanly.
 * - On Android APK with native plugin: downloads in-app via WorkManager (never opens Chrome),
 *   verifies SHA-256 + package ID + version + signing cert, then launches Android's official installer.
 */
export async function applyAppUpdate(state: AppUpdateState): Promise<void> {
  if (state.kind === 'apk') {
    if (!isNativeUpdaterAvailable()) {
      emit({
        ...state,
        status: 'error',
        bannerDismissed: false,
        message:
          'This installed build predates the native in-app updater. Install the latest APK once manually to activate native in-app updates.',
      });
      return;
    }

    if (!state.apkUrl || !isSafeHttpsUrl(state.apkUrl)) {
      emit({
        ...state,
        status: 'error',
        bannerDismissed: false,
        message: 'No trusted HTTPS APK download URL is available for this release.',
      });
      return;
    }

    // If permission was needed, open Android's exact per-app setting
    if (state.status === 'permission_required') {
      await openInstallPermissionSettings();
      return;
    }

    // If already downloaded and verified on disk, open Android's installer immediately
    if (state.verified && state.status === 'ready_to_install') {
      await launchNativeInstaller();
      return;
    }

    // Request Android 13+ notification permission politely before background download (optional)
    try {
      const cur = await LevelUpUpdater.getState();
      if (!cur.notificationsEnabled) {
        await LevelUpUpdater.requestNotificationPermission();
      }
    } catch {
      // Non-fatal; download still runs inside the app
    }

    nativeBannerHiddenThisSession = false;
    pendingAutoInstallAfterDownload = true;
    emit({
      ...state,
      status: 'queued',
      bannerDismissed: false,
      message: 'Starting secure in-app download…',
    });

    try {
      const snap = await LevelUpUpdater.startDownload(buildNativeOptions(state, 'immediate'));
      const next = mergeNativeSnapshot(snap, { forceShowBanner: true });
      emit(next);
      if (snap.status === 'ready_to_install' && snap.verified) {
        pendingAutoInstallAfterDownload = false;
        await launchNativeInstaller();
      }
    } catch (err) {
      pendingAutoInstallAfterDownload = false;
      emit({
        ...state,
        status: 'error',
        bannerDismissed: false,
        message: err instanceof Error ? err.message : 'Could not start native APK download.',
      });
    }
    return;
  }

  emit({ ...state, status: 'downloading' });
  try {
    if (swApplyFn) {
      await swApplyFn(true);
    }
    window.location.reload();
  } catch {
    window.location.reload();
  }
}

export async function scheduleMidnightAppUpdate(state: AppUpdateState): Promise<void> {
  if (state.kind !== 'apk' || !isNativeUpdaterAvailable()) return;
  try {
    const cur = await LevelUpUpdater.getState();
    if (!cur.notificationsEnabled) {
      await LevelUpUpdater.requestNotificationPermission();
    }
  } catch {
    // Non-fatal
  }

  try {
    pendingAutoInstallAfterDownload = false;
    const snap = await LevelUpUpdater.scheduleMidnight(buildNativeOptions(state, 'prefetch'));
    nativeBannerHiddenThisSession = false;
    emit(mergeNativeSnapshot(snap, { forceShowBanner: true }));
  } catch (err) {
    emit({
      ...state,
      status: 'error',
      bannerDismissed: false,
      message: err instanceof Error ? err.message : 'Could not schedule midnight update.',
    });
  }
}

export async function cancelAppUpdateDownload(): Promise<void> {
  pendingAutoInstallAfterDownload = false;
  if (!isNativeUpdaterAvailable()) return;
  try {
    const snap = await LevelUpUpdater.cancelDownload();
    emit(mergeNativeSnapshot(snap, { forceShowBanner: true }));
  } catch {
    // Ignore
  }
}

export async function openInstallPermissionSettings(): Promise<void> {
  if (!isNativeUpdaterAvailable()) return;
  try {
    const snap = await LevelUpUpdater.openInstallPermissionSettings();
    emit(mergeNativeSnapshot(snap, { forceShowBanner: true }));
  } catch {
    // Ignore
  }
}

export async function dismissAppUpdateBanner(): Promise<void> {
  nativeBannerHiddenThisSession = true;
  if (currentState.kind === 'apk' && isNativeUpdaterAvailable()) {
    try {
      // Keeps any downloaded & verified APK intact on disk while snoozing reminders for 6 hours
      const snap = await LevelUpUpdater.postpone({ hours: 6 });
      emit({ ...mergeNativeSnapshot(snap), bannerDismissed: true });
      return;
    } catch {
      // Fallback to session dismiss
    }
  }
  emit({ ...currentState, bannerDismissed: true });
}
