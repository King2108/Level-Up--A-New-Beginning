import React from 'react';
import { createPortal } from 'react-dom';
import { BellRing, Clock } from 'lucide-react';
import type { AlarmEntry } from '../types/levelup';

interface AlarmOverlayProps {
  alarm: AlarmEntry;
  onSnooze: () => void;
  onDismiss: () => void;
}

export const AlarmOverlay: React.FC<AlarmOverlayProps> = ({ alarm, onSnooze, onDismiss }) => {
  return createPortal(
    <div
      role="alertdialog"
      aria-modal="true"
      aria-label={`Alarm: ${alarm.label}`}
      className="fixed inset-0 z-[70] flex items-center justify-center px-6 pt-[max(1.5rem,env(safe-area-inset-top,0px))] pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] bg-black/80 backdrop-blur-md"
    >
      <div className="w-full max-w-sm rounded-3xl border border-[var(--accent)]/50 bg-[var(--surface)] p-7 text-center space-y-5 shadow-2xl">
        <div className="w-16 h-16 mx-auto rounded-full bg-[var(--accent-soft)] flex items-center justify-center text-[var(--accent-2)]">
          <BellRing className="w-8 h-8" />
        </div>
        <div className="space-y-1">
          <div className="font-mono-num text-3xl font-semibold text-[var(--fg)]">{alarm.time}</div>
          <h2 className="font-display text-xl font-semibold text-[var(--fg)]">{alarm.label}</h2>
          <p className="text-xs text-[var(--muted)]">
            Dismissing this alarm will not mark the task complete.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-3 pt-2">
          <button
            type="button"
            onClick={onSnooze}
            className="min-h-[48px] rounded-xl bg-[var(--surface-2)] text-sm font-medium text-[var(--fg)] flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Clock className="w-4 h-4" />
            Snooze {alarm.snoozeMinutes}m
          </button>
          <button
            type="button"
            onClick={onDismiss}
            className="min-h-[48px] rounded-xl bg-[var(--accent)] text-sm font-medium text-white cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
