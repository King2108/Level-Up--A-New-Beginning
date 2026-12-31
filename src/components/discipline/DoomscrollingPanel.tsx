import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BookOpen,
  Pause,
  Play,
  Plus,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  AppUsageLog,
  DisciplineState,
  DistractionAppCategory,
  DistractionAppRule,
  EnergyLevel,
  FocusSessionRecord,
  MainRoute,
  WorkspaceType,
} from '../../types/levelup';
import { addDaysToKey } from '../../lib/streak';
import { makeId, todayISO } from '../../lib/storage';
import { useBackInterceptor } from '../../lib/backNavigation';
import { OptionSelect } from '../OptionSelect';

interface DoomscrollingPanelProps {
  discipline: DisciplineState;
  onUpdate: (next: DisciplineState) => void;
  onSwitchWorkspace?: (ws: WorkspaceType) => void;
  onNavigate?: (route: MainRoute) => void;
}

const APP_CATEGORIES: { id: DistractionAppCategory; label: string; safeDefault?: boolean }[] = [
  { id: 'social', label: 'Social Media' },
  { id: 'video', label: 'Short Video / Feeds' },
  { id: 'gaming', label: 'Gaming' },
  { id: 'news', label: 'News / Forums' },
  { id: 'manhwa', label: 'Manhwa Reading (Safe Entertainment)', safeDefault: true },
  { id: 'other', label: 'Other' },
];

