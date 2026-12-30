import type { AchievementRecord, LevelUpState } from '../types/levelup';
import { makeId, todayISO } from './storage';
import { computeStreakAnalytics } from './streak';

export function isInQuietHours(quietStart: string, quietEnd: string, now = new Date()): boolean {
  const cur = now.getHours() * 60 + now.getMinutes();
  const [sh, sm] = quietStart.split(':').map(Number);
  const [eh, em] = quietEnd.split(':').map(Number);
  const start = sh * 60 + sm;
  const end = eh * 60 + em;
  if (start <= end) return cur >= start && cur <= end;
  return cur >= start || cur <= end;
}

export function evaluateAchievements(state: LevelUpState): AchievementRecord[] {
  const existingKeys = new Set(state.achievements.map((a) => a.key));
  const newlyEarned: AchievementRecord[] = [];
  const today = todayISO();

  const award = (key: string, title: string, message: string, recoveryNote: string) => {
    if (existingKeys.has(key)) return;
    existingKeys.add(key);
    newlyEarned.push({
      id: makeId('ach'),
      key,
      title,
      message,
      recoveryNote,
      earnedAt: new Date().toISOString(),
    });
  };

  // First 5 km run
  const fiveKRuns = state.runs.filter((r) => r.distanceM >= 5000);
  if (fiveKRuns.length > 0) {
    award(
      'first_5k_run',
      'First 5 km Completed',
      'You logged your first 5 km run using real GPS distance.',
      'Give your legs easy hydration and light walking tomorrow before your next faster session.'
    );
  }

  // First sprint workout
  if (state.runs.some((r) => r.runType === 'sprint' || r.runType === 'interval')) {
    award(
      'first_sprint',
      'Speed Work Unlocked',
      'You completed a dedicated sprint or interval session.',
      'Sprint training is demanding on the nervous system—prioritize sleep and easy recovery.'
    );
  }

  // 200+ push-ups in a single day
  const pushupsToday = state.calisthenicsLogs
    .filter((l) => l.exercise === 'pushup' && l.date === today)
    .reduce((sum, l) => sum + l.sets.reduce((s, r) => s + r, 0), 0);
  if (pushupsToday >= 200) {
    award(
      `pushup_200_${today}`,
      '200 Push-Ups Day',
      'You did something remarkable today with 200+ push-ups logged.',
      'Give your body the recovery it needs tomorrow, and let’s make today meaningful—no pressure to repeat this volume back-to-back.'
    );
  }

  // 50+ pull-ups in a single day
  const pullupsToday = state.calisthenicsLogs
    .filter((l) => l.exercise === 'pullup' && l.date === today)
    .reduce((sum, l) => sum + l.sets.reduce((s, r) => s + r, 0), 0);
  if (pullupsToday >= 50) {
    award(
      `pullup_50_${today}`,
      '50 Pull-Ups Day',
      'Remarkable upper-body pulling volume logged today.',
      'Rest your shoulders and grip well before targeting another heavy pulling day.'
    );
  }

  // 5 gym sessions logged
  if (state.gymSessions.length >= 5) {
    award(
      'gym_5_sessions',
      'Five Gym Sessions',
      'You have built real lifting history across five tracked sessions.',
      'Consistent progression paired with rest always outperforms burnout.'
    );
  }

  // 5 hours of BTech/GATE study combined
  const studyMin = state.studyRecords.reduce((sum, s) => sum + s.durationMin, 0);
  if (studyMin >= 300) {
    award(
      'study_5_hours',
      'Five Focused Study Hours',
      'Five real hours of engineering study recorded separately from leisure reading.',
      'Short breaks and active recall lock in what you studied.'
    );
  }

  // Reading milestone: first finished book
  if (state.books.some((b) => b.finished)) {
    award(
      'first_book_finished',
      'Book Finished',
      'You completed a personal reading book and preserved your notes.',
      'Let one useful idea sink in before rushing into the next title.'
    );
  }

  // Official Streak Milestones: 3, 7, 14, 21, 30, 50, 100, 365 days
  const streak = computeStreakAnalytics(state);
  const milestoneCopy: { days: number; key: string; title: string; message: string; note: string }[] = [
    {
      days: 3,
      key: 'streak_3_days',
      title: '3-Day Consistency',
      message: 'Three consecutive days of genuine personal progress.',
      note: 'Small steady steps build momentum that lasts far longer than intensity spikes.',
    },
    {
      days: 7,
      key: 'streak_7_days',
      title: 'Seven-Day Rhythm',
      message: 'You showed up across seven consecutive days of real activity.',
      note: 'Streaks celebrate momentum—resting on an intentional recovery day is still smart progress.',
    },
    {
      days: 14,
      key: 'streak_14_days',
      title: 'Two-Week Momentum',
      message: 'Fourteen straight days of meaningful steps forward.',
      note: 'Notice how natural the rhythm feels when you protect sleep and recovery too.',
    },
    {
      days: 21,
      key: 'streak_21_days',
      title: '21-Day Foundation',
      message: 'Three full weeks of consistent effort recorded in LEVEL UP.',
      note: 'Keep the pace sustainable—gentle effort beats burning out.',
    },
    {
      days: 30,
      key: 'streak_30_days',
      title: '30-Day Dedication',
      message: 'A full month of consecutive qualifying days.',
      note: 'Take a moment to appreciate how much steady growth compounds.',
    },
    {
      days: 50,
      key: 'streak_50_days',
      title: '50-Day Commitment',
      message: 'Fifty consecutive days of real action and progress.',
      note: 'Sustaining fifty days shows genuine balance across life and goals.',
    },
    {
      days: 100,
      key: 'streak_100_days',
      title: '100-Day Century',
      message: 'One hundred consecutive days of showing up for yourself.',
      note: 'A remarkable milestone built purely from real, recorded steps.',
    },
    {
      days: 365,
      key: 'streak_365_days',
      title: '365-Day Year of Growth',
      message: 'A full calendar year of consecutive meaningful days.',
      note: 'Quiet, patient consistency over an entire year—truly extraordinary.',
    },
  ];
  for (const m of milestoneCopy) {
    if (streak.currentStreak >= m.days || streak.bestStreak >= m.days) {
      award(m.key, m.title, m.message, m.note);
    }
  }

  // Weekly flexible goal completed
  if (state.goals.some((g) => g.scope === 'weekly' && g.completed)) {
    award(
      'first_weekly_goal',
      'Weekly Goal Fulfilled',
      'You achieved a flexible weekly goal on your own schedule.',
      'Take two minutes to reflect in your weekly review before setting next week’s plan.'
    );
  }

  return newlyEarned;
}
