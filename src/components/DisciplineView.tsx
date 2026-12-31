import React, { useMemo, useState } from 'react';
import {
  Activity,
  ArrowLeft,
  HeartPulse,
  Lock,
  PauseCircle,
  PlayCircle,
  Settings2,
  ShieldCheck,
  Sparkles,
  Sun,
} from 'lucide-react';
import { SectionHeader } from './BrandMark';
import type {
  DayContextType,
  DisciplineInterventionMode,
  DisciplineLevel,
  DisciplineState,
  EnergyLevel,
  LevelUpState,
  WorkspaceType,
} from '../types/levelup';
import {
  LEVEL_META,
  buildDailyDisciplineGuidance,
  computeAdaptiveRecommendation,
  getEffectiveDiscipline,
  isDisciplinePaused,
} from '../lib/discipline';
import {
  popTabHistory,
  pushTabHistory,
  useBackInterceptor,
} from '../lib/backNavigation';
import { DoomscrollingPanel } from './discipline/DoomscrollingPanel';
import { MorningRoutinePanel } from './discipline/MorningRoutinePanel';
import { PrivateUrgeControl } from './discipline/PrivateUrgeControl';
import { OptionSelect } from './OptionSelect';
import {
  getNativePauseOverlayStatus,
  isNativeBackgroundAvailable,
  openNativeAccessibilitySettings,
} from '../lib/nativeBackground';

interface DisciplineViewProps {
  state: LevelUpState;
  onUpdateDiscipline: (next: DisciplineState) => void;
  onOpenWorkspace: (ws: WorkspaceType) => void;
  onOpenWellbeing?: () => void;
}

type DisciplineTab = 'overview' | 'focus' | 'routine' | 'urge' | 'settings';

