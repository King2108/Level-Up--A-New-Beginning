import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Calendar,
  Check,
  Plus,
  SkipForward,
  Trash2,
} from 'lucide-react';
import type {
  DisciplineState,
  RoutineCompletionLog,
  RoutineStep,
  RoutineVariant,
} from '../../types/levelup';
import { makeId, todayISO } from '../../lib/storage';
import { OptionSelect } from '../OptionSelect';

interface MorningRoutinePanelProps {
  discipline: DisciplineState;
  onUpdate: (next: DisciplineState) => void;
  onOpenReading?: () => void;
}

const VARIANT_LABELS: { id: RoutineVariant; label: string; desc: string }[] = [
  { id: 'full', label: 'Full', desc: 'Regular unhurried morning' },
  { id: 'short', label: 'Short', desc: 'Busy college or low-energy day' },
  { id: 'weekend', label: 'Weekend', desc: 'Relaxed weekend flow' },
  { id: 'custom', label: 'Custom', desc: 'Your own flexible sequence' },
];

export const MorningRoutinePanel: React.FC<MorningRoutinePanelProps> = ({
  discipline,
  onUpdate,
  onOpenReading,
}) => {
  const today = todayISO();
  const variant = discipline.morningRoutine.activeVariant;
  const steps = discipline.morningRoutine.variants[variant] || [];
  const todayLogs = discipline.routineLogs.filter((l) => l.date === today && l.variant === variant);

  const [newTitle, setNewTitle] = useState('');
  const [newKind, setNewKind] = useState<RoutineStep['kind']>('custom');
  const [newMin, setNewMin] = useState(15);

  // Reading metrics prompt for reading steps
  const [readingStepId, setReadingStepId] = useState<string | null>(null);
  const [pagesRead, setPagesRead] = useState(15);
  const [chaptersRead, setChaptersRead] = useState(1);
  const [readDuration, setReadDuration] = useState(20);

  const setVariant = (nextVar: RoutineVariant) => {
    onUpdate({
      ...discipline,
      morningRoutine: { ...discipline.morningRoutine, activeVariant: nextVar },
      updatedAt: new Date().toISOString(),
    });
  };

  const updateSteps = (nextSteps: RoutineStep[]) => {
    onUpdate({
      ...discipline,
      morningRoutine: {
        ...discipline.morningRoutine,
        variants: {
          ...discipline.morningRoutine.variants,
          [variant]: nextSteps,
        },
      },
      updatedAt: new Date().toISOString(),
    });
  };

  const moveStep = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= steps.length) return;
    const copy = [...steps];
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    updateSteps(copy);
  };

  const logStepStatus = (
    step: RoutineStep,
    status: RoutineCompletionLog['status'],
    extra?: { pagesRead?: number; chaptersRead?: number; durationMin?: number }
  ) => {
    const existing = todayLogs.find((l) => l.stepId === step.id);
    const entry: RoutineCompletionLog = {
      id: existing?.id || makeId('rl'),
      date: today,
      variant,
      stepId: step.id,
      stepTitle: step.title,
      status,
      durationMin: extra?.durationMin ?? step.defaultMinutes,
      pagesRead: extra?.pagesRead,
      chaptersRead: extra?.chaptersRead,
      createdAt: new Date().toISOString(),
    };
    const nextLogs = existing
      ? discipline.routineLogs.map((l) => (l.id === existing.id ? entry : l))
      : [entry, ...discipline.routineLogs];

    onUpdate({
      ...discipline,
      routineLogs: nextLogs,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleAddStep = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newTitle.trim();
    if (!title) return;
    const step: RoutineStep = {
      id: makeId('rs'),
      title,
      kind: newKind,
      defaultMinutes: Math.max(1, newMin),
      flexible: true,
      optionalMetrics: newKind === 'reading' ? 'reading' : newKind === 'exercise' ? 'workout' : 'none',
    };
    updateSteps([...steps, step]);
    setNewTitle('');
  };

  const completedCount = todayLogs.filter((l) => l.status === 'completed').length;

  return (
    <div className="space-y-3.5">
      {/* Variant Selector + Flexible Window */}
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-semibold text-[var(--fg)]">
              Flexible Morning Routine
            </h3>
            <p className="text-xs text-[var(--muted)]">
              Adaptable sequence—not a rigid timetable. Skip or reschedule anytime without guilt.
            </p>
          </div>
          <span className="text-xs font-mono-num text-[var(--accent)] font-semibold">
            {completedCount}/{steps.length} today
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {VARIANT_LABELS.map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => setVariant(v.id)}
              className={`rounded-xl border p-2.5 text-left transition-colors cursor-pointer ${
                variant === v.id
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--fg)]'
                  : 'border-[var(--border)] bg-[var(--surface-2)]/50 text-[var(--muted)] hover:text-[var(--fg)]'
              }`}
            >
              <div className="text-xs font-semibold">{v.label}</div>
              <div className="text-[10px] mt-0.5 leading-snug opacity-85">{v.desc}</div>
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-3 pt-1">
          <div>
            <label className="text-[11px] text-[var(--muted)] block mb-1">
              Flexible Start Window
            </label>
            <input
              type="time"
              value={discipline.morningRoutine.wakeWindowStart}
              onChange={(e) =>
                onUpdate({
                  ...discipline,
                  morningRoutine: { ...discipline.morningRoutine, wakeWindowStart: e.target.value },
                  updatedAt: new Date().toISOString(),
                })
              }
              className="w-full min-h-[38px] rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs text-[var(--fg)]"
            />
          </div>
          <div>
            <label className="text-[11px] text-[var(--muted)] block mb-1">
              Flexible End Window
            </label>
            <input
              type="time"
              value={discipline.morningRoutine.wakeWindowEnd}
              onChange={(e) =>
                onUpdate({
                  ...discipline,
                  morningRoutine: { ...discipline.morningRoutine, wakeWindowEnd: e.target.value },
                  updatedAt: new Date().toISOString(),
                })
              }
              className="w-full min-h-[38px] rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs text-[var(--fg)]"
            />
          </div>
        </div>
      </div>

      {/* Editable Step List */}
      <div className="space-y-2.5">
        {steps.map((step, idx) => {
          const log = todayLogs.find((l) => l.stepId === step.id);
          const isDone = log?.status === 'completed';
          const isSkipped = log?.status === 'skipped';
          const isResched = log?.status === 'rescheduled';
          const isReadingOpen = readingStepId === step.id;

          return (
            <div
              key={step.id}
              className={`rounded-2xl border p-3 sm:p-3.5 transition-colors ${
                isDone
                  ? 'border-emerald-500/35 bg-emerald-500/5'
                  : 'border-[var(--border)] bg-[var(--surface)]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-6 h-6 rounded-lg bg-[var(--surface-2)] text-[11px] font-mono-num text-[var(--muted)] flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <div className="min-w-0">
                    <div className={`text-sm font-medium ${isDone ? 'text-emerald-300' : 'text-[var(--fg)]'}`}>
                      {step.title}
                    </div>
                    <div className="text-[11px] text-[var(--muted)]">
                      ~{step.defaultMinutes} min · flexible
                      {log?.pagesRead ? ` · ${log.pagesRead} pages` : ''}
                      {log?.chaptersRead ? ` · ${log.chaptersRead} ch` : ''}
                      {isSkipped ? ' · Skipped (no guilt)' : ''}
                      {isResched ? ' · Rescheduled later' : ''}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => moveStep(idx, -1)}
                    disabled={idx === 0}
                    aria-label="Move step up"
                    className="min-w-[32px] min-h-[32px] rounded-lg hover:bg-[var(--surface-2)] text-[var(--muted)] flex items-center justify-center disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveStep(idx, 1)}
                    disabled={idx === steps.length - 1}
                    aria-label="Move step down"
                    className="min-w-[32px] min-h-[32px] rounded-lg hover:bg-[var(--surface-2)] text-[var(--muted)] flex items-center justify-center disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => updateSteps(steps.filter((s) => s.id !== step.id))}
                    aria-label="Remove step"
                    className="min-w-[32px] min-h-[32px] rounded-lg hover:bg-[var(--surface-2)] text-[var(--muted)] flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                {step.kind === 'reading' ? (
                  <button
                    type="button"
                    onClick={() => setReadingStepId(isReadingOpen ? null : step.id)}
                    className="min-h-[34px] px-3 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-[11px] font-medium flex items-center gap-1 cursor-pointer"
                  >
                    <BookOpen className="w-3.5 h-3.5" /> {isDone ? 'Update Reading' : 'Log Reading'}
                  </button>
                ) : isDone ? (
                  <span className="min-h-[34px] px-3 rounded-lg bg-emerald-500/15 text-emerald-300 text-[11px] font-medium inline-flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" /> Completed
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => logStepStatus(step, 'completed')}
                    className="min-h-[34px] px-3 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-[11px] font-medium flex items-center gap-1 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" /> Complete
                  </button>
                )}

                {!isDone && !isSkipped && (
                  <button
                    type="button"
                    onClick={() => logStepStatus(step, 'skipped')}
                    className="min-h-[34px] px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] text-[11px] text-[var(--muted)] flex items-center gap-1 cursor-pointer"
                  >
                    <SkipForward className="w-3 h-3" /> Skip
                  </button>
                )}
                {!isDone && !isResched && (
                  <button
                    type="button"
                    onClick={() => logStepStatus(step, 'rescheduled')}
                    className="min-h-[34px] px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] text-[11px] text-[var(--muted)] flex items-center gap-1 cursor-pointer"
                  >
                    <Calendar className="w-3 h-3" /> Later
                  </button>
                )}

                {step.kind === 'reading' && onOpenReading && (
                  <button
                    type="button"
                    onClick={onOpenReading}
                    className="min-h-[34px] px-2.5 rounded-lg text-[11px] text-[var(--accent)] hover:underline cursor-pointer"
                  >
                    Open Personal Reading →
                  </button>
                )}
              </div>

              {isReadingOpen && (
                <div className="mt-2.5 pt-2.5 border-t border-[var(--border)] flex flex-wrap items-end gap-2">
                  <div>
                    <label className="text-[10px] text-[var(--muted)] block mb-1">Pages</label>
                    <input
                      type="number"
                      min={0}
                      value={pagesRead}
                      onChange={(e) => setPagesRead(Number(e.target.value))}
                      className="w-20 min-h-[34px] text-center font-mono-num rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2 text-xs text-[var(--fg)]"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-[var(--muted)] block mb-1">Chapters</label>
                    <input
                      type="number"
                      min={0}
                      value={chaptersRead}
                      onChange={(e) => setChaptersRead(Number(e.target.value))}
                      className="w-20 min-h-[34px] text-center font-mono-num rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2 text-xs text-[var(--fg)]"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-[var(--muted)] block mb-1">Minutes</label>
                    <input
                      type="number"
                      min={1}
                      value={readDuration}
                      onChange={(e) => setReadDuration(Number(e.target.value))}
                      className="w-20 min-h-[34px] text-center font-mono-num rounded-lg border border-[var(--border)] bg-[var(--surface-2)] px-2 text-xs text-[var(--fg)]"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      logStepStatus(step, 'completed', {
                        pagesRead,
                        chaptersRead,
                        durationMin: readDuration,
                      });
                      setReadingStepId(null);
                    }}
                    className="sm:ml-auto w-full sm:w-auto min-h-[34px] px-4 rounded-lg bg-emerald-500 text-slate-950 text-xs font-semibold cursor-pointer"
                  >
                    Save Reading Session
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Add Step */}
      <form
        onSubmit={handleAddStep}
        className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 flex flex-col sm:flex-row gap-2"
      >
        <input
          type="text"
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          placeholder="Add routine activity…"
          className="flex-1 min-h-[36px] rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs text-[var(--fg)]"
        />
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <OptionSelect<RoutineStep['kind']>
            fitContent
            title="Activity Type"
            value={newKind}
            options={[
              { value: 'reading', label: 'Reading' },
              { value: 'exercise', label: 'Exercise' },
              { value: 'hygiene', label: 'Hygiene' },
              { value: 'meal', label: 'Meal' },
              { value: 'work', label: 'Focus / Day Start' },
              { value: 'custom', label: 'Custom' },
            ]}
            onChange={(val) => setNewKind(val)}
            triggerClassName="min-h-[36px] rounded-xl bg-[var(--surface-2)] text-xs"
          />
          <input
            type="number"
            min={1}
            value={newMin}
            onChange={(e) => setNewMin(Number(e.target.value))}
            aria-label="Duration minutes"
            className="w-16 min-h-[36px] text-center font-mono-num rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-2 text-xs text-[var(--fg)]"
          />
          <button
            type="submit"
            className="min-h-[36px] px-3.5 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-medium flex items-center justify-center gap-1 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add
          </button>
        </div>
      </form>
    </div>
  );
};
