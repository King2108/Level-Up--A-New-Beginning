import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, CheckCircle2, AlertTriangle, X } from 'lucide-react';
import type { TaskItem, WorkspaceType } from '../../types/levelup';
import { useBackInterceptor } from '../../lib/backNavigation';

interface WorkspaceShellProps {
  workspaceType: WorkspaceType;
  appTitle: string;
  appSubtitle: string;
  accentColor: string;
  icon: React.ReactNode;
  linkedTask?: TaskItem;
  hasActiveSession?: boolean;
  canGoBackInternally?: boolean;
  backLabel?: string;
  activeSessionSummary?: string;
  onCompleteLinkedTask?: (taskId: string) => void;
  onAbandonLinkedTask?: (taskId: string) => void;
  onDiscardActiveSession?: () => void;
  onBack: () => void;
  headerRight?: React.ReactNode;
  children: React.ReactNode;
}

export const WorkspaceShell: React.FC<WorkspaceShellProps> = ({
  appTitle,
  appSubtitle,
  accentColor,
  icon,
  linkedTask,
  hasActiveSession = false,
  canGoBackInternally = false,
  backLabel = 'Tasks',
  activeSessionSummary,
  onCompleteLinkedTask,
  onAbandonLinkedTask,
  onDiscardActiveSession,
  onBack,
  headerRight,
  children,
}) => {
  const [exitConfirmOpen, setExitConfirmOpen] = useState(false);

  // Dismiss exit confirmation dialog on hardware/browser back
  useBackInterceptor(exitConfirmOpen, 55, () => {
    setExitConfirmOpen(false);
    return true;
  });

  // Guard workspace root exit when an active/unsaved session is in progress
  useBackInterceptor(!canGoBackInternally && hasActiveSession && !exitConfirmOpen, 15, () => {
    setExitConfirmOpen(true);
    return true;
  });

  const handleBackClick = () => {
    if (!canGoBackInternally && hasActiveSession) {
      setExitConfirmOpen(true);
      return;
    }
    onBack();
  };

  return (
    <div className="space-y-3 animate-lu-rise min-w-0 max-w-full">
      {/* Architectural Dedicated Workspace Bar */}
      <div className="relative overflow-hidden rounded-xl lu-plate-elevated p-3 sm:p-3.5 flex flex-wrap items-center justify-between gap-2.5">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 left-0 right-0 h-[2px] opacity-80"
          style={{ background: `linear-gradient(90deg, ${accentColor}, transparent 72%)` }}
        />
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            type="button"
            onClick={handleBackClick}
            aria-label={`Back to ${backLabel}`}
            title={`Back to ${backLabel}`}
            className="min-h-[36px] min-w-[36px] px-2.5 rounded-lg bg-[var(--surface-2)] hover:bg-[var(--surface-2)]/80 border border-[var(--border)] text-[var(--fg)] flex items-center justify-center gap-1.5 text-xs font-medium cursor-pointer shrink-0 transition-colors max-w-[140px] sm:max-w-[196px]"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span className="truncate">{backLabel}</span>
          </button>

          <div
            className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 border border-[var(--border-strong)]"
            style={{ backgroundColor: `${accentColor}16`, color: accentColor }}
          >
            {icon}
          </div>

          <div className="min-w-0 flex-1">
            <h1 className="font-display text-base sm:text-lg font-bold tracking-tight text-[var(--fg)] leading-tight break-words">
              {appTitle}
            </h1>
            <p className="text-[11px] sm:text-xs text-[var(--muted)] leading-snug break-words mt-0.5">
              {appSubtitle}
            </p>
          </div>
        </div>

        {headerRight && (
          <div className="flex items-center gap-2 shrink-0 ml-auto">
            {headerRight}
          </div>
        )}
      </div>

      {/* Linked Scheduled Task Context Strip */}
      {linkedTask && (
        <div className="rounded-xl lu-plate px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0 flex-1 space-y-0.5">
            <div className="text-[11px] font-mono-num text-[var(--muted)]">
              Active task · {linkedTask.scheduledDate}
              {linkedTask.scheduledTime ? ` at ${linkedTask.scheduledTime}` : ''}
              {linkedTask.targetMinutes ? ` · ${linkedTask.targetMinutes} min` : ''}
            </div>
            <div className="text-sm font-medium text-[var(--fg)] leading-snug break-words">
              {linkedTask.title}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {linkedTask.status === 'completed' ? (
              <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--emerald)]">
                <CheckCircle2 className="w-4 h-4" />
                Completed
              </span>
            ) : (
              onCompleteLinkedTask && (
                <button
                  type="button"
                  onClick={() => onCompleteLinkedTask(linkedTask.id)}
                  className="min-h-[38px] px-3.5 rounded-lg bg-[var(--emerald)]/15 border border-[var(--emerald)]/40 text-xs font-medium text-[var(--emerald)] hover:bg-[var(--emerald)]/25 flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Mark Done
                </button>
              )
            )}
          </div>
        </div>
      )}

      {/* Specialized App Content */}
      {children}

      {/* Active / Unsaved Session Guard Dialog */}
      {exitConfirmOpen &&
        createPortal(
          <div
            className="fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-3 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Leave active session"
            onClick={() => setExitConfirmOpen(false)}
          >
            <div
              className="w-full max-w-sm rounded-xl lu-plate-elevated p-5 space-y-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-lg bg-[var(--gold)]/15 border border-[var(--gold)]/30 text-[var(--gold)] flex items-center justify-center shrink-0">
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-display text-base font-bold text-[var(--fg)]">
                      Session in Progress
                    </h3>
                    <p className="text-xs text-[var(--muted)] mt-1 leading-relaxed">
                      {activeSessionSummary ||
                        'Your active progress is saved as a draft so you can resume anytime from this workspace.'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setExitConfirmOpen(false)}
                  aria-label="Stay here"
                  className="min-w-[32px] min-h-[32px] rounded-lg hover:bg-[var(--surface-2)] text-[var(--muted)] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setExitConfirmOpen(false);
                    onBack();
                  }}
                  className="w-full min-h-[42px] px-4 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-sm font-semibold cursor-pointer"
                >
                  Save Draft &amp; Exit
                </button>
                {onDiscardActiveSession && (
                  <button
                    type="button"
                    onClick={() => {
                      onDiscardActiveSession();
                      if (linkedTask && onAbandonLinkedTask && linkedTask.status !== 'completed') {
                        onAbandonLinkedTask(linkedTask.id);
                      }
                      setExitConfirmOpen(false);
                      onBack();
                    }}
                    className="w-full min-h-[40px] px-4 rounded-lg border border-[var(--border)] text-xs font-medium text-[var(--danger)] hover:bg-[var(--surface-2)] cursor-pointer"
                  >
                    Discard Session
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setExitConfirmOpen(false)}
                  className="w-full min-h-[38px] px-4 rounded-lg text-xs text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
                >
                  Resume Session
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
