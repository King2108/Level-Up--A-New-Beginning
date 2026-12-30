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
    <div className="space-y-4 animate-lu-rise min-w-0 max-w-full">
      {/* Immersive Dedicated App Bar */}
      <div
        className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-3"
        style={{
          backgroundImage: `radial-gradient(circle at 100% 0%, ${accentColor}16, transparent 58%)`,
        }}
      >
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={handleBackClick}
            aria-label={`Back to ${backLabel}`}
            title={`Back to ${backLabel}`}
            className="min-h-[40px] min-w-[40px] px-2.5 rounded-xl bg-[var(--surface-2)]/70 hover:bg-[var(--surface-2)] text-[var(--fg)] flex items-center justify-center gap-1.5 text-xs font-medium cursor-pointer shrink-0 transition-colors max-w-[124px] sm:max-w-[168px]"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span className="truncate">{backLabel}</span>
          </button>

          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border border-[var(--border)]"
            style={{ backgroundColor: `${accentColor}18`, color: accentColor }}
          >
            {icon}
          </div>

          <div className="min-w-0">
            <h1 className="font-display text-base sm:text-lg font-semibold text-[var(--fg)] truncate leading-tight">
              {appTitle}
            </h1>
            <p className="text-[11px] sm:text-xs text-[var(--muted)] truncate">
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
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3 flex flex-wrap items-center justify-between gap-2.5">
          <div className="min-w-0 space-y-0.5">
            <div className="text-[11px] text-[var(--muted)]">
              Active task · {linkedTask.scheduledDate}
              {linkedTask.scheduledTime ? ` at ${linkedTask.scheduledTime}` : ''}
              {linkedTask.targetMinutes ? ` · ${linkedTask.targetMinutes} min` : ''}
            </div>
            <div className="text-sm font-medium text-[var(--fg)] truncate">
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
                  className="min-h-[38px] px-3.5 rounded-xl bg-[var(--emerald)]/15 border border-[var(--emerald)]/40 text-xs font-medium text-[var(--emerald)] hover:bg-[var(--emerald)]/25 flex items-center gap-1.5 cursor-pointer transition-colors whitespace-nowrap shrink-0"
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
            className="fixed inset-0 z-[70] bg-black/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-3 sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Leave active session"
            onClick={() => setExitConfirmOpen(false)}
          >
            <div
              className="w-full max-w-sm rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[var(--gold)]/15 text-[var(--gold)] flex items-center justify-center shrink-0">
                    <AlertTriangle className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-display text-base font-semibold text-[var(--fg)]">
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
                  className="w-full min-h-[44px] px-4 rounded-xl bg-[var(--accent)] text-white text-sm font-medium cursor-pointer"
                >
                  Save Draft & Exit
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
                    className="w-full min-h-[42px] px-4 rounded-xl border border-[var(--border)] text-xs font-medium text-[var(--danger)] hover:bg-[var(--surface-2)] cursor-pointer"
                  >
                    Discard Session
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setExitConfirmOpen(false)}
                  className="w-full min-h-[40px] px-4 rounded-xl text-xs text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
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
