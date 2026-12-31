import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Award,
  BookOpen,
  Calendar,
  Check,
  Clock,
  Coffee,
  Flame,
  GraduationCap,
  Minus,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Search,
  Share2,
  Sparkles,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import type {
  BookReadingSession,
  BookRecord,
  GateMockTest,
  GateTopic,
  StudyRecord,
  TaskItem,
} from '../../types/levelup';
import { makeId, todayISO } from '../../lib/storage';
import { playRestCompleteBeep, vibratePattern } from '../../lib/sound';
import {
  clearWorkspaceDraft,
  loadWorkspaceDraft,
  saveWorkspaceDraft,
  type ReadingDraft,
  type StudyDraft,
} from '../../lib/workspaceDrafts';
import {
  getOfflineReadingRecommendation,
  getOfflineStudyRecommendation,
} from '../../lib/recommendations';
import {
  popTabHistory,
  pushTabHistory,
  useBackInterceptor,
} from '../../lib/backNavigation';
import { OptionSelect } from '../OptionSelect';
import { WorkspaceShell } from './WorkspaceShell';

function formatTimer(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  return h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
    : `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

const DEFAULT_BTECH_SUBJECTS = [
  'Engineering Mathematics',
  'Data Structures & Algorithms',
  'Operating Systems',
  'Database Management Systems',
  'Computer Networks',
  'Digital Logic',
];

// ============================================================================
// 1. BTech Academic Study Workspace
// ============================================================================
export const StudyWorkspace: React.FC<{
  records: StudyRecord[];
  linkedTask?: TaskItem;
  onAddRecord: (rec: StudyRecord, markTaskId?: string) => void;
  onUpdateRecord?: (rec: StudyRecord) => void;
  onDeleteRecord?: (id: string) => void;
  onStartLinkedTask?: (taskId: string) => void;
  onCompleteLinkedTask?: (taskId: string) => void;
  onAbandonLinkedTask?: (taskId: string) => void;
  onOpenCardStudio: (rec: StudyRecord) => void;
  returnRouteLabel?: string;
  onBack: () => void;
}> = ({
  records,
  linkedTask,
  onAddRecord,
  onUpdateRecord,
  onDeleteRecord,
  onStartLinkedTask,
  onCompleteLinkedTask,
  onAbandonLinkedTask,
  onOpenCardStudio,
  returnRouteLabel = 'Tasks',
  onBack,
}) => {
  const initialDraft = useMemo(() => loadWorkspaceDraft<StudyDraft>('study'), []);
  const [tab, setTab] = useState<'focus' | 'insights'>('focus');
  const [tabHistory, setTabHistory] = useState<('focus' | 'insights')[]>(['focus']);
  const [completedStudySummary, setCompletedStudySummary] = useState<StudyRecord | null>(null);

  const [subject, setSubject] = useState(
    () => initialDraft?.subject || 'Engineering Mathematics'
  );
  const [topic, setTopic] = useState(() => initialDraft?.topic || linkedTask?.title || '');
  const [kind, setKind] = useState<StudyRecord['kind']>(
    () => initialDraft?.kind || 'revision'
  );
  const [notes, setNotes] = useState(() => initialDraft?.notes || '');
  const [manualMinStr, setManualMinStr] = useState('45');

  const [mode, setMode] = useState<'open' | 'pomodoro'>(() => initialDraft?.mode || 'open');
  const [phase, setPhase] = useState<'focus' | 'break'>(() => initialDraft?.phase || 'focus');
  const [focusTargetMin, setFocusTargetMin] = useState(() => initialDraft?.focusTargetMin || 25);
  const [breakTargetMin, setBreakTargetMin] = useState(() => initialDraft?.breakTargetMin || 5);
  const [focusTotalSec, setFocusTotalSec] = useState(() => initialDraft?.focusTotalSec || 0);
  const [breakTotalSec, setBreakTotalSec] = useState(() => initialDraft?.breakTotalSec || 0);
  const [cyclesCompleted, setCyclesCompleted] = useState(() => initialDraft?.cyclesCompleted || 0);

  const [timerSec, setTimerSec] = useState(() => {
    if (!initialDraft) return 0;
    if (initialDraft.running && initialDraft.lastTickAt) {
      const delta = Math.max(0, Math.floor((Date.now() - initialDraft.lastTickAt) / 1000));
      return initialDraft.timerSec + Math.min(delta, 7200);
    }
    return initialDraft.timerSec;
  });
  const [running, setRunning] = useState(() => Boolean(initialDraft?.running));

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTopic, setEditTopic] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [banner, setBanner] = useState('');

  // Timer tick with Pomodoro phase transition alerts
  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setTimerSec((prev) => {
        const next = prev + 1;
        if (phase === 'focus') {
          setFocusTotalSec((f) => f + 1);
          if (mode === 'pomodoro' && next >= focusTargetMin * 60) {
            playRestCompleteBeep();
            vibratePattern([180, 90, 180]);
            setCyclesCompleted((c) => c + 1);
            setPhase('break');
            setBanner(`Focus block done! ${breakTargetMin}m break started.`);
            return 0;
          }
        } else {
          setBreakTotalSec((b) => b + 1);
          if (mode === 'pomodoro' && next >= breakTargetMin * 60) {
            playRestCompleteBeep();
            vibratePattern([180, 90, 180]);
            setPhase('focus');
            setBanner('Break finished — ready for next focus block.');
            return 0;
          }
        }
        return next;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running, mode, phase, focusTargetMin, breakTargetMin]);

  // Persist StudyDraft while focus session has progress
  useEffect(() => {
    if (!running && focusTotalSec === 0 && timerSec === 0) return;
    const draft: StudyDraft = {
      subject,
      topic,
      kind,
      notes,
      mode,
      phase,
      focusTargetMin,
      breakTargetMin,
      timerSec,
      focusTotalSec,
      breakTotalSec,
      cyclesCompleted,
      running,
      lastTickAt: Date.now(),
      linkedTaskId: linkedTask?.id,
      updatedAt: new Date().toISOString(),
    };
    saveWorkspaceDraft('study', draft);
  }, [
    running,
    subject,
    topic,
    kind,
    notes,
    mode,
    phase,
    focusTargetMin,
    breakTargetMin,
    timerSec,
    focusTotalSec,
    breakTotalSec,
    cyclesCompleted,
    linkedTask?.id,
  ]);

  const subjectPresets = useMemo(() => {
    const fromHistory = Array.from(new Set(records.map((r) => r.subject).filter(Boolean)));
    return Array.from(new Set([...fromHistory, ...DEFAULT_BTECH_SUBJECTS])).slice(0, 8);
  }, [records]);

  const subjectSummary = useMemo(() => {
    const map = new Map<string, { minutes: number; count: number }>();
    for (const r of records) {
      const cur = map.get(r.subject) || { minutes: 0, count: 0 };
      cur.minutes += r.durationMin || 0;
      cur.count += 1;
      map.set(r.subject, cur);
    }
    return Array.from(map.entries())
      .map(([name, val]) => ({ name, ...val }))
      .sort((a, b) => b.minutes - a.minutes);
  }, [records]);

  const totalStudyMinutes = useMemo(
    () => records.reduce((s, r) => s + (r.durationMin || 0), 0),
    [records]
  );

  const resetTimer = () => {
    clearWorkspaceDraft('study');
    setRunning(false);
    setTimerSec(0);
    setFocusTotalSec(0);
    setBreakTotalSec(0);
    setCyclesCompleted(0);
    setPhase('focus');
  };

  const handleSave = (completeLinked = true) => {
    if (!subject.trim()) return;
    const activeFocusMin = Math.round(focusTotalSec / 60);
    const parsedManual = parseInt(manualMinStr, 10);
    const dur =
      focusTotalSec >= 60
        ? Math.max(1, activeFocusMin)
        : Math.max(1, Number.isFinite(parsedManual) ? parsedManual : 30);

    const savedRecord: StudyRecord = {
      id: makeId('std'),
      taskId: linkedTask?.id,
      subject: subject.trim(),
      topic: topic.trim() || 'Focused session',
      kind,
      durationMin: dur,
      notes: notes.trim() || undefined,
      completed: true,
      date: todayISO(),
      createdAt: new Date().toISOString(),
    };

    onAddRecord(savedRecord, completeLinked ? linkedTask?.id : undefined);
    setTopic('');
    setNotes('');
    resetTimer();
    setCompletedStudySummary(savedRecord);
    setBanner(`Saved ${dur} min of ${subject.trim()}`);
    window.setTimeout(() => setBanner(''), 3000);
  };

  const hasDraftActivity = running || focusTotalSec >= 5 || timerSec >= 5;
  const pomodoroTargetSec = (phase === 'focus' ? focusTargetMin : breakTargetMin) * 60;
  const displayTime =
    mode === 'pomodoro' ? Math.max(0, pomodoroTargetSec - timerSec) : timerSec;

  const navigateTab = (next: 'focus' | 'insights') => {
    setTab(next);
    setTabHistory((prev) => pushTabHistory(prev, next));
  };

  const handleStudyBack = (): boolean => {
    if (tab === 'focus' && completedStudySummary) {
      setCompletedStudySummary(null);
      return true;
    }
    if (tab === 'insights' && editingId) {
      setEditingId(null);
      return true;
    }
    const popped = popTabHistory(tabHistory);
    if (popped) {
      setTabHistory(popped.nextStack);
      setTab(popped.target);
      return true;
    }
    if (tab !== 'focus') {
      setTab('focus');
      setTabHistory(['focus']);
      return true;
    }
    return false;
  };

  useBackInterceptor(true, 25, handleStudyBack);

  const studyHasInternal =
    tab !== 'focus' || Boolean(completedStudySummary) || Boolean(editingId);
  const studyBackLabel = completedStudySummary
    ? 'Study Workspace'
    : tab === 'insights' && editingId
    ? 'History'
    : tab !== 'focus'
    ? 'Focus & Log'
    : returnRouteLabel;

  return (
    <WorkspaceShell
      workspaceType="study"
      appTitle="BTech Study"
      appSubtitle="Focus Timer · Pomodoro · Subject Insights"
      accentColor="#8b5cf6"
      icon={<GraduationCap className="w-5 h-5" />}
      linkedTask={linkedTask}
      hasActiveSession={hasDraftActivity}
      activeSessionSummary={`Focus session (${Math.round(focusTotalSec / 60)}m focused on ${subject}) is saved as a draft.`}
      canGoBackInternally={studyHasInternal}
      backLabel={studyBackLabel}
      onCompleteLinkedTask={onCompleteLinkedTask}
      onAbandonLinkedTask={onAbandonLinkedTask}
      onDiscardActiveSession={resetTimer}
      onBack={() => {
        if (!handleStudyBack()) onBack();
      }}
      headerRight={
        <div className="text-xs font-mono-num text-violet-400 px-2.5 py-1.5 rounded-xl bg-violet-500/15">
          {Math.round((totalStudyMinutes / 60) * 10) / 10}h total
        </div>
      }
    >
      <div className="flex gap-1.5 p-1 rounded-2xl bg-[var(--surface)] border border-[var(--border)] w-full sm:w-fit">
        {([
          { id: 'focus', label: 'Focus & Log' },
          { id: 'insights', label: `Subjects & History (${records.length})` },
        ] as const).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => navigateTab(t.id)}
            className={`min-h-[36px] px-3.5 rounded-xl text-xs font-medium cursor-pointer transition-colors ${
              tab === t.id ? 'bg-violet-500 text-white' : 'text-[var(--muted)] hover:text-[var(--fg)]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {banner && (
        <div
          role="status"
          className="rounded-xl border border-violet-500/40 bg-violet-500/10 px-4 py-2.5 text-xs text-[var(--fg)] flex items-center justify-between gap-2"
        >
          <span>{banner}</span>
          <button type="button" onClick={() => setBanner('')} className="text-[var(--muted)] cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {tab === 'focus' && completedStudySummary && (
        <div className="rounded-2xl border border-[var(--emerald)]/40 bg-[var(--surface)] p-3.5 sm:p-4 space-y-3">
          <div className="space-y-1">
            <div className="text-xs font-semibold text-[var(--emerald)] flex items-center gap-1.5">
              <Award className="w-4 h-4" />
              Study Session Saved
            </div>
            <h2 className="font-display text-lg font-semibold text-[var(--fg)]">
              {completedStudySummary.subject}
            </h2>
            <p className="text-xs text-[var(--muted)]">
              {completedStudySummary.topic} · {completedStudySummary.kind} · {completedStudySummary.durationMin} min
            </p>
            {completedStudySummary.notes && (
              <p className="text-xs text-[var(--muted)] pt-1">{completedStudySummary.notes}</p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onOpenCardStudio(completedStudySummary)}
              className="min-h-[38px] px-3.5 rounded-xl bg-violet-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" />
              Share Activity Card
            </button>
            <button
              type="button"
              onClick={() => {
                setCompletedStudySummary(null);
                navigateTab('insights');
              }}
              className="min-h-[38px] px-3.5 rounded-xl bg-[var(--surface-2)] text-xs font-medium text-[var(--fg)] cursor-pointer"
            >
              View History
            </button>
            <button
              type="button"
              onClick={() => setCompletedStudySummary(null)}
              className="min-h-[38px] px-3.5 rounded-xl border border-violet-500/40 bg-violet-500/10 text-xs font-semibold text-violet-300 flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Study Workspace
            </button>
          </div>
        </div>
      )}

      {tab === 'focus' && !completedStudySummary && (
        <div className="space-y-3.5">
          {/* Timer Card */}
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setMode('open')}
                  className={`min-h-[38px] px-3.5 rounded-xl text-xs font-medium cursor-pointer ${
                    mode === 'open' ? 'bg-violet-500 text-white' : 'bg-[var(--surface-2)] text-[var(--muted)]'
                  }`}
                >
                  Open Stopwatch
                </button>
                <button
                  type="button"
                  onClick={() => setMode('pomodoro')}
                  className={`min-h-[38px] px-3.5 rounded-xl text-xs font-medium cursor-pointer ${
                    mode === 'pomodoro' ? 'bg-violet-500 text-white' : 'bg-[var(--surface-2)] text-[var(--muted)]'
                  }`}
                >
                  Pomodoro Focus
                </button>
              </div>

              {mode === 'pomodoro' && (
                <div className="flex flex-wrap gap-1.5 text-xs">
                  {[
                    { f: 25, b: 5 },
                    { f: 50, b: 10 },
                    { f: 45, b: 15 },
                  ].map((p) => (
                    <button
                      key={`${p.f}-${p.b}`}
                      type="button"
                      onClick={() => {
                        setFocusTargetMin(p.f);
                        setBreakTargetMin(p.b);
                        setTimerSec(0);
                      }}
                      className={`px-2.5 py-1.5 rounded-lg font-mono-num cursor-pointer ${
                        focusTargetMin === p.f
                          ? 'bg-violet-500/20 text-violet-300 border border-violet-500/40'
                          : 'bg-[var(--surface-2)] text-[var(--muted)]'
                      }`}
                    >
                      {p.f}/{p.b}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-xl bg-[var(--surface-2)]/70 p-3 sm:p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="text-xs font-medium text-[var(--muted)] flex items-center gap-1.5">
                  {phase === 'break' ? (
                    <>
                      <Coffee className="w-3.5 h-3.5 text-[var(--emerald)]" /> Break Phase
                    </>
                  ) : (
                    <>
                      <Clock className="w-3.5 h-3.5 text-violet-400" />{' '}
                      {mode === 'pomodoro' ? `Focus Block (${focusTargetMin}m)` : 'Focused Stopwatch'}
                    </>
                  )}
                  {cyclesCompleted > 0 && ` · ${cyclesCompleted} cycles`}
                </div>
                <div className="font-mono-num text-3xl font-semibold text-[var(--fg)]">
                  {formatTimer(displayTime)}
                </div>
                {focusTotalSec > 0 && (
                  <div className="text-[11px] font-mono-num text-[var(--muted)]">
                    Total focused: {Math.floor(focusTotalSec / 60)}m {focusTotalSec % 60}s
                    {breakTotalSec > 0 ? ` · Break: ${Math.floor(breakTotalSec / 60)}m` : ''}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (!running && linkedTask && linkedTask.status === 'pending') {
                      onStartLinkedTask?.(linkedTask.id);
                    }
                    setRunning((r) => !r);
                  }}
                  className="min-h-[38px] px-4 rounded-xl bg-violet-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                  {running ? 'Pause' : 'Start Focus'}
                </button>
                {mode === 'pomodoro' && (
                  <button
                    type="button"
                    onClick={() => {
                      setPhase((p) => (p === 'focus' ? 'break' : 'focus'));
                      setTimerSec(0);
                    }}
                    className="min-h-[38px] px-3 rounded-xl border border-[var(--border)] text-xs text-[var(--fg)] cursor-pointer"
                  >
                    Switch to {phase === 'focus' ? 'Break' : 'Focus'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={resetTimer}
                  aria-label="Reset timer"
                  className="min-w-[38px] min-h-[38px] rounded-xl border border-[var(--border)] text-[var(--muted)] flex items-center justify-center cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Subject Quick Presets */}
            <div className="space-y-1.5">
              <div className="text-xs text-[var(--muted)]">Subject</div>
              <div className="flex flex-wrap gap-1.5">
                {subjectPresets.map((sub) => (
                  <button
                    key={sub}
                    type="button"
                    onClick={() => setSubject(sub)}
                    className={`min-h-[32px] px-2.5 rounded-lg text-xs cursor-pointer transition-colors ${
                      subject === sub
                        ? 'bg-violet-500/20 border border-violet-500/45 text-[var(--fg)] font-medium'
                        : 'bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--fg)]'
                    }`}
                  >
                    {sub}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="Subject (e.g., Engineering Mathematics)"
                className="min-h-[38px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-sm text-[var(--fg)]"
              />
              <input
                type="text"
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                placeholder="Topic / chapter covered"
                className="min-h-[38px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-sm text-[var(--fg)]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <OptionSelect<StudyRecord['kind']>
                value={kind}
                title="Study Mode"
                fitContent
                onChange={setKind}
                options={[
                  { value: 'lecture', label: 'Lecture / Notes' },
                  { value: 'practice', label: 'Problem Solving' },
                  { value: 'assignment', label: 'Assignment' },
                  { value: 'revision', label: 'Revision' },
                  { value: 'exam', label: 'Exam Prep' },
                ]}
                triggerClassName="min-h-[36px] px-3 rounded-xl bg-[var(--surface-2)]/60 text-xs"
              />
              <label className="flex items-center gap-1.5 text-xs text-[var(--muted)]">
                <span>Manual min:</span>
                <input
                  type="number"
                  min="1"
                  value={manualMinStr}
                  onChange={(e) => setManualMinStr(e.target.value)}
                  placeholder="45"
                  aria-label="Duration minutes if timer not used"
                  className="w-20 min-h-[36px] px-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 font-mono-num text-sm text-[var(--fg)] text-center"
                />
              </label>
            </div>

            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Key formulas, doubts to clarify, or revision summary..."
              className="w-full p-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-sm text-[var(--fg)]"
            />

            <button
              type="button"
              onClick={() => handleSave(true)}
              disabled={!subject.trim()}
              className="min-h-[40px] px-5 rounded-xl bg-violet-500 text-white text-sm font-semibold disabled:opacity-45 cursor-pointer"
            >
              Save Study Session
            </button>
          </div>
        </div>
      )}

      {tab === 'insights' && (
        <div className="space-y-3.5">
          {subjectSummary.length > 0 && (
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-2.5">
              <h3 className="font-display text-base font-semibold">Subject Time Breakdown</h3>
              <div className="space-y-2">
                {subjectSummary.map((s) => {
                  const pct = Math.min(
                    100,
                    Math.round((s.minutes / Math.max(1, totalStudyMinutes)) * 100)
                  );
                  return (
                    <div key={s.name} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="font-medium text-[var(--fg)] leading-snug break-words min-w-0 pr-2">{s.name}</span>
                        <span className="font-mono-num text-[var(--muted)] shrink-0">
                          {Math.round((s.minutes / 60) * 10) / 10}h · {s.count} sessions ({pct}%)
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-[var(--surface-2)] overflow-hidden">
                        <div className="h-full bg-violet-500" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-2.5">
            <h3 className="font-display text-base font-semibold">Study History</h3>
            {records.length === 0 ? (
              <p className="text-sm text-[var(--muted)]">No academic study sessions logged yet.</p>
            ) : (
              <div className="divide-y divide-[var(--border)]">
                {[...records].reverse().map((r) => (
                  <div key={r.id} className="py-2.5 space-y-2">
                    {editingId === r.id ? (
                      <div className="space-y-2">
                        <input
                          type="text"
                          value={editTopic}
                          onChange={(e) => setEditTopic(e.target.value)}
                          className="w-full min-h-[38px] px-3 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/60 text-xs text-[var(--fg)]"
                        />
                        <input
                          type="text"
                          value={editNotes}
                          onChange={(e) => setEditNotes(e.target.value)}
                          placeholder="Notes..."
                          className="w-full min-h-[38px] px-3 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/60 text-xs text-[var(--fg)]"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              onUpdateRecord?.({
                                ...r,
                                topic: editTopic.trim() || r.topic,
                                notes: editNotes.trim() || undefined,
                              });
                              setEditingId(null);
                            }}
                            className="min-h-[34px] px-3 rounded-lg bg-violet-500 text-white text-xs font-medium cursor-pointer"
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
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-[var(--fg)] leading-snug break-words">
                            {r.subject} — {r.topic}
                          </div>
                          <div className="text-xs text-[var(--muted)] font-mono-num">
                            {r.date} · {r.kind} · {r.durationMin} min
                          </div>
                          {r.notes && (
                            <p className="text-xs text-[var(--muted)] mt-1">{r.notes}</p>
                          )}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => onOpenCardStudio(r)}
                            className="min-h-[36px] px-3 rounded-lg text-xs text-violet-400 hover:bg-violet-500/10 flex items-center gap-1 cursor-pointer"
                          >
                            <Share2 className="w-3.5 h-3.5" /> Card
                          </button>
                          {onUpdateRecord && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingId(r.id);
                                setEditTopic(r.topic);
                                setEditNotes(r.notes || '');
                              }}
                              aria-label="Edit study record"
                              className="min-w-[34px] min-h-[36px] rounded-lg hover:bg-[var(--surface-2)] text-[var(--muted)] flex items-center justify-center cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {onDeleteRecord && (
                            <button
                              type="button"
                              onClick={() => onDeleteRecord(r.id)}
                              aria-label="Delete study record"
                              className="min-w-[34px] min-h-[36px] rounded-lg hover:bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--danger)] flex items-center justify-center cursor-pointer"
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
        </div>
      )}
    </WorkspaceShell>
  );
};

// ============================================================================
// 2. GATE Preparation Workspace
// ============================================================================
export const GateWorkspace: React.FC<{
  topics: GateTopic[];
  mocks: GateMockTest[];
  linkedTask?: TaskItem;
  onSaveTopic: (t: GateTopic, markTaskId?: string) => void;
  onDeleteTopic?: (id: string) => void;
  onAddMock: (m: GateMockTest, markTaskId?: string) => void;
  onDeleteMock?: (id: string) => void;
  onCompleteLinkedTask?: (taskId: string) => void;
  onOpenCardStudio?: (seed: { title: string; subtitle: string; scoreLabel: string; accLabel: string }) => void;
  returnRouteLabel?: string;
  onBack: () => void;
}> = ({
  topics,
  mocks,
  linkedTask,
  onSaveTopic,
  onDeleteTopic,
  onAddMock,
  onDeleteMock,
  onCompleteLinkedTask,
  onOpenCardStudio,
  returnRouteLabel = 'Tasks',
  onBack,
}) => {
  const [tab, setTab] = useState<'syllabus' | 'mocks'>('syllabus');
  const [tabHistory, setTabHistory] = useState<('syllabus' | 'mocks')[]>(['syllabus']);
  const [subject, setSubject] = useState('Algorithms');
  const [topicName, setTopicName] = useState('');
  const [searchQ, setSearchQ] = useState('');
  const [filterSubject, setFilterSubject] = useState('All');
  const [filterStatus, setFilterStatus] = useState('All');
  const [tipDismissed, setTipDismissed] = useState(false);

  const [mockTitle, setMockTitle] = useState('');
  const [score, setScore] = useState('52');
  const [maxScore, setMaxScore] = useState('100');
  const [accuracy, setAccuracy] = useState('72');
  const [durationMin, setDurationMin] = useState('180');
  const [weakTopics, setWeakTopics] = useState('');

  const masteredCount = topics.filter(
    (t) => t.status === 'revised' || t.status === 'mastered'
  ).length;
  const totalSolved = topics.reduce((s, t) => s + (t.questionsSolved || 0), 0);
  const weakList = topics.filter(
    (t) => typeof t.accuracyPct === 'number' && t.accuracyPct < 65
  );
  const avgMockAccuracy =
    mocks.length > 0
      ? Math.round(mocks.reduce((s, m) => s + m.accuracyPct, 0) / mocks.length)
      : 0;

  const subjectsList = useMemo(
    () => ['All', ...Array.from(new Set(topics.map((t) => t.subject).filter(Boolean)))],
    [topics]
  );

  const filteredTopics = useMemo(() => {
    const q = searchQ.trim().toLowerCase();
    return topics.filter((t) => {
      if (filterSubject !== 'All' && t.subject !== filterSubject) return false;
      if (filterStatus !== 'All' && t.status !== filterStatus) return false;
      if (q && !t.topic.toLowerCase().includes(q) && !t.subject.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [topics, searchQ, filterSubject, filterStatus]);

  const studyTip = useMemo(() => getOfflineStudyRecommendation(topics), [topics]);

  const navigateTab = (next: 'syllabus' | 'mocks') => {
    setTab(next);
    setTabHistory((prev) => pushTabHistory(prev, next));
  };

  const handleGateBack = (): boolean => {
    const popped = popTabHistory(tabHistory);
    if (popped) {
      setTabHistory(popped.nextStack);
      setTab(popped.target);
      return true;
    }
    if (tab !== 'syllabus') {
      setTab('syllabus');
      setTabHistory(['syllabus']);
      return true;
    }
    return false;
  };

  useBackInterceptor(tab !== 'syllabus', 25, handleGateBack);

  return (
    <WorkspaceShell
      workspaceType="gate"
      appTitle="GATE Preparation"
      appSubtitle="Syllabus Mastery · PYQs · Mock Analytics"
      accentColor="#a855f7"
      icon={<Target className="w-5 h-5" />}
      linkedTask={linkedTask}
      canGoBackInternally={tab !== 'syllabus'}
      backLabel={tab !== 'syllabus' ? 'Syllabus' : returnRouteLabel}
      onCompleteLinkedTask={onCompleteLinkedTask}
      onBack={() => {
        if (!handleGateBack()) onBack();
      }}
      headerRight={
        <div className="text-xs font-mono-num text-purple-400 px-2.5 py-1.5 rounded-xl bg-purple-500/15">
          {topics.length > 0 ? `${Math.round((masteredCount / topics.length) * 100)}% syllabus` : '0 topics'}
        </div>
      }
    >
      {/* Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3">
          <div className="text-[11px] text-[var(--muted)]">Revised / Mastered</div>
          <div className="font-mono-num text-xl font-semibold mt-0.5 text-purple-400">
            {masteredCount}/{topics.length}
          </div>
        </div>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3">
          <div className="text-[11px] text-[var(--muted)]">Questions Solved</div>
          <div className="font-mono-num text-xl font-semibold mt-0.5 text-[var(--fg)]">
            {totalSolved}
          </div>
        </div>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3">
          <div className="text-[11px] text-[var(--muted)]">Mock Tests</div>
          <div className="font-mono-num text-xl font-semibold mt-0.5 text-[var(--fg)]">
            {mocks.length}
          </div>
        </div>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3">
          <div className="text-[11px] text-[var(--muted)]">Avg Mock Accuracy</div>
          <div className="font-mono-num text-xl font-semibold mt-0.5 text-[var(--gold)]">
            {mocks.length > 0 ? `${avgMockAccuracy}%` : '--'}
          </div>
        </div>
      </div>

      {studyTip && !tipDismissed && (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 flex items-start justify-between gap-2.5">
          <div className="flex items-start gap-2.5">
            <Sparkles className="w-4 h-4 text-purple-400 shrink-0 mt-0.5" />
            <div>
              <div className="text-xs font-semibold text-[var(--fg)]">{studyTip.headline}</div>
              <p className="text-xs text-[var(--muted)] mt-0.5">{studyTip.detail}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setTipDismissed(true)}
            aria-label="Dismiss tip"
            className="min-w-[30px] min-h-[30px] rounded-lg hover:bg-[var(--surface-2)] text-[var(--muted)] flex items-center justify-center cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      <div className="flex gap-1.5 p-1 rounded-2xl bg-[var(--surface)] border border-[var(--border)] w-full sm:w-fit">
        <button
          type="button"
          onClick={() => navigateTab('syllabus')}
          className={`min-h-[36px] px-3.5 rounded-xl text-xs font-medium cursor-pointer ${
            tab === 'syllabus' ? 'bg-purple-500 text-white' : 'text-[var(--muted)] hover:text-[var(--fg)]'
          }`}
        >
          Syllabus Topics ({topics.length})
        </button>
        <button
          type="button"
          onClick={() => navigateTab('mocks')}
          className={`min-h-[36px] px-3.5 rounded-xl text-xs font-medium cursor-pointer ${
            tab === 'mocks' ? 'bg-purple-500 text-white' : 'text-[var(--muted)] hover:text-[var(--fg)]'
          }`}
        >
          Mock Tests ({mocks.length})
        </button>
      </div>

      {tab === 'syllabus' && (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="GATE Subject"
              className="min-h-[38px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-sm text-[var(--fg)]"
            />
            <input
              type="text"
              value={topicName}
              onChange={(e) => setTopicName(e.target.value)}
              placeholder="Syllabus topic"
              className="min-h-[38px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-sm text-[var(--fg)]"
            />
            <button
              type="button"
              onClick={() => {
                if (!topicName.trim()) return;
                onSaveTopic({
                  id: makeId('gt'),
                  taskId: linkedTask?.id,
                  subject: subject.trim() || 'General',
                  topic: topicName.trim(),
                  status: 'studying',
                  questionsSolved: 0,
                  updatedAt: new Date().toISOString(),
                });
                setTopicName('');
              }}
              className="min-h-[38px] px-3.5 rounded-xl bg-purple-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Add Topic
            </button>
          </div>

          {topics.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 min-w-[180px]">
                <Search className="w-4 h-4 text-[var(--muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQ}
                  onChange={(e) => setSearchQ(e.target.value)}
                  placeholder="Search syllabus..."
                  className="w-full min-h-[36px] pl-9 pr-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-xs text-[var(--fg)]"
                />
              </div>
              <OptionSelect
                value={filterSubject}
                title="Subject Filter"
                fitContent
                onChange={setFilterSubject}
                options={subjectsList.map((s) => ({ value: s, label: s === 'All' ? 'All Subjects' : s }))}
                triggerClassName="min-h-[36px] text-xs"
              />
              <OptionSelect
                value={filterStatus}
                title="Status Filter"
                fitContent
                onChange={setFilterStatus}
                options={[
                  { value: 'All', label: 'All Statuses' },
                  { value: 'todo', label: 'To Do' },
                  { value: 'studying', label: 'Studying' },
                  { value: 'revised', label: 'Revised' },
                  { value: 'mastered', label: 'Mastered' },
                ]}
                triggerClassName="min-h-[36px] text-xs"
              />
            </div>
          )}

          {weakList.length > 0 && (
            <div className="rounded-xl bg-[var(--surface-2)]/70 p-3.5 text-xs text-[var(--fg)]">
              <span className="font-semibold text-[var(--gold)]">Weak topics to revise (&lt;65%): </span>
              {weakList.map((w) => `${w.topic} (${w.accuracyPct}%)`).join(' · ')}
            </div>
          )}

          <div className="divide-y divide-[var(--border)]">
            {filteredTopics.length === 0 ? (
              <p className="py-4 text-sm text-[var(--muted)]">
                {topics.length === 0
                  ? 'Add your GATE syllabus topics above to track solved PYQs, status, and accuracy.'
                  : 'No topics match your current filter.'}
              </p>
            ) : (
              filteredTopics.map((t) => (
                <div key={t.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[var(--fg)] leading-snug break-words">{t.topic}</div>
                    <div className="text-[var(--muted)]">
                      {t.subject} · <span className="font-mono-num">{t.questionsSolved || 0} Qs solved</span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        onSaveTopic({
                          ...t,
                          questionsSolved: (t.questionsSolved || 0) + 5,
                          updatedAt: new Date().toISOString(),
                        })
                      }
                      className="min-h-[34px] px-2.5 rounded-lg bg-[var(--surface-2)] font-mono-num text-[var(--fg)] cursor-pointer"
                    >
                      +5 Qs
                    </button>
                    <input
                      type="number"
                      min="0"
                      max="100"
                      value={t.accuracyPct ?? ''}
                      placeholder="Acc %"
                      onChange={(e) =>
                        onSaveTopic({
                          ...t,
                          accuracyPct:
                            e.target.value === ''
                              ? undefined
                              : Math.min(100, Math.max(0, Number(e.target.value))),
                          updatedAt: new Date().toISOString(),
                        })
                      }
                      className="w-16 min-h-[34px] px-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/60 font-mono-num text-[var(--fg)] text-center"
                    />
                    <OptionSelect<GateTopic['status']>
                      value={t.status}
                      title="Topic Status"
                      fitContent
                      onChange={(val) =>
                        onSaveTopic(
                          { ...t, status: val, updatedAt: new Date().toISOString() },
                          val === 'revised' || val === 'mastered' ? linkedTask?.id : undefined
                        )
                      }
                      options={[
                        { value: 'todo', label: 'To Do' },
                        { value: 'studying', label: 'Studying' },
                        { value: 'revised', label: 'Revised' },
                        { value: 'mastered', label: 'Mastered' },
                      ]}
                      triggerClassName="min-h-[34px] px-2.5 text-xs bg-[var(--surface-2)]/60"
                    />
                    {onDeleteTopic && (
                      <button
                        type="button"
                        onClick={() => onDeleteTopic(t.id)}
                        aria-label="Delete topic"
                        className="min-w-[32px] min-h-[34px] rounded-lg hover:bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--danger)] flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {tab === 'mocks' && (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-3">
          <h3 className="font-display text-base font-semibold">Log Mock Test</h3>
          <div className="flex flex-wrap items-end gap-2">
            <label className="flex-1 min-w-[200px] space-y-1 text-[11px] text-[var(--muted)]">
              <span>Test Name</span>
              <input
                type="text"
                value={mockTitle}
                onChange={(e) => setMockTitle(e.target.value)}
                placeholder="Mock test name"
                className="w-full min-h-[36px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-sm text-[var(--fg)]"
              />
            </label>
            <label className="space-y-1 text-[11px] text-[var(--muted)]">
              <span>Score</span>
              <input
                type="number"
                value={score}
                onChange={(e) => setScore(e.target.value)}
                placeholder="Score"
                aria-label="Score"
                className="w-[70px] min-h-[36px] px-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 font-mono-num text-sm text-[var(--fg)] text-center block"
              />
            </label>
            <label className="space-y-1 text-[11px] text-[var(--muted)]">
              <span>Max</span>
              <input
                type="number"
                min="1"
                value={maxScore}
                onChange={(e) => setMaxScore(e.target.value)}
                placeholder="Max"
                aria-label="Max score"
                className="w-[70px] min-h-[36px] px-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 font-mono-num text-sm text-[var(--fg)] text-center block"
              />
            </label>
            <label className="space-y-1 text-[11px] text-[var(--muted)]">
              <span>Acc %</span>
              <input
                type="number"
                min="0"
                max="100"
                value={accuracy}
                onChange={(e) => setAccuracy(e.target.value)}
                placeholder="%"
                aria-label="Accuracy percentage"
                className="w-[64px] min-h-[36px] px-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 font-mono-num text-sm text-[var(--fg)] text-center block"
              />
            </label>
            <label className="space-y-1 text-[11px] text-[var(--muted)]">
              <span>Min</span>
              <input
                type="number"
                min="5"
                value={durationMin}
                onChange={(e) => setDurationMin(e.target.value)}
                placeholder="Min"
                aria-label="Duration minutes"
                className="w-[70px] min-h-[36px] px-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 font-mono-num text-sm text-[var(--fg)] text-center block"
              />
            </label>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={weakTopics}
              onChange={(e) => setWeakTopics(e.target.value)}
              placeholder="Weak topics noticed in this test..."
              className="flex-1 min-h-[36px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-sm text-[var(--fg)]"
            />
            <button
              type="button"
              onClick={() => {
                if (!mockTitle.trim()) return;
                onAddMock(
                  {
                    id: makeId('mock'),
                    taskId: linkedTask?.id,
                    title: mockTitle.trim(),
                    date: todayISO(),
                    score: Number(score) || 0,
                    maxScore: Math.max(1, Number(maxScore) || 100),
                    accuracyPct: Math.min(100, Math.max(0, Number(accuracy) || 0)),
                    durationMin: Math.max(5, Number(durationMin) || 180),
                    weakTopics: weakTopics.trim(),
                    createdAt: new Date().toISOString(),
                  },
                  linkedTask?.id
                );
                setMockTitle('');
                setWeakTopics('');
              }}
              className="min-h-[36px] px-4 rounded-xl bg-purple-500 text-white text-xs font-semibold cursor-pointer shrink-0"
            >
              Log Mock
            </button>
          </div>

          {mocks.length > 0 && (
            <div className="divide-y divide-[var(--border)] pt-1">
              {[...mocks].reverse().map((m) => (
                <div key={m.id} className="py-2.5 flex items-center justify-between gap-2.5 text-xs">
                  <div className="min-w-0">
                    <div className="font-medium text-sm text-[var(--fg)] leading-snug break-words">{m.title}</div>
                    <div className="text-[var(--muted)]">
                      {m.date} · {m.durationMin}m {m.weakTopics ? `· Weak: ${m.weakTopics}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono-num text-[var(--gold)] font-semibold">
                      {m.score}/{m.maxScore} · {m.accuracyPct}%
                    </span>
                    {onOpenCardStudio && (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenCardStudio({
                            title: m.title,
                            subtitle: `GATE Mock Test · ${m.durationMin}m`,
                            scoreLabel: `${m.score}/${m.maxScore}`,
                            accLabel: `${m.accuracyPct}%`,
                          })
                        }
                        className="min-h-[34px] px-2.5 rounded-lg text-purple-400 hover:bg-purple-500/10 cursor-pointer"
                      >
                        Card
                      </button>
                    )}
                    {onDeleteMock && (
                      <button
                        type="button"
                        onClick={() => onDeleteMock(m.id)}
                        aria-label="Delete mock"
                        className="min-w-[32px] min-h-[34px] rounded-lg hover:bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--danger)] flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </WorkspaceShell>
  );
};

// ============================================================================
// 3. Personal Reading Workspace
// ============================================================================
export const ReadingWorkspace: React.FC<{
  books: BookRecord[];
  linkedTask?: TaskItem;
  onSaveBook: (b: BookRecord, markTaskId?: string) => void;
  onDeleteBook?: (id: string) => void;
  onStartLinkedTask?: (taskId: string) => void;
  onCompleteLinkedTask?: (taskId: string) => void;
  onAbandonLinkedTask?: (taskId: string) => void;
  onOpenCardStudio: (b: BookRecord) => void;
  returnRouteLabel?: string;
  onBack: () => void;
}> = ({
  books,
  linkedTask,
  onSaveBook,
  onDeleteBook,
  onStartLinkedTask,
  onCompleteLinkedTask,
  onAbandonLinkedTask,
  onOpenCardStudio,
  returnRouteLabel = 'Tasks',
  onBack,
}) => {
  const initialDraft = useMemo(() => loadWorkspaceDraft<ReadingDraft>('reading'), []);

  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [totalPages, setTotalPages] = useState('300');
  const [totalChapters, setTotalChapters] = useState('12');
  const [dailyGoalMin, setDailyGoalMin] = useState('25');

  const [activeBookId, setActiveBookId] = useState<string>(() => initialDraft?.bookId || books[0]?.id || '');
  const [elapsedSec, setElapsedSec] = useState(() => {
    if (!initialDraft) return 0;
    if (initialDraft.running && initialDraft.lastTickAt) {
      const delta = Math.max(0, Math.floor((Date.now() - initialDraft.lastTickAt) / 1000));
      return initialDraft.elapsedSec + Math.min(delta, 7200);
    }
    return initialDraft.elapsedSec;
  });
  const [timerRunning, setTimerRunning] = useState(() => Boolean(initialDraft?.running));
  const [sessionPagesInput, setSessionPagesInput] = useState('15');
  const [sessionChaptersInput, setSessionChaptersInput] = useState('1');
  const [noteInput, setNoteInput] = useState<Record<string, string>>({});

  const [editingBookId, setEditingBookId] = useState<string | null>(null);
  const [editBookTotalPages, setEditBookTotalPages] = useState('');
  const [editBookTotalChapters, setEditBookTotalChapters] = useState('');
  const [editBookGoalMin, setEditBookGoalMin] = useState('');

  const [completedReadingSummary, setCompletedReadingSummary] = useState<{
    book: BookRecord;
    minutes: number;
    pages: number;
    chapters: number;
  } | null>(null);
  const [tipDismissed, setTipDismissed] = useState(false);

  useEffect(() => {
    if (!activeBookId && books.length > 0) {
      setActiveBookId(books[0].id);
    }
  }, [books, activeBookId]);

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  useEffect(() => {
    if (!timerRunning && elapsedSec === 0) return;
    const targetBook = books.find((b) => b.id === activeBookId);
    const draft: ReadingDraft = {
      bookId: activeBookId,
      elapsedSec,
      running: timerRunning,
      lastTickAt: Date.now(),
      startPage: targetBook?.currentPage || 0,
      linkedTaskId: linkedTask?.id,
      updatedAt: new Date().toISOString(),
    };
    saveWorkspaceDraft('reading', draft);
  }, [timerRunning, elapsedSec, activeBookId, books, linkedTask?.id]);

  // Reading stats across dated readingSessions
  const today = todayISO();
  const { todayReadingMin, activeReadingDays } = useMemo(() => {
    let todayMin = 0;
    const daysSet = new Set<string>();
    for (const b of books) {
      for (const rs of b.readingSessions || []) {
        daysSet.add(rs.date);
        if (rs.date === today) todayMin += rs.minutes || 0;
      }
    }
    return { todayReadingMin: todayMin, activeReadingDays: daysSet.size };
  }, [books, today]);

  const activeBook = books.find((b) => b.id === activeBookId);
  const activeDailyGoal = activeBook?.dailyGoalMinutes || 25;
  const readingTip = useMemo(() => getOfflineReadingRecommendation(books), [books]);

  const appendReadingSession = (
    book: BookRecord,
    addedPages: number,
    addedMin: number,
    addedChapters = 0,
    completeTask = false
  ) => {
    const newPage = Math.min(book.totalPages, book.currentPage + Math.max(0, addedPages));
    const newChap = Math.min(book.totalChapters, book.chaptersCompleted + Math.max(0, addedChapters));
    const isFinished = newPage >= book.totalPages;
    const sessionEntry: BookReadingSession = {
      id: makeId('rs'),
      date: today,
      minutes: Math.max(1, addedMin),
      pages: Math.max(0, addedPages),
      chapters: addedChapters > 0 ? addedChapters : undefined,
      createdAt: new Date().toISOString(),
    };
    const updatedBook: BookRecord = {
      ...book,
      currentPage: newPage,
      chaptersCompleted: newChap,
      totalMinutes: (book.totalMinutes || 0) + Math.max(1, addedMin),
      readingSessions: [...(book.readingSessions || []), sessionEntry],
      finished: isFinished ? true : book.finished,
      updatedAt: new Date().toISOString(),
    };
    onSaveBook(updatedBook, completeTask || isFinished ? linkedTask?.id : undefined);
    return updatedBook;
  };

  const resetReadingTimer = () => {
    clearWorkspaceDraft('reading');
    setTimerRunning(false);
    setElapsedSec(0);
  };

  const handleReadingBack = (): boolean => {
    if (completedReadingSummary) {
      setCompletedReadingSummary(null);
      return true;
    }
    if (editingBookId) {
      setEditingBookId(null);
      return true;
    }
    return false;
  };

  useBackInterceptor(Boolean(completedReadingSummary || editingBookId), 25, handleReadingBack);

  return (
    <WorkspaceShell
      workspaceType="reading"
      appTitle="Personal Reading"
      appSubtitle="Library · Reading Timer · Book Notes"
      accentColor="#22d3ee"
      icon={<BookOpen className="w-5 h-5" />}
      linkedTask={linkedTask}
      hasActiveSession={timerRunning || elapsedSec >= 10}
      activeSessionSummary={`Active reading timer (${formatTimer(elapsedSec)}) is saved as a draft.`}
      canGoBackInternally={Boolean(completedReadingSummary || editingBookId)}
      backLabel={completedReadingSummary || editingBookId ? 'Reading Tracker' : returnRouteLabel}
      onCompleteLinkedTask={onCompleteLinkedTask}
      onAbandonLinkedTask={onAbandonLinkedTask}
      onDiscardActiveSession={resetReadingTimer}
      onBack={() => {
        if (!handleReadingBack()) onBack();
      }}
      headerRight={
        <div className="text-xs font-mono-num text-cyan-400 px-2.5 py-1.5 rounded-xl bg-cyan-500/15">
          {todayReadingMin}m today
        </div>
      }
    >
      {/* Daily Reading Goal & Consistency Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3">
          <div className="text-[11px] text-[var(--muted)]">Today vs Daily Goal</div>
          <div className="font-mono-num text-xl font-semibold mt-0.5 text-cyan-400">
            {todayReadingMin} / {activeDailyGoal}m
          </div>
        </div>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3">
          <div className="text-[11px] text-[var(--muted)]">Books Completed</div>
          <div className="font-mono-num text-xl font-semibold mt-0.5 text-[var(--fg)]">
            {books.filter((b) => b.finished).length}/{books.length}
          </div>
        </div>
        <div className="col-span-2 sm:col-span-1 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3">
          <div className="text-[11px] text-[var(--muted)]">Reading Days Logged</div>
          <div className="font-mono-num text-xl font-semibold mt-0.5 text-[var(--fg)] flex items-center gap-1.5">
            <Calendar className="w-4 h-4 text-cyan-400" />
            {activeReadingDays}
          </div>
        </div>
      </div>

      {/* Live Reading Session Stopwatch */}
      {books.length > 0 && (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold">Live Reading Session</h2>
              <p className="text-xs text-[var(--muted)]">
                Time a reading block, then log pages & chapters completed.
              </p>
            </div>
            <OptionSelect
              value={activeBookId}
              title="Select Book"
              fitContent
              onChange={setActiveBookId}
              options={books.map((b) => ({
                value: b.id,
                label: `${b.title} (${b.currentPage}/${b.totalPages})`,
              }))}
              triggerClassName="min-h-[34px] text-xs"
            />
          </div>

          <div className="rounded-xl bg-[var(--surface-2)]/70 p-3 flex flex-wrap items-center justify-between gap-3">
            <div className="font-mono-num text-3xl font-semibold text-[var(--fg)]">
              {formatTimer(elapsedSec)}
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  if (!timerRunning && linkedTask && linkedTask.status === 'pending') {
                    onStartLinkedTask?.(linkedTask.id);
                  }
                  setTimerRunning((r) => !r);
                }}
                className="min-h-[38px] px-3.5 rounded-xl bg-cyan-500 text-slate-950 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                {timerRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                {timerRunning ? 'Pause' : 'Start Reading'}
              </button>
              {elapsedSec >= 30 && activeBook && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const mins = Math.max(1, Math.round(elapsedSec / 60));
                      const pgs = Math.max(0, parseInt(sessionPagesInput, 10) || 0);
                      const chs = Math.max(0, parseInt(sessionChaptersInput, 10) || 0);
                      const updated = appendReadingSession(activeBook, pgs, mins, chs, false);
                      resetReadingTimer();
                      setCompletedReadingSummary({ book: updated, minutes: mins, pages: pgs, chapters: chs });
                    }}
                    className="min-h-[38px] px-3.5 rounded-xl bg-[var(--emerald)] text-white text-xs font-semibold cursor-pointer"
                  >
                    Log Session
                  </button>
                  {linkedTask && linkedTask.status !== 'completed' && (
                    <button
                      type="button"
                      onClick={() => {
                        const mins = Math.max(1, Math.round(elapsedSec / 60));
                        const pgs = Math.max(0, parseInt(sessionPagesInput, 10) || 0);
                        const chs = Math.max(0, parseInt(sessionChaptersInput, 10) || 0);
                        const updated = appendReadingSession(activeBook, pgs, mins, chs, true);
                        resetReadingTimer();
                        setCompletedReadingSummary({ book: updated, minutes: mins, pages: pgs, chapters: chs });
                      }}
                      className="min-h-[38px] px-3.5 rounded-xl border border-[var(--emerald)]/40 text-xs font-medium text-[var(--emerald)] cursor-pointer"
                    >
                      Log & Complete Task
                    </button>
                  )}
                </>
              )}
              {elapsedSec > 0 && (
                <button
                  type="button"
                  onClick={resetReadingTimer}
                  aria-label="Reset reading timer"
                  className="min-w-[38px] min-h-[38px] rounded-xl border border-[var(--border)] text-[var(--muted)] flex items-center justify-center cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          {elapsedSec >= 30 && (
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <label className="flex items-center gap-1.5 text-[var(--muted)]">
                <span>Pages:</span>
                <input
                  type="number"
                  min="0"
                  value={sessionPagesInput}
                  onChange={(e) => setSessionPagesInput(e.target.value)}
                  className="w-20 min-h-[34px] px-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/60 font-mono-num text-[var(--fg)] text-center"
                />
              </label>
              <label className="flex items-center gap-1.5 text-[var(--muted)]">
                <span>Chapters:</span>
                <input
                  type="number"
                  min="0"
                  value={sessionChaptersInput}
                  onChange={(e) => setSessionChaptersInput(e.target.value)}
                  className="w-20 min-h-[34px] px-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/60 font-mono-num text-[var(--fg)] text-center"
                />
              </label>
            </div>
          )}
        </div>
      )}

      {completedReadingSummary && (
        <div className="rounded-2xl border border-[var(--emerald)]/40 bg-[var(--surface)] p-3.5 sm:p-4 space-y-3">
          <div className="space-y-1">
            <div className="text-xs font-semibold text-[var(--emerald)] flex items-center gap-1.5">
              <Award className="w-4 h-4" />
              Reading Session Logged
            </div>
            <h3 className="font-display text-lg font-semibold text-[var(--fg)]">
              {completedReadingSummary.book.title}
            </h3>
            <p className="text-xs text-[var(--muted)] font-mono-num">
              +{completedReadingSummary.minutes} min · +{completedReadingSummary.pages} pages
              {completedReadingSummary.chapters > 0
                ? ` · +${completedReadingSummary.chapters} ch`
                : ''}{' '}
              · Total {completedReadingSummary.book.currentPage}/
              {completedReadingSummary.book.totalPages} pages
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => onOpenCardStudio(completedReadingSummary.book)}
              className="min-h-[38px] px-3.5 rounded-xl bg-cyan-500 text-slate-950 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <Share2 className="w-3.5 h-3.5" />
              Share Reading Card
            </button>
            <button
              type="button"
              onClick={() => setCompletedReadingSummary(null)}
              className="min-h-[38px] px-3.5 rounded-xl border border-cyan-500/40 bg-cyan-500/10 text-xs font-semibold text-cyan-300 flex items-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Reading Tracker
            </button>
          </div>
        </div>
      )}

      {readingTip && !tipDismissed && (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 flex items-start justify-between gap-2.5">
          <div className="flex items-start gap-2.5">
            <Sparkles className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
            <div>
              <div className="text-xs font-semibold text-[var(--fg)]">{readingTip.headline}</div>
              <p className="text-xs text-[var(--muted)] mt-0.5">{readingTip.detail}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setTipDismissed(true)}
            aria-label="Dismiss tip"
            className="min-w-[30px] min-h-[30px] rounded-lg hover:bg-[var(--surface-2)] text-[var(--muted)] flex items-center justify-center cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Add Book Card */}
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-2.5">
        <h3 className="font-display text-base font-semibold">Add Book to Library</h3>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Book title (e.g., Atomic Habits)"
            className="sm:col-span-2 min-h-[38px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-sm text-[var(--fg)]"
          />
          <input
            type="text"
            value={author}
            onChange={(e) => setAuthor(e.target.value)}
            placeholder="Author"
            className="min-h-[38px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-sm text-[var(--fg)]"
          />
        </div>
        <div className="flex flex-wrap items-end gap-2.5 text-xs">
          <label className="space-y-1 text-[var(--muted)]">
            <span>Pages</span>
            <input
              type="number"
              min="1"
              value={totalPages}
              onChange={(e) => setTotalPages(e.target.value)}
              className="w-20 min-h-[36px] px-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 font-mono-num text-[var(--fg)] text-center block"
            />
          </label>
          <label className="space-y-1 text-[var(--muted)]">
            <span>Chapters</span>
            <input
              type="number"
              min="1"
              value={totalChapters}
              onChange={(e) => setTotalChapters(e.target.value)}
              className="w-20 min-h-[36px] px-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 font-mono-num text-[var(--fg)] text-center block"
            />
          </label>
          <label className="space-y-1 text-[var(--muted)]">
            <span>Goal min/day</span>
            <input
              type="number"
              min="5"
              value={dailyGoalMin}
              onChange={(e) => setDailyGoalMin(e.target.value)}
              className="w-20 min-h-[36px] px-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 font-mono-num text-[var(--fg)] text-center block"
            />
          </label>
          <button
            type="button"
            onClick={() => {
              if (!title.trim()) return;
              const newBook: BookRecord = {
                id: makeId('bk'),
                taskId: linkedTask?.id,
                title: title.trim(),
                author: author.trim() || 'Unknown',
                totalPages: Math.max(1, parseInt(totalPages, 10) || 250),
                currentPage: 0,
                totalChapters: Math.max(1, parseInt(totalChapters, 10) || 10),
                chaptersCompleted: 0,
                totalMinutes: 0,
                dailyGoalMinutes: Math.max(5, parseInt(dailyGoalMin, 10) || 25),
                readingSessions: [],
                notes: [],
                finished: false,
                updatedAt: new Date().toISOString(),
              };
              onSaveBook(newBook);
              setActiveBookId(newBook.id);
              setTitle('');
              setAuthor('');
            }}
            className="sm:ml-auto min-h-[36px] px-4 rounded-xl bg-cyan-500 text-slate-950 text-xs font-semibold cursor-pointer"
          >
            Add Book
          </button>
        </div>
      </div>

      {/* Book Shelf */}
      {books.length === 0 ? (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 text-center text-sm text-[var(--muted)]">
          Add a book above to track pages, timed reading sessions, and lasting ideas.
        </div>
      ) : (
        <div className="space-y-3">
          {books.map((b) => {
            const pct = Math.min(100, Math.round((b.currentPage / Math.max(1, b.totalPages)) * 100));
            const isEditing = editingBookId === b.id;
            return (
              <div key={b.id} className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-2.5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="font-display text-base font-semibold text-[var(--fg)] leading-snug break-words">
                      {b.title}
                    </h3>
                    <p className="text-xs text-[var(--muted)]">
                      {b.author} · {b.currentPage}/{b.totalPages} pages ({pct}%) · {b.chaptersCompleted}/{b.totalChapters} ch · {b.totalMinutes} min
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onOpenCardStudio(b)}
                      className="min-h-[36px] px-3 rounded-lg text-xs text-cyan-400 hover:bg-cyan-500/10 cursor-pointer"
                    >
                      Card
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (isEditing) {
                          setEditingBookId(null);
                        } else {
                          setEditingBookId(b.id);
                          setEditBookTotalPages(String(b.totalPages));
                          setEditBookTotalChapters(String(b.totalChapters));
                          setEditBookGoalMin(String(b.dailyGoalMinutes || 25));
                        }
                      }}
                      aria-label="Edit book limits"
                      className="min-w-[34px] min-h-[36px] rounded-lg hover:bg-[var(--surface-2)] text-[var(--muted)] flex items-center justify-center cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    {onDeleteBook && (
                      <button
                        type="button"
                        onClick={() => onDeleteBook(b.id)}
                        aria-label="Delete book"
                        className="min-w-[34px] min-h-[36px] rounded-lg hover:bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--danger)] flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        onSaveBook(
                          {
                            ...b,
                            finished: !b.finished,
                            currentPage: !b.finished ? b.totalPages : b.currentPage,
                            updatedAt: new Date().toISOString(),
                          },
                          !b.finished ? linkedTask?.id : undefined
                        )
                      }
                      className={`min-h-[36px] px-3 rounded-lg text-xs flex items-center gap-1 cursor-pointer ${
                        b.finished ? 'bg-[var(--emerald)] text-white' : 'bg-[var(--surface-2)] text-[var(--fg)]'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" /> {b.finished ? 'Finished' : 'Mark Finished'}
                    </button>
                  </div>
                </div>

                {isEditing && (
                  <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/50 p-3 flex flex-wrap items-end gap-2.5 text-xs">
                    <label className="space-y-1 text-[var(--muted)]">
                      <span>Total Pages</span>
                      <input
                        type="number"
                        min="1"
                        value={editBookTotalPages}
                        onChange={(e) => setEditBookTotalPages(e.target.value)}
                        className="w-20 min-h-[34px] px-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] font-mono-num text-[var(--fg)] text-center block"
                      />
                    </label>
                    <label className="space-y-1 text-[var(--muted)]">
                      <span>Total Ch.</span>
                      <input
                        type="number"
                        min="1"
                        value={editBookTotalChapters}
                        onChange={(e) => setEditBookTotalChapters(e.target.value)}
                        className="w-20 min-h-[34px] px-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] font-mono-num text-[var(--fg)] text-center block"
                      />
                    </label>
                    <label className="space-y-1 text-[var(--muted)]">
                      <span>Daily Goal (m)</span>
                      <input
                        type="number"
                        min="5"
                        value={editBookGoalMin}
                        onChange={(e) => setEditBookGoalMin(e.target.value)}
                        className="w-20 min-h-[34px] px-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] font-mono-num text-[var(--fg)] text-center block"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        const tp = Math.max(1, parseInt(editBookTotalPages, 10) || b.totalPages);
                        const tc = Math.max(1, parseInt(editBookTotalChapters, 10) || b.totalChapters);
                        const gm = Math.max(5, parseInt(editBookGoalMin, 10) || 25);
                        onSaveBook({
                          ...b,
                          totalPages: tp,
                          currentPage: Math.min(tp, b.currentPage),
                          totalChapters: tc,
                          chaptersCompleted: Math.min(tc, b.chaptersCompleted),
                          dailyGoalMinutes: gm,
                          updatedAt: new Date().toISOString(),
                        });
                        setEditingBookId(null);
                      }}
                      className="sm:ml-auto min-h-[34px] px-3.5 rounded-lg bg-cyan-500 text-slate-950 font-semibold cursor-pointer"
                    >
                      Save
                    </button>
                  </div>
                )}

                <div className="w-full h-2 rounded-full bg-[var(--surface-2)] overflow-hidden">
                  <div className="h-full bg-cyan-400 transition-all" style={{ width: `${pct}%` }} />
                </div>

                {!b.finished && (
                  <div className="flex flex-wrap gap-2 items-center text-xs">
                    <button
                      type="button"
                      disabled={b.currentPage >= b.totalPages}
                      onClick={() => appendReadingSession(b, 10, 20, 0, false)}
                      className="min-h-[36px] px-3 rounded-lg bg-[var(--surface-2)] text-[var(--fg)] cursor-pointer disabled:opacity-45"
                    >
                      +10 pages / +20m
                    </button>
                    <button
                      type="button"
                      disabled={b.chaptersCompleted >= b.totalChapters}
                      onClick={() => appendReadingSession(b, 0, 15, 1, false)}
                      className="min-h-[36px] px-3 rounded-lg bg-[var(--surface-2)] text-[var(--fg)] cursor-pointer disabled:opacity-45"
                    >
                      +1 chapter ({b.chaptersCompleted}/{b.totalChapters})
                    </button>
                  </div>
                )}

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={noteInput[b.id] || ''}
                    onChange={(e) => setNoteInput((n) => ({ ...n, [b.id]: e.target.value }))}
                    placeholder="Capture an important idea or quote from this book..."
                    className="flex-1 min-h-[38px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-xs text-[var(--fg)]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const txt = (noteInput[b.id] || '').trim();
                      if (!txt) return;
                      onSaveBook({
                        ...b,
                        notes: [
                          { id: makeId('bn'), text: txt, createdAt: new Date().toISOString() },
                          ...b.notes,
                        ],
                        updatedAt: new Date().toISOString(),
                      });
                      setNoteInput((n) => ({ ...n, [b.id]: '' }));
                    }}
                    className="min-h-[38px] px-3.5 rounded-xl bg-cyan-500/15 border border-cyan-500/35 text-xs font-medium text-[var(--fg)] cursor-pointer"
                  >
                    Save Idea
                  </button>
                </div>

                {b.notes.length > 0 && (
                  <ul className="space-y-1.5 pt-1 text-xs text-[var(--muted)]">
                    {b.notes.slice(0, 5).map((n) => (
                      <li key={n.id} className="flex items-start justify-between gap-2">
                        <span>• {n.text}</span>
                        <button
                          type="button"
                          onClick={() =>
                            onSaveBook({
                              ...b,
                              notes: b.notes.filter((x) => x.id !== n.id),
                              updatedAt: new Date().toISOString(),
                            })
                          }
                          aria-label="Delete book idea"
                          className="text-[var(--muted)] hover:text-[var(--danger)] cursor-pointer shrink-0"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}
    </WorkspaceShell>
  );
};
