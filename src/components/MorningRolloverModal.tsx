import React from 'react';
import { Calendar, CheckCircle2, Sun, Trash2, X } from 'lucide-react';
import { CATEGORY_META, type TaskItem } from '../types/levelup';
import { addDaysToKey } from '../lib/streak';
import { todayISO } from '../lib/storage';

interface MorningRolloverModalProps {
  open: boolean;
  overdueTasks: TaskItem[];
  onMoveTask: (taskId: string, newDate: string) => void;
  onMoveAllToToday: () => void;
  onDropTask: (taskId: string) => void;
  onClose: () => void;
}

export const MorningRolloverModal: React.FC<MorningRolloverModalProps> = ({
  open,
  overdueTasks,
  onMoveTask,
  onMoveAllToToday,
  onDropTask,
  onClose,
}) => {
  if (!open || overdueTasks.length === 0) return null;

  const today = todayISO();
  const tomorrow = addDaysToKey(today, 1);

  return (
    <div className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center bg-black/80 p-3 sm:p-4 isolate">
      <div className="w-full max-w-lg max-h-[85vh] flex flex-col rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl overflow-hidden animate-lu-rise">
        <div className="flex items-start justify-between gap-3 px-4 py-3.5 border-b border-[var(--border)]">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[var(--accent)]/15 text-[var(--accent)] flex items-center justify-center shrink-0">
              <Sun className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-[var(--fg)] leading-tight">
                Morning Check-In
              </h2>
              <p className="text-[11px] text-[var(--muted)] mt-0.5">
                {overdueTasks.length} unfinished {overdueTasks.length === 1 ? 'task' : 'tasks'} from earlier. Pick what matters today.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Dismiss morning check-in"
            className="w-8 h-8 rounded-lg hover:bg-[var(--surface-2)] text-[var(--muted)] flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto divide-y divide-[var(--border)] px-4">
          {overdueTasks.slice(0, 12).map((task) => (
            <div key={task.id} className="py-3 space-y-2">
              <div className="min-w-0">
                <div className="text-sm font-medium text-[var(--fg)] break-words">
                  {task.title}
                </div>
                <div className="text-[11px] text-[var(--muted)] font-mono-num">
                  From {task.scheduledDate}
                  {task.scheduledTime ? ` · ${task.scheduledTime}` : ''} · {CATEGORY_META[task.category].label}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onMoveTask(task.id, today)}
                  className="min-h-[34px] px-3 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold flex items-center gap-1 cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> Today
                </button>
                <button
                  type="button"
                  onClick={() => onMoveTask(task.id, tomorrow)}
                  className="min-h-[34px] px-3 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] text-[var(--fg)] text-xs font-medium flex items-center gap-1 cursor-pointer"
                >
                  <Calendar className="w-3.5 h-3.5" /> Tomorrow
                </button>
                <button
                  type="button"
                  onClick={() => onDropTask(task.id)}
                  className="min-h-[34px] px-3 rounded-lg border border-[var(--border)] text-[var(--muted)] hover:text-[var(--danger)] text-xs font-medium flex items-center gap-1 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Drop
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-t border-[var(--border)] bg-[var(--surface-2)]/40">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] px-3.5 rounded-xl border border-[var(--border)] text-xs font-medium text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
          >
            Later
          </button>
          <button
            type="button"
            onClick={onMoveAllToToday}
            className="min-h-[38px] px-4 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold cursor-pointer"
          >
            Move all to Today
          </button>
        </div>
      </div>
    </div>
  );
};
