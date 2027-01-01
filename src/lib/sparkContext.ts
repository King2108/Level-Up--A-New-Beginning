import type { SparkQuote } from '../data/knowledgeBase';
import type { LevelUpState, SparkStyle } from '../types/levelup';
import { computeProgressMetrics, todayISO } from './storage';
import { toLocalDateKey } from './streak';

export type SparkSceneId =
  | 'steady_climb'
  | 'consistent_study'
  | 'running_pr'
  | 'major_achievement'
  | 'returning'
  | 'recovery';

export interface ResolvedSparkContext {
  scene: SparkSceneId;
  sceneTitle: string;
  sceneSummary: string;
  effectiveStyle: Exclude<SparkStyle, 'dynamic_ai'>;
  dynamicReason?: string;
  dailyPct: number;
  currentStreak: number;
  activeWeekDays: number;
  isRecentPR: boolean;
  progressRatio: number; // 0..1
}

const MS_DAY = 86400000;

function daysAgo(isoOrDate: string): number {
  const dateStr = toLocalDateKey(isoOrDate);
  if (!dateStr) return 999;
  const ts = new Date(`${dateStr}T00:00:00`).getTime();
  if (Number.isNaN(ts)) return 999;
  const nowStart = new Date(`${todayISO()}T00:00:00`).getTime();
  return Math.max(0, Math.round((nowStart - ts) / MS_DAY));
}

function detectRecentRunningPR(state: LevelUpState): boolean {
  if (state.runs.length === 0) return false;
  const sorted = [...state.runs].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const latest = sorted[0];
  if (daysAgo(latest.createdAt) > 3) return false;
  if (state.runs.length === 1) return latest.distanceM >= 1000;

  const others = sorted.slice(1);
  const maxOtherDist = Math.max(...others.map((r) => r.distanceM));
  if (latest.distanceM > maxOtherDist && latest.distanceM >= 500) return true;

  const pace = (r: typeof latest) => (r.distanceM > 0 ? r.movingSec / (r.distanceM / 1000) : Infinity);
  const bestOtherPace = Math.min(...others.map(pace));
  return pace(latest) < bestOtherPace && latest.distanceM >= 1000;
}

