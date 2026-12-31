import React, { useMemo, useState } from 'react';
import {
  Activity,
  Award,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Clock,
  Dumbbell,
  Filter,
  Flame,
  GraduationCap,
  History,
  Info,
  Search,
  Share2,
  Sparkles,
  Trophy,
  Zap,
} from 'lucide-react';
import { SectionHeader } from './BrandMark';
import {
  CATEGORY_META,
  type BookRecord,
  type BookReadingSession,
  type CalisthenicsLog,
  type GymSession,
  type LevelUpState,
  type RunRecord,
  type StudyRecord,
  type TaskCategory,
  type TaskItem,
} from '../types/levelup';
import { computeProgressMetrics, getISOWeekKey, getMonthKey } from '../lib/storage';
import { computeStreakAnalytics, STREAK_MILESTONES, toLocalDateKey } from '../lib/streak';
import type { CardSeed } from './ActivityCardStudio';

export interface StatisticsViewProps {
  state: LevelUpState;
  onOpenCardStudio?: (seed: CardSeed) => void;
}

type HistoryTimeRange = '7d' | '30d' | 'all';
type HistoryCategoryFilter = 'all' | 'gym' | 'cardio' | 'academic' | 'tasks';

interface NormalizedHistoryItem {
  id: string;
  kind: 'gym' | 'calisthenics' | 'run' | 'study' | 'reading' | 'task' | 'progress';
  dateKey: string;
  timeLabel: string;
  timestamp: number;
  title: string;
  subtitle?: string;
  category: string;
  gymSession?: GymSession;
  calisthenicsLog?: CalisthenicsLog;
  run?: RunRecord;
  studyRecord?: StudyRecord;
  bookSession?: { book: BookRecord; session: BookReadingSession };
  task?: TaskItem;
  progressText?: string;
}

function formatDurationSec(sec: number): string {
  if (sec <= 0) return '0s';
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (m === 0) return `${s}s`;
  if (s === 0) return `${m}m`;
  return `${m}m ${s}s`;
}

function formatTimeOnly(isoOrDate: string): string {
  try {
    const d = new Date(isoOrDate);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  } catch {
    return '';
  }
}

function formatHistoryDateHeader(dateKey: string, todayKey: string): { title: string; relative?: string; weekday: string } {
  const d = new Date(`${dateKey}T00:00:00`);
  const today = new Date(`${todayKey}T00:00:00`);
  const diffDays = Math.round((today.getTime() - d.getTime()) / 86400000);

  const weekday = d.toLocaleDateString(undefined, { weekday: 'long' });
  const formattedDate = d.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  if (diffDays === 0) {
    return { title: `${weekday}, ${formattedDate}`, relative: 'Today', weekday };
  }
  if (diffDays === 1) {
    return { title: `${weekday}, ${formattedDate}`, relative: 'Yesterday', weekday };
  }
  return { title: `${weekday}, ${formattedDate}`, weekday };
}