export const DisciplineView: React.FC<DisciplineViewProps> = ({
  state,
  onUpdateDiscipline,
  onOpenWorkspace,
  onOpenWellbeing,
}) => {
  const [tab, setTab] = useState<DisciplineTab>('overview');
  const [tabHistory, setTabHistory] = useState<DisciplineTab[]>(['overview']);
  const [exceptionInput, setExceptionInput] = useState('');
  const [pauseServiceEnabled, setPauseServiceEnabled] = useState(false);

  React.useEffect(() => {
    if (tab !== 'settings') return;
    const refresh = () => {
      void getNativePauseOverlayStatus().then((st) => {
        setPauseServiceEnabled(st.accessibilityEnabled);
      });
    };
    refresh();
    const onVis = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [tab]);

  const navigateTab = (next: DisciplineTab) => {
    setTab(next);
    setTabHistory((prev) => pushTabHistory(prev, next));
  };

  const handleDisciplineBack = (): boolean => {
    const popped = popTabHistory(tabHistory);
    if (popped) {
      setTabHistory(popped.nextStack);
      setTab(popped.target);
      return true;
    }
    if (tab !== 'overview') {
      setTab('overview');
      setTabHistory(['overview']);
      return true;
    }
    return false;
  };

  useBackInterceptor(tab !== 'overview' || tabHistory.length > 1, 10, handleDisciplineBack);

  const discipline = useMemo(() => getEffectiveDiscipline(state.discipline), [state.discipline]);
  const rec = useMemo(() => computeAdaptiveRecommendation(discipline), [discipline]);
  const guidance = useMemo(() => buildDailyDisciplineGuidance(state), [state]);
  const paused = isDisciplinePaused(discipline);

  const setMode = (mode: DisciplineInterventionMode, level?: DisciplineLevel) => {
    onUpdateDiscipline({
      ...discipline,
      interventionMode: mode,
      activeLevel: level ?? discipline.activeLevel,
      pausedUntil: mode === 'paused' ? undefined : discipline.pausedUntil,
      updatedAt: new Date().toISOString(),
    });
  };

  return (
    <div className="space-y-3.5 animate-lu-rise">
      <SectionHeader
        kicker="Self-Control System"
        title="Discipline"
        subtitle="Adaptive self-control, intentional screen use, flexible morning routines, and private recovery tools."
        backButton={
          tab !== 'overview' ? (
            <button
              type="button"
              onClick={() => handleDisciplineBack()}
              aria-label="Back in Discipline"
              className="min-w-[34px] min-h-[34px] rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:bg-[var(--surface-2)] text-[var(--fg)] flex items-center justify-center cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          ) : undefined
        }
        right={
          <div className="flex flex-wrap items-center gap-2">
            {onOpenWellbeing && (
              <button
                type="button"
                onClick={onOpenWellbeing}
                className="min-h-[38px] px-3.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--border-strong)] text-xs font-medium text-[var(--fg)] flex items-center gap-1.5 cursor-pointer"
              >
                <HeartPulse className="w-4 h-4 text-[var(--accent-text)]" />
                <span>Wellbeing Hub</span>
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                onUpdateDiscipline({
                  ...discipline,
                  interventionMode: paused ? 'adaptive' : 'paused',
                  pausedUntil: undefined,
                  updatedAt: new Date().toISOString(),
                })
              }
              className={`min-h-[38px] px-3.5 rounded-lg border text-xs font-medium flex items-center gap-1.5 cursor-pointer ${
                paused
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--fg)]'
              }`}
            >
              {paused ? <PlayCircle className="w-4 h-4" /> : <PauseCircle className="w-4 h-4" />}
              <span>{paused ? 'Resume Guidance' : 'Pause Restrictions'}</span>
            </button>
          </div>
        }
      />

      {/* Sub-Navigation Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {([
          ['overview', 'Overview', Sparkles],
          ['focus', 'Focus & Scrolling', Activity],
          ['routine', 'Morning Routine', Sun],
          ['urge', 'Urge Control', Lock],
          ['settings', 'Preferences', Settings2],
        ] as const).map(([id, label, Icon]) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => navigateTab(id)}
              className={`min-h-[36px] px-3 rounded-xl text-xs font-medium flex items-center gap-1.5 whitespace-nowrap cursor-pointer border transition-colors ${
                active
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--fg)]'
                  : 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--fg)]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: Overview & Adaptive Intelligence */}
      {tab === 'overview' && (
        <div className="space-y-3.5">
          {/* Adaptive Level Card */}
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="text-[11px] uppercase tracking-wider text-[var(--muted)] font-medium">
                  Active Intervention Mode
                </div>
                <div className="font-display text-lg font-semibold text-[var(--fg)] mt-0.5">
                  {paused
                    ? 'Paused (User Override)'
                    : `${discipline.interventionMode === 'adaptive' ? 'Adaptive · ' : ''}Level ${discipline.activeLevel} — ${LEVEL_META[discipline.activeLevel].name}`}
                </div>
                <p className="text-xs text-[var(--muted)] mt-0.5">
                  {LEVEL_META[discipline.activeLevel].tagline}
                </p>
              </div>
              <div className="flex gap-1.5">
                {([1, 2, 3] as DisciplineLevel[]).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => setMode(discipline.interventionMode === 'adaptive' ? 'adaptive' : lvl === 1 ? 'gentle' : lvl === 2 ? 'moderate' : 'strong', lvl)}
                    className={`min-h-[36px] px-3 rounded-xl text-xs font-medium border cursor-pointer ${
                      discipline.activeLevel === lvl
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--fg)]'
                        : 'border-[var(--border)] text-[var(--muted)]'
                    }`}
                  >
                    L{lvl}
                  </button>
                ))}
              </div>
            </div>

            {rec.shouldPromptChange && (
              <div className="rounded-2xl border border-[var(--accent)]/40 bg-[var(--accent-soft)]/50 p-3 flex flex-wrap items-center justify-between gap-2.5">
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold text-[var(--fg)]">
                    Adaptive Suggestion: Level {rec.recommendedLevel} ({LEVEL_META[rec.recommendedLevel].name})
                  </div>
                  <p className="text-[11px] text-[var(--muted)] mt-0.5">{rec.reason}</p>
                  <p className="text-[10px] text-[var(--muted)] mt-1">
                    LEVEL UP never changes your strictness silently—your approval is always required.
                  </p>
                </div>
                <div className="flex gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setMode('adaptive', rec.recommendedLevel)}
                    className="min-h-[36px] px-3 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-medium cursor-pointer"
                  >
                    Apply L{rec.recommendedLevel}
                  </button>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-1">
              <div className="rounded-2xl bg-[var(--surface-2)]/70 p-3">
                <div className="text-[10px] text-[var(--muted)]">Planned Routine</div>
                <div className="font-mono-num text-lg font-bold text-[var(--fg)] mt-0.5">
                  {guidance.completedRoutineCount}/{guidance.plannedRoutineCount}
                </div>
              </div>
              <div className="rounded-2xl bg-[var(--surface-2)]/70 p-3">
                <div className="text-[10px] text-[var(--muted)]">Meaningful Done</div>
                <div className="font-mono-num text-lg font-bold text-emerald-400 mt-0.5">
                  {guidance.meaningfulCompletedCount}
                </div>
              </div>
              <div className="rounded-2xl bg-[var(--surface-2)]/70 p-3">
                <div className="text-[10px] text-[var(--muted)]">Scrolling Today</div>
                <div className="font-mono-num text-lg font-bold text-[var(--fg)] mt-0.5">
                  {guidance.harmfulMinutesToday}m
                </div>
              </div>
              <div className="rounded-2xl bg-[var(--surface-2)]/70 p-3">
                <div className="text-[10px] text-[var(--muted)]">Manhwa (Safe)</div>
                <div className="font-mono-num text-lg font-bold text-cyan-400 mt-0.5">
                  {guidance.safeEntertainmentToday}m
                </div>
              </div>
            </div>
          </div>

          {/* Intelligent Daily Guidance + Context Selector */}
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[var(--fg)]">{guidance.headline}</h3>
                <p className="text-xs text-[var(--muted)] mt-0.5">{guidance.suggestion}</p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onUpdateDiscipline({
                    ...discipline,
                    morningRoutine: { ...discipline.morningRoutine, activeVariant: guidance.suggestedVariant },
                    updatedAt: new Date().toISOString(),
                  });
                  navigateTab('routine');
                }}
                className="min-h-[34px] px-3 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-xs font-medium text-[var(--fg)] cursor-pointer"
              >
                Use {guidance.suggestedVariant} routine
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[var(--border)]">
              <OptionSelect<DayContextType>
                fitContent
                title="Day Type"
                value={discipline.dayContext.dayType}
                options={[
                  { value: 'college', label: 'College Schedule' },
                  { value: 'weekend', label: 'Weekend' },
                  { value: 'holiday', label: 'Holiday' },
                  { value: 'exam', label: 'Exam Day' },
                  { value: 'busy', label: 'Busy / Unexpected' },
                  { value: 'recovery', label: 'Rest & Recovery' },
                ]}
                onChange={(val) =>
                  onUpdateDiscipline({
                    ...discipline,
                    dayContext: { ...discipline.dayContext, dayType: val },
                    updatedAt: new Date().toISOString(),
                  })
                }
                triggerClassName="min-h-[34px] rounded-xl bg-[var(--surface-2)] text-xs"
              />
              <OptionSelect<EnergyLevel>
                fitContent
                title="Energy Level"
                value={discipline.dayContext.energyLevel}
                options={[
                  { value: 'high', label: 'High Energy' },
                  { value: 'medium', label: 'Medium Energy' },
                  { value: 'low', label: 'Low Energy' },
                ]}
                onChange={(val) =>
                  onUpdateDiscipline({
                    ...discipline,
                    dayContext: { ...discipline.dayContext, energyLevel: val },
                    updatedAt: new Date().toISOString(),
                  })
                }
                triggerClassName="min-h-[34px] rounded-xl bg-[var(--surface-2)] text-xs"
              />
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-2.5 min-h-[34px]">
                <span className="text-[11px] text-[var(--muted)] shrink-0">Morning min:</span>
                <input
                  type="number"
                  min={10}
                  max={240}
                  value={discipline.dayContext.availableMorningMin}
                  onChange={(e) => {
                    const raw = Number(e.target.value);
                    if (!Number.isFinite(raw)) return;
                    const clamped = Math.min(240, Math.max(10, Math.round(raw)));
                    onUpdateDiscipline({
                      ...discipline,
                      dayContext: {
                        ...discipline.dayContext,
                        availableMorningMin: clamped,
                      },
                      updatedAt: new Date().toISOString(),
                    });
                  }}
                  onBlur={(e) => {
                    const raw = Number(e.target.value);
                    const clamped = Number.isFinite(raw)
                      ? Math.min(240, Math.max(10, Math.round(raw)))
                      : 30;
                    if (clamped !== discipline.dayContext.availableMorningMin) {
                      onUpdateDiscipline({
                        ...discipline,
                        dayContext: {
                          ...discipline.dayContext,
                          availableMorningMin: clamped,
                        },
                        updatedAt: new Date().toISOString(),
                      });
                    }
                  }}
                  className="w-12 text-center font-mono-num bg-transparent text-xs text-[var(--fg)] focus:outline-none"
                />
              </div>
            </div>

            <div className="text-[11px] text-[var(--muted)] flex flex-wrap gap-x-4 gap-y-1">
              <span>Unplanned progress today: {guidance.unplannedActivityCount}</span>
              <span>Rest/calm logged: {guidance.restLogged ? 'Yes' : 'Not yet'}</span>
              <span>7d focus sessions: {rec.completedFocus7d}</span>
              <span>7d routine days: {rec.routineConsistencyDays7d}</span>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Doomscrolling & Focus */}
      {tab === 'focus' && (
        <DoomscrollingPanel
          discipline={discipline}
          onUpdate={onUpdateDiscipline}
          onSwitchWorkspace={onOpenWorkspace}
        />
      )}

      {/* TAB 3: Flexible Morning Routine */}
      {tab === 'routine' && (
        <MorningRoutinePanel
          discipline={discipline}
          onUpdate={onUpdateDiscipline}
          onOpenReading={() => onOpenWorkspace('reading')}
        />
      )}

      {/* TAB 4: Isolated Encrypted Private Urge Control */}
      {tab === 'urge' && <PrivateUrgeControl />}

      {/* TAB 5: Controls, Notifications & Native Android Permissions */}
      {tab === 'settings' && (
        <div className="space-y-3">
          {/* Intervention Mode Controls */}
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-3">
            <h3 className="text-sm font-semibold text-[var(--fg)]">Adaptive Strictness &amp; Mode</h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {([
                ['adaptive', 'Adaptive'],
                ['gentle', 'Level 1 Gentle'],
                ['moderate', 'Level 2 Moderate'],
                ['strong', 'Level 3 Strong'],
              ] as const).map(([m, label]) => (
                <button
                  key={m}
                  type="button"
                  onClick={() =>
                    setMode(m, m === 'gentle' ? 1 : m === 'moderate' ? 2 : m === 'strong' ? 3 : discipline.activeLevel)
                  }
                  className={`min-h-[40px] px-3 rounded-xl border text-xs font-medium cursor-pointer ${
                    discipline.interventionMode === m
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--fg)]'
                      : 'border-[var(--border)] text-[var(--muted)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <label className="flex items-center justify-between gap-3 text-xs text-[var(--fg)] cursor-pointer">
              <span>Allow Adaptive recommendations (never changes settings silently)</span>
              <input
                type="checkbox"
                checked={discipline.adaptiveEnabled}
                onChange={(e) =>
                  onUpdateDiscipline({
                    ...discipline,
                    adaptiveEnabled: e.target.checked,
                    updatedAt: new Date().toISOString(),
                  })
                }
                className="accent-[var(--accent)] w-4 h-4"
              />
            </label>

            <div>
              <label className="text-[11px] text-[var(--muted)] block mb-1">
                Intentional Interruption Prompt
              </label>
              <input
                type="text"
                value={discipline.interruptionMessage}
                onChange={(e) =>
                  onUpdateDiscipline({
                    ...discipline,
                    interruptionMessage: e.target.value,
                    updatedAt: new Date().toISOString(),
                  })
                }
                className="w-full min-h-[40px] rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs text-[var(--fg)]"
              />
            </div>

            <div>
              <label className="text-[11px] text-[var(--muted)] block mb-1">Exceptions</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={exceptionInput}
                  onChange={(e) => setExceptionInput(e.target.value)}
                  placeholder="e.g. College WhatsApp group, Manhwa weekends"
                  className="flex-1 min-h-[38px] rounded-xl border border-[var(--border)] bg-[var(--surface-2)] px-3 text-xs text-[var(--fg)]"
                />
                <button
                  type="button"
                  onClick={() => {
                    const v = exceptionInput.trim();
                    if (!v) return;
                    onUpdateDiscipline({
                      ...discipline,
                      exceptions: Array.from(new Set([...discipline.exceptions, v])),
                      updatedAt: new Date().toISOString(),
                    });
                    setExceptionInput('');
                  }}
                  className="px-3.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-xs font-medium text-[var(--fg)] cursor-pointer"
                >
                  Add
                </button>
              </div>
              {discipline.exceptions.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {discipline.exceptions.map((ex) => (
                    <button
                      key={ex}
                      type="button"
                      onClick={() =>
                        onUpdateDiscipline({
                          ...discipline,
                          exceptions: discipline.exceptions.filter((x) => x !== ex),
                          updatedAt: new Date().toISOString(),
                        })
                      }
                      className="px-2.5 py-1 rounded-lg bg-[var(--surface-2)] text-[11px] text-[var(--fg)] cursor-pointer"
                    >
                      {ex} ×
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Notification Toggles */}
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-2">
            <h3 className="text-sm font-semibold text-[var(--fg)]">Discipline Notification Triggers</h3>
            <p className="text-[11px] text-[var(--muted)]">
              Integrated with Settings → Notifications → Notification Intelligence (respects quiet hours, DND &amp; daily caps).
            </p>
            {([
              ['morningReading', 'Morning reading reminders'],
              ['workoutReminder', 'Movement / workout reminders'],
              ['focusReminder', 'Focus session reminders'],
              ['doomscrollIntervention', 'Doomscrolling check-in observations'],
              ['urgeReminder', 'Optional evening check-in (privacy-safe generic text only)'],
              ['consistencyRecognition', 'Positive consistency recognition'],
              ['weeklySummary', 'Weekly discipline summary'],
            ] as const).map(([key, label]) => (
              <label key={key} className="flex items-center justify-between gap-3 text-xs text-[var(--fg)] py-1 cursor-pointer">
                <span>{label}</span>
                <input
                  type="checkbox"
                  checked={discipline.notificationPrefs[key]}
                  onChange={(e) =>
                    onUpdateDiscipline({
                      ...discipline,
                      notificationPrefs: {
                        ...discipline.notificationPrefs,
                        [key]: e.target.checked,
                      },
                      updatedAt: new Date().toISOString(),
                    })
                  }
                  className="accent-[var(--accent)] w-4 h-4"
                />
              </label>
            ))}
          </div>

          {/* Optional Pause Screen (Android Accessibility) */}
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-3 text-xs">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[var(--fg)]">Optional Pause Screen</h3>
                <p className="text-[11px] text-[var(--muted)] mt-0.5 leading-relaxed">
                  Show a calm breathing countdown before tracked distraction apps open. Strictly opt-in and checks only the app package name—never reads messages, screen text, or keystrokes.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 cursor-pointer shrink-0 pt-0.5">
                <input
                  type="checkbox"
                  checked={Boolean(discipline.pauseOverlayEnabled)}
                  onChange={(e) =>
                    onUpdateDiscipline({
                      ...discipline,
                      pauseOverlayEnabled: e.target.checked,
                      updatedAt: new Date().toISOString(),
                    })
                  }
                  className="accent-[var(--accent)] w-4 h-4"
                />
                <span className="text-[var(--fg)] font-medium">
                  {discipline.pauseOverlayEnabled ? 'On' : 'Off'}
                </span>
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--border)]">
              <div className="flex items-center gap-2">
                <span className="text-[var(--muted)]">Breathing delay</span>
                <OptionSelect<string>
                  fitContent
                  value={String(discipline.pauseOverlaySeconds || 10)}
                  title="Pause Delay"
                  onChange={(val) =>
                    onUpdateDiscipline({
                      ...discipline,
                      pauseOverlaySeconds: Number(val) || 10,
                      updatedAt: new Date().toISOString(),
                    })
                  }
                  options={[
                    { value: '5', label: '5 sec' },
                    { value: '10', label: '10 sec' },
                    { value: '15', label: '15 sec' },
                    { value: '20', label: '20 sec' },
                  ]}
                  triggerClassName="min-h-[34px] px-2.5 bg-[var(--surface-2)] text-xs"
                />
              </div>

              {isNativeBackgroundAvailable() ? (
                <button
                  type="button"
                  onClick={() => void openNativeAccessibilitySettings()}
                  className="min-h-[36px] px-3 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] text-[var(--fg)] text-xs font-medium cursor-pointer"
                >
                  {pauseServiceEnabled ? 'Accessibility Active' : 'Enable Accessibility'}
                </button>
              ) : (
                <span className="text-[11px] text-[var(--muted)]">Available on Android APK</span>
              )}
            </div>
          </div>

          {/* Clear Device Controls & Privacy Summary */}
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-2 text-xs text-[var(--muted)] leading-relaxed">
            <h3 className="text-sm font-semibold text-[var(--fg)]">How Discipline Controls Work</h3>
            <p>
              All routine tools, focus timers, check-ins, and urge-control features work directly
              inside LEVEL UP. To protect your privacy, LEVEL UP never reads keystrokes, messages,
              or other apps&apos; content.
            </p>
            <ul className="list-disc pl-5 space-y-1">
              <li>
                <strong className="text-[var(--fg)]">Background Alerts:</strong> When Usage Access
                is granted, LEVEL UP checks tracked distraction apps every ~2 minutes and sends
                heads-up alerts if daily limits or focus windows are crossed.
              </li>
              <li>
                <strong className="text-[var(--fg)]">Battery &amp; Reminders:</strong> Allow
                Notifications and unrestricted battery usage under{' '}
                <strong className="text-[var(--fg)]">Settings → Permissions &amp; Privacy</strong>{' '}
                for instant background checks.
              </li>
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};
