import React from 'react';
import { Download, RefreshCw, Sparkles, X } from 'lucide-react';
import type { AppUpdateState } from '../lib/appUpdater';

interface AppUpdateBannerProps {
  update: AppUpdateState;
  onApply: () => void;
  onDismiss: () => void;
}

export const AppUpdateBanner: React.FC<AppUpdateBannerProps> = ({
  update,
  onApply,
  onDismiss,
}) => {
  if (update.status !== 'available' && update.status !== 'downloading') return null;

  const isApk = update.kind === 'apk';
  const busy = update.status === 'downloading';

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-16 left-3 right-3 sm:left-auto sm:right-4 sm:max-w-sm z-40 rounded-2xl border border-[var(--accent)]/45 bg-[var(--surface)] p-4 shadow-2xl animate-lu-rise"
    >
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
          <Sparkles className="w-4 h-4" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold text-[var(--fg)]">
            {update.remoteVersion ? `Update v${update.remoteVersion} Ready` : 'New Update Available'}
          </div>
          <p className="text-xs text-[var(--muted)] mt-0.5 leading-relaxed">
            {isApk
              ? 'Download the new APK and tap Update in Android’s installer. Your data stays safe.'
              : update.releaseNotes || 'Restart LEVEL UP to apply the latest fixes and features. Your data stays safe.'}
          </p>
          <div className="flex items-center gap-2 mt-3">
            <button
              type="button"
              disabled={busy}
              onClick={onApply}
              className="min-h-[36px] px-3.5 rounded-xl bg-[var(--accent)] text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
            >
              {busy ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : isApk ? (
                <Download className="w-3.5 h-3.5" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" />
              )}
              <span>
                {busy
                  ? isApk
                    ? 'Opening Download…'
                    : 'Restarting…'
                  : isApk
                    ? 'Download Update'
                    : 'Update & Restart'}
              </span>
            </button>
            <button
              type="button"
              onClick={onDismiss}
              className="min-h-[36px] px-2.5 rounded-xl text-xs text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
            >
              Later
            </button>
          </div>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss update banner"
          className="min-w-[28px] min-h-[28px] rounded-lg hover:bg-[var(--surface-2)] text-[var(--muted)] flex items-center justify-center shrink-0 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
