import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Cpu,
  Download,
  History,
  RefreshCw,
  Sparkles,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import type { AppUpdateState } from '../lib/appUpdater';
import type { StructuredReleaseNotes } from '../lib/releaseNotes';

export type ReleaseNotesModalMode = 'update' | 'post_install' | 'history';

interface ReleaseNotesModalProps {
  open: boolean;
  mode: ReleaseNotesModalMode;
  notes: StructuredReleaseNotes | null;
  history: StructuredReleaseNotes[];
  update?: AppUpdateState;
  onClose: () => void;
  onApply?: () => void;
  onScheduleMidnight?: () => void;
  onRemindLater?: () => void;
}

function NotesSection({
  title,
  items,
  icon,
  toneClass,
}: {
  title: string;
  items: string[];
  icon: React.ReactNode;
  toneClass: string;
}) {
  if (!items || items.length === 0) return null;
  return (
    <section className="space-y-2">
      <div className={`flex items-center gap-2 text-xs font-semibold tracking-wide uppercase ${toneClass}`}>
        {icon}
        <span>{title}</span>
      </div>
      <ul className="space-y-1.5">
        {items.map((item, idx) => (
          <li
            key={`${title}-${idx}`}
            className="text-xs sm:text-[13px] text-[var(--fg)]/90 leading-relaxed pl-3.5 relative before:content-[''] before:absolute before:left-1 before:top-[8px] before:w-1.5 before:h-1.5 before:rounded-full before:bg-[var(--muted)]/60"
          >
            {item}
          </li>
        ))}
      </ul>
    </section>
  );
}

