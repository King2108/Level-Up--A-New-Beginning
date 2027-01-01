import type { ExamDeadline, ExamDeadlineKind } from '../types/levelup';
import { toLocalDateKey } from './streak';

export type ExamPaceStatus =
  | 'completed'
  | 'overdue'
  | 'today'
  | 'urgent'
  | 'soon'
  | 'on_track';

export interface ExamPaceSummary {
  daysRemaining: number;
  remainingUnits: number;
  progressPct: number;
  dailyTargetUnits: number;
  status: ExamPaceStatus;
}

const VALID_KINDS: ExamDeadlineKind[] = ['exam', 'gate', 'assignment', 'project'];

export function normalizeExamDeadlineKind(raw: unknown): ExamDeadlineKind {
  return VALID_KINDS.includes(raw as ExamDeadlineKind) ? (raw as ExamDeadlineKind) : 'exam';
}

export function normalizeExamDeadlines(raw: unknown): ExamDeadline[] {
  if (!Array.isArray(raw)) return [];
  const map = new Map<string, ExamDeadline>();

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const e = item as Partial<ExamDeadline>;
    const id = typeof e.id === 'string' && e.id.trim() ? e.id.trim() : '';
    const title = typeof e.title === 'string' ? e.title.trim() : '';
    const examDate = toLocalDateKey(e.examDate);
    if (!id || !title || !examDate) continue;

    const rawTotal = Number(e.totalUnits);
    const totalUnits = Number.isFinite(rawTotal) ? Math.max(1, Math.min(500, Math.round(rawTotal))) : 1;
    const rawDone = Number(e.completedUnits);
    const completedUnits = Number.isFinite(rawDone)
      ? Math.max(0, Math.min(totalUnits, Math.round(rawDone)))
      : 0;
    const rawOverride = Number(e.dailyTargetOverride);

    const clean: ExamDeadline = {
      id,
      title,
      subject: typeof e.subject === 'string' && e.subject.trim() ? e.subject.trim() : undefined,
      kind: normalizeExamDeadlineKind(e.kind),
      examDate,
      totalUnits,
      completedUnits,
      unitLabel: typeof e.unitLabel === 'string' && e.unitLabel.trim() ? e.unitLabel.trim() : 'units',
      dailyTargetOverride:
        Number.isFinite(rawOverride) && rawOverride > 0 ? Math.min(50, rawOverride) : undefined,
      notes: typeof e.notes === 'string' && e.notes.trim() ? e.notes.trim() : undefined,
      createdAt: typeof e.createdAt === 'string' ? e.createdAt : new Date().toISOString(),
      updatedAt: typeof e.updatedAt === 'string' ? e.updatedAt : new Date().toISOString(),
    };

    const existing = map.get(id);
    if (!existing) {
      map.set(id, clean);
    } else {
      const a = new Date(clean.updatedAt).getTime() || 0;
      const b = new Date(existing.updatedAt).getTime() || 0;
      if (a >= b) map.set(id, clean);
    }
  }

  return Array.from(map.values());
}

function parseUtcDayMs(dateKey: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey.trim());
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (!Number.isFinite(y) || !Number.isFinite(mo) || !Number.isFinite(d)) return null;
  return Date.UTC(y, mo - 1, d);
}

export function daysBetweenLocalDates(fromDateKey: string, toDateKey: string): number {
  const a = parseUtcDayMs(toLocalDateKey(fromDateKey) || '');
  const b = parseUtcDayMs(toLocalDateKey(toDateKey) || '');
  if (a === null || b === null) return 0;
  return Math.round((b - a) / 86_400_000);
}

export function computeExamPace(exam: ExamDeadline, todayDateKey: string): ExamPaceSummary {
  const totalUnits = Math.max(1, Math.min(500, Math.round(exam.totalUnits || 1)));
  const completedUnits = Math.max(0, Math.min(totalUnits, Math.round(exam.completedUnits || 0)));
  const remainingUnits = Math.max(0, totalUnits - completedUnits);
  const progressPct = Math.round((completedUnits / totalUnits) * 100);
  const daysRemaining = daysBetweenLocalDates(todayDateKey, exam.examDate);

  if (remainingUnits === 0) {
    return {
      daysRemaining,
      remainingUnits: 0,
      progressPct: 100,
      dailyTargetUnits: 0,
      status: 'completed',
    };
  }

  const effectiveDays = Math.max(1, daysRemaining);
  const autoDaily = Math.round((remainingUnits / effectiveDays) * 10) / 10;
  const dailyTargetUnits =
    exam.dailyTargetOverride && exam.dailyTargetOverride > 0 ? exam.dailyTargetOverride : autoDaily;

  let status: ExamPaceStatus;
  if (daysRemaining < 0) status = 'overdue';
  else if (daysRemaining === 0) status = 'today';
  else if (daysRemaining <= 3) status = 'urgent';
  else if (daysRemaining <= 7) status = 'soon';
  else status = 'on_track';

  return {
    daysRemaining,
    remainingUnits,
    progressPct,
    dailyTargetUnits,
    status,
  };
}

export function sortExamDeadlines(
  exams: ExamDeadline[],
  todayDateKey: string
): Array<ExamDeadline & { pace: ExamPaceSummary }> {
  const rank: Record<ExamPaceStatus, number> = {
    overdue: 0,
    today: 1,
    urgent: 2,
    soon: 3,
    on_track: 4,
    completed: 5,
  };
  return exams
    .map((e) => ({ ...e, pace: computeExamPace(e, todayDateKey) }))
    .sort((a, b) => {
      const rDiff = rank[a.pace.status] - rank[b.pace.status];
      if (rDiff !== 0) return rDiff;
      if (a.examDate !== b.examDate) return a.examDate.localeCompare(b.examDate);
      return b.pace.remainingUnits - a.pace.remainingUnits;
    });
}
