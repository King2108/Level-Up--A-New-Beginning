import React, { useMemo, useRef, useState } from 'react';
import { AlertTriangle, Bell, CalendarPlus, CheckCircle2, ImagePlus, Plus, Trash2, Upload } from 'lucide-react';
import {
  CATEGORY_META,
  type FlexibleGoal,
  type LevelUpState,
  type TaskCategory,
  type TaskItem,
} from '../types/levelup';
import { getISOWeekKey, getMonthKey, makeId, todayISO } from '../lib/storage';
import {
  buildTaskFromImportedEntry,
  parseIcsTimetable,
  type ImportedScheduleEntry,
} from '../lib/timetableImport';
import { OptionSelect } from './OptionSelect';
import { SectionHeader } from './BrandMark';
import { ScreenshotTaskModal } from './ScreenshotTaskModal';

interface PlanningViewProps {
  state: LevelUpState;
  isOnline?: boolean;
  onAddDailyTask: (task: TaskItem, withAlarm: boolean) => void;
  onRescheduleTask: (taskId: string, date: string, time: string) => void;
  onSaveGoal: (goal: FlexibleGoal) => void;
  onDeleteGoal: (goalId: string) => void;
  onSaveReviewNote: (periodKey: string, note: string) => void;
  onOpenTasksView?: () => void;
}

