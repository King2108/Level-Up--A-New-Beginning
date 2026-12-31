import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Droplets,
  Heart,
  Minus,
  Moon,
  NotebookPen,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Search,
  Share2,
  Trash2,
  Volume2,
  VolumeX,
  Wind,
} from 'lucide-react';
import type {
  DailyHabitLog,
  JournalEntry,
  MeditationSession,
  RelationshipLog,
  TaskItem,
} from '../../types/levelup';
import { makeId, todayISO } from '../../lib/storage';
import { playRestCompleteBeep, vibratePattern } from '../../lib/sound';
import {
  clearWorkspaceDraft,
  loadWorkspaceDraft,
  saveWorkspaceDraft,
  type MeditationDraft,
} from '../../lib/workspaceDrafts';
import { useBackInterceptor } from '../../lib/backNavigation';
import { OptionSelect } from '../OptionSelect';
import { WorkspaceShell } from './WorkspaceShell';

// ============================================================================
// 1. Meditation & Breathing Workspace
// ============================================================================
export const MeditationWorkspace: React.FC<{
  sessions: MeditationSession[];
  linkedTask?: TaskItem;
  onSave: (s: MeditationSession, markTaskId?: string) => void;
  onDelete?: (id: string) => void;
  onStartLinkedTask?: (taskId: string) => void;
  onCompleteLinkedTask?: (taskId: string) => void;
  onAbandonLinkedTask?: (taskId: string) => void;
  onOpenCardStudio?: (s: MeditationSession) => void;
  returnRouteLabel?: string;
  onBack: () => void;
}> = ({
  sessions,
  linkedTask,
  onSave,
  onDelete,
  onStartLinkedTask,
  onCompleteLinkedTask,
  onAbandonLinkedTask,
  onOpenCardStudio,
  returnRouteLabel = 'Tasks',
  onBack,
}) => {
  const initialDraft = useMemo(() => loadWorkspaceDraft<MeditationDraft>('meditation'), []);
  const [mode, setMode] = useState<'timer' | 'box' | '4-7-8'>(() => initialDraft?.mode || 'box');
  const [presetMin, setPresetMin] = useState<number>(() => initialDraft?.presetMin ?? 5);
  const [running, setRunning] = useState<boolean>(() => Boolean(initialDraft?.running));
  const [elapsed, setElapsed] = useState<number>(() => {
    if (!initialDraft) return 0;
    if (initialDraft.running && initialDraft.lastTickAt) {
      const delta = Math.max(0, Math.floor((Date.now() - initialDraft.lastTickAt) / 1000));
      return initialDraft.elapsed + Math.min(delta, 3600);
    }
    return initialDraft.elapsed;
  });
  const [reflection, setReflection] = useState(() => initialDraft?.reflection || '');
  const [chimeEnabled, setChimeEnabled] = useState(true);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setElapsed((e) => {
        const next = e + 1;
        if (presetMin > 0 && next === presetMin * 60 && chimeEnabled) {
          playRestCompleteBeep();
          vibratePattern([180, 100, 180]);
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, presetMin, chimeEnabled]);

  useEffect(() => {
    if (!running && elapsed === 0) return;
    const draft: MeditationDraft = {
      mode,
      presetMin,
      elapsed,
      running,
      lastTickAt: Date.now(),
      reflection,
      linkedTaskId: linkedTask?.id,
      updatedAt: new Date().toISOString(),
    };
    saveWorkspaceDraft('meditation', draft);
  }, [running, mode, presetMin, elapsed, reflection, linkedTask?.id]);

  const phaseLabel = (() => {
    if (!running) return 'Ready when you are';
    if (mode === 'box') {
      const p = elapsed % 16;
      return p < 4 ? 'Inhale (4s)' : p < 8 ? 'Hold (4s)' : p < 12 ? 'Exhale (4s)' : 'Hold (4s)';
    }
    if (mode === '4-7-8') {
      const p = elapsed % 19;
      return p < 4 ? 'Inhale (4s)' : p < 11 ? 'Hold (7s)' : 'Slow Exhale (8s)';
    }
    return 'Steady open awareness';
  })();

  const resetMeditation = () => {
    clearWorkspaceDraft('meditation');
    setRunning(false);
    setElapsed(0);
  };

  const targetSec = presetMin > 0 ? presetMin * 60 : 0;
  const pct = targetSec > 0 ? Math.min(100, Math.round((elapsed / targetSec) * 100)) : 0;

  return (
    <WorkspaceShell
      workspaceType="meditation"
      appTitle="Meditation & Calm"
      appSubtitle="Guided Breathing · Open Stillness · Reflection"
      accentColor="#38bdf8"
      icon={<Wind className="w-5 h-5" />}
      linkedTask={linkedTask}
      hasActiveSession={running || elapsed >= 10}
      activeSessionSummary={`Meditation session (${Math.floor(elapsed / 60)}m ${elapsed % 60}s) is saved as a draft.`}
      backLabel={returnRouteLabel}
      onCompleteLinkedTask={onCompleteLinkedTask}
      onAbandonLinkedTask={onAbandonLinkedTask}
      onDiscardActiveSession={resetMeditation}
      onBack={onBack}
      headerRight={
        <button
          type="button"
          onClick={() => setChimeEnabled((c) => !c)}
          aria-label="Toggle chime cues"
          className="min-h-[40px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-xs text-[var(--fg)] flex items-center gap-1.5 cursor-pointer"
        >
          {chimeEnabled ? (
            <Volume2 className="w-4 h-4 text-sky-400" />
          ) : (
            <VolumeX className="w-4 h-4 text-[var(--muted)]" />
          )}
          <span className="hidden sm:inline">{chimeEnabled ? 'Chime On' : 'Muted'}</span>
        </button>
      }
    >
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-3.5 text-center">
        <div className="flex flex-wrap justify-center gap-1.5">
          {([
            { id: 'box', label: 'Box 4-4-4-4' },
            { id: '4-7-8', label: 'Calm 4-7-8' },
            { id: 'timer', label: 'Open Timer' },
          ] as const).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMode(m.id)}
              className={`min-h-[34px] px-3 rounded-xl text-xs font-medium cursor-pointer ${
                mode === m.id ? 'bg-sky-500 text-slate-950 font-semibold' : 'bg-[var(--surface-2)] text-[var(--muted)]'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        {/* Duration Presets */}
        <div className="flex flex-wrap justify-center gap-1.5 text-xs">
          {[0, 5, 10, 15, 20].map((min) => (
            <button
              key={min}
              type="button"
              onClick={() => setPresetMin(min)}
              className={`min-h-[32px] px-2.5 rounded-lg font-mono-num cursor-pointer ${
                presetMin === min
                  ? 'bg-sky-500/20 border border-sky-500/45 text-sky-300 font-semibold'
                  : 'bg-[var(--surface-2)] text-[var(--muted)]'
              }`}
            >
              {min === 0 ? 'Open' : `${min}m`}
            </button>
          ))}
        </div>

        <div className="flex flex-col items-center justify-center py-3 space-y-3">
          <div
            className="w-36 h-36 rounded-full border-2 border-sky-400/50 bg-[var(--surface-2)]/70 flex flex-col items-center justify-center transition-transform duration-700"
            style={{
              transform:
                running && (phaseLabel.startsWith('Inhale') || phaseLabel.startsWith('Hold'))
                  ? 'scale(1.1)'
                  : 'scale(0.95)',
              boxShadow: running ? '0 0 32px rgba(56, 189, 248, 0.18)' : 'none',
            }}
          >
            <Wind className="w-5 h-5 text-sky-400 mb-1" />
            <span className="font-mono-num text-2xl font-semibold">
              {String(Math.floor(elapsed / 60)).padStart(2, '0')}:{String(elapsed % 60).padStart(2, '0')}
            </span>
            {targetSec > 0 && (
              <span className="text-[11px] font-mono-num text-[var(--muted)]">
                of {presetMin}m ({pct}%)
              </span>
            )}
          </div>
          <p className="text-sm font-medium text-[var(--fg)]">{phaseLabel}</p>
        </div>

        {targetSec > 0 && (
          <div className="max-w-sm mx-auto w-full h-1.5 rounded-full bg-[var(--surface-2)] overflow-hidden">
            <div className="h-full bg-sky-400 transition-all duration-300" style={{ width: `${pct}%` }} />
          </div>
        )}

        <div className="flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (!running && linkedTask && linkedTask.status === 'pending') {
                onStartLinkedTask?.(linkedTask.id);
              }
              setRunning((r) => !r);
            }}
            className="min-h-[38px] px-4 rounded-xl bg-sky-500 text-slate-950 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            {running ? 'Pause' : 'Begin'}
          </button>
          {elapsed >= 10 && (
            <button
              type="button"
              onClick={() => {
                onSave(
                  {
                    id: makeId('med'),
                    taskId: linkedTask?.id,
                    mode,
                    durationSec: elapsed,
                    reflection: reflection.trim() || undefined,
                    createdAt: new Date().toISOString(),
                  },
                  linkedTask?.id
                );
                resetMeditation();
                setReflection('');
              }}
              className="min-h-[38px] px-4 rounded-xl bg-[var(--emerald)] text-white text-xs font-semibold cursor-pointer"
            >
              Finish & Save
            </button>
          )}
          {elapsed > 0 && (
            <button
              type="button"
              onClick={resetMeditation}
              aria-label="Reset meditation timer"
              className="min-w-[38px] min-h-[38px] rounded-xl border border-[var(--border)] text-[var(--muted)] flex items-center justify-center cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          )}
        </div>
        <input
          type="text"
          value={reflection}
          onChange={(e) => setReflection(e.target.value)}
          placeholder="Optional post-session reflection..."
          className="w-full max-w-md mx-auto min-h-[36px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-xs text-[var(--fg)]"
        />
        <p className="text-[11px] text-[var(--muted)]">
          Non-clinical stress-management tool. Does not diagnose mental health conditions.
        </p>
      </div>

      {sessions.length > 0 && (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-2">
          <h3 className="text-sm font-semibold">Recent Sessions</h3>
          <div className="divide-y divide-[var(--border)]">
            {[...sessions]
              .reverse()
              .slice(0, 12)
              .map((s) => (
                <div key={s.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <span className="font-medium text-[var(--fg)]">{s.mode.toUpperCase()}</span>
                    <span className="text-[var(--muted)] font-mono-num">
                      {' '}
                      · {new Date(s.createdAt).toLocaleDateString()} · {Math.max(1, Math.round(s.durationSec / 60))}m
                    </span>
                    {s.reflection && <div className="text-[var(--muted)] truncate">{s.reflection}</div>}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {onOpenCardStudio && (
                      <button
                        type="button"
                        onClick={() => onOpenCardStudio(s)}
                        className="min-h-[34px] px-2.5 rounded-lg text-sky-400 hover:bg-sky-500/10 flex items-center gap-1 cursor-pointer"
                      >
                        <Share2 className="w-3.5 h-3.5" /> Card
                      </button>
                    )}
                    {onDelete && (
                      <button
                        type="button"
                        onClick={() => onDelete(s.id)}
                        aria-label="Delete meditation session"
                        className="min-w-[32px] min-h-[34px] rounded-lg hover:bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--danger)] flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}
    </WorkspaceShell>
  );
};

// ============================================================================
// 2. Sleep, Hydration & Health Habits Workspace
// ============================================================================
export const HealthWorkspace: React.FC<{
  habits: Record<string, DailyHabitLog>;
  linkedTask?: TaskItem;
  onUpdateHabit: (log: DailyHabitLog) => void;
  onCompleteLinkedTask?: (taskId: string) => void;
  returnRouteLabel?: string;
  onBack: () => void;
}> = ({
  habits,
  linkedTask,
  onUpdateHabit,
  onCompleteLinkedTask,
  returnRouteLabel = 'Tasks',
  onBack,
}) => {
  const today = todayISO();
  const current: DailyHabitLog = habits[today] || {
    date: today,
    waterGlasses: 0,
    waterTarget: 8,
    hygieneDone: [],
  };

  const HYGIENE_ITEMS = [
    'Morning water',
    'Brush & oral care',
    'Sunlight break',
    'Post-workout shower',
    'Evening wind-down',
  ];

  const toggleItem = (item: string) => {
    const exists = current.hygieneDone.includes(item);
    onUpdateHabit({
      ...current,
      hygieneDone: exists
        ? current.hygieneDone.filter((i) => i !== item)
        : [...current.hygieneDone, item],
    });
  };

  const recentLogs = useMemo(
    () =>
      Object.values(habits)
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 7),
    [habits]
  );

  const waterPct = Math.min(
    100,
    Math.round((current.waterGlasses / Math.max(1, current.waterTarget)) * 100)
  );

  return (
    <WorkspaceShell
      workspaceType="health"
      appTitle="Sleep & Health"
      appSubtitle="Hydration · Sleep Timing · Recovery Day · Daily Habits"
      accentColor="#34d399"
      icon={<Droplets className="w-5 h-5" />}
      linkedTask={linkedTask}
      backLabel={returnRouteLabel}
      onCompleteLinkedTask={onCompleteLinkedTask}
      onBack={onBack}
      headerRight={
        <div className="text-xs font-mono-num text-emerald-400 px-2.5 py-1.5 rounded-xl bg-emerald-500/15">
          {current.waterGlasses}/{current.waterTarget} water
        </div>
      }
    >
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {/* Hydration */}
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold">Hydration</h2>
            <Droplets className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="font-mono-num text-2xl font-semibold">
            {current.waterGlasses}{' '}
            <span className="text-xs font-normal text-[var(--muted)]">
              / {current.waterTarget} glasses ({waterPct}%)
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-[var(--surface-2)] overflow-hidden">
            <div className="h-full bg-cyan-400 transition-all" style={{ width: `${waterPct}%` }} />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => onUpdateHabit({ ...current, waterGlasses: current.waterGlasses + 1 })}
                className="min-h-[38px] px-4 rounded-xl bg-cyan-400 text-slate-950 text-xs font-semibold cursor-pointer"
              >
                +1 Glass
              </button>
              <button
                type="button"
                onClick={() =>
                  onUpdateHabit({ ...current, waterGlasses: Math.max(0, current.waterGlasses - 1) })
                }
                className="min-h-[38px] px-3.5 rounded-xl bg-[var(--surface-2)] text-xs text-[var(--fg)] cursor-pointer"
              >
                -1
              </button>
            </div>
            <div className="flex items-center gap-1.5 text-xs text-[var(--muted)]">
              <span>Target:</span>
              <button
                type="button"
                onClick={() =>
                  onUpdateHabit({ ...current, waterTarget: Math.max(1, current.waterTarget - 1) })
                }
                aria-label="Decrease water target"
                className="min-w-[30px] min-h-[30px] rounded-lg bg-[var(--surface-2)] flex items-center justify-center cursor-pointer"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="font-mono-num text-[var(--fg)] w-5 text-center">{current.waterTarget}</span>
              <button
                type="button"
                onClick={() =>
                  onUpdateHabit({ ...current, waterTarget: Math.min(20, current.waterTarget + 1) })
                }
                aria-label="Increase water target"
                className="min-w-[30px] min-h-[30px] rounded-lg bg-[var(--surface-2)] flex items-center justify-center cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Sleep Log */}
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-semibold">Sleep Log</h2>
            <Moon className="w-4 h-4 text-[var(--accent)]" />
          </div>
          <div className="flex flex-wrap items-end gap-2.5">
            <label className="text-xs text-[var(--muted)] space-y-1">
              <span>Bedtime</span>
              <input
                type="time"
                value={current.sleepTime || ''}
                onChange={(e) => onUpdateHabit({ ...current, sleepTime: e.target.value })}
                className="min-h-[36px] px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/60 font-mono-num text-xs text-[var(--fg)] block"
              />
            </label>
            <label className="text-xs text-[var(--muted)] space-y-1">
              <span>Wake time</span>
              <input
                type="time"
                value={current.wakeTime || ''}
                onChange={(e) => onUpdateHabit({ ...current, wakeTime: e.target.value })}
                className="min-h-[36px] px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/60 font-mono-num text-xs text-[var(--fg)] block"
              />
            </label>
            <label className="text-xs text-[var(--muted)] space-y-1">
              <span>Hours slept</span>
              <input
                type="number"
                min="0"
                max="16"
                step="0.5"
                value={current.sleepHours ?? ''}
                onChange={(e) =>
                  onUpdateHabit({ ...current, sleepHours: parseFloat(e.target.value) || undefined })
                }
                placeholder="7.5"
                className="w-20 min-h-[36px] px-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/60 font-mono-num text-sm text-[var(--fg)] text-center block"
              />
            </label>
          </div>
          <div className="space-y-1 pt-0.5">
            <label className="text-xs text-[var(--muted)] block">
              Recovery / Active Rest Note (counts toward daily recovery streak when saved)
            </label>
            <input
              type="text"
              value={current.recoveryNote || ''}
              onChange={(e) => onUpdateHabit({ ...current, recoveryNote: e.target.value })}
              placeholder="e.g., Light walk, stretching, rest & hydration..."
              className="w-full min-h-[36px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-xs text-[var(--fg)]"
            />
          </div>
        </div>
      </div>

      {/* Daily Hygiene & Habits */}
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-base font-semibold">Daily Health & Hygiene Habits</h3>
          {linkedTask && linkedTask.status !== 'completed' && onCompleteLinkedTask && (
            <button
              type="button"
              onClick={() => onCompleteLinkedTask(linkedTask.id)}
              className="min-h-[34px] px-3 rounded-xl bg-emerald-500 text-slate-950 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Complete Check-In
            </button>
          )}
        </div>
        <div className="divide-y divide-[var(--border)]">
          {HYGIENE_ITEMS.map((item) => {
            const done = current.hygieneDone.includes(item);
            return (
              <label key={item} className="py-2.5 flex items-center justify-between cursor-pointer text-sm">
                <span className={done ? 'line-through text-[var(--muted)]' : 'text-[var(--fg)]'}>{item}</span>
                <input
                  type="checkbox"
                  checked={done}
                  onChange={() => toggleItem(item)}
                  className="w-4 h-4 accent-[var(--emerald)]"
                />
              </label>
            );
          })}
        </div>
      </div>

      {recentLogs.length > 0 && (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-2">
          <h3 className="text-sm font-semibold">Recent Days Snapshot</h3>
          <div className="divide-y divide-[var(--border)]">
            {recentLogs.map((h) => (
              <div key={h.date} className="py-2 flex items-center justify-between text-xs font-mono-num">
                <span className="text-[var(--fg)]">{h.date}</span>
                <span className="text-[var(--muted)]">
                  {h.waterGlasses}/{h.waterTarget} water · {h.sleepHours ? `${h.sleepHours}h sleep` : 'No sleep log'} ·{' '}
                  {h.hygieneDone.length} habits
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </WorkspaceShell>
  );
};

// ============================================================================
// 3. Family, Partner & Friends Workspace
// ============================================================================
export const SocialWorkspace: React.FC<{
  logs: RelationshipLog[];
  linkedTask?: TaskItem;
  onAddLog: (log: RelationshipLog, markTaskId?: string) => void;
  onUpdateLog?: (log: RelationshipLog) => void;
  onDeleteLog?: (id: string) => void;
  onCompleteLinkedTask?: (taskId: string) => void;
  returnRouteLabel?: string;
  onBack: () => void;
}> = ({
  logs,
  linkedTask,
  onAddLog,
  onUpdateLog,
  onDeleteLog,
  onCompleteLinkedTask,
  returnRouteLabel = 'Tasks',
  onBack,
}) => {
  const [category, setCategory] = useState<'family' | 'relationship' | 'social'>('family');
  const [subtype, setSubtype] = useState('Called family');
  const [title, setTitle] = useState('');
  const [durationMinStr, setDurationMinStr] = useState('20');
  const [notes, setNotes] = useState('');
  const [filterCat, setFilterCat] = useState<'all' | 'family' | 'relationship' | 'social'>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editNotes, setEditNotes] = useState('');

  useBackInterceptor(Boolean(editingId), 25, () => {
    setEditingId(null);
    return true;
  });

  const SUBTYPES = {
    family: ['Called family', 'Visited family', 'Quality time together'],
    relationship: ['Quality time together', 'Shared plan / date', 'Deep check-in'],
    social: ['Met friends', 'Group activity', 'Checked in on a friend'],
  };

  const filteredLogs = useMemo(
    () =>
      [...logs]
        .filter((l) => filterCat === 'all' || l.category === filterCat)
        .reverse(),
    [logs, filterCat]
  );

  return (
    <WorkspaceShell
      workspaceType="social"
      appTitle="People & Moments"
      appSubtitle="Family · Partner · Friends — Private & Never Auto-Shared"
      accentColor="#f472b6"
      icon={<Heart className="w-5 h-5" />}
      linkedTask={linkedTask}
      canGoBackInternally={Boolean(editingId)}
      backLabel={editingId ? 'People & Moments' : returnRouteLabel}
      onCompleteLinkedTask={onCompleteLinkedTask}
      onBack={() => {
        if (editingId) {
          setEditingId(null);
          return;
        }
        onBack();
      }}
    >
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-wrap gap-1.5">
          {([
            { id: 'family', label: 'Family' },
            { id: 'relationship', label: 'Partner / Relationship' },
            { id: 'social', label: 'Friends & Social' },
          ] as const).map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                setCategory(c.id);
                setSubtype(SUBTYPES[c.id][0]);
              }}
              className={`min-h-[34px] px-3 rounded-xl text-xs font-medium cursor-pointer ${
                category === c.id ? 'bg-pink-500 text-white' : 'bg-[var(--surface-2)] text-[var(--muted)]'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <OptionSelect
            value={subtype}
            title="Moment Type"
            fitContent
            onChange={setSubtype}
            options={SUBTYPES[category].map((s) => ({ value: s, label: s }))}
            triggerClassName="min-h-[38px] px-3 rounded-xl bg-[var(--surface-2)]/60 text-xs"
          />
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Brief title (e.g., Called mother)"
            className="flex-1 min-w-[180px] min-h-[38px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-sm text-[var(--fg)]"
          />
          <label className="flex items-center gap-1.5 text-xs text-[var(--muted)]">
            <span>Min:</span>
            <input
              type="number"
              min="1"
              value={durationMinStr}
              onChange={(e) => setDurationMinStr(e.target.value)}
              placeholder="20"
              aria-label="Duration minutes"
              className="w-20 min-h-[38px] px-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 font-mono-num text-sm text-[var(--fg)] text-center"
            />
          </label>
        </div>
        <textarea
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Private reflection or memory (optional)..."
          className="w-full p-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-sm text-[var(--fg)]"
        />
        <button
          type="button"
          onClick={() => {
            const dur = parseInt(durationMinStr, 10);
            onAddLog(
              {
                id: makeId('rel'),
                taskId: linkedTask?.id,
                category,
                subtype,
                title: title.trim() || subtype,
                durationMin: Number.isFinite(dur) && dur > 0 ? dur : undefined,
                notes: notes.trim() || undefined,
                date: todayISO(),
                createdAt: new Date().toISOString(),
              },
              linkedTask?.id
            );
            setTitle('');
            setNotes('');
          }}
          className="min-h-[38px] px-4 rounded-xl bg-pink-500 text-white text-xs font-semibold cursor-pointer"
        >
          Save Private Memory
        </button>
      </div>

      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">Saved Moments ({filteredLogs.length})</h3>
          <div className="flex gap-1 text-xs">
            {(['all', 'family', 'relationship', 'social'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setFilterCat(f)}
                className={`px-2.5 py-1 rounded-lg capitalize cursor-pointer ${
                  filterCat === f
                    ? 'bg-pink-500/20 text-pink-300 font-medium'
                    : 'text-[var(--muted)] hover:text-[var(--fg)]'
                }`}
              >
                {f === 'relationship' ? 'Partner' : f}
              </button>
            ))}
          </div>
        </div>
        {filteredLogs.length === 0 ? (
          <p className="text-sm text-[var(--muted)]">No connection records saved yet.</p>
        ) : (
          <div className="divide-y divide-[var(--border)]">
            {filteredLogs.map((l) => (
              <div key={l.id} className="py-2.5 space-y-2 text-xs">
                {editingId === l.id ? (
                  <div className="space-y-2">
                    <input
                      type="text"
                      value={editTitle}
                      onChange={(e) => setEditTitle(e.target.value)}
                      className="w-full min-h-[38px] px-3 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/60 text-xs text-[var(--fg)]"
                    />
                    <input
                      type="text"
                      value={editNotes}
                      onChange={(e) => setEditNotes(e.target.value)}
                      placeholder="Memory note..."
                      className="w-full min-h-[38px] px-3 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/60 text-xs text-[var(--fg)]"
                    />
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onUpdateLog?.({
                            ...l,
                            title: editTitle.trim() || l.title,
                            notes: editNotes.trim() || undefined,
                          });
                          setEditingId(null);
                        }}
                        className="min-h-[32px] px-3 rounded-lg bg-pink-500 text-white font-medium cursor-pointer"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="min-h-[32px] px-3 rounded-lg border border-[var(--border)] text-[var(--muted)] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="font-medium text-sm text-[var(--fg)]">{l.title}</div>
                      <div className="text-[var(--muted)]">
                        {l.category === 'relationship' ? 'Partner' : l.category} · {l.subtype}
                        {l.durationMin ? ` · ${l.durationMin}m` : ''} · {l.date}
                      </div>
                      {l.notes && <div className="text-[var(--muted)] mt-1">{l.notes}</div>}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {onUpdateLog && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(l.id);
                            setEditTitle(l.title);
                            setEditNotes(l.notes || '');
                          }}
                          aria-label="Edit moment"
                          className="min-w-[32px] min-h-[34px] rounded-lg hover:bg-[var(--surface-2)] text-[var(--muted)] flex items-center justify-center cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {onDeleteLog && (
                        <button
                          type="button"
                          onClick={() => onDeleteLog(l.id)}
                          aria-label="Delete moment"
                          className="min-w-[32px] min-h-[34px] rounded-lg hover:bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--danger)] flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </WorkspaceShell>
  );
};

// ============================================================================
// 4. General Tasks, Hobbies & Journaling Workspace
// ============================================================================
export const JournalWorkspace: React.FC<{
  entries: JournalEntry[];
  linkedTask?: TaskItem;
  onAddEntry: (e: JournalEntry, markTaskId?: string) => void;
  onUpdateEntry?: (e: JournalEntry) => void;
  onDeleteEntry?: (id: string) => void;
  onCompleteLinkedTask?: (taskId: string) => void;
  returnRouteLabel?: string;
  onBack: () => void;
}> = ({
  entries,
  linkedTask,
  onAddEntry,
  onUpdateEntry,
  onDeleteEntry,
  onCompleteLinkedTask,
  returnRouteLabel = 'Tasks',
  onBack,
}) => {
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [tag, setTag] = useState<JournalEntry['tag']>('reflection');
  const [searchQ, setSearchQ] = useState('');
  const [filterTag, setFilterTag] = useState<'all' | JournalEntry['tag']>('all');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editContent, setEditContent] = useState('');

  useBackInterceptor(Boolean(editingId), 25, () => {
    setEditingId(null);
    return true;
  });

  const filteredEntries = useMemo(() => {
    const q = searchQ.trim().toLowerCase();
    return [...entries]
      .filter((e) => {
        if (filterTag !== 'all' && e.tag !== filterTag) return false;
        if (q && !e.title.toLowerCase().includes(q) && !e.content.toLowerCase().includes(q)) {
          return false;
        }
        return true;
      })
      .reverse();
  }, [entries, searchQ, filterTag]);

  return (
    <WorkspaceShell
      workspaceType="general"
      appTitle="Hobbies & Journal"
      appSubtitle="Reflection · Skills · Creative Notes"
      accentColor="#94a3b8"
      icon={<NotebookPen className="w-5 h-5" />}
      linkedTask={linkedTask}
      canGoBackInternally={Boolean(editingId)}
      backLabel={editingId ? 'Journal' : returnRouteLabel}
      onCompleteLinkedTask={onCompleteLinkedTask}
      onBack={() => {
        if (editingId) {
          setEditingId(null);
          return;
        }
        onBack();
      }}
    >
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Entry title"
            className="flex-1 min-w-[180px] min-h-[38px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-sm text-[var(--fg)]"
          />
          <OptionSelect<JournalEntry['tag']>
            value={tag}
            title="Journal Category"
            fitContent
            onChange={setTag}
            options={[
              { value: 'reflection', label: 'Reflection' },
              { value: 'hobby', label: 'Hobby' },
              { value: 'skill', label: 'Skill Growth' },
              { value: 'responsibility', label: 'Responsibility' },
            ]}
            triggerClassName="min-h-[38px] px-3 rounded-xl bg-[var(--surface-2)]/60 text-xs"
          />
        </div>
        <textarea
          rows={3}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Write freely without pressure..."
          className="w-full p-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-sm text-[var(--fg)]"
        />
        <button
          type="button"
          onClick={() => {
            if (!content.trim()) return;
            onAddEntry(
              {
                id: makeId('jr'),
                taskId: linkedTask?.id,
                date: todayISO(),
                title: title.trim() || 'Daily reflection',
                content: content.trim(),
                tag,
                createdAt: new Date().toISOString(),
              },
              linkedTask?.id
            );
            setTitle('');
            setContent('');
          }}
          className="min-h-[38px] px-4 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold cursor-pointer"
        >
          Save Entry
        </button>
      </div>

      {entries.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[180px]">
              <Search className="w-4 h-4 text-[var(--muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                placeholder="Search journal entries..."
                className="w-full min-h-[36px] pl-9 pr-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--fg)]"
              />
            </div>
            <OptionSelect<'all' | JournalEntry['tag']>
              value={filterTag}
              title="Filter Tag"
              fitContent
              onChange={setFilterTag}
              options={[
                { value: 'all', label: 'All Tags' },
                { value: 'reflection', label: 'Reflection' },
                { value: 'hobby', label: 'Hobby' },
                { value: 'skill', label: 'Skill Growth' },
                { value: 'responsibility', label: 'Responsibility' },
              ]}
              triggerClassName="min-h-[36px] text-xs"
            />
          </div>

          {filteredEntries.map((e) => (
            <div
              key={e.id}
              className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 space-y-2"
            >
              {editingId === e.id ? (
                <div className="space-y-2">
                  <input
                    type="text"
                    value={editTitle}
                    onChange={(ev) => setEditTitle(ev.target.value)}
                    className="w-full min-h-[38px] px-3 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/60 text-sm text-[var(--fg)]"
                  />
                  <textarea
                    rows={3}
                    value={editContent}
                    onChange={(ev) => setEditContent(ev.target.value)}
                    className="w-full p-3 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/60 text-xs text-[var(--fg)]"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateEntry?.({
                          ...e,
                          title: editTitle.trim() || e.title,
                          content: editContent.trim() || e.content,
                        });
                        setEditingId(null);
                      }}
                      className="min-h-[34px] px-3 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-medium cursor-pointer"
                    >
                      Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="min-h-[34px] px-3 rounded-lg border border-[var(--border)] text-xs text-[var(--muted)] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="flex items-start justify-between gap-2 text-xs text-[var(--muted)]">
                    <div>
                      <span className="font-semibold text-sm text-[var(--fg)]">{e.title}</span>
                      <span className="ml-2">
                        {e.date} · {e.tag}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {onUpdateEntry && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(e.id);
                            setEditTitle(e.title);
                            setEditContent(e.content);
                          }}
                          aria-label="Edit entry"
                          className="min-w-[30px] min-h-[30px] rounded-lg hover:bg-[var(--surface-2)] text-[var(--muted)] flex items-center justify-center cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {onDeleteEntry && (
                        <button
                          type="button"
                          onClick={() => onDeleteEntry(e.id)}
                          aria-label="Delete entry"
                          className="min-w-[30px] min-h-[30px] rounded-lg hover:bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--danger)] flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                  <p className="text-sm text-[var(--muted)] whitespace-pre-wrap">{e.content}</p>
                </>
              )}
            </div>
          ))}
        </div>
      )}
    </WorkspaceShell>
  );
};