export function resolveSparkContext(
  state: LevelUpState,
  quote: SparkQuote,
  preferredStyle: SparkStyle
): ResolvedSparkContext {
  const metrics = computeProgressMetrics(state);
  const today = todayISO();
  const hour = new Date().getHours();

  const recentAchievements = state.achievements.filter((a) => daysAgo(a.earnedAt) <= 2);
  const isRecentPR = detectRecentRunningPR(state);

  const recentStudyCount =
    state.studyRecords.filter((r) => daysAgo(r.date) <= 7).length +
    state.gateMocks.filter((m) => daysAgo(m.date) <= 7).length +
    state.tasks.filter(
      (t) =>
        t.status === 'completed' &&
        (t.category === 'btech_study' || t.category === 'gate_prep' || t.category === 'reading') &&
        daysAgo(t.completedAt || t.scheduledDate) <= 7
    ).length;

  const completedTotal =
    state.tasks.filter((t) => t.status === 'completed').length +
    state.runs.length +
    state.gymSessions.length +
    state.studyRecords.length +
    state.meditations.length;

  const hasMeditationToday = state.meditations.some((m) => toLocalDateKey(m.createdAt) === today);
  const todayHabit = state.habits[today];
  const hasCalmRecoverySignal =
    hasMeditationToday ||
    (todayHabit?.sleepHours !== undefined && todayHabit.sleepHours >= 7 && hour >= 20) ||
    (quote.theme === 'calm' && (hour >= 19 || hour < 6));

  // Check if user is returning after at least 2 quiet days
  const activeDates = new Set<string>();
  const addDate = (raw: string | undefined) => {
    const key = toLocalDateKey(raw);
    if (key) activeDates.add(key);
  };
  for (const t of state.tasks) {
    if (t.status === 'completed') addDate(t.completedAt || t.scheduledDate);
  }
  for (const r of state.runs) addDate(r.createdAt);
  for (const g of state.gymSessions) addDate(g.createdAt);
  for (const s of state.studyRecords) addDate(s.date);
  for (const m of state.meditations) addDate(m.createdAt);

  const pastActivity = Array.from(activeDates)
    .map((d) => daysAgo(d))
    .filter((d) => d > 0)
    .sort((a, b) => a - b);
  const gapDays = pastActivity.length > 0 ? pastActivity[0] : null;
  const isReturning = completedTotal > 0 && gapDays !== null && gapDays >= 3 && metrics.currentStreak <= 1;

  // Choose context-aware scene (never shaming)
  let scene: SparkSceneId;
  let sceneTitle: string;
  let sceneSummary: string;

  if (recentAchievements.length > 0 || (metrics.currentStreak >= 7 && metrics.dailyPct >= 75)) {
    scene = 'major_achievement';
    sceneTitle = 'Milestone Ascent';
    sceneSummary =
      recentAchievements.length > 0
        ? `Reflecting your recent milestone: ${recentAchievements[recentAchievements.length - 1].title}`
        : `${metrics.currentStreak}-day steady rhythm reflected`;
  } else if (isRecentPR || (quote.theme === 'running' && state.runs.some((r) => daysAgo(r.createdAt) <= 1))) {
    scene = 'running_pr';
    sceneTitle = 'Breaking Through';
    sceneSummary = isRecentPR
      ? 'Celebrating your latest running personal record'
      : 'Carrying forward your recent running momentum';
  } else if (isReturning) {
    scene = 'returning';
    sceneTitle = 'Rising Again';
    sceneSummary = 'Every return counts — stepping back in at your own pace';
  } else if (hasCalmRecoverySignal) {
    scene = 'recovery';
    sceneTitle = 'Rest & Restore';
    sceneSummary = hasMeditationToday
      ? 'Honoring today’s mindfulness & recovery time'
      : 'Quiet restoration strengthens tomorrow’s focus';
  } else if (
    recentStudyCount >= 2 ||
    (quote.theme === 'rising' && metrics.activeWeekDays >= 3) ||
    quote.theme === 'achievement'
  ) {
    scene = 'consistent_study';
    sceneTitle = 'Focused Journey';
    sceneSummary =
      recentStudyCount >= 2
        ? `Steady learning energy across ${recentStudyCount} recent sessions`
        : metrics.activeWeekDays === 0
        ? 'Fresh week ahead — every calm step counts'
        : `${metrics.activeWeekDays} active ${metrics.activeWeekDays === 1 ? 'day' : 'days'} this week`;
  } else {
    scene = 'steady_climb';
    sceneTitle = 'Steady Climb';
    sceneSummary =
      metrics.currentStreak > 0
        ? `${metrics.currentStreak}-day rhythm · one calm step at a time`
        : 'Small steps forward build real strength';
  }

  // Resolve Dynamic AI Selection cleanly based on real scene & quote mood
  let effectiveStyle: Exclude<SparkStyle, 'dynamic_ai'>;
  let dynamicReason: string | undefined;

  if (preferredStyle === 'dynamic_ai') {
    if (scene === 'major_achievement') {
      effectiveStyle = 'cinematic_aura';
      dynamicReason = 'Auto: Cinematic Aura for your milestone';
    } else if (scene === 'running_pr') {
      effectiveStyle = 'anime_evolution';
      dynamicReason = 'Auto: Anime-inspired Evolution for your run';
    } else if (scene === 'returning' || scene === 'steady_climb') {
      effectiveStyle = 'stickman_evolution';
      dynamicReason =
        scene === 'returning'
          ? 'Auto: Stickman Evolution for rising back up'
          : 'Auto: Stickman Evolution for your steady climb';
    } else if (scene === 'recovery') {
      effectiveStyle = 'nature_calm';
      dynamicReason = 'Auto: Nature & Calm for recovery';
    } else if (quote.theme === 'running') {
      effectiveStyle = 'abstract_energy';
      dynamicReason = 'Auto: Abstract Energy for momentum';
    } else {
      effectiveStyle = 'cinematic_aura';
      dynamicReason = 'Auto: Cinematic Aura for focused progress';
    }
  } else {
    effectiveStyle = preferredStyle;
  }

  const progressRatio = Math.min(
    1,
    Math.max(
      0.15,
      metrics.dailyPct > 0
        ? metrics.dailyPct / 100
        : metrics.activeWeekDays > 0
        ? metrics.activeWeekDays / 7
        : 0.25
    )
  );

  return {
    scene,
    sceneTitle,
    sceneSummary,
    effectiveStyle,
    dynamicReason,
    dailyPct: metrics.dailyPct,
    currentStreak: metrics.currentStreak,
    activeWeekDays: metrics.activeWeekDays,
    isRecentPR,
    progressRatio,
  };
}

export const SPARK_STYLE_META: {
  id: SparkStyle;
  label: string;
  shortLabel: string;
  description: string;
}[] = [
  {
    id: 'cinematic_aura',
    label: 'Cinematic Aura',
    shortLabel: 'Aura',
    description: 'Layered radiant aura, rising embers, and mythic silhouette motion.',
  },
  {
    id: 'anime_evolution',
    label: 'Anime-inspired Evolution',
    shortLabel: 'Evolution',
    description: 'Original evolving hero silhouettes, barrier bursts, and kinetic arcs.',
  },
  {
    id: 'stickman_evolution',
    label: 'Stickman Evolution',
    shortLabel: 'Stickman',
    description: 'Articulated stickman climbing, running, rising, and celebrating.',
  },
  {
    id: 'nature_calm',
    label: 'Nature and Calm',
    shortLabel: 'Nature',
    description: 'Mountain ridges, swaying grass, rising sun, waves, and calm canopy.',
  },
  {
    id: 'minimal_motion',
    label: 'Minimal Motion',
    shortLabel: 'Minimal',
    description: 'Refined geometric progress ring with subtle directional cues.',
  },
  {
    id: 'abstract_energy',
    label: 'Abstract Energy',
    shortLabel: 'Abstract',
    description: 'Flowing orbital waves, harmonic nodes, and luminous energy trails.',
  },
  {
    id: 'dynamic_ai',
    label: 'Dynamic AI Selection',
    shortLabel: 'Dynamic',
    description: 'Automatically matches style to your real progress and quote mood.',
  },
];