export const PlanningView: React.FC<PlanningViewProps> = ({
  state,
  isOnline = typeof navigator !== 'undefined' ? navigator.onLine : false,
  onAddDailyTask,
  onRescheduleTask,
  onSaveGoal,
  onDeleteGoal,
  onSaveReviewNote,
  onOpenTasksView,
}) => {
  const [level, setLevel] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [selectedDate, setSelectedDate] = useState(todayISO());
  const currentWeek = getISOWeekKey();
  const currentMonth = getMonthKey();

  // Daily add form
  const [dTitle, setDTitle] = useState('');
  const [dTime, setDTime] = useState('08:00');
  const [dDur, setDDur] = useState('60');
  const [dCat, setDCat] = useState<TaskCategory>('btech_study');
  const [dAlarm, setDAlarm] = useState(true);
  const [dRecur, setDRecur] = useState<TaskItem['recurrence']>('none');

  // Weekly/Monthly goal form
  const [gTitle, setGTitle] = useState('');
  const [gCat, setGCat] = useState<TaskCategory>('gym');
  const [gTarget, setGTarget] = useState('3');
  const [gUnit, setGUnit] = useState('sessions');

  // College Timetable / .ics Calendar Import & Screenshot-to-Task state
  const [importOpen, setImportOpen] = useState(false);
  const [screenshotModalOpen, setScreenshotModalOpen] = useState(false);
  const [importPreview, setImportPreview] = useState<ImportedScheduleEntry[]>([]);
  const [importAlarm, setImportAlarm] = useState(true);
  const [importMsg, setImportMsg] = useState('');
  const icsInputRef = useRef<HTMLInputElement>(null);

  const handleIcsFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const parsed = parseIcsTimetable(text);
      if (parsed.length === 0) {
        setImportMsg('No calendar events found in that file.');
        setImportPreview([]);
      } else {
        setImportPreview(parsed);
        setImportMsg(`Found ${parsed.length} event${parsed.length === 1 ? '' : 's'} — review and tap Import.`);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleCommitImport = () => {
    if (importPreview.length === 0) return;
    let added = 0;
    for (const entry of importPreview) {
      const exists = state.tasks.some(
        (t) =>
          t.title.trim().toLowerCase() === entry.title.trim().toLowerCase() &&
          t.scheduledDate === entry.date &&
          t.scheduledTime === entry.startTime
      );
      if (exists) continue;
      onAddDailyTask(buildTaskFromImportedEntry(entry, importAlarm), importAlarm);
      added++;
    }
    setImportPreview([]);
    setImportMsg(added > 0 ? `Imported ${added} class${added === 1 ? '' : 'es'} into Plan.` : 'All events were already in Plan.');
  };

  const dailyTasks = useMemo(
    () =>
      state.tasks
        .filter((t) => t.scheduledDate === selectedDate)
        .sort((a, b) => (a.scheduledTime || '99:99').localeCompare(b.scheduledTime || '99:99')),
    [state.tasks, selectedDate]
  );

  // Detect simple time overlap conflicts on the selected day
  const conflicts = useMemo(() => {
    const msgs: string[] = [];
    const timed = dailyTasks.filter((t) => !!t.scheduledTime);
    for (let i = 0; i < timed.length; i++) {
      for (let j = i + 1; j < timed.length; j++) {
        const a = timed[i];
        const b = timed[j];
        const [ah, am] = (a.scheduledTime || '00:00').split(':').map(Number);
        const [bh, bm] = (b.scheduledTime || '00:00').split(':').map(Number);
        const aStart = ah * 60 + am;
        const aEnd = aStart + (a.targetMinutes || 30);
        const bStart = bh * 60 + bm;
        const bEnd = bStart + (b.targetMinutes || 30);
        if (Math.max(aStart, bStart) < Math.min(aEnd, bEnd)) {
          msgs.push(`Overlap between “${a.title}” (${a.scheduledTime}) and “${b.title}” (${b.scheduledTime}).`);
        }
      }
    }
    return msgs;
  }, [dailyTasks]);

  const weeklyGoals = state.goals.filter((g) => g.scope === 'weekly' && g.periodKey === currentWeek);
  const monthlyGoals = state.goals.filter((g) => g.scope === 'monthly' && g.periodKey === currentMonth);

  const handleAddDaily = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dTitle.trim()) return;
    const now = new Date().toISOString();
    onAddDailyTask(
      {
        id: makeId('tsk'),
        title: dTitle.trim(),
        category: dCat,
        workspaceType: CATEGORY_META[dCat].workspace,
        status: 'pending',
        targetMinutes: Math.max(5, parseInt(dDur, 10) || 30),
        scheduledDate: selectedDate,
        scheduledTime: dTime || undefined,
        recurrence: dRecur,
        alarmEnabled: dAlarm && !!dTime,
        createdAt: now,
        updatedAt: now,
      },
      dAlarm && !!dTime
    );
    setDTitle('');
  };

  const handleAddGoal = (scope: 'weekly' | 'monthly') => {
    if (!gTitle.trim()) return;
    const now = new Date().toISOString();
    onSaveGoal({
      id: makeId('goal'),
      scope,
      periodKey: scope === 'weekly' ? currentWeek : currentMonth,
      title: gTitle.trim(),
      category: gCat,
      targetValue: Math.max(1, parseFloat(gTarget) || 1),
      currentValue: 0,
      unit: gUnit.trim() || 'times',
      completed: false,
      createdAt: now,
      updatedAt: now,
    });
    setGTitle('');
  };

  return (
    <div className="space-y-3.5 animate-lu-rise min-w-0 max-w-full overflow-x-clip">
      <SectionHeader
        kicker="Time Architecture"
        title="Planning Centre"
        subtitle="Three independent layers — weekly and monthly goals are never duplicated into daily tasks."
      />

      {/* Independent Level Switcher */}
      <div
        role="tablist"
        aria-label="Planning layers"
        className="grid grid-cols-3 gap-1 p-1 rounded-xl lu-plate w-full max-w-full overflow-hidden sm:w-fit sm:inline-grid"
      >
        {([
          { id: 'daily', title: 'Daily Schedule', sub: '' },
          { id: 'weekly', title: 'Weekly Goals', sub: currentWeek },
          { id: 'monthly', title: 'Monthly Goals', sub: currentMonth },
        ] as const).map((t) => (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={level === t.id}
            onClick={() => setLevel(t.id)}
            className={`min-w-0 min-h-[44px] h-full px-1.5 sm:px-4 py-1.5 rounded-lg text-[11px] sm:text-xs font-medium leading-tight text-center flex flex-col items-center justify-center cursor-pointer transition-colors break-words ${
              level === t.id ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold' : 'text-[var(--muted)] hover:text-[var(--fg)]'
            }`}
          >
            <span className="max-w-full">{t.title}</span>
            {t.sub && (
              <span
                className={`text-[9.5px] sm:text-[10px] font-mono-num leading-tight mt-0.5 max-w-full truncate ${
                  level === t.id ? 'opacity-80' : 'text-[var(--muted)]/80'
                }`}
              >
                {t.sub}
              </span>
            )}
          </button>
        ))}
      </div>

      {level === 'daily' && (
        <div className="space-y-3">
          <form onSubmit={handleAddDaily} className="rounded-xl lu-plate p-3.5 sm:p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">Schedule Task for Date & Time</h3>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="min-h-[38px] px-3 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/60 text-xs text-[var(--fg)]"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              <input
                type="text"
                value={dTitle}
                onChange={(e) => setDTitle(e.target.value)}
                placeholder="Scheduled activity..."
                className="sm:col-span-2 min-h-[38px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-sm text-[var(--fg)]"
              />
              <OptionSelect<TaskCategory>
                value={dCat}
                title="Activity Category"
                onChange={setDCat}
                options={(Object.keys(CATEGORY_META) as TaskCategory[]).map((c) => ({
                  value: c,
                  label: CATEGORY_META[c].label,
                }))}
                triggerClassName="min-h-[38px] px-3 rounded-xl bg-[var(--surface-2)]/60 text-xs"
              />
              <input
                type="time"
                value={dTime}
                onChange={(e) => setDTime(e.target.value)}
                className="min-h-[38px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 font-mono-num text-xs text-[var(--fg)]"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2.5 text-xs">
                <label className="flex items-center gap-1.5 text-[var(--muted)]">
                  <span>Min</span>
                  <input
                    type="number"
                    min="5"
                    value={dDur}
                    onChange={(e) => setDDur(e.target.value)}
                    className="w-16 min-h-[34px] px-2 text-center rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/60 font-mono-num text-[var(--fg)]"
                  />
                </label>
                <OptionSelect<NonNullable<TaskItem['recurrence']>>
                  fitContent
                  value={dRecur || 'none'}
                  title="Recurrence"
                  onChange={setDRecur}
                  options={[
                    { value: 'none', label: 'One-time' },
                    { value: 'daily', label: 'Daily' },
                    { value: 'weekdays', label: 'Weekdays' },
                    { value: 'weekly', label: 'Weekly' },
                  ]}
                  triggerClassName="min-h-[34px] px-2.5 bg-[var(--surface-2)]/60 text-xs"
                />
                <label className="flex items-center gap-1.5 text-[var(--muted)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={dAlarm}
                    onChange={(e) => setDAlarm(e.target.checked)}
                    className="accent-[var(--accent)]"
                  />
                  <Bell className="w-3.5 h-3.5" /> Alarm
                </label>
              </div>
              <button
                type="submit"
                className="min-h-[40px] px-5 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] font-semibold text-xs font-medium cursor-pointer"
              >
                Add to Schedule
              </button>
            </div>
          </form>

          {/* Collapsible College Timetable / .ics Calendar Import */}
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
            <button
              type="button"
              onClick={() => setImportOpen((o) => !o)}
              className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-[var(--surface-2)]/50"
            >
              <span className="flex items-center gap-2 text-xs font-semibold text-[var(--fg)]">
                <CalendarPlus className="w-4 h-4 text-[var(--accent)]" />
                Import Screenshot, Timetable or Calendar (.ics)
              </span>
              <span className="text-[11px] text-[var(--muted)]">{importOpen ? 'Hide' : 'Open'}</span>
            </button>
            {importOpen && (
              <div className="px-3.5 pb-3.5 pt-2 border-t border-[var(--border)] space-y-2.5 text-xs">
                <p className="text-[11px] text-[var(--muted)] leading-relaxed">
                  Upload any <strong className="text-[var(--fg)]">screenshot</strong> (timetable, study plan, to-do list, workout, reading, exams) or an <strong className="text-[var(--fg)]">.ics</strong> calendar file. Everything works offline on your device.
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setScreenshotModalOpen(true)}
                    className="min-h-[36px] px-3 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <ImagePlus className="w-3.5 h-3.5" /> Scan Screenshot / Paste Text
                  </button>
                  <input
                    ref={icsInputRef}
                    type="file"
                    accept=".ics,text/calendar"
                    onChange={handleIcsFile}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => icsInputRef.current?.click()}
                    className="min-h-[36px] px-3 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] text-[var(--fg)] text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" /> Choose .ics file
                  </button>
                  <label className="inline-flex items-center gap-1.5 text-[var(--muted)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={importAlarm}
                      onChange={(e) => setImportAlarm(e.target.checked)}
                      className="accent-[var(--accent)]"
                    />
                    <Bell className="w-3.5 h-3.5" /> Set alarms
                  </label>
                </div>

                {importMsg && (
                  <p className="text-[11px] text-[var(--emerald)]">{importMsg}</p>
                )}

                {importPreview.length > 0 && (
                  <div className="space-y-2">
                    <div className="max-h-44 overflow-y-auto divide-y divide-[var(--border)] rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/40">
                      {importPreview.map((ev) => (
                        <div key={ev.id} className="px-2.5 py-2 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-[var(--fg)] truncate">{ev.title}</div>
                            <div className="text-[10.5px] text-[var(--muted)] font-mono-num">
                              {ev.date} · {ev.startTime} · {ev.durationMin}m
                              {ev.recurrence !== 'none' ? ` · ${ev.recurrence}` : ''}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setImportPreview((prev) => prev.filter((x) => x.id !== ev.id))}
                            aria-label="Remove event"
                            className="p-1 text-[var(--muted)] hover:text-[var(--danger)] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={handleCommitImport}
                      className="min-h-[38px] px-4 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold cursor-pointer"
                    >
                      Import {importPreview.length} to Plan
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {conflicts.length > 0 && (
            <div className="rounded-xl border border-[var(--gold)]/40 bg-[var(--surface)] p-3.5 space-y-1">
              {conflicts.map((c, idx) => (
                <p key={idx} className="text-xs text-[var(--gold)] flex items-center gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>{c}</span>
                </p>
              ))}
            </div>
          )}

          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] divide-y divide-[var(--border)]">
            {dailyTasks.length === 0 ? (
              <p className="p-6 text-sm text-[var(--muted)] text-center">
                No daily tasks scheduled for {selectedDate}.
              </p>
            ) : (
              dailyTasks.map((t) => {
                const isDone = t.status === 'completed';
                return (
                  <div key={t.id} className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
                    <div className="min-w-0">
                      <div className={`text-sm font-medium ${isDone ? 'line-through text-[var(--muted)]' : 'text-[var(--fg)]'}`}>
                        {t.title}
                      </div>
                      <div className="text-xs text-[var(--muted)] font-mono-num">
                        {t.scheduledTime || 'Flexible time'} · {t.targetMinutes || 30}m · {CATEGORY_META[t.category].label}
                        {t.alarmEnabled ? ' · Alarm on' : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {isDone ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--emerald)]">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Completed
                        </span>
                      ) : (
                        <input
                          type="time"
                          value={t.scheduledTime || ''}
                          onChange={(e) => onRescheduleTask(t.id, t.scheduledDate, e.target.value)}
                          aria-label="Reschedule time"
                          className="min-h-[34px] px-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/60 font-mono-num text-xs text-[var(--fg)]"
                        />
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {(level === 'weekly' || level === 'monthly') && (() => {
        const list = level === 'weekly' ? weeklyGoals : monthlyGoals;
        const periodKey = level === 'weekly' ? currentWeek : currentMonth;
        return (
          <div className="space-y-3">
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-2.5">
              <h3 className="text-sm font-semibold">
                {level === 'weekly' ? 'New Flexible Weekly Goal' : 'New Monthly Milestone'}
              </h3>
              <p className="text-xs text-[var(--muted)]">
                {level === 'weekly'
                  ? 'Complete anytime during this week — e.g., “Complete 3 gym sessions” or “Study Engineering Math 8 hours”.'
                  : 'Longer-term milestone for this month — e.g., “Finish Atomic Habits” or “Run 40 km total”.'}
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={gTitle}
                  onChange={(e) => setGTitle(e.target.value)}
                  placeholder="Goal description..."
                  className="flex-1 min-h-[38px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-sm text-[var(--fg)]"
                />
                <div className="flex items-center gap-2 shrink-0">
                  <input
                    type="number"
                    min="1"
                    value={gTarget}
                    onChange={(e) => setGTarget(e.target.value)}
                    placeholder="Target"
                    aria-label="Target value"
                    className="w-20 min-h-[38px] px-2.5 text-center rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 font-mono-num text-sm text-[var(--fg)]"
                  />
                  <input
                    type="text"
                    value={gUnit}
                    onChange={(e) => setGUnit(e.target.value)}
                    placeholder="Unit (hrs, km)"
                    className="flex-1 sm:w-32 min-h-[38px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-sm text-[var(--fg)]"
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <OptionSelect<TaskCategory>
                  fitContent
                  value={gCat}
                  title="Goal Category"
                  onChange={setGCat}
                  options={(Object.keys(CATEGORY_META) as TaskCategory[]).map((c) => ({
                    value: c,
                    label: CATEGORY_META[c].label,
                  }))}
                  triggerClassName="min-h-[36px] px-2.5 rounded-xl bg-[var(--surface-2)]/60 text-xs"
                />
                <button
                  type="button"
                  onClick={() => handleAddGoal(level)}
                  className="min-h-[38px] px-4 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] font-semibold text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" /> Add {level === 'weekly' ? 'Weekly' : 'Monthly'} Goal
                </button>
              </div>
            </div>

            {list.length === 0 ? (
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 text-center text-sm text-[var(--muted)]">
                No {level} goals for {periodKey} yet.
              </div>
            ) : (
              <div className="space-y-2.5">
                {list.map((g) => {
                  const pct = Math.min(100, Math.round((g.currentValue / Math.max(1, g.targetValue)) * 100));
                  return (
                    <div key={g.id} className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-[var(--fg)] flex items-center gap-2">
                            {g.completed && <CheckCircle2 className="w-4 h-4 text-[var(--emerald)]" />}
                            <span>{g.title}</span>
                          </div>
                          <div className="text-xs text-[var(--muted)] font-mono-num">
                            {CATEGORY_META[g.category].label} · {g.currentValue} / {g.targetValue} {g.unit} ({pct}%)
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onDeleteGoal(g.id)}
                          aria-label="Delete goal"
                          className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-[var(--muted)] hover:text-[var(--danger)] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="w-full h-2 rounded-full bg-[var(--surface-2)] overflow-hidden">
                        <div className="h-full bg-[var(--accent-2)] transition-all" style={{ width: `${pct}%` }} />
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {g.completed || g.currentValue >= g.targetValue ? (
                          <span className="min-h-[36px] inline-flex items-center gap-1.5 text-xs font-medium text-[var(--emerald)]">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Goal Reached
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              const nextVal = Math.min(g.targetValue, g.currentValue + 1);
                              onSaveGoal({
                                ...g,
                                currentValue: nextVal,
                                completed: nextVal >= g.targetValue,
                                updatedAt: new Date().toISOString(),
                              });
                            }}
                            className="min-h-[36px] px-3 rounded-lg bg-[var(--surface-2)] text-xs font-medium text-[var(--fg)] cursor-pointer"
                          >
                            +1 {g.unit}
                          </button>
                        )}
                        {g.currentValue > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              const nextVal = Math.max(0, g.currentValue - 1);
                              onSaveGoal({
                                ...g,
                                currentValue: nextVal,
                                completed: nextVal >= g.targetValue,
                                updatedAt: new Date().toISOString(),
                              });
                            }}
                            className="min-h-[36px] px-3 rounded-lg border border-[var(--border)] text-xs text-[var(--muted)] cursor-pointer"
                          >
                            -1
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Period Review */}
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-2">
              <h3 className="text-sm font-semibold">
                {level === 'weekly' ? 'End-of-Week Review' : 'Monthly Reflection'} ({periodKey})
              </h3>
              <textarea
                rows={3}
                value={state.reviewNotes[periodKey] || ''}
                onChange={(e) => onSaveReviewNote(periodKey, e.target.value)}
                placeholder="What went well? What small adjustment would make next period calmer and more consistent?"
                className="w-full p-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-sm text-[var(--fg)]"
              />
            </div>
          </div>
        );
      })()}

      <ScreenshotTaskModal
        open={screenshotModalOpen}
        isOnline={isOnline}
        existingTasks={state.tasks}
        defaultDate={selectedDate}
        sourceLabel="Plan"
        onClose={() => setScreenshotModalOpen(false)}
        onAddTask={(task, alarm) => onAddDailyTask(task, Boolean(alarm))}
        onOpenTasksView={onOpenTasksView}
      />
    </div>
  );
};