export const DoomscrollingPanel: React.FC<DoomscrollingPanelProps> = ({
  discipline,
  onUpdate,
  onSwitchWorkspace,
}) => {
  const today = todayISO();
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState<DistractionAppCategory>('social');
  const [newLimit, setNewLimit] = useState(30);
  const [logAppId, setLogAppId] = useState(discipline.trackedApps[0]?.id || '');
  const [logMin, setLogMin] = useState(15);
  const [logOpens, setLogOpens] = useState(3);

  // Active intentionality check-in modal
  const [promptApp, setPromptApp] = useState<DistractionAppRule | null>(null);
  const [overrideReason, setOverrideReason] = useState('');

  // Focus Session Timer
  const [focusLabel, setFocusLabel] = useState('Deep Study / Reading');
  const [focusTargetMin, setFocusTargetMin] = useState(25);
  const [focusEnergy, setFocusEnergy] = useState<EnergyLevel>(discipline.dayContext.energyLevel);
  const [focusRunning, setFocusRunning] = useState(false);
  const [focusLeftSec, setFocusLeftSec] = useState(25 * 60);
  const [focusStartedAt, setFocusStartedAt] = useState<string | null>(null);

  useBackInterceptor(Boolean(promptApp), 58, () => {
    setPromptApp(null);
    return true;
  });

  useEffect(() => {
    if (discipline.trackedApps.length === 0) {
      if (logAppId !== '') setLogAppId('');
      return;
    }
    if (!discipline.trackedApps.some((a) => a.id === logAppId)) {
      setLogAppId(discipline.trackedApps[0].id);
    }
  }, [discipline.trackedApps, logAppId]);

  useEffect(() => {
    if (!focusRunning) return;
    const id = window.setInterval(() => {
      setFocusLeftSec((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [focusRunning]);

  useEffect(() => {
    if (!focusRunning || focusLeftSec !== 0) return;
    setFocusRunning(false);
    const rec: FocusSessionRecord = {
      id: makeId('foc'),
      label: focusLabel.trim() || 'Focus Session',
      targetMinutes: focusTargetMin,
      actualMinutes: focusTargetMin,
      completed: true,
      energyLevel: focusEnergy,
      distractionsAvoided: 0,
      startedAt: focusStartedAt || new Date().toISOString(),
      endedAt: new Date().toISOString(),
    };
    onUpdate({
      ...discipline,
      focusSessions: [rec, ...discipline.focusSessions],
      updatedAt: new Date().toISOString(),
    });
    setFocusStartedAt(null);
    setFocusLeftSec(focusTargetMin * 60);
  }, [focusRunning, focusLeftSec, focusLabel, focusTargetMin, focusEnergy, focusStartedAt, discipline, onUpdate]);

  const weekTrend = useMemo(() => {
    const appMap = new Map(discipline.trackedApps.map((a) => [a.id, a]));
    const days: { date: string; label: string; harmful: number; safe: number }[] = [];
    for (let i = 6; i >= 0; i--) {
      const date = addDaysToKey(today, -i);
      let harmful = 0;
      let safe = 0;
      for (const l of discipline.appUsageLogs.filter((x) => x.date === date)) {
        const rule = appMap.get(l.appId);
        if (!rule || rule.isEntertainmentSafe || rule.category === 'manhwa') {
          safe += l.minutes;
        } else {
          harmful += l.minutes;
        }
      }
      const [y, m, d] = date.split('-').map(Number);
      days.push({
        date,
        label: new Date(y, m - 1, d, 12, 0, 0).toLocaleDateString('en-US', { weekday: 'narrow' }),
        harmful,
        safe,
      });
    }
    return days;
  }, [discipline.trackedApps, discipline.appUsageLogs, today]);

  const maxBar = Math.max(30, ...weekTrend.map((d) => d.harmful));

  const handleAddApp = (e: React.FormEvent) => {
    e.preventDefault();
    const name = newName.trim();
    if (!name) return;
    const isSafe = newCategory === 'manhwa';
    const rule: DistractionAppRule = {
      id: makeId('app'),
      name,
      category: newCategory,
      dailyLimitMin: Math.max(0, newLimit),
      restrictedWindows: [],
      interventionEnabled: !isSafe,
      isEntertainmentSafe: isSafe,
      reopenAlertThreshold: 6,
    };
    onUpdate({
      ...discipline,
      trackedApps: [...discipline.trackedApps, rule],
      updatedAt: new Date().toISOString(),
    });
    setNewName('');
    setLogAppId(rule.id);
  };

  const handleLogUsage = (e: React.FormEvent) => {
    e.preventDefault();
    const app = discipline.trackedApps.find((a) => a.id === logAppId);
    if (!app) return;
    const existing = discipline.appUsageLogs.find((l) => l.appId === app.id && l.date === today);
    let nextLogs: AppUsageLog[];
    if (existing) {
      nextLogs = discipline.appUsageLogs.map((l) =>
        l.id === existing.id
          ? {
              ...l,
              minutes: l.minutes + Math.max(0, logMin),
              openCount: l.openCount + Math.max(0, logOpens),
              updatedAt: new Date().toISOString(),
            }
          : l
      );
    } else {
      nextLogs = [
        {
          id: makeId('ul'),
          appId: app.id,
          date: today,
          minutes: Math.max(0, logMin),
          openCount: Math.max(0, logOpens),
          interruptedCount: 0,
          choseAlternativeCount: 0,
          continuedCount: 0,
          source: 'manual',
          updatedAt: new Date().toISOString(),
        },
        ...discipline.appUsageLogs,
      ];
    }
    const nextState: DisciplineState = {
      ...discipline,
      appUsageLogs: nextLogs,
      updatedAt: new Date().toISOString(),
    };
    onUpdate(nextState);

    const updatedLog = nextLogs.find((l) => l.appId === app.id && l.date === today);
    if (
      updatedLog &&
      !app.isEntertainmentSafe &&
      app.category !== 'manhwa' &&
      app.interventionEnabled &&
      ((app.dailyLimitMin > 0 && updatedLog.minutes >= app.dailyLimitMin) ||
        updatedLog.openCount >= app.reopenAlertThreshold)
    ) {
      setPromptApp(app);
    }
  };

  const recordInterruptionChoice = (
    app: DistractionAppRule,
    choice: 'continue' | 'close' | 'focus' | 'switch',
    ws?: WorkspaceType
  ) => {
    const existing = discipline.appUsageLogs.find((l) => l.appId === app.id && l.date === today);
    const nextLogs = existing
      ? discipline.appUsageLogs.map((l) =>
          l.id === existing.id
            ? {
                ...l,
                interruptedCount: l.interruptedCount + 1,
                choseAlternativeCount:
                  choice === 'switch' || choice === 'focus' || choice === 'close'
                    ? l.choseAlternativeCount + 1
                    : l.choseAlternativeCount,
                continuedCount: choice === 'continue' ? l.continuedCount + 1 : l.continuedCount,
                updatedAt: new Date().toISOString(),
              }
            : l
        )
      : discipline.appUsageLogs;

    const nextOverrides =
      choice === 'continue'
        ? [
            {
              id: makeId('ov'),
              date: today,
              appId: app.id,
              reason: overrideReason.trim() || 'Intentional continuation',
              durationMin: 10,
              createdAt: new Date().toISOString(),
            },
            ...discipline.overrideLogs,
          ]
        : discipline.overrideLogs;

    onUpdate({
      ...discipline,
      appUsageLogs: nextLogs,
      overrideLogs: nextOverrides,
      updatedAt: new Date().toISOString(),
    });
    setOverrideReason('');
    setPromptApp(null);

    if (choice === 'focus') {
      setFocusLabel(`Reset from ${app.name}`);
      setFocusLeftSec(focusTargetMin * 60);
      setFocusStartedAt(new Date().toISOString());
      setFocusRunning(true);
    } else if (choice === 'switch' && ws && onSwitchWorkspace) {
      onSwitchWorkspace(ws);
    }
  };

  const mm = String(Math.floor(focusLeftSec / 60)).padStart(2, '0');
  const ss = String(focusLeftSec % 60).padStart(2, '0');

  return (
    <div className="space-y-3.5">
      {/* Live Focus Session Timer */}
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-semibold text-[var(--fg)]">Focus Session</h3>
            <p className="text-xs text-[var(--muted)]">
              Run a calm, intentional focus block suited to your current energy.
            </p>
          </div>
          <div className="font-mono-num text-2xl sm:text-3xl font-bold text-[var(--fg)]">
            {mm}:{ss}
          </div>
        </div>

        <div className="mt-3 flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={focusLabel}
            onChange={(e) => setFocusLabel(e.target.value)}
            disabled={focusRunning}
            placeholder="Focus objective"
            className="flex-1 min-h-[36px] rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs text-[var(--fg)]"
          />
          <div className={focusRunning ? 'pointer-events-none opacity-60 shrink-0' : 'shrink-0'}>
            <OptionSelect<EnergyLevel>
              fitContent
              title="Focus Energy Level"
              value={focusEnergy}
              options={[
                { value: 'low', label: 'Low Energy' },
                { value: 'medium', label: 'Medium Energy' },
                { value: 'high', label: 'High Energy' },
              ]}
              onChange={(val) => setFocusEnergy(val)}
              triggerClassName="min-h-[36px] rounded-xl bg-[var(--surface-2)] text-xs"
            />
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          {[15, 25, 45, 60].map((m) => (
            <button
              key={m}
              type="button"
              disabled={focusRunning}
              onClick={() => {
                setFocusTargetMin(m);
                setFocusLeftSec(m * 60);
              }}
              className={`px-3 py-1.5 rounded-lg text-xs border cursor-pointer disabled:opacity-50 ${
                focusTargetMin === m
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--fg)]'
                  : 'border-[var(--border)] text-[var(--muted)]'
              }`}
            >
              {m}m
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              if (!focusRunning && !focusStartedAt) {
                setFocusStartedAt(new Date().toISOString());
              }
              setFocusRunning((r) => !r);
            }}
            className="ml-auto min-h-[40px] px-4 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-medium flex items-center gap-1.5 cursor-pointer"
          >
            {focusRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{focusRunning ? 'Pause' : 'Start Focus'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setFocusRunning(false);
              setFocusStartedAt(null);
              setFocusLeftSec(focusTargetMin * 60);
            }}
            aria-label="Reset focus timer"
            className="min-w-[40px] min-h-[40px] rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted)] flex items-center justify-center cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* 7-Day Scrolling vs Safe Entertainment Trend */}
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <div>
            <h3 className="text-sm font-semibold text-[var(--fg)]">7-Day Distraction Trend</h3>
            <p className="text-[11px] text-[var(--muted)]">
              Manhwa Reading is tracked separately as safe entertainment—never counted as doomscrolling.
            </p>
          </div>
          <span className="text-[11px] text-[var(--muted)] font-mono-num">
            {discipline.focusSessions.length} focus session(s) logged
          </span>
        </div>
        <div className="grid grid-cols-7 gap-2 items-end h-28 pt-2">
          {weekTrend.map((day) => {
            const pct = Math.min(100, Math.round((day.harmful / maxBar) * 100));
            return (
              <div key={day.date} className="flex flex-col items-center gap-1.5 h-full justify-end">
                <div className="text-[10px] font-mono-num text-[var(--muted)]">
                  {day.harmful > 0 ? `${day.harmful}m` : '–'}
                </div>
                <div className="w-full max-w-[28px] h-16 rounded-lg bg-[var(--surface-2)] flex items-end overflow-hidden">
                  <div
                    className="w-full rounded-lg bg-[var(--accent)] transition-all"
                    style={{ height: `${day.harmful > 0 ? Math.max(8, pct) : 0}%` }}
                  />
                </div>
                <span className="text-[10px] text-[var(--muted)]">{day.label}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Tracked Apps + Usage Logger */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-2.5">
          <h3 className="text-sm font-semibold text-[var(--fg)]">Tracked Apps &amp; Limits</h3>
          <div className="space-y-2">
            {discipline.trackedApps.map((app) => {
              const todayLog = discipline.appUsageLogs.find(
                (l) => l.appId === app.id && l.date === today
              );
              const mins = todayLog?.minutes || 0;
              const opens = todayLog?.openCount || 0;
              const isSafe = app.isEntertainmentSafe || app.category === 'manhwa';
              return (
                <div
                  key={app.id}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/50 p-2.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-[var(--fg)] truncate">{app.name}</span>
                      {isSafe && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 shrink-0">
                          Safe Entertainment
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[var(--muted)] mt-0.5 font-mono-num">
                      Today: {mins}m{app.dailyLimitMin > 0 ? ` / ${app.dailyLimitMin}m limit` : ''} · {opens} opens
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {!isSafe && (
                      <button
                        type="button"
                        onClick={() => setPromptApp(app)}
                        className="px-2.5 py-1.5 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] text-[11px] font-medium cursor-pointer"
                      >
                        Check-In
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        onUpdate({
                          ...discipline,
                          trackedApps: discipline.trackedApps.filter((a) => a.id !== app.id),
                          updatedAt: new Date().toISOString(),
                        })
                      }
                      aria-label={`Remove ${app.name}`}
                      className="min-w-[32px] min-h-[32px] rounded-lg hover:bg-[var(--surface)] text-[var(--muted)] flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          <form onSubmit={handleAddApp} className="pt-2 border-t border-[var(--border)] space-y-2">
            <div className="text-[11px] font-medium text-[var(--muted)]">Add App or Category</div>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. X / Twitter"
                className="flex-1 min-h-[36px] rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs text-[var(--fg)]"
              />
              <div className="flex items-center gap-2 shrink-0">
                <OptionSelect<DistractionAppCategory>
                  fitContent
                  title="App Category"
                  value={newCategory}
                  options={APP_CATEGORIES.map((c) => ({ value: c.id, label: c.label }))}
                  onChange={(val) => setNewCategory(val)}
                  triggerClassName="min-h-[36px] rounded-xl bg-[var(--surface-2)] text-xs"
                />
                <input
                  type="number"
                  min={0}
                  value={newLimit}
                  onChange={(e) => setNewLimit(Number(e.target.value))}
                  placeholder="Min"
                  aria-label="Daily limit minutes"
                  className="w-20 min-h-[36px] text-center font-mono-num rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-2 text-xs text-[var(--fg)]"
                />
              </div>
            </div>
            <button
              type="submit"
              className="min-h-[34px] px-3.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-xs font-medium text-[var(--fg)] flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Add Rule
            </button>
          </form>
        </div>

        <form
          onSubmit={handleLogUsage}
          className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-2.5"
        >
          <h3 className="text-sm font-semibold text-[var(--fg)]">Log Usage Check-In</h3>
          <p className="text-[11px] text-[var(--muted)] leading-relaxed">
            Log your screen-time check-ins here to unlock adaptive suggestions and intentional
            pause prompts. LEVEL UP does not read other apps&apos; usage automatically in this
            version.
          </p>
          <div>
            <label className="text-[11px] text-[var(--muted)] block mb-1">App / Category</label>
            <OptionSelect
              title="App / Category"
              value={logAppId}
              options={discipline.trackedApps.map((a) => ({ value: a.id, label: a.name }))}
              onChange={(val) => setLogAppId(val)}
              triggerClassName="min-h-[36px] rounded-xl bg-[var(--surface-2)] text-xs"
            />
          </div>
          <div className="flex flex-wrap items-end gap-2.5">
            <div>
              <label className="text-[11px] text-[var(--muted)] block mb-1">Minutes</label>
              <input
                type="number"
                min={0}
                value={logMin}
                onChange={(e) => setLogMin(Number(e.target.value))}
                className="w-24 min-h-[36px] text-center font-mono-num rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-2.5 text-xs text-[var(--fg)]"
              />
            </div>
            <div>
              <label className="text-[11px] text-[var(--muted)] block mb-1">Opens</label>
              <input
                type="number"
                min={0}
                value={logOpens}
                onChange={(e) => setLogOpens(Number(e.target.value))}
                className="w-24 min-h-[36px] text-center font-mono-num rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-2.5 text-xs text-[var(--fg)]"
              />
            </div>
            <button
              type="submit"
              className="flex-1 min-w-[140px] min-h-[36px] px-4 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-medium cursor-pointer"
            >
              Record Usage
            </button>
          </div>
        </form>
      </div>

      {/* Intentional Interruption Modal */}
      {promptApp &&
        createPortal(
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`Pause before ${promptApp.name}`}
            onClick={() => setPromptApp(null)}
            className="fixed inset-0 z-[60] bg-black/65 backdrop-blur-sm flex items-center justify-center px-4 pt-[max(1rem,env(safe-area-inset-top,0px))] pb-[max(1rem,env(safe-area-inset-bottom,0px))]"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md max-h-[calc(100dvh-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px)-2rem)] overflow-y-auto overscroll-contain rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 shadow-2xl space-y-3.5"
            >
            <div className="w-11 h-11 rounded-2xl bg-amber-500/15 text-amber-400 flex items-center justify-center">
              <ShieldAlert className="w-5 h-5" />
            </div>
            <div>
              <div className="text-xs font-medium text-[var(--muted)] uppercase tracking-wider">
                Pause before {promptApp.name}
              </div>
              <h3 className="font-display text-lg font-semibold text-[var(--fg)] mt-1 leading-snug">
                {promptApp.customMessage || discipline.interruptionMessage}
              </h3>
            </div>

            {discipline.activeLevel >= 3 && (
              <div>
                <label className="text-[11px] text-[var(--muted)] block mb-1">
                  Strong mode check: brief reason if continuing
                </label>
                <input
                  type="text"
                  value={overrideReason}
                  onChange={(e) => setOverrideReason(e.target.value)}
                  placeholder="e.g. Checking one specific message"
                  className="w-full min-h-[38px] rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs text-[var(--fg)]"
                />
              </div>
            )}

            <div className="grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={() => recordInterruptionChoice(promptApp, 'focus')}
                className="min-h-[42px] rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" /> Start Focus Session Instead
              </button>
              <button
                type="button"
                onClick={() => recordInterruptionChoice(promptApp, 'switch', 'reading')}
                className="min-h-[42px] rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-[var(--fg)] text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5" /> Switch to Reading
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => recordInterruptionChoice(promptApp, 'close')}
                  className="min-h-[40px] rounded-xl border border-emerald-500/35 bg-emerald-500/10 text-emerald-300 text-xs font-medium cursor-pointer"
                >
                  Close / Step Away
                </button>
                <button
                  type="button"
                  onClick={() => recordInterruptionChoice(promptApp, 'continue')}
                  className="min-h-[40px] rounded-xl border border-[var(--border)] text-[var(--muted)] text-xs cursor-pointer"
                >
                  Continue
                </button>
              </div>
            </div>
          </div>
        </div>,
          document.body
        )}
    </div>
  );
};
