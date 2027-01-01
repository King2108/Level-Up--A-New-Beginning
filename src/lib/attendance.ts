import type { AttendanceRecord, AttendanceStatus, TaskItem } from '../types/levelup';
import { toLocalDateKey } from './streak';
import { normalizeTimeHHMM } from './timetableImport';

export const DEFAULT_ATTENDANCE_TARGET_PCT = 75;

export interface SubjectAttendanceSummary {
  subject: string;
  subjectKey: string;
  present: number;
  absent: number;
  cancelled: number;
  totalHeld: number; // present + absent (cancelled excluded)
  percentage: number;
  canSkip: number;
  mustAttend: number; // Infinity only when target is 100% and absent > 0
  status: 'safe' | 'borderline' | 'warning' | 'danger' | 'no_data';
}

export interface OverallAttendanceSummary {
  present: number;
  absent: number;
  cancelled: number;
  totalHeld: number;
  percentage: number;
  targetPct: number;
  canSkip: number;
  mustAttend: number;
  status: 'safe' | 'borderline' | 'warning' | 'danger' | 'no_data';
  subjects: SubjectAttendanceSummary[];
}

export function normalizeAttendanceTargetPct(raw: unknown): number {
  const n = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(n)) return DEFAULT_ATTENDANCE_TARGET_PCT;
  return Math.max(50, Math.min(100, Math.round(n)));
}

export function normalizeSubjectName(raw: string): string {
  return raw
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\s*\((?:lec|lecture|lab|tut|tutorial|practical)\)\s*$/i, (m) => m.trim().startsWith('(') ? ` ${m.trim()}` : m)
    .trim();
}

export function normalizeSubjectKey(raw: string): string {
  return normalizeSubjectName(raw).toLowerCase();
}

export function isLectureTask(task: TaskItem): boolean {
  if (!task) return false;
  if (task.category === 'btech_study') return true;
  if (task.category === 'general' && task.recurringSeriesId) return true;
  if (
    task.category === 'general' &&
    /\b(lecture|lec|lab|tutorial|tut|seminar|practical|class)\b/i.test(task.title)
  ) {
    return true;
  }
  return false;
}

function parseRecordTimestamp(record: AttendanceRecord): number {
  const t = new Date(record.updatedAt || record.createdAt || 0).getTime();
  return Number.isFinite(t) ? t : 0;
}

export function normalizeAttendanceStatus(raw: unknown): AttendanceStatus | null {
  if (raw === 'present' || raw === 'absent' || raw === 'cancelled') return raw;
  return null;
}

