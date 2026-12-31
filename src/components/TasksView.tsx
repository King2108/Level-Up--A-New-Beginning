import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlarmClock,
  ArrowLeft,
  Bell,
  BookOpen,
  Calendar,
  CheckCircle2,
  Circle,
  Clock,
  Dumbbell,
  ExternalLink,
  Footprints,
  GraduationCap,
  Heart,
  Loader2,
  Moon,
  NotebookPen,
  PlusCircle,
  RotateCcw,
  ScanLine,
  Send,
  Target,
  Trash2,
  Wind,
  X,
} from 'lucide-react';
import { SectionHeader } from './BrandMark';
import {
  CATEGORY_META,
  type LevelUpState,
  type MainRoute,
  type RunType,
  type TaskCategory,
  type TaskItem,
  type TaskStatus,
  type WorkspaceType,
  WORKSPACE_LABELS,
} from '../types/levelup';
import { classifyLocally, type ClassificationResult } from '../lib/classifier';
import { makeId, todayISO } from '../lib/storage';
import { apiUrl } from '../lib/api';
import { hasActiveWorkspaceDraft, type WorkspaceDraftKey } from '../lib/workspaceDrafts';
import { getWeekdayKeyForDate, isPlanDayCompletedOnDate } from '../lib/workoutPlans';
import { useBackInterceptor } from '../lib/backNavigation';
import { OptionSelect } from './OptionSelect';

interface TasksViewProps {
  state: LevelUpState;
  isOnline: boolean;
  onAddTask: (task: TaskItem, createAlarm?: boolean) => void;
  onToggleComplete: (taskId: string) => void;
  onUndoComplete: (taskId: string) => void;
  onSetStatus: (taskId: string, status: TaskStatus) => void;
  onDeleteTask: (taskId: string) => void;
  onOpenWorkspace: (ws: WorkspaceType, taskId?: string, runType?: RunType) => void;
  onOpenProgressLog?: () => void;
  onNavigate?: (route: MainRoute) => void;
}

const WORKSPACE_APPS: {
  ws: WorkspaceType;
  label: string;
  subtitle: string;
  color: string;
  draftKey?: WorkspaceDraftKey;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { ws: 'gym', label: 'Gym & Strength', subtitle: 'Workouts, sets, PRs', color: '#f97316', draftKey: 'gym', icon: Dumbbell },
  { ws: 'running', label: 'Running GPS', subtitle: 'Live route & pace', color: '#10b981', draftKey: 'running', icon: Footprints },
  { ws: 'study', label: 'BTech Study', subtitle: 'Focus blocks & notes', color: '#8b5cf6', draftKey: 'study', icon: GraduationCap },
  { ws: 'gate', label: 'GATE Prep', subtitle: 'Syllabus & mocks', color: '#a855f7', icon: Target },
  { ws: 'reading', label: 'Reading Tracker', subtitle: 'Books & page timer', color: '#22d3ee', draftKey: 'reading', icon: BookOpen },
  { ws: 'meditation', label: 'Breathing & Calm', subtitle: 'Box, 4-7-8, timer', color: '#38bdf8', draftKey: 'meditation', icon: Wind },
  { ws: 'health', label: 'Sleep & Water', subtitle: 'Hydration & recovery', color: '#34d399', icon: Moon },
  { ws: 'social', label: 'People', subtitle: 'Family & friends', color: '#f472b6', icon: Heart },
  { ws: 'general', label: 'Journal & Skills', subtitle: 'Notes & reflection', color: '#94a3b8', icon: NotebookPen },
];