export const StatisticsView: React.FC<StatisticsViewProps> = ({ state, onOpenCardStudio }) => {
  const [period, setPeriod] = useState<'daily' | 'weekly' | 'monthly'>('weekly');
  const [historyRange, setHistoryRange] = useState<HistoryTimeRange>('7d');
  const [historyCategory, setHistoryCategory] = useState<HistoryCategoryFilter>('all');
  const [historySearch, setHistorySearch] = useState('');
  const [expandedGymSessionIds, setExpandedGymSessionIds] = useState<Set<string>>(new Set());

  const unitMeters = state.settings.distanceUnit === 'mi' ? 1609.344 : 1000;
  const weightMult = state.settings.weightUnit === 'lb' ? 2.20462 : 1;

  const progress = computeProgressMetrics(state);
  const streak = useMemo(() => computeStreakAnalytics(state), [state]);

  const stats = useMemo(() => {
    const now = new Date();
    const todayStr = progress.today;
    const cutoff = new Date();
    cutoff.setDate(now.getDate() - (period === 'daily' ? 0 : period === 'weekly' ? 6 : 29));
    cutoff.setHours(0, 0, 0, 0);

    const inRange = (isoDate: string) => {
      const localKey = toLocalDateKey(isoDate);
      if (!localKey) return false;
      if (period === 'daily') return localKey === todayStr;
      return new Date(`${localKey}T00:00:00`).getTime() >= cutoff.getTime();
    };

    const tasks = state.tasks.filter((t) => inRange(t.scheduledDate));
    const doneTasks = tasks.filter((t) => t.status === 'completed');
    const completionPct = tasks.length === 0 ? 0 : Math.round((doneTasks.length / tasks.length) * 100);

    const runs = state.runs.filter((r) => inRange(r.createdAt));
    const runDist = runs.reduce((s, r) => s + r.distanceM, 0) / unitMeters;
    const jogCount = runs.filter((r) => r.runType === 'easy' || r.runType === 'endurance' || r.runType === 'tempo').length;
    const sprintCount = runs.filter((r) => r.runType === 'sprint' || r.runType === 'interval').length;

    const gym = state.gymSessions.filter((g) => inRange(g.createdAt));
    const gymVolume = gym.reduce((s, g) => s + g.totalVolumeKg, 0) * weightMult;

    const studyMin = state.studyRecords.filter((s) => inRange(s.date)).reduce((sum, s) => sum + s.durationMin, 0);
    const readingMin = state.books.reduce((sum, b) => {
      if (Array.isArray(b.readingSessions) && b.readingSessions.length > 0) {
        return (
          sum +
          b.readingSessions
            .filter((sess) => inRange(sess.date || sess.createdAt))
            .reduce((sSum, sess) => sSum + (sess.minutes || 0), 0)
        );
      }
      return sum + (inRange(b.updatedAt) ? b.totalMinutes : 0);
    }, 0);

    const goalScope = period === 'monthly' ? 'monthly' : 'weekly';
    const goalKey = period === 'monthly' ? getMonthKey() : getISOWeekKey();
    const relevantGoals = state.goals.filter((g) => g.scope === goalScope && g.periodKey === goalKey);
    const goalsDone = relevantGoals.filter((g) => g.completed).length;

    const catCounts: Record<string, number> = {};
    for (const t of doneTasks) {
      if (!state.settings.showHealthCategoriesInStats && t.category === 'health_habit') continue;
      catCounts[t.category] = (catCounts[t.category] || 0) + 1;
    }

    const pushups = state.calisthenicsLogs
      .filter((l) => l.exercise === 'pushup' && inRange(l.date))
      .reduce((s, l) => s + l.sets.reduce((a, b) => a + b, 0), 0);
    const pullups = state.calisthenicsLogs
      .filter((l) => l.exercise === 'pullup' && inRange(l.date))
      .reduce((s, l) => s + l.sets.reduce((a, b) => a + b, 0), 0);

    // Prevent double-counting: skip doneTasks whose time is already represented in structured records
    const linkedStudyTaskIds = new Set(
      state.studyRecords.map((s) => s.taskId).filter((id): id is string => Boolean(id))
    );
    const linkedRunTaskIds = new Set(
      state.runs.map((r) => r.taskId).filter((id): id is string => Boolean(id))
    );
    const linkedGymTaskIds = new Set(
      state.gymSessions.map((g) => g.taskId).filter((id): id is string => Boolean(id))
    );
    const autoStudyIds = new Set(
      state.studyRecords
        .filter((s) => s.id.startsWith('std_tsk_'))
        .map((s) => s.id.replace('std_tsk_', ''))
    );

    const standaloneDoneTaskMin = doneTasks
      .filter(
        (t) =>
          !linkedStudyTaskIds.has(t.id) &&
          !autoStudyIds.has(t.id) &&
          !linkedRunTaskIds.has(t.id) &&
          !linkedGymTaskIds.has(t.id)
      )
      .reduce((s, t) => s + (t.targetMinutes || 25), 0);

    const gymMin = Math.round(gym.reduce((s, g) => s + g.durationSec, 0) / 60);
    const medMin = Math.round(
      state.meditations
        .filter((m) => inRange(m.createdAt))
        .reduce((s, m) => s + m.durationSec, 0) / 60
    );

    const timeInvestedMin =
      standaloneDoneTaskMin +
      studyMin +
      readingMin +
      gymMin +
      medMin +
      Math.round(runs.reduce((s, r) => s + r.movingSec, 0) / 60);

    return {
      tasksCount: tasks.length,
      doneCount: doneTasks.length,
      completionPct,
      runDist,
      runCount: runs.length,
      jogCount,
      sprintCount,
      gymCount: gym.length,
      gymVolume,
      studyHours: (studyMin / 60).toFixed(1),
      readingHours: (readingMin / 60).toFixed(1),
      relevantGoals: relevantGoals.length,
      goalsDone,
      catCounts,
      pushups,
      pullups,
      timeInvestedMin,
    };
  }, [state, period, unitMeters, weightMult, progress.today]);

  const catEntries = Object.entries(stats.catCounts).sort((a, b) => b[1] - a[1]);
  const maxCatCount = catEntries.length > 0 ? catEntries[0][1] : 1;

  // Toggle individual gym session expanded state (default expanded if not explicitly collapsed)
  const toggleGymSessionExpanded = (sessionId: string) => {
    setExpandedGymSessionIds((prev) => {
      const next = new Set(prev);
      if (next.has(sessionId)) {
        next.delete(sessionId);
      } else {
        next.add(sessionId);
      }
      return next;
    });
  };

  // Compile universal chronological history items
  const historyData = useMemo(() => {
    const items: NormalizedHistoryItem[] = [];
    const now = new Date();
    const cutoffDate = new Date();
    if (historyRange === '7d') {
      cutoffDate.setDate(now.getDate() - 6);
      cutoffDate.setHours(0, 0, 0, 0);
    } else if (historyRange === '30d') {
      cutoffDate.setDate(now.getDate() - 29);
      cutoffDate.setHours(0, 0, 0, 0);
    }

    const isDateInFilter = (dateKey: string | null): boolean => {
      if (!dateKey) return false;
      if (historyRange === 'all') return true;
      const t = new Date(`${dateKey}T00:00:00`).getTime();
      return t >= cutoffDate.getTime();
    };

    // 1. Gym Sessions
    for (const session of state.gymSessions) {
      const dateKey = toLocalDateKey(session.scheduledDate || session.createdAt);
      if (!dateKey || !isDateInFilter(dateKey)) continue;

      const completedSetsCount = session.exercises.reduce(
        (sum, ex) => sum + ex.sets.filter((s) => s.completed).length,
        0
      );
      const totalRepsCount = session.exercises.reduce(
        (sum, ex) => sum + ex.sets.filter((s) => s.completed).reduce((rSum, s) => rSum + (s.reps || 0), 0),
        0
      );

      items.push({
        id: `gym_${session.id}`,
        kind: 'gym',
        dateKey,
        timestamp: new Date(session.createdAt).getTime() || 0,
        timeLabel: formatTimeOnly(session.createdAt),
        title: session.routineName || 'Gym Workout',
        subtitle: `${session.exercises.length} exercise${session.exercises.length === 1 ? '' : 's'} · ${completedSetsCount} sets · ${totalRepsCount} total reps`,
        category: 'workout',
        gymSession: session,
      });
    }

    // 2. Calisthenics Logs (Push-ups, Pull-ups)
    for (const log of state.calisthenicsLogs) {
      const dateKey = toLocalDateKey(log.date || log.createdAt);
      if (!dateKey || !isDateInFilter(dateKey)) continue;

      const totalReps = log.sets.reduce((a, b) => a + b, 0);
      const isPushup = log.exercise === 'pushup';
      const exerciseTitle = isPushup ? 'Push-Ups' : 'Pull-Ups';
      const setsStr = log.sets.join(', ');
      const loadStr = log.loadType === 'weighted' ? `+${log.loadKg}kg` : log.loadType;

      items.push({
        id: `cal_${log.id}`,
        kind: 'calisthenics',
        dateKey,
        timestamp: new Date(log.createdAt || `${dateKey}T12:00:00`).getTime() || 0,
        timeLabel: formatTimeOnly(log.createdAt),
        title: `${exerciseTitle} — ${totalReps} Reps`,
        subtitle: `${log.sets.length} sets (${setsStr} reps) · ${log.variation} · ${loadStr}`,
        category: 'fitness',
        calisthenicsLog: log,
      });
    }

    // 3. Runs
    for (const run of state.runs) {
      const dateKey = toLocalDateKey(run.createdAt);
      if (!dateKey || !isDateInFilter(dateKey)) continue;

      const dist = (run.distanceM / unitMeters).toFixed(2);
      items.push({
        id: `run_${run.id}`,
        kind: 'run',
        dateKey,
        timestamp: new Date(run.createdAt).getTime() || 0,
        timeLabel: formatTimeOnly(run.createdAt),
        title: run.title || `${run.runType.toUpperCase()} Run`,
        subtitle: `${dist} ${state.settings.distanceUnit} in ${formatDurationSec(run.movingSec)} · ${run.runType}`,
        category: 'fitness',
        run,
      });
    }

    // 4. Study Records
    for (const study of state.studyRecords) {
      const dateKey = toLocalDateKey(study.date || study.createdAt);
      if (!dateKey || !isDateInFilter(dateKey)) continue;

      items.push({
        id: `study_${study.id}`,
        kind: 'study',
        dateKey,
        timestamp: new Date(study.createdAt || `${dateKey}T12:00:00`).getTime() || 0,
        timeLabel: formatTimeOnly(study.createdAt),
        title: `${study.subject} — ${study.topic}`,
        subtitle: `${study.durationMin} min focus · ${study.kind.replace('_', ' ')}`,
        category: 'academic',
        studyRecord: study,
      });
    }

    // 5. Books & Reading Sessions
    for (const book of state.books) {
      if (Array.isArray(book.readingSessions) && book.readingSessions.length > 0) {
        for (const session of book.readingSessions) {
          const dateKey = toLocalDateKey(session.date || session.createdAt);
          if (!dateKey || !isDateInFilter(dateKey)) continue;

          items.push({
            id: `read_sess_${session.id}`,
            kind: 'reading',
            dateKey,
            timestamp: new Date(session.createdAt || `${dateKey}T12:00:00`).getTime() || 0,
            timeLabel: formatTimeOnly(session.createdAt),
            title: `Reading: ${book.title}`,
            subtitle: `${session.pages} pages in ${session.minutes}m · by ${book.author}`,
            category: 'reading',
            bookSession: { book, session },
          });
        }
      } else if (book.finished && isDateInFilter(toLocalDateKey(book.updatedAt))) {
        const dateKey = toLocalDateKey(book.updatedAt)!;
        items.push({
          id: `read_fin_${book.id}`,
          kind: 'reading',
          dateKey,
          timestamp: new Date(book.updatedAt).getTime() || 0,
          timeLabel: formatTimeOnly(book.updatedAt),
          title: `Finished Book: ${book.title}`,
          subtitle: `Completed ${book.totalPages} pages · by ${book.author}`,
          category: 'reading',
        });
      }
    }

    // 6. Completed Tasks
    for (const task of state.tasks) {
      if (task.status !== 'completed') continue;
      const dateKey = toLocalDateKey(task.completedAt || task.scheduledDate);
      if (!dateKey || !isDateInFilter(dateKey)) continue;

      items.push({
        id: `task_${task.id}`,
        kind: 'task',
        dateKey,
        timestamp: task.completedAt ? new Date(task.completedAt).getTime() : new Date(`${dateKey}T12:00:00`).getTime(),
        timeLabel: task.completedAt ? formatTimeOnly(task.completedAt) : '',
        title: task.title,
        subtitle: `Completed task · ${CATEGORY_META[task.category]?.label || task.category}${task.targetMinutes ? ` · ${task.targetMinutes}m target` : ''}`,
        category: task.category,
        task,
      });
    }

    // Filter by Category
    const categoryFiltered = items.filter((item) => {
      if (historyCategory === 'all') return true;
      if (historyCategory === 'gym') return item.kind === 'gym' || item.kind === 'calisthenics';
      if (historyCategory === 'cardio') return item.kind === 'run';
      if (historyCategory === 'academic') return item.kind === 'study' || item.kind === 'reading';
      if (historyCategory === 'tasks') return item.kind === 'task';
      return true;
    });

    // Filter by Search Query
    const searchLower = historySearch.trim().toLowerCase();
    const searched = searchLower
      ? categoryFiltered.filter((item) => {
          if (item.title.toLowerCase().includes(searchLower)) return true;
          if (item.subtitle?.toLowerCase().includes(searchLower)) return true;
          if (item.gymSession) {
            if (item.gymSession.routineName.toLowerCase().includes(searchLower)) return true;
            if (item.gymSession.exercises.some((e) => e.name.toLowerCase().includes(searchLower))) return true;
          }
          if (item.calisthenicsLog) {
            if (item.calisthenicsLog.exercise.toLowerCase().includes(searchLower)) return true;
            if (item.calisthenicsLog.variation.toLowerCase().includes(searchLower)) return true;
          }
          if (item.studyRecord) {
            if (item.studyRecord.subject.toLowerCase().includes(searchLower)) return true;
            if (item.studyRecord.topic.toLowerCase().includes(searchLower)) return true;
          }
          if (item.bookSession) {
            if (item.bookSession.book.title.toLowerCase().includes(searchLower)) return true;
            if (item.bookSession.book.author.toLowerCase().includes(searchLower)) return true;
          }
          return false;
        })
      : categoryFiltered;

    // Group items by dateKey
    const dayMap = new Map<string, NormalizedHistoryItem[]>();
    for (const item of searched) {
      const existing = dayMap.get(item.dateKey) || [];
      existing.push(item);
      dayMap.set(item.dateKey, existing);
    }

    // Also include any dates in the range that had scheduled tasks even if no structured workout happened,
    // so the user can verify their daily streak and task compliance audit
    if (historyCategory === 'all' || historyCategory === 'tasks') {
      const allScheduledDates = new Set<string>();
      for (const t of state.tasks) {
        const dKey = toLocalDateKey(t.scheduledDate);
        if (dKey && isDateInFilter(dKey)) {
          allScheduledDates.add(dKey);
        }
      }
      for (const dKey of allScheduledDates) {
        if (!dayMap.has(dKey)) {
          dayMap.set(dKey, []);
        }
      }
    }

    // Sort days descending (Today, Yesterday, earlier dates...)
    const sortedDateKeys = Array.from(dayMap.keys()).sort((a, b) => b.localeCompare(a));

    const dayBuckets = sortedDateKeys.map((dateKey) => {
      const dayItems = dayMap.get(dateKey) || [];
      dayItems.sort((a, b) => b.timestamp - a.timestamp);

      // Compute task compliance for this specific day
      const dayTasks = state.tasks.filter((t) => toLocalDateKey(t.scheduledDate) === dateKey);
      const totalScheduled = dayTasks.length;
      const completedScheduled = dayTasks.filter((t) => t.status === 'completed').length;
      const isStreakQualified = totalScheduled > 0 && completedScheduled === totalScheduled;
      const completionPct = totalScheduled > 0 ? Math.round((completedScheduled / totalScheduled) * 100) : 0;

      return {
        dateKey,
        header: formatHistoryDateHeader(dateKey, progress.today),
        items: dayItems,
        taskCompliance: {
          totalScheduled,
          completedScheduled,
          isStreakQualified,
          completionPct,
        },
      };
    });

    return {
      totalItems: searched.length,
      dayBuckets,
    };
  }, [
    state.gymSessions,
    state.calisthenicsLogs,
    state.runs,
    state.studyRecords,
    state.books,
    state.tasks,
    state.settings.distanceUnit,
    unitMeters,
    historyRange,
    historyCategory,
    historySearch,
    progress.today,
  ]);

  return (
    <div className="space-y-3.5 animate-lu-rise">
      <SectionHeader
        kicker="Verified Telemetry"
        title="Statistics & Progress"
        subtitle="Computed exclusively from real saved records — zero placeholder metrics."
        right={
          <div className="flex gap-1 p-1 rounded-xl lu-plate">
            {(['daily', 'weekly', 'monthly'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPeriod(p)}
                className={`min-h-[34px] px-3.5 rounded-lg text-xs font-medium capitalize cursor-pointer transition-colors ${
                  period === p ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold' : 'text-[var(--muted)] hover:text-[var(--fg)]'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        }
      />

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="rounded-xl lu-plate p-3.5 sm:p-4 space-y-0.5">
          <div className="text-[11px] font-mono-num uppercase tracking-[0.08em] text-[var(--muted)]">Completion</div>
          <div className="font-mono-num text-2xl sm:text-3xl font-semibold text-[var(--accent-text)]">{stats.completionPct}%</div>
          <div className="text-xs text-[var(--muted)] font-mono-num">{stats.doneCount}/{stats.tasksCount} tasks</div>
        </div>
        <div className="rounded-xl lu-plate p-3.5 sm:p-4 space-y-0.5">
          <div className="text-[11px] font-mono-num uppercase tracking-[0.08em] text-[var(--muted)]">Study vs. Reading</div>
          <div className="font-mono-num text-xl sm:text-2xl font-semibold text-[var(--fg)]">{stats.studyHours}h / {stats.readingHours}h</div>
          <div className="text-xs text-[var(--muted)]">Academic · Personal</div>
        </div>
        <div className="rounded-xl lu-plate p-3.5 sm:p-4 space-y-0.5">
          <div className="text-[11px] font-mono-num uppercase tracking-[0.08em] text-[var(--muted)]">Running Distance</div>
          <div className="font-mono-num text-2xl sm:text-3xl font-semibold text-[var(--emerald)]">
            {stats.runDist.toFixed(1)}<span className="text-sm font-normal text-[var(--muted)] ml-1">{state.settings.distanceUnit}</span>
          </div>
          <div className="text-xs text-[var(--muted)]">{stats.jogCount} jog · {stats.sprintCount} sprint</div>
        </div>
        <div className="rounded-xl lu-plate p-3.5 sm:p-4 space-y-0.5">
          <div className="text-[11px] font-mono-num uppercase tracking-[0.08em] text-[var(--muted)]">Gym &amp; Volume</div>
          <div className="font-mono-num text-xl sm:text-2xl font-semibold text-[var(--gold)]">
            {Math.round(stats.gymVolume)}<span className="text-xs font-normal text-[var(--muted)] ml-1">{state.settings.weightUnit}</span>
          </div>
          <div className="text-xs text-[var(--muted)]">{stats.gymCount} sessions · {stats.pushups} push · {stats.pullups} pull</div>
        </div>
      </div>

      {/* Consistency Chart (last 7 days) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-semibold">7-Day Consistency</h3>
            <span className="text-xs font-mono-num text-[var(--muted)]">
              {progress.activeWeekDays}/7 active · ~{Math.round(stats.timeInvestedMin / 60 * 10) / 10}h invested
            </span>
          </div>
          <div className="grid grid-cols-7 gap-2 items-end h-32 pt-3">
            {progress.weekDays.map((d) => (
              <div key={d.date} className="flex flex-col items-center gap-1.5 h-full justify-end">
                <span className="text-[10px] font-mono-num text-[var(--muted)]">{d.pct}%</span>
                <div className="w-full max-w-[38px] flex-1 rounded-lg bg-[var(--surface-2)] flex items-end overflow-hidden">
                  <div
                    className="w-full rounded-t-md transition-all duration-300"
                    style={{
                      height: `${d.pct}%`,
                      background: 'linear-gradient(180deg, var(--accent-2), var(--accent))',
                    }}
                  />
                </div>
                <span className="text-xs text-[var(--muted)]">{d.label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Category Distribution */}
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-semibold">Category Distribution</h3>
            <span className="text-xs text-[var(--muted)] font-mono-num">
              Goals: {stats.goalsDone}/{stats.relevantGoals}
            </span>
          </div>
          {catEntries.length === 0 ? (
            <p className="text-sm text-[var(--muted)] py-8 text-center">
              Complete activities to see your authentic breakdown across study, reading, fitness, and relationships.
            </p>
          ) : (
            <div className="space-y-3">
              {catEntries.map(([catKey, count]) => {
                const meta = CATEGORY_META[catKey as TaskCategory] || CATEGORY_META.general;
                return (
                  <div key={catKey} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-[var(--fg)]">{meta.label}</span>
                      <span className="font-mono-num text-[var(--muted)]">{count}</span>
                    </div>
                    <div className="h-2 rounded-full bg-[var(--surface-2)] overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${(count / maxCatCount) * 100}%`, backgroundColor: meta.color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Streaks & Milestones */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-base font-semibold">Streak & Recovery Rhythm</h3>
            <span className="text-[11px] text-[var(--muted)]">
              {streak.todayCompleted
                ? 'Today logged (100%)'
                : streak.pendingToday
                  ? 'Pending today'
                  : 'Ready to start'}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            <div className="flex items-center gap-3">
              <Flame className="w-5 h-5 text-[var(--gold)] shrink-0" />
              <div>
                <div className="font-mono-num text-2xl font-semibold">{streak.currentStreak}</div>
                <div className="text-xs text-[var(--muted)]">Current streak</div>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Trophy className="w-5 h-5 text-[var(--accent)] shrink-0" />
              <div>
                <div className="font-mono-num text-2xl font-semibold">{streak.bestStreak}</div>
                <div className="text-xs text-[var(--muted)]">Best streak</div>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Calendar className="w-5 h-5 text-[var(--accent-2)] shrink-0" />
              <div>
                <div className="font-mono-num text-2xl font-semibold">{streak.totalSuccessfulDays}</div>
                <div className="text-xs text-[var(--muted)]">Successful days</div>
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 pt-1 text-xs">
            <div className="rounded-xl bg-[var(--surface-2)]/60 px-3.5 py-2.5 flex items-center justify-between">
              <span className="text-[var(--muted)]">Weekly (7d)</span>
              <span className="font-mono-num font-medium text-[var(--fg)]">
                {streak.weeklyActiveDays}/7 · {streak.weeklyPct}%
              </span>
            </div>
            <div className="rounded-xl bg-[var(--surface-2)]/60 px-3.5 py-2.5 flex items-center justify-between">
              <span className="text-[var(--muted)]">Monthly (30d)</span>
              <span className="font-mono-num font-medium text-[var(--fg)]">
                {streak.monthlyActiveDays}/30 · {streak.monthlyPct}%
              </span>
            </div>
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-[var(--muted)]">
              <span>Milestones</span>
              {streak.nextMilestone && (
                <span className="font-mono-num">Next: {streak.nextMilestone}d</span>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {STREAK_MILESTONES.map((m) => {
                const reached = streak.bestStreak >= m;
                return (
                  <span
                    key={m}
                    className={`px-2 py-1 rounded-md font-mono-num text-[11px] border ${
                      reached
                        ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--fg)]'
                        : 'border-[var(--border)] bg-[var(--surface-2)]/40 text-[var(--muted)]'
                    }`}
                  >
                    {m}d
                  </span>
                );
              })}
            </div>
          </div>
          <p className="text-xs text-[var(--muted)] leading-relaxed">
            Streaks advance when all scheduled tasks for the day reach 100% completion. Days stay open until midnight with zero guilt.
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-2.5">
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4 text-[var(--gold)]" />
            <h3 className="font-display text-base font-semibold">Recognised Achievements</h3>
          </div>
          {state.achievements.length === 0 ? (
            <p className="text-xs sm:text-sm text-[var(--muted)]">
              Milestones unlock automatically from real verified activity logs (first 5 km run, 200 push-ups day, 5 study hours, weekly goal, and more).
            </p>
          ) : (
            <div className="divide-y divide-[var(--border)]">
              {[...state.achievements].reverse().slice(0, 6).map((a) => (
                <div key={a.id} className="py-2 space-y-0.5">
                  <div className="text-sm font-medium text-[var(--fg)]">{a.title}</div>
                  <div className="text-xs text-[var(--muted)]">{a.message}</div>
                  <div className="text-[11px] text-[var(--accent-2)]">{a.recoveryNote}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 12-Week Calendar Heatmap & Streak History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-base font-semibold">12-Week Streak Heatmap</h3>
            <span className="text-[11px] text-[var(--muted)] font-mono-num">
              {streak.heatmapDays.filter((d) => d.active).length}/84 days active
            </span>
          </div>
          <div className="grid grid-cols-12 gap-1.5">
            {streak.heatmapDays.map((day) => {
              const opacity = !day.active
                ? 0
                : day.activityCount >= 4
                  ? 1
                  : day.activityCount >= 2
                    ? 0.72
                    : 0.45;
              return (
                <div
                  key={day.date}
                  title={`${day.date}: ${day.active ? `${day.activityCount} qualifying record${day.activityCount === 1 ? '' : 's'} (1 streak day)` : 'No qualifying activity'}`}
                  className={`aspect-square rounded-[4px] border ${
                    day.isToday ? 'border-[var(--accent-2)]' : 'border-[var(--border)]/70'
                  } bg-[var(--surface-2)] overflow-hidden`}
                >
                  {day.active && (
                    <div
                      className="w-full h-full"
                      style={{
                        backgroundColor: 'var(--accent)',
                        opacity,
                      }}
                    />
                  )}
                </div>
              );
            })}
          </div>
          <div className="flex items-center justify-between text-[10px] text-[var(--muted)]">
            <span>{streak.heatmapDays[0]?.date}</span>
            <div className="flex items-center gap-1.5">
              <span>Quiet</span>
              <span className="w-2.5 h-2.5 rounded-[2px] bg-[var(--surface-2)] border border-[var(--border)]" />
              <span className="w-2.5 h-2.5 rounded-[2px]" style={{ backgroundColor: 'var(--accent)', opacity: 0.45 }} />
              <span className="w-2.5 h-2.5 rounded-[2px]" style={{ backgroundColor: 'var(--accent)', opacity: 0.72 }} />
              <span className="w-2.5 h-2.5 rounded-[2px]" style={{ backgroundColor: 'var(--accent)', opacity: 1 }} />
              <span>Full day</span>
            </div>
            <span>Today</span>
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-base font-semibold">Streak History</h3>
            <span className="text-[11px] text-[var(--muted)] font-mono-num">
              Longest: {streak.calculatedBestStreak}d
            </span>
          </div>
          {streak.history.length === 0 ? (
            <p className="text-xs sm:text-sm text-[var(--muted)] py-5 text-center">
              Your consecutive-day runs will appear here once you complete a 100% scheduled day.
            </p>
          ) : (
            <div className="divide-y divide-[var(--border)] max-h-56 overflow-y-auto">
              {streak.history.slice(0, 10).map((span) => (
                <div key={`${span.startDate}_${span.endDate}`} className="py-2 flex items-center justify-between text-xs gap-3">
                  <div className="space-y-0.5">
                    <div className="font-mono-num text-[var(--fg)]">
                      {span.startDate === span.endDate ? span.startDate : `${span.startDate} → ${span.endDate}`}
                    </div>
                    {span.isCurrent && (
                      <div className="text-[10px] text-[var(--accent-2)]">Current active streak</div>
                    )}
                  </div>
                  <span className="font-mono-num text-sm font-semibold text-[var(--fg)] shrink-0">
                    {span.length} {span.length === 1 ? 'day' : 'days'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* UNIVERSAL ACTIVITY HISTORY & DAILY AUDIT */}
      <section className="space-y-3 pt-1">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 border-b border-[var(--border)] pb-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5">
              <History className="w-6 h-6 text-[var(--accent-2)]" />
              <h3 className="font-display text-xl font-bold text-[var(--fg)]">
                Universal Activity History & Daily Audit
              </h3>
            </div>
            <p className="text-xs text-[var(--muted)]">
              Chronological log of your completed gym workouts, push-ups, runs, study, and daily task completion.
            </p>
          </div>

          {/* Time range selector */}
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--surface)] border border-[var(--border)] self-start sm:self-auto">
            {(
              [
                { id: '7d', label: '7 Days' },
                { id: '30d', label: '30 Days' },
                { id: 'all', label: 'All Time' },
              ] as const
            ).map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setHistoryRange(r.id)}
                className={`min-h-[34px] px-3.5 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                  historyRange === r.id
                    ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold shadow-sm'
                    : 'text-[var(--muted)] hover:text-[var(--fg)]'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>

        {/* Filters and search toolbar */}
        <div className="flex flex-col md:flex-row items-stretch md:items-center gap-2.5">
          {/* Category tabs */}
          <div className="flex items-center gap-1 overflow-x-auto pb-1 md:pb-0 scrollbar-none">
            {(
              [
                { id: 'all', label: 'All Activities', icon: Activity },
                { id: 'gym', label: 'Gym & Calisthenics', icon: Dumbbell },
                { id: 'cardio', label: 'Running & Cardio', icon: Zap },
                { id: 'academic', label: 'Study & Reading', icon: BookOpen },
                { id: 'tasks', label: 'Completed Tasks', icon: CheckCircle2 },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const isActive = historyCategory === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setHistoryCategory(tab.id)}
                  className={`min-h-[36px] px-3 rounded-xl text-xs font-medium flex items-center gap-1.5 shrink-0 border transition-colors cursor-pointer ${
                    isActive
                      ? 'border-[var(--accent-2)] bg-[var(--accent-2)]/15 text-[var(--fg)] font-semibold'
                      : 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--fg)]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Search box */}
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)] pointer-events-none" />
            <input
              type="text"
              value={historySearch}
              onChange={(e) => setHistorySearch(e.target.value)}
              placeholder="Search exercise, workout, topic, book..."
              className="w-full h-9 pl-9 pr-3 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs text-[var(--fg)] placeholder:text-[var(--muted)] focus:outline-none focus:border-[var(--accent-2)]"
            />
            {historySearch && (
              <button
                type="button"
                onClick={() => setHistorySearch('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs text-[var(--muted)] hover:text-[var(--fg)] p-0.5 cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {/* History Feed Content */}
        {historyData.dayBuckets.length === 0 ? (
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-10 text-center space-y-3">
            <History className="w-10 h-10 text-[var(--muted)] mx-auto opacity-50" />
            <div className="text-sm font-medium text-[var(--fg)]">No recorded activities found</div>
            <p className="text-xs text-[var(--muted)] max-w-sm mx-auto">
              {historySearch
                ? `No items matched "${historySearch}". Try clearing your search or switching categories.`
                : 'As you complete workouts, calisthenics, runs, study blocks, reading sessions, and daily tasks, they will appear here.'}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {historyData.dayBuckets.map((bucket) => {
              const { taskCompliance, items, header, dateKey } = bucket;

              return (
                <div
                  key={dateKey}
                  className="rounded-2xl border border-[var(--border)] bg-[var(--surface)]/90 overflow-hidden shadow-sm hover:border-[var(--border)]/90 transition-colors"
                >
                  {/* Day Header */}
                  <div className="px-3.5 py-2.5 sm:px-4 sm:py-3 border-b border-[var(--border)]/70 flex flex-wrap items-center justify-between gap-2.5 bg-[var(--surface-2)]/30">
                    <div className="flex items-center gap-2 flex-wrap">
                      <div className="w-2 h-2 rounded-full bg-[var(--accent-2)] shrink-0" />
                      <h4 className="font-display text-sm sm:text-base font-semibold text-[var(--fg)]">
                        {header.title}
                      </h4>
                      {header.relative && (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-[var(--accent)]/15 text-[var(--accent-2)] border border-[var(--accent-2)]/30">
                          {header.relative}
                        </span>
                      )}
                    </div>

                    {/* Day's Task & Streak Compliance Badge */}
                    <div className="flex items-center gap-2">
                      {taskCompliance.totalScheduled > 0 ? (
                        <div
                          className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-mono-num font-medium border ${
                            taskCompliance.isStreakQualified
                              ? 'bg-[var(--emerald)]/15 border-[var(--emerald)]/30 text-[var(--emerald)]'
                              : 'bg-[var(--gold)]/10 border-[var(--gold)]/30 text-[var(--gold)]'
                          }`}
                        >
                          {taskCompliance.isStreakQualified ? (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              <span>100% Tasks Complete · Streak Continued</span>
                              <span className="opacity-80">
                                ({taskCompliance.completedScheduled}/{taskCompliance.totalScheduled})
                              </span>
                            </>
                          ) : (
                            <>
                              <Clock className="w-3.5 h-3.5 shrink-0" />
                              <span>
                                {taskCompliance.completedScheduled}/{taskCompliance.totalScheduled} tasks ({taskCompliance.completionPct}%)
                              </span>
                            </>
                          )}
                        </div>
                      ) : (
                        <span className="text-[11px] text-[var(--muted)] italic">
                          No tasks scheduled
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Day Items List */}
                  <div className="p-3.5 sm:p-4 space-y-2.5">
                    {items.length === 0 ? (
                      <div className="text-xs text-[var(--muted)] py-1.5 italic">
                        {taskCompliance.totalScheduled > 0
                          ? `Scheduled ${taskCompliance.totalScheduled} tasks on this day (${taskCompliance.completedScheduled} completed).`
                          : 'No activities logged for this day.'}
                      </div>
                    ) : (
                      items.map((item) => {
                        // 1. Gym Workout Item with Full Exercise Breakdown
                        if (item.kind === 'gym' && item.gymSession) {
                          const s = item.gymSession;
                          const isCollapsed = expandedGymSessionIds.has(s.id);
                          const sessionVolume = Math.round(s.totalVolumeKg * weightMult);
                          const prs = s.personalRecords || [];

                          return (
                            <div
                              key={item.id}
                              className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/40 p-3.5 space-y-2.5"
                            >
                              {/* Header */}
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2.5">
                                  <div className="p-2 rounded-lg bg-[var(--gold)]/15 text-[var(--gold)] shrink-0">
                                    <Dumbbell className="w-4 h-4" />
                                  </div>
                                  <div>
                                    <div className="flex items-center gap-2">
                                      <span className="font-display font-semibold text-sm text-[var(--fg)]">
                                        {s.routineName || 'Custom Gym Workout'}
                                      </span>
                                      {item.timeLabel && (
                                        <span className="text-[11px] text-[var(--muted)]">
                                          {item.timeLabel}
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-xs text-[var(--muted)]">
                                      {s.exercises.length} exercise{s.exercises.length === 1 ? '' : 's'} performed
                                    </p>
                                  </div>
                                </div>

                                {/* Actions */}
                                <div className="flex items-center gap-2">
                                  {onOpenCardStudio && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onOpenCardStudio({
                                          template: 'gym',
                                          title: s.routineName || 'Gym Workout',
                                          subtitle: `${header.weekday} · ${s.exercises.length} exercises completed`,
                                          metrics: [
                                            {
                                              key: 'vol',
                                              label: `Volume (${state.settings.weightUnit})`,
                                              value: String(sessionVolume),
                                              enabled: true,
                                            },
                                            {
                                              key: 'dur',
                                              label: 'Duration',
                                              value: formatDurationSec(s.durationSec),
                                              enabled: true,
                                            },
                                            {
                                              key: 'sets',
                                              label: 'Sets',
                                              value: String(
                                                s.exercises.reduce(
                                                  (acc, ex) => acc + ex.sets.filter((st) => st.completed).length,
                                                  0
                                                )
                                              ),
                                              enabled: true,
                                            },
                                          ],
                                        });
                                      }}
                                      className="min-h-[30px] px-2.5 rounded-lg text-xs font-medium border border-[var(--accent-2)]/40 text-[var(--accent-2)] hover:bg-[var(--accent-2)]/10 flex items-center gap-1 cursor-pointer transition-colors"
                                      title="Generate shareable activity card"
                                    >
                                      <Share2 className="w-3 h-3" />
                                      <span>Card</span>
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => toggleGymSessionExpanded(s.id)}
                                    className="min-h-[30px] px-2 rounded-lg text-xs font-medium text-[var(--muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-2)] flex items-center gap-1 cursor-pointer"
                                  >
                                    <span>{isCollapsed ? 'Show Sets' : 'Hide Sets'}</span>
                                    {isCollapsed ? (
                                      <ChevronDown className="w-3.5 h-3.5" />
                                    ) : (
                                      <ChevronUp className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                </div>
                              </div>

                              {/* KPI Chips */}
                              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1 text-xs">
                                <div className="rounded-lg bg-[var(--surface)] p-2.5 border border-[var(--border)]">
                                  <div className="text-[10px] text-[var(--muted)]">Duration</div>
                                  <div className="font-mono-num font-semibold text-[var(--fg)]">
                                    {formatDurationSec(s.durationSec)}
                                  </div>
                                </div>
                                <div className="rounded-lg bg-[var(--surface)] p-2.5 border border-[var(--border)]">
                                  <div className="text-[10px] text-[var(--muted)]">Total Volume</div>
                                  <div className="font-mono-num font-semibold text-[var(--gold)]">
                                    {sessionVolume} {state.settings.weightUnit}
                                  </div>
                                </div>
                                <div className="rounded-lg bg-[var(--surface)] p-2.5 border border-[var(--border)]">
                                  <div className="text-[10px] text-[var(--muted)]">Completed Sets</div>
                                  <div className="font-mono-num font-semibold text-[var(--fg)]">
                                    {s.exercises.reduce((acc, ex) => acc + ex.sets.filter((st) => st.completed).length, 0)}
                                  </div>
                                </div>
                                <div className="rounded-lg bg-[var(--surface)] p-2.5 border border-[var(--border)]">
                                  <div className="text-[10px] text-[var(--muted)]">Total Reps</div>
                                  <div className="font-mono-num font-semibold text-[var(--fg)]">
                                    {s.exercises.reduce(
                                      (acc, ex) =>
                                        acc +
                                        ex.sets
                                          .filter((st) => st.completed)
                                          .reduce((rSum, st) => rSum + (st.reps || 0), 0),
                                      0
                                    )}
                                  </div>
                                </div>
                              </div>

                              {/* PRs Callout if any */}
                              {prs.length > 0 && (
                                <div className="rounded-lg bg-[var(--gold)]/10 border border-[var(--gold)]/30 p-2.5 text-xs text-[var(--gold)] space-y-1">
                                  <div className="flex items-center gap-1.5 font-semibold">
                                    <Trophy className="w-3.5 h-3.5" />
                                    <span>Personal Records Achieved</span>
                                  </div>
                                  <ul className="list-disc list-inside space-y-0.5 text-[11px] opacity-90 pl-1">
                                    {prs.map((pr: string, pIdx: number) => (
                                      <li key={pIdx}>{pr}</li>
                                    ))}
                                  </ul>
                                </div>
                              )}

                              {/* Exercise Breakdown (what I did on that day) */}
                              {!isCollapsed && (
                                <div className="space-y-2 pt-1 border-t border-[var(--border)]/70">
                                  <div className="text-xs font-semibold text-[var(--fg)] flex items-center justify-between">
                                    <span>Exercise & Set Log</span>
                                    <span className="text-[10px] text-[var(--muted)] font-normal">
                                      Real performed weights & reps
                                    </span>
                                  </div>
                                  <div className="space-y-2">
                                    {s.exercises.map((ex, exIdx) => {
                                      const completedSets = ex.sets.filter((st) => st.completed);
                                      return (
                                        <div
                                          key={ex.id || exIdx}
                                          className="rounded-lg bg-[var(--surface)] p-3 border border-[var(--border)] space-y-1.5"
                                        >
                                          <div className="flex items-center justify-between text-xs">
                                            <span className="font-medium text-[var(--fg)]">{ex.name}</span>
                                            <span className="text-[11px] text-[var(--muted)]">
                                              {completedSets.length}/{ex.sets.length} sets completed
                                            </span>
                                          </div>
                                          <div className="flex flex-wrap gap-1.5">
                                            {ex.sets.map((set, sIdx) => {
                                              const weight = Math.round(set.weightKg * weightMult);
                                              return (
                                                <div
                                                  key={set.id || sIdx}
                                                  className={`px-2 py-1 rounded text-[11px] font-mono-num border flex items-center gap-1 ${
                                                    set.completed
                                                      ? 'border-[var(--emerald)]/40 bg-[var(--emerald)]/10 text-[var(--fg)]'
                                                      : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted)] line-through'
                                                  }`}
                                                >
                                                  <span className="text-[10px] text-[var(--muted)]">#{sIdx + 1}:</span>
                                                  <span>
                                                    {weight > 0 ? `${weight}${state.settings.weightUnit} × ` : ''}
                                                    {set.reps} reps
                                                  </span>
                                                  {set.durationSec ? (
                                                    <span className="text-[10px] text-[var(--muted)]">
                                                      ({formatDurationSec(set.durationSec)})
                                                    </span>
                                                  ) : null}
                                                  {set.completed && <Check className="w-3 h-3 text-[var(--emerald)]" />}
                                                </div>
                                              );
                                            })}
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                </div>
                              )}

                              {s.notes && (
                                <p className="text-xs text-[var(--muted)] italic border-t border-[var(--border)]/50 pt-2">
                                  Notes: {s.notes}
                                </p>
                              )}
                            </div>
                          );
                        }

                        // 2. Calisthenics Item (e.g. 100 Push-ups on Monday)
                        if (item.kind === 'calisthenics' && item.calisthenicsLog) {
                          const log = item.calisthenicsLog;
                          const totalReps = log.sets.reduce((a, b) => a + b, 0);
                          const isPushup = log.exercise === 'pushup';
                          const exerciseName = isPushup ? 'Push-Ups' : 'Pull-Ups';

                          return (
                            <div
                              key={item.id}
                              className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/40 p-3.5 space-y-2"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2.5">
                                  <div className="p-2 rounded-lg bg-[var(--emerald)]/15 text-[var(--emerald)] shrink-0">
                                    <Zap className="w-4 h-4" />
                                  </div>
                                  <div>
                                    <div className="flex items-center gap-2">
                                      <span className="font-display font-semibold text-sm text-[var(--fg)]">
                                        {exerciseName} — {totalReps} Reps on {header.weekday}
                                      </span>
                                      {item.timeLabel && (
                                        <span className="text-[11px] text-[var(--muted)]">
                                          {item.timeLabel}
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-xs text-[var(--muted)]">
                                      {log.variation} variation ·{' '}
                                      {log.loadType === 'weighted' ? `Weighted (+${log.loadKg}kg)` : 'Bodyweight'}
                                    </p>
                                  </div>
                                </div>

                                {onOpenCardStudio && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const bestSet = Math.max(...log.sets, 0);
                                      onOpenCardStudio({
                                        template: isPushup ? 'pushups' : 'pullups',
                                        title: `${exerciseName} (${totalReps} Total)`,
                                        subtitle: `${header.weekday} · ${log.variation} · ${log.loadType}`,
                                        metrics: [
                                          { key: 'tot', label: 'Total Reps', value: String(totalReps), enabled: true },
                                          { key: 'sets', label: 'Sets Done', value: String(log.sets.length), enabled: true },
                                          { key: 'best', label: 'Best Set', value: `${bestSet} reps`, enabled: true },
                                        ],
                                      });
                                    }}
                                    className="min-h-[30px] px-2.5 rounded-lg text-xs font-medium border border-[var(--emerald)]/40 text-[var(--emerald)] hover:bg-[var(--emerald)]/10 flex items-center gap-1 cursor-pointer transition-colors"
                                  >
                                    <Share2 className="w-3 h-3" />
                                    <span>Card</span>
                                  </button>
                                )}
                              </div>

                              {/* Concrete Set Sequence */}
                              <div className="flex items-center gap-1.5 flex-wrap pt-1">
                                <span className="text-xs text-[var(--muted)] mr-1">Sets Breakdown:</span>
                                {log.sets.map((rep, idx) => (
                                  <span
                                    key={idx}
                                    className="px-2.5 py-1 rounded-md text-xs font-mono-num font-medium bg-[var(--surface)] border border-[var(--border)] text-[var(--fg)]"
                                  >
                                    Set {idx + 1}: <strong className="text-[var(--emerald)]">{rep}</strong> reps
                                  </span>
                                ))}
                              </div>
                            </div>
                          );
                        }

                        // 3. Running Record
                        if (item.kind === 'run' && item.run) {
                          const r = item.run;
                          const dist = (r.distanceM / unitMeters).toFixed(2);
                          const paceSec = r.distanceM > 0 ? r.movingSec / (r.distanceM / unitMeters) : 0;
                          const paceMin = Math.floor(paceSec / 60);
                          const paceRem = Math.floor(paceSec % 60);
                          const paceStr = `${paceMin}:${String(paceRem).padStart(2, '0')} /${state.settings.distanceUnit}`;

                          return (
                            <div
                              key={item.id}
                              className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/40 p-3.5 space-y-2"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2.5">
                                  <div className="p-2 rounded-lg bg-[var(--accent)]/15 text-[var(--accent)] shrink-0">
                                    <Activity className="w-4 h-4" />
                                  </div>
                                  <div>
                                    <div className="flex items-center gap-2">
                                      <span className="font-display font-semibold text-sm text-[var(--fg)]">
                                        {r.title || 'Running Session'}
                                      </span>
                                      {item.timeLabel && (
                                        <span className="text-[11px] text-[var(--muted)]">
                                          {item.timeLabel}
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-xs text-[var(--muted)]">
                                      {r.runType.toUpperCase()} Run · {dist} {state.settings.distanceUnit}
                                    </p>
                                  </div>
                                </div>

                                {onOpenCardStudio && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      onOpenCardStudio({
                                        template: 'running',
                                        title: r.title || 'Run',
                                        subtitle: `${header.weekday} · ${r.runType.toUpperCase()}`,
                                        routePoints: r.points,
                                        metrics: [
                                          {
                                            key: 'dist',
                                            label: 'Distance',
                                            value: `${dist} ${state.settings.distanceUnit}`,
                                            enabled: true,
                                          },
                                          {
                                            key: 'dur',
                                            label: 'Moving Time',
                                            value: formatDurationSec(r.movingSec),
                                            enabled: true,
                                          },
                                          { key: 'pace', label: 'Pace', value: paceStr, enabled: true },
                                        ],
                                      });
                                    }}
                                    className="min-h-[30px] px-2.5 rounded-lg text-xs font-medium border border-[var(--accent)]/40 text-[var(--accent)] hover:bg-[var(--accent)]/10 flex items-center gap-1 cursor-pointer transition-colors"
                                  >
                                    <Share2 className="w-3 h-3" />
                                    <span>Card</span>
                                  </button>
                                )}
                              </div>

                              <div className="grid grid-cols-3 gap-2 text-xs">
                                <div className="rounded-lg bg-[var(--surface)] p-2 border border-[var(--border)]">
                                  <div className="text-[10px] text-[var(--muted)]">Distance</div>
                                  <div className="font-mono-num font-semibold text-[var(--fg)]">
                                    {dist} {state.settings.distanceUnit}
                                  </div>
                                </div>
                                <div className="rounded-lg bg-[var(--surface)] p-2 border border-[var(--border)]">
                                  <div className="text-[10px] text-[var(--muted)]">Moving Time</div>
                                  <div className="font-mono-num font-semibold text-[var(--fg)]">
                                    {formatDurationSec(r.movingSec)}
                                  </div>
                                </div>
                                <div className="rounded-lg bg-[var(--surface)] p-2 border border-[var(--border)]">
                                  <div className="text-[10px] text-[var(--muted)]">Average Pace</div>
                                  <div className="font-mono-num font-semibold text-[var(--emerald)]">
                                    {paceStr}
                                  </div>
                                </div>
                              </div>
                            </div>
                          );
                        }

                        // 4. Study Record
                        if (item.kind === 'study' && item.studyRecord) {
                          const st = item.studyRecord;
                          return (
                            <div
                              key={item.id}
                              className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/40 p-3.5 flex flex-wrap items-center justify-between gap-3"
                            >
                              <div className="flex items-center gap-2.5">
                                <div className="p-2 rounded-lg bg-[var(--accent-2)]/15 text-[var(--accent-2)] shrink-0">
                                  <GraduationCap className="w-4 h-4" />
                                </div>
                                <div>
                                  <div className="font-display font-semibold text-sm text-[var(--fg)]">
                                    {st.subject} — {st.topic}
                                  </div>
                                  <p className="text-xs text-[var(--muted)]">
                                    {st.durationMin} min focus · Mode: {st.kind.replace('_', ' ')}
                                  </p>
                                </div>
                              </div>
                              {onOpenCardStudio && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    onOpenCardStudio({
                                      template: 'study',
                                      title: st.subject,
                                      subtitle: st.topic,
                                      metrics: [
                                        { key: 'dur', label: 'Focus Time', value: `${st.durationMin}m`, enabled: true },
                                        { key: 'kind', label: 'Mode', value: st.kind, enabled: true },
                                      ],
                                    });
                                  }}
                                  className="min-h-[30px] px-2.5 rounded-lg text-xs font-medium border border-[var(--accent-2)]/40 text-[var(--accent-2)] hover:bg-[var(--accent-2)]/10 flex items-center gap-1 cursor-pointer transition-colors"
                                >
                                  <Share2 className="w-3 h-3" />
                                  <span>Card</span>
                                </button>
                              )}
                            </div>
                          );
                        }

                        // 5. Reading Record
                        if (item.kind === 'reading') {
                          return (
                            <div
                              key={item.id}
                              className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/40 p-3.5 flex flex-wrap items-center justify-between gap-3"
                            >
                              <div className="flex items-center gap-2.5">
                                <div className="p-2 rounded-lg bg-[var(--emerald)]/15 text-[var(--emerald)] shrink-0">
                                  <BookOpen className="w-4 h-4" />
                                </div>
                                <div>
                                  <div className="font-display font-semibold text-sm text-[var(--fg)]">
                                    {item.title}
                                  </div>
                                  <p className="text-xs text-[var(--muted)]">{item.subtitle}</p>
                                </div>
                              </div>
                              {item.bookSession && onOpenCardStudio && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    const b = item.bookSession!.book;
                                    const sess = item.bookSession!.session;
                                    onOpenCardStudio({
                                      template: 'reading',
                                      title: b.title,
                                      subtitle: `by ${b.author}`,
                                      metrics: [
                                        { key: 'pg', label: 'Pages Read', value: `${sess.pages}`, enabled: true },
                                        { key: 'time', label: 'Session Time', value: `${sess.minutes}m`, enabled: true },
                                      ],
                                    });
                                  }}
                                  className="min-h-[30px] px-2.5 rounded-lg text-xs font-medium border border-[var(--emerald)]/40 text-[var(--emerald)] hover:bg-[var(--emerald)]/10 flex items-center gap-1 cursor-pointer transition-colors"
                                >
                                  <Share2 className="w-3 h-3" />
                                  <span>Card</span>
                                </button>
                              )}
                            </div>
                          );
                        }

                        // 6. Completed Task
                        return (
                          <div
                            key={item.id}
                            className="rounded-xl border border-[var(--border)]/70 bg-[var(--surface)] p-3 flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <CheckCircle2 className="w-4 h-4 text-[var(--emerald)] shrink-0" />
                              <div className="truncate">
                                <span className="font-medium text-[var(--fg)]">{item.title}</span>
                                <span className="text-[11px] text-[var(--muted)] ml-2">
                                  {item.subtitle}
                                </span>
                              </div>
                            </div>
                            {item.timeLabel && (
                              <span className="text-[10px] font-mono-num text-[var(--muted)] shrink-0">
                                {item.timeLabel}
                              </span>
                            )}
                          </div>
                        );
                      })
                    )}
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
