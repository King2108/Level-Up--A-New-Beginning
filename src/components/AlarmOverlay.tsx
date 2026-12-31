import React from 'react';
import { createPortal } from 'react-dom';
import { BellRing, Clock } from 'lucide-react';
import type { AlarmEntry } from '../types/levelup';
import { useBackInterceptor } from '../lib/backNavigation';

interface AlarmOverlayProps {
  alarm: AlarmEntry;
  onSnooze: () => void;
  onDismiss: () => void;
}

export const AlarmOverlay: React.FC<AlarmOverlayProps> = ({ alarm, onSnooze, onDismiss }) => {
  useBackInterceptor(true, 65, () => true);

  return createPortal(
    <div
      role="alertdialog"
      aria-modal="true"
      aria-label={`Alarm: ${alarm.label}`}
      className="fixed inset-0 z-[70] flex items-center justify-center px-6 pt-[max(1.5rem,env(safe-area-inset-top,0px))] pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] bg-black/80 backdrop-blur-md"
    >
      <div className="w-full max-w-sm rounded-2xl lu-plate-elevated border-[var(--accent)]/50 p-7 text-center space-y-5">
        <div className="w-14 h-14 mx-auto rounded-xl bg-[var(--accent-soft)] border border-[var(--accent)]/30 flex items-center justify-center text-[var(--accent-text)]">
          <BellRing className="w-7 h-7" />
        </div>
        <div className="space-y-1">
          <div className="font-mono-num text-3xl font-semibold text-[var(--fg)]">{alarm.time}</div>
          <h2 className="font-display text-xl font-bold text-[var(--fg)]">{alarm.label}</h2>
          <p className="text-xs text-[var(--muted)]">
            Dismissing this alarm will not mark the task complete.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3 pt-2">
          <button
            type="button"
            onClick={onSnooze}
            className="min-h-[46px] rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-sm font-medium text-[var(--fg)] flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Clock className="w-4 h-4" />
            Snooze {alarm.snoozeMinutes}m
          </button>
          <button
            type="button"
            onClick={onDismiss}
            className="min-h-[46px] rounded-xl bg-[var(--accent)] text-sm font-semibold text-[var(--accent-fg)] cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
