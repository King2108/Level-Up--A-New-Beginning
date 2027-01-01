import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Download,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import type { AppUpdateState } from '../lib/appUpdater';

interface AppUpdateBannerProps {
  update: AppUpdateState;
  onApply: () => void;
  onOpenReleaseNotes?: () => void;
  onScheduleMidnight?: () => void;
  onCancelDownload?: () => void;
  onOpenInstallSettings?: () => void;
  onDismiss: () => void;
}

const VISIBLE_STATUSES = new Set<AppUpdateState['status']>([
  'available',
  'queued',
  'downloading',
  'verifying',
  'ready_to_install',
  'installing',
  'cancelled',
  'permission_required',
  'error',
]);

function formatBytesMb(bytes?: number): string {
  if (!bytes || bytes <= 0) return '0.0 MB';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatMidnightTime(ms?: number): string {
  if (!ms) return 'Tonight at 12:00 AM';
  try {
    return new Date(ms).toLocaleString(undefined, {
      weekday: 'short',
      hour: 'numeric',
      minute: '2-digit',
    });
  } catch {
    return 'Tonight at 12:00 AM';
  }
}

export const AppUpdateBanner: React.FC<AppUpdateBannerProps> = ({
  update,
  onApply,
  onOpenReleaseNotes,
  onScheduleMidnight,
  onCancelDownload,
  onOpenInstallSettings,
  onDismiss,
}) => {
  if (update.bannerDismissed || !VISIBLE_STATUSES.has(update.status)) return null;
  // Don't pop a generic toast banner for ordinary network check errors without an actual update
  if (update.status === 'error' && !update.remoteVersion && !update.apkUrl) return null;

  const isApk = update.kind === 'apk';
  const isDownloading = update.status === 'downloading';
  const isQueued = update.status === 'queued';
  const isVerifying = update.status === 'verifying';
  const isReady = update.status === 'ready_to_install';
  const isInstalling = update.status === 'installing';
  const needsPermission = update.status === 'permission_required';
  const isError = update.status === 'error';
  const isCancelled = update.status === 'cancelled';
  const scheduledMidnight = update.scheduledMode === 'tonight_midnight';
  const pct = Math.max(0, Math.min(100, update.progressPct || 0));

  const title = isDownloading
    ? `Downloading v${update.remoteVersion || ''}`.trim()
    : isVerifying
      ? 'Verifying Update…'
      : isQueued
        ? 'Download Queued'
        : isReady
          ? `v${update.remoteVersion || ''} Ready to Install`.trim()
          : isInstalling
            ? 'Opening Installer…'
            : needsPermission
              ? 'Permission Required'
              : isError
                ? 'Update Interrupted'
                : isCancelled
                  ? 'Download Paused'
                  : update.remoteVersion
                    ? `Update v${update.remoteVersion} Available`
                    : 'New Update Available';

  const statusBody = (() => {
    if (isError && update.message) return update.message;
    if (isInstalling) {
      return 'Android’s package installer is opening. Tap Update to upgrade in place without losing any data.';
    }
    if (needsPermission) {
      return 'Allow “Install unknown apps” for LEVEL UP so Android can open the verified APK installer inside the app.';
    }
    if (isVerifying) {
      return 'Checking APK integrity, package ID, version, and signing certificate before installing…';
    }
    if (isReady) {
      return scheduledMidnight
        ? `Verified and scheduled for ${formatMidnightTime(update.scheduledAtMs)}. You can also install now.`
        : 'Download complete and verified. Tap Update Now to confirm installation in Android.';
    }
    if (isDownloading && update.message) return update.message;
    if (isQueued) {
      return update.message || 'Waiting for a connection to download securely in the background…';
    }
    if (isCancelled) {
      return update.message || 'Saved progress is kept on disk so you can resume anytime.';
    }
    if (update.releaseNotes) return update.releaseNotes;
    return isApk
      ? 'Downloads directly inside LEVEL UP (no external browser). Android asks you to confirm installation.'
      : 'Restart LEVEL UP to apply the latest fixes and features. Your data stays safe.';
  })();

  const Icon = isReady
    ? CheckCircle2
    : isError || needsPermission
      ? AlertTriangle
      : isVerifying
        ? ShieldCheck
        : scheduledMidnight
          ? Clock
          : Sparkles;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-[calc(4rem+env(safe-area-inset-top,0px))] left-3 right-3 sm:left-auto sm:right-4 sm:max-w-sm z-40 rounded-2xl border border-[var(--accent)]/45 bg-[var(--surface)] p-4 shadow-2xl animate-lu-rise"
    >
      <div className="flex items-start gap-3">
        <div
          className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
            isError || needsPermission
              ? 'bg-amber-500/15 text-amber-400'
              : isReady
                ? 'bg-emerald-500/15 text-emerald-400'
                : 'bg-[var(--accent-soft)] text-[var(--accent)]'
          }`}
        >
          <Icon className="w-4 h-4" />
        </div>

        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div className="text-sm font-semibold text-[var(--fg)] leading-snug">{title}</div>
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Remind me later"
              className="min-w-[26px] min-h-[26px] -mr-1 -mt-1 rounded-lg hover:bg-[var(--surface-2)] text-[var(--muted)] flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <p className="text-xs text-[var(--muted)] leading-relaxed">{statusBody}</p>

          {onOpenReleaseNotes && !isInstalling && (
            <button
              type="button"
              onClick={onOpenReleaseNotes}
              className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--accent)] hover:underline cursor-pointer"
            >
              <Sparkles className="w-3 h-3" />
              <span>
                {update.remoteVersion
                  ? `What’s New in v${update.remoteVersion}`
                  : 'What’s New in this update'}
              </span>
            </button>
          )}

          {(isDownloading || isQueued || isVerifying) && (
            <div className="space-y-1.5">
              <div
                role="progressbar"
                aria-valuenow={pct}
                aria-valuemin={0}
                aria-valuemax={100}
                className="w-full h-2 rounded-full bg-[var(--surface-2)] overflow-hidden"
              >
                <div
                  className="h-full rounded-full transition-all duration-200"
                  style={{
                    width: `${isVerifying ? 100 : Math.max(isQueued ? 8 : 4, pct)}%`,
                    background: 'linear-gradient(90deg, var(--accent), var(--accent-2))',
                  }}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] font-mono-num text-[var(--muted)]">
                <span>
                  {isVerifying
                    ? 'Validating signature…'
                    : isQueued
                      ? 'Waiting for network…'
                      : `${formatBytesMb(update.downloadedBytes)}${
                          update.totalBytes ? ` / ${formatBytesMb(update.totalBytes)}` : ''
                        }`}
                </span>
                {!isQueued && !isVerifying && <span>{pct}%</span>}
              </div>
            </div>
          )}

          {scheduledMidnight && !isReady && !isDownloading && (
            <div className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--surface-2)] px-2.5 py-1 text-[11px] text-[var(--muted)]">
              <Clock className="w-3 h-3 text-[var(--accent)]" />
              <span>Scheduled: {formatMidnightTime(update.scheduledAtMs)}</span>
            </div>
          )}

          {/* Action buttons */}
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            {needsPermission && onOpenInstallSettings ? (
              <button
                type="button"
                onClick={onOpenInstallSettings}
                className="min-h-[36px] px-3.5 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] font-semibold text-xs font-medium flex items-center gap-1.5 cursor-pointer"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Allow Install</span>
              </button>
            ) : isDownloading || isVerifying || isQueued ? (
              onCancelDownload && isApk && (
                <button
                  type="button"
                  disabled={isVerifying}
                  onClick={onCancelDownload}
                  className="min-h-[34px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-xs font-medium text-[var(--fg)] cursor-pointer disabled:opacity-50"
                >
                  Pause Download
                </button>
              )
            ) : (
              <button
                type="button"
                disabled={isInstalling}
                onClick={onApply}
                className="min-h-[36px] px-3.5 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] font-semibold text-xs font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                {isInstalling ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : isApk ? (
                  <Download className="w-3.5 h-3.5" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                <span>
                  {isInstalling
                    ? 'Opening…'
                    : isApk
                      ? isReady
                        ? 'Update Now'
                        : isError
                          ? 'Retry Download'
                          : isCancelled
                            ? 'Resume Update'
                            : 'Update Now'
                      : 'Update & Restart'}
                </span>
              </button>
            )}

            {isApk &&
              update.nativeSupported &&
              onScheduleMidnight &&
              !isDownloading &&
              !isVerifying &&
              !isInstalling &&
              !scheduledMidnight && (
                <button
                  type="button"
                  onClick={onScheduleMidnight}
                  className="min-h-[36px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-xs font-medium text-[var(--fg)] flex items-center gap-1 cursor-pointer"
                >
                  <Clock className="w-3 h-3 text-[var(--accent)]" />
                  <span>Tonight 12 AM</span>
                </button>
              )}

            <button
              type="button"
              onClick={onDismiss}
              className="min-h-[36px] px-2.5 rounded-xl text-xs text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
            >
              Later
            </button>
          </div>

          {isApk && (
            <p className="text-[10px] text-[var(--muted)] leading-snug">
              Android requires your confirmation to install. All data, chats, and account stay intact.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
