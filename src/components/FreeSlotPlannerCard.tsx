import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Sparkles, Trash2 } from 'lucide-react';
import {
  CATEGORY_META,
  type AutoPlanPreferences,
  type ExamDeadline,
  type TaskItem,
} from '../types/levelup';
import {
  DEFAULT_AUTO_PLAN_PREFS,
  buildTaskFromSuggestion,
  findFreeSlots,
  generateAutoPlanSuggestions,
  normalizeAutoPlanPrefs,
  type PlannedBlockSuggestion,
} from '../lib/freeSlotPlanner';
import { makeId, todayISO } from '../lib/storage';

interface FreeSlotPlannerCardProps {
  selectedDate: string;
  tasks: TaskItem[];
  exams: ExamDeadline[];
  prefs?: AutoPlanPreferences;
  onUpdatePrefs: (prefs: AutoPlanPreferences) => void;
  onAddBatchTasks: (tasks: TaskItem[], withAlarms: boolean) => void;
}

export const FreeSlotPlannerCard: React.FC<FreeSlotPlannerCardProps> = ({
  selectedDate,
  tasks,
  exams,
  prefs,
  onUpdatePrefs,
  onAddBatchTasks,
}) => {
  const [open, setOpen] = useState(false);
  const [createAlarms, setCreateAlarms] = useState(false);
  const [preview, setPreview] = useState<PlannedBlockSuggestion[] | null>(null);
  const [message, setMessage] = useState('');

  const safePrefs = useMemo(() => normalizeAutoPlanPrefs(prefs || DEFAULT_AUTO_PLAN_PREFS), [prefs]);

  const freeWindows = useMemo(
    () => findFreeSlots(tasks, selectedDate, safePrefs, 25),
    [tasks, selectedDate, safePrefs]
  );

  const patchPrefs = (patch: Partial<AutoPlanPreferences>) => {
    onUpdatePrefs({
      ...safePrefs,
      ...patch,
      updatedAt: new Date().toISOString(),
    });
    setPreview(null);
    setMessage('');
  };

  const handleGenerate = () => {
    const suggestions = generateAutoPlanSuggestions({
      tasks,
      exams,
      dateKey: selectedDate,
      todayDateKey: todayISO(),
      prefs: safePrefs,
    });
    setPreview(suggestions);
    setMessage(
      suggestions.length === 0
        ? 'No new blocks needed — today’s free slots are already covered.'
        : ''
    );
  };

  const handleCommit = () => {
    if (!preview || preview.length === 0) return;
    const built = preview.map((s) => buildTaskFromSuggestion(s, selectedDate, createAlarms, makeId));
    onAddBatchTasks(built, createAlarms);
    setMessage(`Added ${built.length} block${built.length === 1 ? '' : 's'} to ${selectedDate}.`);
    setPreview(null);
  };

  return (
    <div className="rounded-xl lu-plate overflow-hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-[var(--surface-2)]/40"
      >
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-4 h-4 text-[var(--accent)] shrink-0" />
          <span className="text-sm font-semibold text-[var(--fg)] truncate">Smart Free-Slot Planner</span>
          <span className="text-[11px] font-mono-num text-[var(--muted)] shrink-0">
            {freeWindows.length} open
          </span>
        </div>
        {open ? (
          <ChevronUp className="w-4 h-4 text-[var(--muted)] shrink-0" />
        ) : (
          <ChevronDown className="w-4 h-4 text-[var(--muted)] shrink-0" />
        )}
      </button>

      {open && (
        <div className="px-3.5 pb-3.5 pt-2 border-t border-[var(--border)] space-y-3">
          {/* Open windows summary */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-medium text-[var(--muted)]">
              Open Windows ({selectedDate})
            </div>
            {freeWindows.length === 0 ? (
              <p className="text-xs text-[var(--muted)]">No free gaps of 25m+ found.</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {freeWindows.slice(0, 8).map((w) => (
                  <span
                    key={`${w.startTime}-${w.endTime}`}
                    className="px-2 py-1 rounded-lg bg-[var(--surface-2)]/70 border border-[var(--border)] font-mono-num text-[11px] text-[var(--fg)]"
                  >
                    {w.startTime}–{w.endTime} ({w.durationMin}m)
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Day bounds & buffer */}
          <div className="grid grid-cols-3 gap-2 text-xs">
            <label className="space-y-1">
              <span className="text-[11px] text-[var(--muted)]">Day Start</span>
              <input
                type="time"
                value={safePrefs.dayStartTime}
                onChange={(e) => patchPrefs({ dayStartTime: e.target.value })}
                className="w-full min-h-[34px] px-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/60 font-mono-num text-xs text-[var(--fg)]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-[var(--muted)]">Day End</span>
              <input
                type="time"
                value={safePrefs.dayEndTime}
                onChange={(e) => patchPrefs({ dayEndTime: e.target.value })}
                className="w-full min-h-[34px] px-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/60 font-mono-num text-xs text-[var(--fg)]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[11px] text-[var(--muted)]">Buffer (m)</span>
              <input
                type="number"
                min="0"
                max="30"
                value={safePrefs.bufferMin}
                onChange={(e) => patchPrefs({ bufferMin: parseInt(e.target.value, 10) || 0 })}
                className="w-full min-h-[34px] px-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/60 font-mono-num text-xs text-[var(--fg)]"
              />
            </label>
          </div>

          {/* Block toggles */}
          <div className="flex flex-wrap gap-1.5">
            {([
              { key: 'includeGate', label: 'GATE' },
              { key: 'includeBtech', label: 'BTech Revision' },
              { key: 'includeWorkout', label: 'Workout' },
              { key: 'includeReading', label: 'Reading' },
            ] as const).map((opt) => {
              const active = safePrefs[opt.key];
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => patchPrefs({ [opt.key]: !active })}
                  className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-medium cursor-pointer transition-colors ${
                    active
                      ? 'bg-[var(--accent-soft)] text-[var(--accent-text)] border border-[var(--accent)]/40'
                      : 'border border-[var(--border)] text-[var(--muted)]'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="flex items-center gap-1.5 text-xs text-[var(--muted)] cursor-pointer">
              <input
                type="checkbox"
                checked={createAlarms}
                onChange={(e) => setCreateAlarms(e.target.checked)}
                className="accent-[var(--accent)]"
              />
              Set reminders
            </label>
            <button
              type="button"
              onClick={handleGenerate}
              className="min-h-[36px] px-3.5 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold cursor-pointer"
            >
              Auto-Plan Free Slots
            </button>
          </div>

          {message && <p className="text-xs text-[var(--emerald)]">{message}</p>}

          {preview && preview.length > 0 && (
            <div className="space-y-2 pt-1">
              <div className="rounded-lg border border-[var(--border)] divide-y divide-[var(--border)] bg-[var(--surface-2)]/30">
                {preview.map((item) => (
                  <div key={item.id} className="px-3 py-2 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-medium text-[var(--fg)] truncate">{item.title}</div>
                      <div className="font-mono-num text-[var(--muted)]">
                        {item.startTime}–{item.endTime} · {item.durationMin}m · {CATEGORY_META[item.category].label}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setPreview((prev) => (prev ? prev.filter((x) => x.id !== item.id) : null))}
                      aria-label="Remove suggestion"
                      className="p-1 text-[var(--muted)] hover:text-[var(--danger)] cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={handleCommit}
                className="min-h-[36px] px-4 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold cursor-pointer"
              >
                Add {preview.length} Block{preview.length === 1 ? '' : 's'}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
