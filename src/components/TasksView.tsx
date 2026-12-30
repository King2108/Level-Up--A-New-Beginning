import React, { useMemo, useState } from 'react';
import {
  Bell,
  CheckCircle2,
  Circle,
  ExternalLink,
  Loader2,
  PlusCircle,
  RotateCcw,
  Send,
  Trash2,
} from 'lucide-react';
import {
  CATEGORY_META,
  type LevelUpState,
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
}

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
}) => {
  const [inputText, setInputText] = useState('');
  const [classifying, setClassifying] = useState(false);
  const [draft, setDraft] = useState<ClassificationResult | null>(null);
  const [draftTime, setDraftTime] = useState('');
  const [draftAlarm, setDraftAlarm] = useState(false);
  const [draftDate, setDraftDate] = useState(todayISO());
  const [filter, setFilter] = useState<'today' | 'pending' | 'completed' | 'all'>('today');
  const [classifyError, setClassifyError] = useState('');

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

  return (
    <div className="space-y-6 animate-lu-rise">
      {/* Quick Workspaces Launcher */}
      <section className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg font-semibold text-[var(--fg)]">Activity Workspaces</h2>
          {onOpenProgressLog && (
            <button
              type="button"
              onClick={onOpenProgressLog}
              className="min-h-[38px] px-4 rounded-xl bg-[var(--accent)] text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <PlusCircle className="w-3.5 h-3.5" />
              <span>
                Log Progress
                {(state.progressLogs?.length || 0) > 0 ? ` (${state.progressLogs?.length})` : ''}
              </span>
            </button>
          )}
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1">
          {([
            { ws: 'running', label: 'Running GPS' },
            { ws: 'gym', label: 'Gym & Push-Ups' },
            { ws: 'study', label: 'BTech Study' },
            { ws: 'gate', label: 'GATE Prep' },
            { ws: 'reading', label: 'Personal Reading' },
            { ws: 'meditation', label: 'Breathing' },
            { ws: 'health', label: 'Sleep & Water' },
            { ws: 'social', label: 'People' },
            { ws: 'general', label: 'Journal' },
          ] as { ws: WorkspaceType; label: string }[]).map((item) => (
            <button
              key={item.ws}
              type="button"
              onClick={() => onOpenWorkspace(item.ws)}
              className="min-h-[40px] px-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-2)] text-xs font-medium text-[var(--fg)] whitespace-nowrap shrink-0 cursor-pointer transition-colors"
            >
              {item.label}
            </button>
          ))}
        </div>
      </section>

      {/* Natural-Language Intelligent Task Input */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
        <div className="space-y-1">
          <h2 className="font-display text-base font-semibold">Add Activity</h2>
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
            className="flex-1 min-h-[46px] px-4 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-sm text-[var(--fg)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
          />
          <button
            type="submit"
            disabled={classifying || !inputText.trim()}
            className="min-h-[46px] px-5 rounded-xl bg-[var(--accent)] text-white text-sm font-medium flex items-center gap-2 disabled:opacity-50 cursor-pointer shrink-0"
          >
            {classifying ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            <span className="hidden sm:inline">Interpret</span>
          </button>
        </form>

        {classifyError && <p className="text-xs text-[var(--gold)]">{classifyError}</p>}

        {draft && (
          <div className="rounded-xl border border-[var(--accent)]/40 bg-[var(--surface-2)]/60 p-4 space-y-3">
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
              <select
                value={draft.category}
                onChange={(e) => {
                  const cat = e.target.value as TaskCategory;
                  setDraft({
                    ...draft,
                    category: cat,
                    workspaceType: CATEGORY_META[cat].workspace,
                  });
                }}
                aria-label="Override category"
                className="min-h-[40px] px-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--fg)]"
              >
                {(Object.keys(CATEGORY_META) as TaskCategory[]).map((cat) => (
                  <option key={cat} value={cat}>
                    {CATEGORY_META[cat].label}
                  </option>
                ))}
              </select>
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
                  className="min-h-[40px] px-5 rounded-xl bg-[var(--accent)] text-white text-xs font-medium cursor-pointer"
                >
                  Save Task
                </button>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Filter & Task List */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex gap-1 p-1 rounded-xl bg-[var(--surface)] border border-[var(--border)]">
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
                className={`min-h-[36px] px-3.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                  filter === f.id ? 'bg-[var(--accent-soft)] text-[var(--fg)]' : 'text-[var(--muted)] hover:text-[var(--fg)]'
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
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center space-y-2">
            <p className="text-sm font-medium text-[var(--fg)]">No activities in this view</p>
            <p className="text-xs text-[var(--muted)]">
              Add an activity above to get started — Home updates immediately whenever you complete a task.
            </p>
          </div>
        ) : (
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] divide-y divide-[var(--border)]">
            {filteredTasks.map((t) => {
              const meta = CATEGORY_META[t.category] || CATEGORY_META.general;
              const isDone = t.status === 'completed';
              return (
                <div key={t.id} className="p-4 flex flex-col sm:flex-row sm:items-center gap-3 justify-between">
                  <div className="flex items-start gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => (isDone ? onUndoComplete(t.id) : onToggleComplete(t.id))}
                      aria-label={isDone ? 'Undo completion' : 'Mark as complete'}
                      className="min-w-[44px] min-h-[44px] -ml-2 -my-1 flex items-center justify-center rounded-xl hover:bg-[var(--surface-2)] cursor-pointer shrink-0"
                    >
                      {isDone ? (
                        <CheckCircle2 className="w-5 h-5 text-[var(--emerald)]" />
                      ) : (
                        <Circle className="w-5 h-5 text-[var(--muted)]" />
                      )}
                    </button>
                    <div className="min-w-0 space-y-1">
                      <div className={`text-sm font-medium leading-snug ${isDone ? 'line-through text-[var(--muted)]' : 'text-[var(--fg)]'}`}>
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
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 self-end sm:self-center shrink-0">
                    {!isDone && (
                      <button
                        type="button"
                        onClick={() => onOpenWorkspace(t.workspaceType, t.id, t.runType)}
                        className="min-h-[38px] px-3 rounded-lg bg-[var(--surface-2)] text-xs font-medium text-[var(--fg)] hover:bg-[var(--accent-soft)] flex items-center gap-1.5 cursor-pointer"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>Open</span>
                      </button>
                    )}
                    {isDone ? (
                      <button
                        type="button"
                        onClick={() => onUndoComplete(t.id)}
                        className="min-h-[38px] px-3 rounded-lg text-xs text-[var(--muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-2)] flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Undo</span>
                      </button>
                    ) : (
                      <select
                        value={t.status}
                        onChange={(e) => onSetStatus(t.id, e.target.value as TaskStatus)}
                        aria-label="Task status"
                        className="min-h-[38px] px-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--muted)]"
                      >
                        <option value="pending">Pending</option>
                        <option value="in_progress">In Progress</option>
                        <option value="missed">Missed</option>
                      </select>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeleteTask(t.id)}
                      aria-label="Delete task"
                      className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-[var(--muted)] hover:text-[var(--danger)] hover:bg-[var(--surface-2)] cursor-pointer"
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
    </div>
  );
};