export const ReleaseNotesModal: React.FC<ReleaseNotesModalProps> = ({
  open,
  mode,
  notes,
  history,
  update,
  onClose,
  onApply,
  onScheduleMidnight,
  onRemindLater,
}) => {
  const [expandedCode, setExpandedCode] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const isUpdate = mode === 'update';
  const isPostInstall = mode === 'post_install';
  const isHistory = mode === 'history';
  const isApk = update?.kind === 'apk';
  const busy =
    update?.status === 'downloading' ||
    update?.status === 'verifying' ||
    update?.status === 'installing';

  const versionLabel = notes?.version || update?.remoteVersion || '';
  const hasStructuredItems = Boolean(
    notes &&
      (notes.newFeatures.length > 0 ||
        notes.improvements.length > 0 ||
        notes.bugFixes.length > 0 ||
        (notes.technicalChanges?.length || 0) > 0)
  );

  const pastEntries = isHistory
    ? history
    : history.filter((item) => {
        if (!notes) return true;
        if (notes.versionCode && item.versionCode) return item.versionCode !== notes.versionCode;
        return item.version !== notes.version;
      });

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="lu-whats-new-title"
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-sm px-0 sm:px-4 pt-[max(0.75rem,env(safe-area-inset-top,0px))] pb-0 sm:pb-4"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-lg max-h-[calc(100dvh-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px)-0.75rem)] flex flex-col rounded-t-3xl sm:rounded-3xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl overflow-hidden pb-safe"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 pt-5 pb-4 border-b border-[var(--border)] flex items-start justify-between gap-3 shrink-0">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
              {isPostInstall ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-400" />
              ) : isHistory ? (
                <History className="w-5 h-5" />
              ) : (
                <Sparkles className="w-5 h-5" />
              )}
            </div>
            <div className="min-w-0">
              <h2
                id="lu-whats-new-title"
                className="font-display text-base sm:text-lg font-bold text-[var(--fg)] leading-tight"
              >
                {isHistory
                  ? 'LEVEL UP — Release History'
                  : isPostInstall
                    ? 'LEVEL UP — Updated!'
                    : "LEVEL UP — What’s New"}
              </h2>
              <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] font-mono-num text-[var(--muted)]">
                {versionLabel && (
                  <span className="px-2 py-0.5 rounded-full bg-[var(--surface-2)] text-[var(--fg)] font-semibold">
                    v{versionLabel}
                  </span>
                )}
                {notes?.date && <span>{notes.date}</span>}
                {isPostInstall && <span className="text-emerald-400 font-sans font-medium">Installed cleanly</span>}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close release notes"
            className="min-w-[36px] min-h-[36px] rounded-xl hover:bg-[var(--surface-2)] text-[var(--muted)] flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
          {!isHistory && (
            <>
              <div className="space-y-1.5">
                {notes?.title && (
                  <h3 className="text-sm font-semibold text-[var(--fg)]">{notes.title}</h3>
                )}
                <p className="text-xs sm:text-[13px] text-[var(--muted)] leading-relaxed">
                  {notes?.summary ||
                    'Release notes could not be loaded for this version. You can still update safely — all your data stays untouched.'}
                </p>
              </div>

              {hasStructuredItems && notes ? (
                <div className="space-y-4">
                  <NotesSection
                    title="New Features"
                    items={notes.newFeatures}
                    icon={<Sparkles className="w-3.5 h-3.5" />}
                    toneClass="text-[var(--accent)]"
                  />
                  <NotesSection
                    title="Improvements"
                    items={notes.improvements}
                    icon={<Zap className="w-3.5 h-3.5" />}
                    toneClass="text-[var(--accent-2)]"
                  />
                  <NotesSection
                    title="Bug Fixes"
                    items={notes.bugFixes}
                    icon={<Wrench className="w-3.5 h-3.5" />}
                    toneClass="text-emerald-400"
                  />
                  {notes.technicalChanges && notes.technicalChanges.length > 0 && (
                    <NotesSection
                      title="Technical Changes"
                      items={notes.technicalChanges}
                      icon={<Cpu className="w-3.5 h-3.5" />}
                      toneClass="text-[var(--muted)]"
                    />
                  )}
                </div>
              ) : (
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/50 p-3.5 text-xs text-[var(--muted)] leading-relaxed">
                  No itemized changelog was attached to this release. Updating still verifies package integrity, version, and signing certificate before installing.
                </div>
              )}

              {isUpdate && update?.status === 'downloading' && (
                <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 p-3 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] font-mono-num text-[var(--fg)]">
                    <span>Downloading update…</span>
                    <span>{update.progressPct || 0}%</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-[var(--surface)] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-200"
                      style={{
                        width: `${Math.max(4, update.progressPct || 0)}%`,
                        background: 'linear-gradient(90deg, var(--accent), var(--accent-2))',
                      }}
                    />
                  </div>
                </div>
              )}
            </>
          )}

          {/* Previous / full Release History */}
          {pastEntries.length > 0 && (
            <div className={isHistory ? 'space-y-2.5' : 'space-y-2.5 pt-3 border-t border-[var(--border)]'}>
              {!isHistory && (
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--muted)] uppercase tracking-wide">
                  <History className="w-3.5 h-3.5" />
                  <span>Previous Versions</span>
                </div>
              )}
              {pastEntries.map((entry, idx) => {
                const key = `${entry.versionCode || entry.version || idx}`;
                const expanded = isHistory && idx === 0 ? expandedCode !== `closed:${key}` : expandedCode === key;
                return (
                  <div
                    key={key}
                    className="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/40 overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedCode(
                          isHistory && idx === 0
                            ? expanded
                              ? `closed:${key}`
                              : null
                            : expanded
                              ? null
                              : key
                        )
                      }
                      className="w-full px-3.5 py-3 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-[var(--surface-2)]/70 transition-colors"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-xs font-mono-num font-semibold text-[var(--fg)]">
                            v{entry.version || entry.versionCode || 'Release'}
                          </span>
                          <span className="text-[11px] text-[var(--muted)]">{entry.date}</span>
                        </div>
                        <p className="text-xs text-[var(--muted)] truncate mt-0.5">{entry.title}</p>
                      </div>
                      {expanded ? (
                        <ChevronUp className="w-4 h-4 text-[var(--muted)] shrink-0" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-[var(--muted)] shrink-0" />
                      )}
                    </button>
                    {expanded && (
                      <div className="px-3.5 pb-3.5 pt-1 space-y-3 border-t border-[var(--border)]/60">
                        <p className="text-xs text-[var(--muted)] leading-relaxed">{entry.summary}</p>
                        <NotesSection
                          title="New Features"
                          items={entry.newFeatures}
                          icon={<Sparkles className="w-3 h-3" />}
                          toneClass="text-[var(--accent)]"
                        />
                        <NotesSection
                          title="Improvements"
                          items={entry.improvements}
                          icon={<Zap className="w-3 h-3" />}
                          toneClass="text-[var(--accent-2)]"
                        />
                        <NotesSection
                          title="Bug Fixes"
                          items={entry.bugFixes}
                          icon={<Wrench className="w-3 h-3" />}
                          toneClass="text-emerald-400"
                        />
                        {entry.technicalChanges && entry.technicalChanges.length > 0 && (
                          <NotesSection
                            title="Technical Changes"
                            items={entry.technicalChanges}
                            icon={<Cpu className="w-3 h-3" />}
                            toneClass="text-[var(--muted)]"
                          />
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div className="px-5 py-3.5 border-t border-[var(--border)] bg-[var(--surface)] shrink-0 space-y-2">
          {isUpdate && onApply ? (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={onApply}
                  className="flex-1 min-w-[130px] min-h-[42px] px-4 rounded-xl bg-[var(--accent)] text-white text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                >
                  {busy ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : isApk ? (
                    <Download className="w-4 h-4" />
                  ) : (
                    <RefreshCw className="w-4 h-4" />
                  )}
                  <span>
                    {update?.status === 'downloading'
                      ? 'Downloading…'
                      : update?.status === 'verifying'
                        ? 'Verifying…'
                        : isApk
                          ? 'Update Now'
                          : 'Update & Restart'}
                  </span>
                </button>
                {isApk && update?.nativeSupported && onScheduleMidnight && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={onScheduleMidnight}
                    className="min-h-[42px] px-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-xs font-medium text-[var(--fg)] flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60"
                  >
                    <Clock className="w-3.5 h-3.5 text-[var(--accent)]" />
                    <span>Tonight at 12:00 AM</span>
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={onRemindLater || onClose}
                className="w-full min-h-[36px] rounded-xl text-xs text-[var(--muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-2)]/60 transition-colors cursor-pointer"
              >
                Remind Me Later
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={onClose}
              className="w-full min-h-[42px] rounded-xl bg-[var(--accent)] text-white text-sm font-semibold cursor-pointer"
            >
              {isPostInstall ? 'Got It' : 'Close'}
            </button>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
