import { apiUrl, isNativeApp } from './api';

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
  apkUrl?: string;
}

export interface AppUpdateState {
  status: 'idle' | 'checking' | 'up_to_date' | 'available' | 'downloading' | 'unconfigured' | 'error';
  kind?: 'pwa' | 'apk';
  remoteVersion?: string;
  remoteBuildId?: string;
  releaseNotes?: string;
  apkUrl?: string;
  lastCheckedAt?: string;
  message?: string;
}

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

type UpdateListener = (state: AppUpdateState) => void;
const listeners = new Set<UpdateListener>();
let swApplyFn: ((reloadPage?: boolean) => Promise<void>) | null = null;
let swUpdateWaiting = false;
let currentState: AppUpdateState = { status: 'idle' };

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
    status: 'available',
    kind: 'pwa',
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

function isRemoteNewer(local: BuildMetadata, remote: RemoteVersionManifest): boolean {
  if (
    typeof remote.versionCode === 'number' &&
    remote.versionCode > 0 &&
    remote.versionCode > local.versionCode
  ) {
    return true;
  }
  if (remote.buildId && local.buildId && remote.buildId !== local.buildId) {
    // Ignore mismatch when local is running in unbundled dev mode
    if (local.buildId === 'dev') return false;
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

export async function checkForAppUpdate(opts?: { silent?: boolean }): Promise<AppUpdateState> {
  const local = getCurrentBuild();
  const native = isNativeApp();

  if (swUpdateWaiting && !native) {
    const ready: AppUpdateState = {
      status: 'available',
      kind: 'pwa',
      releaseNotes: 'A new version of LEVEL UP is ready. Restart to apply.',
      lastCheckedAt: new Date().toISOString(),
    };
    emit(ready);
    return ready;
  }

  const manifestUrl = resolveUpdateManifestUrl();
  if (!manifestUrl) {
    const unconf: AppUpdateState = {
      status: 'unconfigured',
      lastCheckedAt: new Date().toISOString(),
      message: 'Connect GitHub Releases (VITE_UPDATE_MANIFEST_URL) or a hosted backend URL to enable automatic APK update checks.',
    };
    if (!opts?.silent) emit(unconf);
    return unconf;
  }

  if (!opts?.silent) {
    emit({ ...currentState, status: 'checking' });
  }

  try {
    const sep = manifestUrl.includes('?') ? '&' : '?';
    const res = await fetch(`${manifestUrl}${sep}t=${Date.now()}`, {
      cache: 'no-store',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) {
      throw new Error(`Update check returned HTTP ${res.status}`);
    }
    const raw = (await res.json()) as Record<string, unknown>;
    let remote: RemoteVersionManifest;
    if (typeof raw.tag_name === 'string' && Array.isArray(raw.assets)) {
      // GitHub Releases API payload (always sends CORS headers for Android WebView)
      const tag = raw.tag_name.replace(/^v/i, '');
      const parts = tag.split('.');
      const parsedCode = parts.length >= 3 ? Number(parts[2]) : undefined;
      const apkAsset = (raw.assets as { name?: string; browser_download_url?: string }[]).find(
        (a) => typeof a.name === 'string' && a.name.toLowerCase().endsWith('.apk')
      );
      remote = {
        version: tag,
        versionCode: parsedCode && Number.isFinite(parsedCode) ? parsedCode : undefined,
        buildId: typeof raw.target_commitish === 'string'
          ? `${tag}-${raw.target_commitish.slice(0, 7)}`
          : tag,
        builtAt: typeof raw.published_at === 'string' ? raw.published_at : undefined,
        releaseNotes: typeof raw.body === 'string' ? raw.body.slice(0, 220) : undefined,
        apkUrl:
          apkAsset && isSafeHttpsUrl(apkAsset.browser_download_url)
            ? apkAsset.browser_download_url
            : undefined,
      };
    } else {
      remote = {
        version: typeof raw.version === 'string' ? raw.version : '',
        versionCode: typeof raw.versionCode === 'number' ? raw.versionCode : undefined,
        buildId: typeof raw.buildId === 'string' ? raw.buildId : '',
        builtAt: typeof raw.builtAt === 'string' ? raw.builtAt : undefined,
        releaseNotes: typeof raw.releaseNotes === 'string' ? raw.releaseNotes : undefined,
        apkUrl: isSafeHttpsUrl(raw.apkUrl) ? raw.apkUrl : undefined,
      };
    }

    if (isRemoteNewer(local, remote)) {
      const next: AppUpdateState = {
        status: 'available',
        kind: native && remote.apkUrl ? 'apk' : 'pwa',
        remoteVersion: remote.version || remote.buildId,
        remoteBuildId: remote.buildId,
        releaseNotes:
          remote.releaseNotes ||
          'New updates and fixes are ready to install while keeping all your data.',
        apkUrl: remote.apkUrl,
        lastCheckedAt: new Date().toISOString(),
      };
      emit(next);
      return next;
    }

    const ok: AppUpdateState = {
      status: 'up_to_date',
      lastCheckedAt: new Date().toISOString(),
      message: `LEVEL UP v${local.version} is up to date.`,
    };
    emit(ok);
    return ok;
  } catch (err) {
    const failed: AppUpdateState = {
      status: 'error',
      lastCheckedAt: new Date().toISOString(),
      message: err instanceof Error ? err.message : 'Could not reach update server.',
    };
    if (!opts?.silent) emit(failed);
    return failed;
  }
}

/**
 * Applies the update safely without deleting IndexedDB, localStorage, Secret Chamber, or cloud data.
 * - On Web/PWA: activates the waiting Service Worker and reloads cleanly.
 * - On Android APK: opens the signed HTTPS APK release link so Android's system installer
 *   upgrades LEVEL UP in place (Android OS forbids silent self-installs without user tap).
 */
export async function applyAppUpdate(state: AppUpdateState): Promise<void> {
  if (state.kind === 'apk' && state.apkUrl && isSafeHttpsUrl(state.apkUrl)) {
    emit({ ...state, status: 'downloading' });
    const a = document.createElement('a');
    a.href = state.apkUrl;
    a.rel = 'noopener noreferrer';
    a.target = '_blank';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => emit(state), 2000);
    return;
  }

  emit({ ...state, status: 'downloading' });
  try {
    if (swApplyFn) {
      await swApplyFn(true);
    }
    // Clear only Cache Storage app shell caches? Wait: SW auto-replaces its own cache; reload safely.
    window.location.reload();
  } catch {
    window.location.reload();
  }
}

export function dismissAppUpdateBanner(): void {
  emit({ ...currentState, status: 'idle' });
}