export function dedupeAttendanceRecords(records: AttendanceRecord[]): AttendanceRecord[] {
  const byTaskId = new Map<string, AttendanceRecord>();
  const bySlot = new Map<string, AttendanceRecord>();
  const manualById = new Map<string, AttendanceRecord>();

  for (const r of records) {
    if (!r || typeof r !== 'object') continue;
    const status = normalizeAttendanceStatus(r.status);
    const subject = normalizeSubjectName(typeof r.subject === 'string' ? r.subject : '');
    const date = toLocalDateKey(r.date);
    if (!status || !subject || !date) continue;

    const cleanTime = r.time ? normalizeTimeHHMM(r.time) || undefined : undefined;
    const clean: AttendanceRecord = {
      id: typeof r.id === 'string' && r.id.trim() ? r.id.trim() : `att_${date}_${normalizeSubjectKey(subject).replace(/\W+/g, '_')}`,
      subject,
      date,
      time: cleanTime,
      status,
      taskId: typeof r.taskId === 'string' && r.taskId.trim() ? r.taskId.trim() : undefined,
      note: typeof r.note === 'string' && r.note.trim() ? r.note.trim() : undefined,
      createdAt: typeof r.createdAt === 'string' ? r.createdAt : new Date().toISOString(),
      updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : new Date().toISOString(),
    };

    const ts = parseRecordTimestamp(clean);
    if (clean.taskId) {
      const existing = byTaskId.get(clean.taskId);
      if (!existing || ts >= parseRecordTimestamp(existing)) {
        byTaskId.set(clean.taskId, clean);
      }
      continue;
    }

    if (clean.time) {
      const slotKey = `${normalizeSubjectKey(clean.subject)}|${clean.date}|${clean.time}`;
      const existing = bySlot.get(slotKey);
      if (!existing || ts >= parseRecordTimestamp(existing)) {
        bySlot.set(slotKey, clean);
      }
      continue;
    }

    // Untimed manual logs (e.g., two classes of the same subject in one day) dedupe strictly by id
    const existing = manualById.get(clean.id);
    if (!existing || ts >= parseRecordTimestamp(existing)) {
      manualById.set(clean.id, clean);
    }
  }

  // Ensure a taskId-backed entry wins over an identical timed manual slot key
  const mergedTimed = new Map<string, AttendanceRecord>();
  for (const [slotKey, rec] of bySlot.entries()) {
    mergedTimed.set(slotKey, rec);
  }
  const untimedTaskRecords: AttendanceRecord[] = [];
  for (const rec of byTaskId.values()) {
    if (rec.time) {
      const slotKey = `${normalizeSubjectKey(rec.subject)}|${rec.date}|${rec.time}`;
      const existing = mergedTimed.get(slotKey);
      if (!existing || parseRecordTimestamp(rec) >= parseRecordTimestamp(existing)) {
        mergedTimed.set(slotKey, rec);
      }
    } else {
      untimedTaskRecords.push(rec);
    }
  }

  return [
    ...Array.from(mergedTimed.values()),
    ...untimedTaskRecords,
    ...Array.from(manualById.values()),
  ].sort((a, b) => {
    const d = b.date.localeCompare(a.date);
    if (d !== 0) return d;
    const t = (b.time || '').localeCompare(a.time || '');
    if (t !== 0) return t;
    return parseRecordTimestamp(b) - parseRecordTimestamp(a);
  });
}

export function normalizeAttendanceRecords(raw: unknown): AttendanceRecord[] {
  if (!Array.isArray(raw)) return [];
  return dedupeAttendanceRecords(raw as AttendanceRecord[]);
}

export function computeAttendanceCounts(
  present: number,
  absent: number,
  targetPct: number
): {
  totalHeld: number;
  percentage: number;
  canSkip: number;
  mustAttend: number;
  status: 'safe' | 'borderline' | 'warning' | 'danger' | 'no_data';
} {
  const safeTargetPct = normalizeAttendanceTargetPct(targetPct);
  const t = safeTargetPct / 100;
  const totalHeld = Math.max(0, Math.floor(present)) + Math.max(0, Math.floor(absent));

  if (totalHeld === 0) {
    return {
      totalHeld: 0,
      percentage: 100,
      canSkip: 0,
      mustAttend: 0,
      status: 'no_data',
    };
  }

  const p = Math.max(0, Math.floor(present));
  const percentage = Math.round(((p / totalHeld) * 100) * 10) / 10;
  const eps = 1e-9;

  if (p + eps >= t * totalHeld) {
    const canSkip = Math.max(0, Math.floor((p - t * totalHeld + eps) / t));
    return {
      totalHeld,
      percentage,
      canSkip,
      mustAttend: 0,
      status: canSkip === 0 ? 'borderline' : 'safe',
    };
  }

  const mustAttend =
    safeTargetPct >= 100
      ? Number.POSITIVE_INFINITY
      : Math.max(0, Math.ceil((t * totalHeld - p - eps) / (1 - t)));

  return {
    totalHeld,
    percentage,
    canSkip: 0,
    mustAttend,
    status: percentage < Math.max(0, safeTargetPct - 10) ? 'danger' : 'warning',
  };
}