export const TasksView: React.FC<TasksViewProps> = ({
  state,
  isOnline,
  onAddTask,
  onToggleComplete,
  onUndoComplete,
  onSetStatus,
  onDeleteTask,
  onOpenWorkspace,
  onOpenProgressLog,
  onNavigate,
}) => {
  const [inputText, setInputText] = useState('');
  const [classifying, setClassifying] = useState(false);
  const [draft, setDraft] = useState<ClassificationResult | null>(null);
  const [draftTime, setDraftTime] = useState('');
  const [draftAlarm, setDraftAlarm] = useState(false);
  const [draftDate, setDraftDate] = useState(todayISO());
  const [filter, setFilter] = useState<'today' | 'pending' | 'completed' | 'all'>('today');
  const [classifyError, setClassifyError] = useState('');
  const [detailTaskId, setDetailTaskId] = useState<string | null>(null);

  const detailTask = useMemo(
    () => (detailTaskId ? state.tasks.find((t) => t.id === detailTaskId) || null : null),
    [detailTaskId, state.tasks]
  );

  useBackInterceptor(Boolean(detailTask), 58, () => {
    setDetailTaskId(null);
    return true;
  });

  const today = todayISO();

  const handleInterpret = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputText.trim();
    if (!trimmed) return;
    setClassifyError('');
    setClassifying(true);

    if (!isOnline) {
      setDraft(classifyLocally(trimmed));
      setClassifying(false);
      return;
    }

    try {
      const res = await fetch(apiUrl('/api/ai/classify'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: trimmed }),
      });
      if (!res.ok) {
        const local = classifyLocally(trimmed);
        setDraft(local);
        setClassifyError('Online AI unavailable right now — using local classification (you can edit it).');
      } else {
        const data = (await res.json()) as ClassificationResult;
        setDraft(data);
      }
    } catch {
      setDraft(classifyLocally(trimmed));
      setClassifyError('Could not reach online AI — using offline classification.');
    } finally {
      setClassifying(false);
    }
  };

  const handleConfirmDraft = () => {
    if (!draft) return;
    const nowIso = new Date().toISOString();
    const task: TaskItem = {
      id: makeId('tsk'),
      title: draft.title.trim() || inputText.trim(),
      category: draft.category,
      workspaceType: draft.workspaceType,
      status: 'pending',
      targetMinutes: draft.targetMinutes || undefined,
      targetDistanceKm: draft.targetDistanceKm || undefined,
      runType: draft.runType ? (draft.runType as RunType) : undefined,
      scheduledDate: draftDate,
      scheduledTime: draftTime || undefined,
      alarmEnabled: draftAlarm && !!draftTime,
      classificationReason: draft.reason,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    onAddTask(task, draftAlarm && !!draftTime);
    setInputText('');
    setDraft(null);
    setDraftTime('');
    setDraftAlarm(false);
  };

  const filteredTasks = useMemo(() => {
    return [...state.tasks]
      .filter((t) => {
        if (filter === 'today') return t.scheduledDate === today;
        if (filter === 'pending') return t.status === 'pending' || t.status === 'in_progress';
        if (filter === 'completed') return t.status === 'completed';
        return true;
      })
      .sort((a, b) => {
        if (a.status === 'completed' && b.status !== 'completed') return 1;
        if (a.status !== 'completed' && b.status === 'completed') return -1;
        return (a.scheduledTime || '99:99').localeCompare(b.scheduledTime || '99:99');
      });
  }, [state.tasks, filter, today]);

  const todaySummary = useMemo(() => {
    const todays = state.tasks.filter((t) => t.scheduledDate === today);
    const completed = todays.filter((t) => t.status === 'completed').length;
    const remaining = todays.length - completed;
    return { total: todays.length, completed, remaining };
  }, [state.tasks, today]);

  return (
    <div className="space-y-3.5 animate-lu-rise">
      <SectionHeader
        kicker="Daily Operations"
        title="Tasks & Execution"
        subtitle="Capture activities naturally or launch dedicated workspaces directly."
        right={
          <div className="text-xs font-mono-num text-[var(--muted)]">
            <span className="text-[var(--emerald)] font-semibold">{todaySummary.completed}</span>
            <span> / {todaySummary.total} today</span>
          </div>
        }
      />

      {/* Natural-Language Intelligent Task Input */}
      <section className="rounded-xl lu-plate-elevated p-3.5 sm:p-4 space-y-3">
        <div className="space-y-0.5">
          <h2 className="font-display text-base font-bold">Add Activity</h2>
          <p className="text-xs text-[var(--muted)]">
            Describe it naturally — e.g. “Read Atomic Habits for 30 minutes”, “5 km sprint workout”, “Call my mother”, or “Study Engineering Mathematics”.
          </p>
        </div>

        <form onSubmit={handleInterpret} className="flex gap-2">
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            placeholder="What would you like to do?"
            className="flex-1 min-h-[40px] px-3.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/70 text-sm text-[var(--fg)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
          />
          <button
            type="submit"
            disabled={classifying || !inputText.trim()}
            className="min-h-[40px] px-4 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-sm font-semibold flex items-center gap-2 disabled:opacity-50 cursor-pointer shrink-0"
          >
            {classifying ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            <span className="hidden sm:inline">Interpret</span>
          </button>
        </form>

        {classifyError && <p className="text-xs text-[var(--gold)]">{classifyError}</p>}

        {draft && (
          <div className="rounded-xl border border-[var(--accent)]/40 bg-[var(--surface-2)]/60 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs text-[var(--muted)]">
                Proposed classification {draft.offlineFallback ? '· offline parser' : '· online AI'}
              </div>
              <button
                type="button"
                onClick={() => setDraft(null)}
                className="text-xs text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
              >
                Cancel
              </button>
            </div>
            <p className="text-xs text-[var(--fg)]">{draft.reason}</p>
            {draft.clarificationQuestion && (
              <p className="text-xs text-[var(--accent-2)]">{draft.clarificationQuestion}</p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              <input
                type="text"
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                aria-label="Task title"
                className="sm:col-span-2 min-h-[40px] px-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-sm text-[var(--fg)]"
              />
              <OptionSelect<TaskCategory>
                value={draft.category}
                title="Activity Category"
                options={(Object.keys(CATEGORY_META) as TaskCategory[]).map((cat) => ({
                  value: cat,
                  label: CATEGORY_META[cat].label,
                }))}
                onChange={(cat) =>
                  setDraft({
                    ...draft,
                    category: cat,
                    workspaceType: CATEGORY_META[cat].workspace,
                  })
                }
                triggerClassName="min-h-[40px] text-xs"
              />
              <input
                type="date"
                value={draftDate}
                onChange={(e) => setDraftDate(e.target.value)}
                aria-label="Scheduled date"
                className="min-h-[40px] px-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--fg)]"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="flex flex-wrap items-center gap-3">
                <input
                  type="time"
                  value={draftTime}
                  onChange={(e) => setDraftTime(e.target.value)}
                  aria-label="Optional start time"
                  className="min-h-[38px] px-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--fg)]"
                />
                {draftTime && (
                  <label className="flex items-center gap-1.5 text-xs text-[var(--muted)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={draftAlarm}
                      onChange={(e) => setDraftAlarm(e.target.checked)}
                      className="accent-[var(--accent)]"
                    />
                    <Bell className="w-3.5 h-3.5" /> Set alarm
                  </label>
                )}
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-[var(--muted)] hidden sm:inline">
                  Opens: {WORKSPACE_LABELS[draft.workspaceType]}
                </span>
                <button
                  type="button"
                  onClick={handleConfirmDraft}
                  className="min-h-[40px] px-5 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold cursor-pointer"
                >
                  Save Task
                </button>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Today's Tasks Visibility, Filters & Task List */}
      <section className="space-y-2.5">
        <div className="rounded-xl lu-plate px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-sm font-bold text-[var(--fg)]">Today&apos;s Tasks</h2>
            <p className="text-xs text-[var(--muted)] font-mono-num">
              {todaySummary.total === 0
                ? 'No tasks scheduled for today yet'
                : `${todaySummary.completed} completed · ${todaySummary.remaining} remaining`}
            </p>
          </div>
          <div className="flex items-center gap-2.5 text-xs font-mono-num">
            <span className="text-[var(--emerald)] font-medium">
              {todaySummary.completed} Done
            </span>
            <span className="text-[var(--border)]">|</span>
            <span className="text-[var(--fg)] font-medium">
              {todaySummary.remaining} Left
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-1 p-1 rounded-xl lu-plate">
            {([
              { id: 'today', label: 'Today' },
              { id: 'pending', label: 'Pending' },
              { id: 'completed', label: 'Completed' },
              { id: 'all', label: 'All' },
            ] as const).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`min-h-[34px] px-3 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                  filter === f.id ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold' : 'text-[var(--muted)] hover:text-[var(--fg)]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
          <span className="text-xs text-[var(--muted)] font-mono-num">
            {filteredTasks.length} shown
          </span>
        </div>

        {filteredTasks.length === 0 ? (
          <div className="rounded-xl lu-plate p-6 text-center space-y-1.5">
            <p className="text-sm font-medium text-[var(--fg)]">No activities in this view</p>
            <p className="text-xs text-[var(--muted)]">
              Add an activity above to get started — Home updates immediately whenever you complete a task.
            </p>
          </div>
        ) : (
          <div className="rounded-xl lu-plate divide-y divide-[var(--border)]">
            {filteredTasks.map((t) => {
              const meta = CATEGORY_META[t.category] || CATEGORY_META.general;
              const isDone = t.status === 'completed';
              return (
                <div key={t.id} className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center gap-2 justify-between">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => (isDone ? onUndoComplete(t.id) : onToggleComplete(t.id))}
                      aria-label={isDone ? 'Undo completion' : 'Mark as complete'}
                      className="min-w-[38px] min-h-[38px] -ml-1.5 -my-0.5 flex items-center justify-center rounded-xl hover:bg-[var(--surface-2)] cursor-pointer shrink-0"
                    >
                      {isDone ? (
                        <CheckCircle2 className="w-5 h-5 text-[var(--emerald)]" />
                      ) : (
                        <Circle className="w-5 h-5 text-[var(--muted)]" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDetailTaskId(t.id)}
                      className="min-w-0 space-y-0.5 text-left cursor-pointer group"
                    >
                      <div className={`text-sm font-medium leading-snug group-hover:text-[var(--accent)] transition-colors ${isDone ? 'line-through text-[var(--muted)]' : 'text-[var(--fg)]'}`}>
                        {t.title}
                      </div>
                      <div className="text-xs text-[var(--muted)] flex flex-wrap items-center gap-1.5">
                        <span style={{ color: meta.color }}>{meta.label}</span>
                        <span>·</span>
                        <span className="font-mono-num">{t.scheduledDate}</span>
                        {t.scheduledTime && (
                          <>
                            <span>·</span>
                            <span className="font-mono-num">{t.scheduledTime}</span>
                          </>
                        )}
                        {t.targetMinutes ? (
                          <>
                            <span>·</span>
                            <span className="font-mono-num">{t.targetMinutes}m</span>
                          </>
                        ) : null}
                        {t.alarmEnabled && <Bell className="w-3 h-3 text-[var(--gold)]" aria-label="Alarm enabled" />}
                        <span>·</span>
                        <span className="capitalize">{t.status.replace('_', ' ')}</span>
                      </div>
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5 self-end sm:self-center shrink-0">
                    {!isDone && (
                      <button
                        type="button"
                        onClick={() => onOpenWorkspace(t.workspaceType, t.id, t.runType)}
                        className="min-h-[34px] px-2.5 rounded-lg bg-[var(--surface-2)] text-xs font-medium text-[var(--fg)] hover:bg-[var(--accent-soft)] flex items-center gap-1.5 cursor-pointer"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Open</span>
                      </button>
                    )}
                    {isDone ? (
                      <button
                        type="button"
                        onClick={() => onUndoComplete(t.id)}
                        className="min-h-[34px] px-2.5 rounded-lg text-xs text-[var(--muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-2)] flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Undo</span>
                      </button>
                    ) : (
                      <OptionSelect<TaskStatus>
                        fitContent
                        value={t.status}
                        title="Task Status"
                        onChange={(val) => onSetStatus(t.id, val)}
                        options={[
                          { value: 'pending', label: 'Pending' },
                          { value: 'in_progress', label: 'In Progress' },
                          { value: 'missed', label: 'Missed' },
                        ]}
                        triggerClassName="min-h-[34px] px-2.5 text-xs text-[var(--muted)]"
                      />
                    )}
                    <button
                      type="button"
                      onClick={() => onDeleteTask(t.id)}
                      aria-label="Delete task"
                      className="min-w-[34px] min-h-[34px] flex items-center justify-center rounded-lg text-[var(--muted)] hover:text-[var(--danger)] hover:bg-[var(--surface-2)] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Dedicated Activity Apps Launcher */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-semibold text-[var(--fg)]">Activity Workspaces</h2>
            <p className="text-xs text-[var(--muted)]">
              Open any dedicated workspace directly or launch one from a scheduled task below.
            </p>
          </div>
          {onOpenProgressLog && (
            <button
              type="button"
              onClick={onOpenProgressLog}
              className="min-h-[40px] px-4 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-medium flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>
                Log Progress
                {(state.progressLogs?.length || 0) > 0 ? ` (${state.progressLogs?.length})` : ''}
              </span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          {WORKSPACE_APPS.map((item) => {
            const Icon = item.icon;
            const hasDraft = item.draftKey ? hasActiveWorkspaceDraft(item.draftKey) : false;
            let gymPlanSubtitle: string | null = null;
            if (item.ws === 'gym' && !hasDraft && state.weeklyWorkoutPlan) {
              const todayKey = getWeekdayKeyForDate(today);
              const todayPlan = state.weeklyWorkoutPlan.days[todayKey];
              if (todayPlan) {
                if (todayPlan.isRestDay) {
                  gymPlanSubtitle = 'Today: Rest Day';
                } else {
                  const doneInfo = isPlanDayCompletedOnDate(
                    today,
                    state.gymSessions,
                    state.tasks,
                    todayPlan
                  );
                  gymPlanSubtitle = doneInfo.completed
                    ? `Done: ${todayPlan.label}`
                    : `Today: ${todayPlan.label}`;
                }
              }
            }
            return (
              <button
                key={item.ws}
                type="button"
                onClick={() => onOpenWorkspace(item.ws)}
                className="group min-h-[56px] p-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)]/50 hover:bg-[var(--surface-2)]/70 text-left flex items-center gap-2.5 cursor-pointer transition-colors"
              >
                <div
                  className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                  style={{ backgroundColor: `${item.color}1a`, color: item.color }}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-[var(--fg)] leading-snug break-words">{item.label}</div>
                  <div className="text-[11px] text-[var(--muted)] leading-snug break-words mt-0.5">
                    {hasDraft ? (
                      <span className="inline-flex items-center gap-1 font-medium text-[var(--accent-2)]">
                        <Activity className="w-3 h-3" /> Resume active
                      </span>
                    ) : gymPlanSubtitle ? (
                      <span className="font-medium text-orange-400">{gymPlanSubtitle}</span>
                    ) : (
                      item.subtitle
                    )}
                  </div>
                </div>
              </button>
            );
          })}

          {onNavigate && (
            <>
              <button
                type="button"
                onClick={() => onNavigate('wakeup')}
                className="group min-h-[56px] p-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)]/50 hover:bg-[var(--surface-2)]/70 text-left flex items-center gap-2.5 cursor-pointer transition-colors"
              >
                <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-amber-500/15 text-amber-400">
                  <AlarmClock className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-[var(--fg)] leading-snug break-words">Wake-Up Missions</div>
                  <div className="text-[11px] text-[var(--muted)] leading-snug break-words mt-0.5">
                    Alarms &amp; pose missions
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('scans')}
                className="group min-h-[56px] p-2.5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)]/50 hover:bg-[var(--surface-2)]/70 text-left flex items-center gap-2.5 cursor-pointer transition-colors"
              >
                <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 bg-sky-500/15 text-sky-400">
                  <ScanLine className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-[var(--fg)] leading-snug break-words">Body &amp; Scans</div>
                  <div className="text-[11px] text-[var(--muted)] leading-snug break-words mt-0.5">
                    Posture &amp; outfit check
                  </div>
                </div>
              </button>
            </>
          )}
        </div>
      </section>

      {detailTask && (() => {
        const meta = CATEGORY_META[detailTask.category] || CATEGORY_META.general;
        const isDone = detailTask.status === 'completed';
        return (
          <div
            className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
            role="dialog"
            aria-modal="true"
            onClick={() => setDetailTaskId(null)}
          >
            <div
              className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3 shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setDetailTaskId(null)}
                  className="min-h-[38px] px-2.5 -ml-1.5 rounded-xl text-xs font-medium text-[var(--muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-2)] flex items-center gap-1.5 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>Tasks</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDetailTaskId(null)}
                  aria-label="Close task details"
                  className="min-w-[36px] min-h-[36px] rounded-xl hover:bg-[var(--surface-2)] text-[var(--muted)] flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-medium" style={{ color: meta.color }}>
                  {meta.label} · {WORKSPACE_LABELS[detailTask.workspaceType]}
                </div>
                <h3 className={`font-display text-lg font-semibold ${isDone ? 'line-through text-[var(--muted)]' : 'text-[var(--fg)]'}`}>
                  {detailTask.title}
                </h3>
                {detailTask.classificationReason && (
                  <p className="text-xs text-[var(--muted)] leading-relaxed">
                    {detailTask.classificationReason}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <div className="rounded-xl bg-[var(--surface-2)]/60 p-3 space-y-0.5">
                  <div className="text-[11px] text-[var(--muted)] flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5" /> Date
                  </div>
                  <div className="font-mono-num text-[var(--fg)] font-medium">
                    {detailTask.scheduledDate}
                  </div>
                </div>
                <div className="rounded-xl bg-[var(--surface-2)]/60 p-3 space-y-0.5">
                  <div className="text-[11px] text-[var(--muted)] flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" /> Time / Target
                  </div>
                  <div className="font-mono-num text-[var(--fg)] font-medium">
                    {detailTask.scheduledTime || 'Flexible'}
                    {detailTask.targetMinutes ? ` · ${detailTask.targetMinutes}m` : ''}
                    {detailTask.targetDistanceKm ? ` · ${detailTask.targetDistanceKm} km` : ''}
                  </div>
                </div>
              </div>

              {detailTask.alarmEnabled && (
                <div className="flex items-center gap-2 text-xs text-[var(--gold)] bg-[var(--gold)]/10 border border-[var(--gold)]/25 rounded-xl px-3 py-2">
                  <Bell className="w-3.5 h-3.5" />
                  <span>Scheduled alarm active for {detailTask.scheduledTime}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--border)]">
                {!isDone && (
                  <button
                    type="button"
                    onClick={() => {
                      const target = detailTask;
                      setDetailTaskId(null);
                      onOpenWorkspace(target.workspaceType, target.id, target.runType);
                    }}
                    className="min-h-[40px] px-4 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Open Workspace
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (isDone) onUndoComplete(detailTask.id);
                    else onToggleComplete(detailTask.id);
                  }}
                  className="min-h-[40px] px-3.5 rounded-xl border border-[var(--border)] text-xs font-medium text-[var(--fg)] flex items-center gap-1.5 cursor-pointer"
                >
                  {isDone ? (
                    <>
                      <RotateCcw className="w-3.5 h-3.5" /> Undo Complete
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5 text-[var(--emerald)]" /> Mark Complete
                    </>
                  )}
                </button>
                {!isDone && (
                  <OptionSelect<TaskStatus>
                    fitContent
                    value={detailTask.status}
                    title="Task Status"
                    onChange={(val) => onSetStatus(detailTask.id, val)}
                    options={[
                      { value: 'pending', label: 'Pending' },
                      { value: 'in_progress', label: 'In Progress' },
                      { value: 'missed', label: 'Missed' },
                    ]}
                    triggerClassName="min-h-[36px] px-2.5 text-xs"
                  />
                )}
                <button
                  type="button"
                  onClick={() => {
                    onDeleteTask(detailTask.id);
                    setDetailTaskId(null);
                  }}
                  aria-label="Delete task"
                  className="min-w-[40px] min-h-[40px] rounded-xl border border-[var(--border)] text-[var(--muted)] hover:text-[var(--danger)] flex items-center justify-center cursor-pointer ml-auto"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
