import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { ExternalLink, ShieldCheck, X } from 'lucide-react';
import { useBackInterceptor } from '../lib/backNavigation';

interface PermissionDialogProps {
  open: boolean;
  title: string;
  description: string;
  accessLevel?: string;
  deniedNote?: string;
  primaryLabel?: string;
  secondaryLabel?: string;
  settingsLabel?: string;
  isSettingsFallback?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  onOpenSettings?: () => void;
}

export const PermissionDialog: React.FC<PermissionDialogProps> = ({
  open,
  title,
  description,
  accessLevel,
  deniedNote,
  primaryLabel = 'Continue',
  secondaryLabel = 'Not now',
  settingsLabel = 'Open Android Settings',
  isSettingsFallback = false,
  onConfirm,
  onCancel,
  onOpenSettings,
}) => {
  useBackInterceptor(open, 60, () => {
    onCancel();
    return true;
  });

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onCancel]);

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center px-4 pt-[max(1rem,env(safe-area-inset-top,0px))] pb-[max(1rem,env(safe-area-inset-bottom,0px))] bg-black/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="lu-permission-dialog-title"
      onClick={onCancel}
    >
      <div
        className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-2xl space-y-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <h3
              id="lu-permission-dialog-title"
              className="font-display text-base font-semibold text-[var(--fg)] leading-snug"
            >
              {title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close"
            className="min-w-[32px] min-h-[32px] rounded-lg hover:bg-[var(--surface-2)] text-[var(--muted)] flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-sm text-[var(--muted)] leading-relaxed">{description}</p>

        {accessLevel && (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 px-3.5 py-2.5 text-xs text-[var(--fg)] leading-relaxed">
            <span className="text-[var(--muted)] block text-[11px] mb-0.5">Requested access</span>
            {accessLevel}
          </div>
        )}

        {deniedNote && (
          <p className="text-xs text-[var(--muted)] leading-relaxed">{deniedNote}</p>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 pt-0.5">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[38px] px-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-xs font-medium text-[var(--fg)] cursor-pointer"
          >
            {secondaryLabel}
          </button>
          {isSettingsFallback && onOpenSettings ? (
            <button
              type="button"
              onClick={onOpenSettings}
              className="min-h-[38px] px-3.5 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] font-semibold text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>{settingsLabel}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onConfirm}
              className="min-h-[38px] px-3.5 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] font-semibold text-xs font-medium cursor-pointer"
            >
              {primaryLabel}
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