export function computeAttendanceSummary(
  records: AttendanceRecord[],
  targetPct = DEFAULT_ATTENDANCE_TARGET_PCT
): OverallAttendanceSummary {
  const cleanRecords = dedupeAttendanceRecords(records);
  const safeTargetPct = normalizeAttendanceTargetPct(targetPct);
  const map = new Map<
    string,
    { subject: string; present: number; absent: number; cancelled: number }
  >();

  let totalPresent = 0;
  let totalAbsent = 0;
  let totalCancelled = 0;

  for (const r of cleanRecords) {
    const key = normalizeSubjectKey(r.subject);
    let bucket = map.get(key);
    if (!bucket) {
      bucket = { subject: r.subject, present: 0, absent: 0, cancelled: 0 };
      map.set(key, bucket);
    }
    if (r.status === 'present') {
      bucket.present += 1;
      totalPresent += 1;
    } else if (r.status === 'absent') {
      bucket.absent += 1;
      totalAbsent += 1;
    } else {
      bucket.cancelled += 1;
      totalCancelled += 1;
    }
  }

  const subjects: SubjectAttendanceSummary[] = Array.from(map.entries())
    .map(([subjectKey, b]) => {
      const calc = computeAttendanceCounts(b.present, b.absent, safeTargetPct);
      return {
        subject: b.subject,
        subjectKey,
        present: b.present,
        absent: b.absent,
        cancelled: b.cancelled,
        ...calc,
      };
    })
    .sort((a, b) => {
      // Surface lowest-attendance / danger subjects first
      const rank = { danger: 0, warning: 1, borderline: 2, safe: 3, no_data: 4 };
      const diff = rank[a.status] - rank[b.status];
      if (diff !== 0) return diff;
      if (a.percentage !== b.percentage) return a.percentage - b.percentage;
      return a.subject.localeCompare(b.subject);
    });

  const overall = computeAttendanceCounts(totalPresent, totalAbsent, safeTargetPct);

  return {
    present: totalPresent,
    absent: totalAbsent,
    cancelled: totalCancelled,
    targetPct: safeTargetPct,
    ...overall,
    subjects,
  };
}

export function getAttendanceForTask(
  records: AttendanceRecord[],
  task: TaskItem
): AttendanceStatus | undefined {
  if (task.attendanceStatus) return task.attendanceStatus;
  const byId = records.find((r) => r.taskId && r.taskId === task.id);
  if (byId) return byId.status;
  const taskDate = toLocalDateKey(task.scheduledDate);
  const taskKey = normalizeSubjectKey(task.title);
  const taskTime = task.scheduledTime ? normalizeTimeHHMM(task.scheduledTime) || undefined : undefined;
  const bySlot = records.find(
    (r) =>
      normalizeSubjectKey(r.subject) === taskKey &&
      r.date === taskDate &&
      (r.time || undefined) === taskTime
  );
  return bySlot?.status;
}

export function upsertAttendanceRecord(
  records: AttendanceRecord[],
  entry: {
    subject: string;
    date: string;
    time?: string;
    status: AttendanceStatus;
    taskId?: string;
    note?: string;
  },
  makeId: (prefix: string) => string
): AttendanceRecord[] {
  const nowIso = new Date().toISOString();
  const date = toLocalDateKey(entry.date);
  const subject = normalizeSubjectName(entry.subject);
  const cleanTime = entry.time ? normalizeTimeHHMM(entry.time) || undefined : undefined;
  if (!date || !subject) return records;

  const subjectKey = normalizeSubjectKey(subject);
  const existingIdx = records.findIndex((r) => {
    if (entry.taskId && r.taskId && r.taskId === entry.taskId) return true;
    if (cleanTime && !r.taskId && !entry.taskId) {
      return (
        normalizeSubjectKey(r.subject) === subjectKey &&
        r.date === date &&
        r.time === cleanTime
      );
    }
    return false;
  });

  if (existingIdx >= 0) {
    const existing = records[existingIdx];
    const next = [...records];
    next[existingIdx] = {
      ...existing,
      subject,
      date,
      time: cleanTime,
      status: entry.status,
      taskId: entry.taskId ?? existing.taskId,
      note: entry.note !== undefined ? entry.note.trim() || undefined : existing.note,
      updatedAt: nowIso,
    };
    return dedupeAttendanceRecords(next);
  }

  return dedupeAttendanceRecords([
    {
      id: makeId('att'),
      subject,
      date,
      time: cleanTime,
      status: entry.status,
      taskId: entry.taskId,
      note: entry.note?.trim() || undefined,
      createdAt: nowIso,
      updatedAt: nowIso,
    },
    ...records,
  ]);
}

export function removeAttendanceRecordForTask(
  records: AttendanceRecord[],
  taskId: string
): AttendanceRecord[] {
  return records.filter((r) => r.taskId !== taskId);
}
