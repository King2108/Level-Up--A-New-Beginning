import { CATEGORY_META, type TaskCategory, type TaskItem } from '../types/levelup';
import { classifyLocally } from './classifier';
import { apiUrl, hasConfiguredApiBase } from './api';
import { makeId, todayISO } from './storage';
import { addDaysToKey } from './streak';
import {
  buildConsentedUploadDataUrl,
  scanTimetableImageLocally,
  ScreenshotOcrError,
  validateScreenshotFile,
  type OcrStage,
} from './timetableOcr';

export type ScreenshotContentKind =
  | 'timetable'
  | 'study_plan'
  | 'checklist'
  | 'routine'
  | 'workout'
  | 'reading'
  | 'running'
  | 'deadline_exam'
  | 'productivity_plan'
  | 'general_tasks';

export const SCREENSHOT_KIND_LABELS: Record<ScreenshotContentKind, string> = {
  timetable: 'College Timetable',
  study_plan: 'Study Plan',
  checklist: 'To-Do / Checklist',
  routine: 'Daily Routine / Habits',
  workout: 'Workout Plan',
  reading: 'Reading Schedule',
  running: 'Running / Activity Plan',
  deadline_exam: 'Assignment / Exam Schedule',
  productivity_plan: 'Productivity Plan',
  general_tasks: 'Structured Tasks',
};

export type FieldCertainty = 'explicit' | 'inferred' | 'unknown';
export type TaskPriorityLevel = 'low' | 'medium' | 'high';
export type ProcessingMode = 'local_offline' | 'local_fallback' | 'online_ai';
export type DuplicateResolution = 'skip' | 'keep_both' | 'edit';

export interface ExtractedFieldSources {
  date: FieldCertainty;
  startTime: FieldCertainty;
  durationMin: FieldCertainty;
  category: FieldCertainty;
  recurrence: FieldCertainty;
  priority: FieldCertainty;
  deadline: FieldCertainty;
}

export interface ExtractedScreenshotTask {
  id: string;
  title: string;
  description: string;
  /** YYYY-MM-DD when known; empty string '' when NOT visible in screenshot (never fabricated). */
  date: string;
  /** HH:MM 24-hour when known; empty string '' when NOT visible in screenshot (never fabricated). */
  startTime: string;
  /** HH:MM 24-hour end time when explicitly visible. */
  endTime: string;
  /** Duration in minutes (0 when unknown). */
  durationMin: number;
  recurrence: NonNullable<TaskItem['recurrence']>;
  category: TaskCategory;
  priority: TaskPriorityLevel | '';
  /** YYYY-MM-DD deadline when explicitly indicated. */
  deadline: string;
  selected: boolean;
  /** Original wording preserved from screenshot line/entry. */
  rawLine: string;
  fieldSources: ExtractedFieldSources;
  uncertainFields: string[];
  needsClarification: boolean;
  clarificationNote?: string;
}

export interface DuplicateMatch {
  candidateId: string;
  existingTaskId: string;
  existingTitle: string;
  existingDate: string;
  existingTime?: string;
  existingRecurrence?: TaskItem['recurrence'];
  existingCategory: TaskCategory;
  strength: 'exact' | 'likely';
  reason: string;
}

export interface ScreenshotExtractionResult {
  contentKind: ScreenshotContentKind;
  processingMode: ProcessingMode;
  fallbackReason?: string;
  ocrConfidence?: number;
  entries: ExtractedScreenshotTask[];
  rawTextLineCount: number;
  warnings: string[];
}

export interface ScreenshotExtractOptions {
  /** Current network connectivity flag. */
  isOnline: boolean;
  /** Explicit user consent to send this screenshot to the configured online AI backend. */
  allowOnlineAi?: boolean;
  /** Reference date for relative terms like "today" / "tomorrow" / weekdays (YYYY-MM-DD). */
  referenceDate?: string;
  /** Optional abort signal for cancellation. */
  signal?: AbortSignal;
  /** Optional progress callback for UI indicators. */
  onProgress?: (stage: OcrStage | 'trying_online' | 'extracting', progress: number, message: string) => void;
  /** Dependency-injection hooks for automated testing. */
  hasApiBaseFn?: () => boolean;
  fetchFn?: typeof fetch;
  localOcrFn?: typeof scanTimetableImageLocally;
  buildUploadDataUrlFn?: typeof buildConsentedUploadDataUrl;
  /** Optional custom HTTP headers (e.g. Firebase Authorization & X-LevelUp-Client-Id) for online requests. */
  headers?: Record<string, string>;
  /** Timeout for optional online AI request in ms (default 8000). */
  onlineTimeoutMs?: number;
}

const WEEKDAY_NAMES: { key: number; re: RegExp; label: string }[] = [
  { key: 0, re: /\b(?:sun|sunday)\b/i, label: 'Sunday' },
  { key: 1, re: /\b(?:mon|monday)\b/i, label: 'Monday' },
  { key: 2, re: /\b(?:tue|tues|tuesday)\b/i, label: 'Tuesday' },
  { key: 3, re: /\b(?:wed|weds|wednesday)\b/i, label: 'Wednesday' },
  { key: 4, re: /\b(?:thu|thur|thurs|thursday)\b/i, label: 'Thursday' },
  { key: 5, re: /\b(?:fri|friday)\b/i, label: 'Friday' },
  { key: 6, re: /\b(?:sat|saturday)\b/i, label: 'Saturday' },
];

const MONTH_MAP: Record<string, number> = {
  jan: 1, january: 1,
  feb: 2, february: 2,
  mar: 3, march: 3,
  apr: 4, april: 4,
  may: 5,
  jun: 6, june: 6,
  jul: 7, july: 7,
  aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  oct: 10, october: 10,
  nov: 11, november: 11,
  dec: 12, december: 12,
};

/** Validates a calendar date string (YYYY-MM-DD) strictly (rejects e.g. 2027-02-31). */
export function isValidIsoDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/** Validates a 24-hour time string (HH:MM). */
export function isValidTimeHHMM(timeStr: string): boolean {
  const m = timeStr.match(/^(\d{2}):(\d{2})$/);
  if (!m) return false;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  return hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59;
}

function toHHMM(hour: number, minute: number, meridiem?: string): string | null {
  let h = hour;
  const m = minute;
  if (!Number.isInteger(h) || !Number.isInteger(m) || m < 0 || m > 59) return null;
  if (meridiem) {
    const mer = meridiem.toLowerCase();
    if (h < 1 || h > 12) return null;
    if (mer === 'pm' && h < 12) h += 12;
    if (mer === 'am' && h === 12) h = 0;
  } else if (h < 0 || h > 23) {
    return null;
  }
  const out = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  return isValidTimeHHMM(out) ? out : null;
}

function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

function formatIsoDate(year: number, month: number, day: number): string | null {
  const candidate = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  return isValidIsoDate(candidate) ? candidate : null;
}

function nextWeekdayFrom(refDate: string, targetDow: number): string {
  const base = isValidIsoDate(refDate) ? refDate : todayISO();
  const [y, m, d] = base.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const currentDow = dt.getUTCDay();
  const delta = (targetDow - currentDow + 7) % 7;
  return addDaysToKey(base, delta);
}

/** Extracts time or time range from a single text line without inventing missing values. */
export function parseTimeInfo(line: string): {
  startTime: string;
  endTime: string;
  durationMin: number;
  startCertainty: FieldCertainty;
  durationCertainty: FieldCertainty;
  matchedText: string;
} {
  // 1) Time range: "9:00 - 10:30", "09:00 to 10:00", "2pm - 3:30pm", "9:00 AM - 10:00 AM"
  const rangeRe = /\b(\d{1,2})(?::([0-5]\d))?\s*(am|pm)?\s*(?:-|–|—|to)\s*(\d{1,2})(?::([0-5]\d))?\s*(am|pm)?\b/i;
  const rangeMatch = line.match(rangeRe);
  if (rangeMatch) {
    const [, h1Raw, m1Raw, mer1Raw, h2Raw, m2Raw, mer2Raw] = rangeMatch;
    const hasColon = Boolean(m1Raw || m2Raw);
    const hasMer = Boolean(mer1Raw || mer2Raw);
    // Avoid mistaking exercise sets/reps like "3-4" or "8-12" or dates like "10-12" for times
    if (hasColon || hasMer) {
      const mer1 = mer1Raw || (mer2Raw && Number(h1Raw) <= 12 ? mer2Raw : undefined);
      const start = toHHMM(Number(h1Raw), Number(m1Raw || '0'), mer1);
      const end = toHHMM(Number(h2Raw), Number(m2Raw || '0'), mer2Raw);
      if (start && end) {
        let diff = timeToMinutes(end) - timeToMinutes(start);
        // Handle "11:00 - 1:00 PM" where start lacked meridiem
        if (diff <= 0 && !mer1Raw && mer2Raw?.toLowerCase() === 'pm') {
          const altStart = toHHMM(Number(h1Raw), Number(m1Raw || '0'), 'am');
          if (altStart && timeToMinutes(end) > timeToMinutes(altStart)) {
            const altDiff = timeToMinutes(end) - timeToMinutes(altStart);
            return {
              startTime: altStart,
              endTime: end,
              durationMin: altDiff <= 720 ? altDiff : 0,
              startCertainty: 'explicit',
              durationCertainty: altDiff <= 720 ? 'explicit' : 'unknown',
              matchedText: rangeMatch[0],
            };
          }
        }
        // Only treat same-day positive durations <= 12h as valid duration
        const dur = diff > 0 && diff <= 720 ? diff : 0;
        return {
          startTime: start,
          endTime: end,
          durationMin: dur,
          startCertainty: 'explicit',
          durationCertainty: dur > 0 ? 'explicit' : 'unknown',
          matchedText: rangeMatch[0],
        };
      }
    }
  }

  // 2) Single 12-hour time: "6:30 pm", "7am", "at 11:15 AM"
  const m12 = line.match(/\b(?:at\s+)?(1[0-2]|0?[1-9])(?::([0-5]\d))?\s*(am|pm)\b/i);
  if (m12) {
    const start = toHHMM(Number(m12[1]), Number(m12[2] || '0'), m12[3]);
    if (start) {
      const explicitDur = parseExplicitDuration(line);
      return {
        startTime: start,
        endTime: '',
        durationMin: explicitDur,
        startCertainty: 'explicit',
        durationCertainty: explicitDur > 0 ? 'explicit' : 'unknown',
        matchedText: m12[0],
      };
    }
  }

  // 3) Single 24-hour time: "09:30", "18:45"
  const m24 = line.match(/\b(?:at\s+)?([01]?\d|2[0-3]):([0-5]\d)\b/);
  if (m24) {
    const start = toHHMM(Number(m24[1]), Number(m24[2]));
    if (start) {
      const explicitDur = parseExplicitDuration(line);
      return {
        startTime: start,
        endTime: '',
        durationMin: explicitDur,
        startCertainty: 'explicit',
        durationCertainty: explicitDur > 0 ? 'explicit' : 'unknown',
        matchedText: m24[0],
      };
    }
  }

  const explicitDur = parseExplicitDuration(line);
  return {
    startTime: '',
    endTime: '',
    durationMin: explicitDur,
    startCertainty: 'unknown',
    durationCertainty: explicitDur > 0 ? 'explicit' : 'unknown',
    matchedText: '',
  };
}

function parseExplicitDuration(line: string): number {
  const lower = line.toLowerCase();
  let total = 0;
  const hrMatch = lower.match(/\b(\d+(?:\.\d+)?)\s*(?:hour|hours|hr|hrs)\b/);
  const minMatch = lower.match(/\b(\d+)\s*(?:minute|minutes|min|mins)\b/);
  if (hrMatch) total += Math.round(parseFloat(hrMatch[1]) * 60);
  if (minMatch) total += parseInt(minMatch[1], 10);
  if (total > 0 && total <= 720) return total;
  return 0;
}

/** Extracts an explicit or clearly implied date (or deadline) from a line. */
export function parseDateInfo(
  line: string,
  refDate: string
): { date: string; certainty: FieldCertainty; matchedText: string; isDeadline: boolean; weekdayKey?: number } {
  const safeRef = isValidIsoDate(refDate) ? refDate : todayISO();
  const refYear = Number(safeRef.slice(0, 4));
  const isDeadline = /\b(due|deadline|submit|submission|by|last\s*date|exam\s*on)\b/i.test(line);

  // 1) ISO date: YYYY-MM-DD
  const isoMatch = line.match(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/);
  if (isoMatch) {
    const valid = formatIsoDate(Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3]));
    if (valid) return { date: valid, certainty: 'explicit', matchedText: isoMatch[0], isDeadline };
  }

  // 2) Numeric DD/MM/YYYY or DD-MM-YYYY (Indian/international student format)
  const slashMatch = line.match(/\b(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})\b/);
  if (slashMatch) {
    const d = Number(slashMatch[1]);
    const m = Number(slashMatch[2]);
    let y = Number(slashMatch[3]);
    if (y < 100) y += 2000;
    const valid = formatIsoDate(y, m, d);
    if (valid) return { date: valid, certainty: 'explicit', matchedText: slashMatch[0], isDeadline };
  }

  // 3) Day + Month name: "15 May", "5th Oct 2027", "May 15"
  const dmMatch = line.match(/\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec|january|february|march|april|june|july|august|september|october|november|december)(?:[,\s]+(\d{4}))?\b/i);
  if (dmMatch) {
    const d = Number(dmMatch[1]);
    const m = MONTH_MAP[dmMatch[2].toLowerCase()];
    const y = dmMatch[3] ? Number(dmMatch[3]) : refYear;
    const valid = m ? formatIsoDate(y, m, d) : null;
    if (valid) return { date: valid, certainty: 'explicit', matchedText: dmMatch[0], isDeadline };
  }

  const mdMatch = line.match(/\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec|january|february|march|april|june|july|august|september|october|november|december)\s+(\d{1,2})(?:st|nd|rd|th)?(?:[,\s]+(\d{4}))?\b/i);
  if (mdMatch) {
    const m = MONTH_MAP[mdMatch[1].toLowerCase()];
    const d = Number(mdMatch[2]);
    const y = mdMatch[3] ? Number(mdMatch[3]) : refYear;
    const valid = m ? formatIsoDate(y, m, d) : null;
    if (valid) return { date: valid, certainty: 'explicit', matchedText: mdMatch[0], isDeadline };
  }

  // 4) Relative keywords: today / tomorrow
  const relMatch = line.match(/\b(tomorrow|tmrw|today|tonight)\b/i);
  if (relMatch) {
    const word = relMatch[1].toLowerCase();
    const date = word === 'tomorrow' || word === 'tmrw' ? addDaysToKey(safeRef, 1) : safeRef;
    return { date, certainty: 'explicit', matchedText: relMatch[0], isDeadline };
  }

  // 5) Weekday mention: "Monday", "Tue", etc.
  for (const wd of WEEKDAY_NAMES) {
    const m = line.match(wd.re);
    if (m) {
      return {
        date: nextWeekdayFrom(safeRef, wd.key),
        certainty: 'inferred',
        matchedText: m[0],
        isDeadline,
        weekdayKey: wd.key,
      };
    }
  }

  return { date: '', certainty: 'unknown', matchedText: '', isDeadline };
}

function detectStandaloneHeaderWeekday(line: string): { key: number; label: string } | null {
  const cleaned = line.replace(/[:\-–|•[\]()*]/g, ' ').trim();
  if (!cleaned || cleaned.length > 18) return null;
  for (const wd of WEEKDAY_NAMES) {
    if (new RegExp(`^${wd.re.source}(?:\\s+(?:schedule|classes|plan|routine|workout))?$`, 'i').test(cleaned)) {
      return { key: wd.key, label: wd.label };
    }
  }
  return null;
}

function detectStandaloneHeaderDate(line: string, refDate: string): string | null {
  const cleaned = line.replace(/[:\-–|•[\]()*]/g, ' ').trim();
  if (!cleaned || cleaned.length > 28) return null;
  const info = parseDateInfo(cleaned, refDate);
  if (!info.date || info.certainty === 'unknown') return null;
  const leftover = cleaned.replace(info.matchedText, '').replace(/\b(schedule|plan|tasks|checklist|todo|to-do|day)\b/gi, '').trim();
  return leftover.length <= 3 ? info.date : null;
}

function detectRecurrence(line: string, contentKind: ScreenshotContentKind, hasWeekdayHeader: boolean): {
  recurrence: NonNullable<TaskItem['recurrence']>;
  certainty: FieldCertainty;
} {
  const lower = line.toLowerCase();
  if (/\b(weekdays?|mon\s*(?:-|–|to)\s*fri)\b/.test(lower)) {
    return { recurrence: 'weekdays', certainty: 'explicit' };
  }
  if (/\b(daily|every\s*day|everyday)\b/.test(lower)) {
    return { recurrence: 'daily', certainty: 'explicit' };
  }
  if (/\b(weekly|every\s*week|every\s+(?:mon|tue|wed|thu|fri|sat|sun)\w*)\b/.test(lower)) {
    return { recurrence: 'weekly', certainty: 'explicit' };
  }
  if (contentKind === 'timetable' && hasWeekdayHeader) {
    return { recurrence: 'weekly', certainty: 'inferred' };
  }
  if (contentKind === 'routine' && /\b(morning|night|evening|bedtime)\b/.test(lower)) {
    return { recurrence: 'daily', certainty: 'inferred' };
  }
  return { recurrence: 'none', certainty: 'unknown' };
}

function detectPriority(line: string): { priority: TaskPriorityLevel | ''; certainty: FieldCertainty } {
  const lower = line.toLowerCase();
  if (/\b(urgent|high\s*priority|p1|asap|important|critical|must\s*do|deadline|exam\s*on|due\s+today|due\s+tomorrow)\b/.test(lower) || /^!{1,2}\s*/.test(line)) {
    return { priority: 'high', certainty: 'explicit' };
  }
  if (/\b(medium\s*priority|normal\s*priority|p2)\b/.test(lower)) {
    return { priority: 'medium', certainty: 'explicit' };
  }
  if (/\b(low\s*priority|optional|p3|whenever|if\s*time)\b/.test(lower)) {
    return { priority: 'low', certainty: 'explicit' };
  }
  return { priority: '', certainty: 'unknown' };
}

/** Classifies what kind of screenshot the extracted text represents. */
export function detectScreenshotContentKind(rawText: string): ScreenshotContentKind {
  const lower = rawText.toLowerCase();
  const lines = rawText.split('\n').map((l) => l.trim()).filter(Boolean);

  const weekdayMatches = WEEKDAY_NAMES.filter((w) => w.re.test(lower)).length;
  const timeMatches = (lower.match(/\b\d{1,2}:\d{2}\b|\b\d{1,2}\s*(?:am|pm)\b/g) || []).length;
  const bulletLines = lines.filter((l) => /^(?:[-*•▪◦○□☑✓☐]|\[\s?[xX]?\s?\]|\d+[.)])\s+/.test(l)).length;

  const hasTimetableWords = /\b(timetable|time\s*table|class\s*schedule|lecture|tutorial|lab\b|period|room\s*[a-z0-9]|slot|semester|prof\.?)\b/.test(lower);
  const hasExamDeadlineWords = /\b(exam|mid[-\s]?sem|end[-\s]?sem|quiz|assignment|deadline|submission|due\s+date|due\s+on|viva|practical)\b/.test(lower);
  const hasWorkoutWords = /\b(workout|gym|push\s*day|pull\s*day|leg\s*day|chest|back|biceps|triceps|shoulders|bench\s*press|squat|deadlift|push[\s-]?ups?|pull[\s-]?ups?|sets?|reps?|\d+\s*x\s*\d+|plank|dumbbell|barbell|calisthenics)\b/.test(lower);
  const hasRunningWords = /\b(running|jog|jogging|sprint|interval|tempo\s*run|easy\s*run|long\s*run|5k|10k|half\s*marathon|pace|warmup|cool\s*down|\d+\s*km)\b/.test(lower);
  const hasReadingWords = /\b(reading|book\s*list|chapters?|pages?|novel|atomic\s*habits|finish\s+book|pages\s*per\s*day|reading\s*plan)\b/.test(lower);
  // Strip "atomic habits" before checking routine keywords so book titles never misclassify as daily routines
  const lowerNoBookTitle = lower.replace(/\batomic\s+habits\b/g, '');
  const hasRoutineWords = /\b(morning\s*routine|night\s*routine|daily\s*routine|habit\s*tracker|\bhabits\b|wake\s*up|brush|skincare|hydrate|drink\s*water|sleep|bedtime|stretch|meditat)\b/.test(lowerNoBookTitle);
  const hasStudyPlanWords = /\b(study\s*plan|study\s*schedule|syllabus|gate\s*prep|revision|pyq|mock\s*test|dsa|dbms|maths|physics|chemistry|calculus|algorithms)\b/.test(lower);
  const hasExplicitChecklistHeader = /^(?:my\s+)?(?:to[-\s]?do(?:\s*list)?|checklist|task\s*list|things\s*to\s*do|reminders?)\b/im.test(rawText);
  const hasChecklistWords = hasExplicitChecklistHeader || /\b(to[-\s]?do|checklist|task\s*list|tasks|things\s*to\s*do|reminders?)\b/.test(lower);
  const hasProductivityWords = /\b(productivity|time\s*block|daily\s*plan|focus\s*block|deep\s*work|priorit|goals?)\b/.test(lower);

  if (hasTimetableWords && (weekdayMatches >= 2 || timeMatches >= 2)) return 'timetable';
  if (weekdayMatches >= 3 && timeMatches >= 3) return 'timetable';
  if (hasWorkoutWords && !hasTimetableWords) return 'workout';
  if (hasRunningWords && !hasTimetableWords && !hasWorkoutWords) return 'running';
  if (hasExplicitChecklistHeader && bulletLines >= 2) return 'checklist';
  if (hasExamDeadlineWords && !hasTimetableWords) return 'deadline_exam';
  if (hasReadingWords && !hasTimetableWords && !hasStudyPlanWords) return 'reading';
  if (hasRoutineWords && !hasTimetableWords) return 'routine';
  if (hasStudyPlanWords) return 'study_plan';
  if (hasChecklistWords || (bulletLines >= 2 && timeMatches < 2)) return 'checklist';
  if (hasProductivityWords) return 'productivity_plan';
  return 'general_tasks';
}

function defaultCategoryForKind(kind: ScreenshotContentKind): TaskCategory | null {
  switch (kind) {
    case 'timetable': return 'btech_study';
    case 'study_plan': return 'btech_study';
    case 'deadline_exam': return 'btech_study';
    case 'workout': return 'gym';
    case 'reading': return 'reading';
    case 'running': return 'running_jog';
    case 'routine': return 'health_habit';
    default: return null;
  }
}

function isNoiseLine(line: string): boolean {
  const trimmed = line.trim();
  if (trimmed.length < 2) return true;
  // Pure punctuation, OCR grid lines, phone status bar timestamps/battery icons
  if (/^[\s|—–\-_=+*#•·.,:;!?/\\(){}[\]<>~`]+$/.test(trimmed)) return true;
  if (/^\d{1,3}%$/.test(trimmed)) return true;
  if (/^(time|day|period|subject|slot|notes|monday\s+tuesday|mon\s+tue|(?:my\s+)?to[\s-]?do(?:\s*list)?|checklist|my\s+tasks|(?:daily|weekly|college|class|study|workout|reading|running|exam|morning|night)\s+(?:plan|schedule|timetable|time\s*table|routine)|timetable|time\s*table)$/i.test(trimmed)) {
    return true;
  }
  // Ignore standalone clock strings without any activity text (e.g. "09:00", "22:31")
  if (/^\d{1,2}:\d{2}(?:\s*(?:am|pm))?$/i.test(trimmed)) return true;
  // Ignore single-letter OCR artifacts
  if (/^[a-zA-Z0-9]$/.test(trimmed)) return true;
  return false;
}

function cleanTaskTitle(raw: string, removeTokens: string[]): { title: string; extraDetails: string } {
  let text = raw
    // Strip bullet/checkbox prefixes
    .replace(/^(?:\[\s?[xX]?\s?\]|[•▪◦○□☑✓☐\-*]+|\d+[.)])\s*/, '')
    // Strip leading OCR pipe/separator noise
    .replace(/^[|:;.,\-–—\s]+/, '')
    .trim();

  // Extract parenthetical or trailing pipe details (e.g. "Math | Room 204", "Pushups - 3x15")
  let extraDetails = '';
  const pipeParts = text.split('|').map((p) => p.trim()).filter(Boolean);
  if (pipeParts.length > 1) {
    text = pipeParts[0];
    extraDetails = pipeParts.slice(1).join(' · ');
  }

  for (const tok of removeTokens) {
    if (!tok) continue;
    const escaped = tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    text = text.replace(new RegExp(`\\s*${escaped}\\s*`, 'i'), ' ');
  }

  // Strip dangling leading/trailing separators left behind after removing time/date tokens
  text = text
    .replace(/\b(?:at|on|by|from|due|before)\s*$/i, '')
    .replace(/^\s*[-–—:,·|]+\s*/, '')
    .replace(/\s*[-–—:,·|]+\s*$/, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  // Preserve original text if cleaning stripped too much
  if (text.length < 2) {
    text = raw.replace(/^(?:\[\s?[xX]?\s?\]|[•▪◦○□☑✓☐\-*]+|\d+[.)])\s*/, '').trim();
  }

  return {
    title: text.slice(0, 140),
    extraDetails: extraDetails.slice(0, 200),
  };
}

/**
 * Pure, deterministic parser that converts raw OCR text (or pasted text)
 * into structured, review-ready LEVEL UP tasks without fabricating missing details.
 */
export function extractTasksFromText(
  rawText: string,
  options?: {
    referenceDate?: string;
    processingMode?: ProcessingMode;
    fallbackReason?: string;
    ocrConfidence?: number;
  }
): ScreenshotExtractionResult {
  const referenceDate =
    options?.referenceDate && isValidIsoDate(options.referenceDate)
      ? options.referenceDate
      : todayISO();
  const processingMode: ProcessingMode = options?.processingMode ?? 'local_offline';

  const normalized = (rawText || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalized.split('\n').map((l) => l.trim()).filter(Boolean);
  const contentKind = detectScreenshotContentKind(normalized);
  const kindDefaultCat = defaultCategoryForKind(contentKind);
  const warnings: string[] = [];

  if (lines.length === 0) {
    return {
      contentKind,
      processingMode,
      fallbackReason: options?.fallbackReason,
      ocrConfidence: options?.ocrConfidence,
      entries: [],
      rawTextLineCount: 0,
      warnings: ['No readable text lines were found.'],
    };
  }

  if (typeof options?.ocrConfidence === 'number' && options.ocrConfidence > 0 && options.ocrConfidence < 55) {
    warnings.push('Image text clarity was low — please double-check titles, dates, and times before adding.');
  }

  let activeHeaderDate = '';
  let activeHeaderWeekday: { key: number; label: string } | null = null;
  const entries: ExtractedScreenshotTask[] = [];

  for (const rawLine of lines) {
    // Track section headers like "MONDAY", "Tue:", "15 May 2027"
    const wdHeader = detectStandaloneHeaderWeekday(rawLine);
    if (wdHeader) {
      activeHeaderWeekday = wdHeader;
      activeHeaderDate = nextWeekdayFrom(referenceDate, wdHeader.key);
      continue;
    }
    const dtHeader = detectStandaloneHeaderDate(rawLine, referenceDate);
    if (dtHeader) {
      activeHeaderDate = dtHeader;
      activeHeaderWeekday = null;
      continue;
    }

    // Skip already-checked items cleanly? Preserve unchecked & plain lines; note completed checkbox lines as deselected.
    const isCheckedDone = /^(?:\[[xX]\]|☑|✓)\s*/.test(rawLine);

    if (isNoiseLine(rawLine)) continue;

    // Split multi-item timetable row only when clearly separated by tabs or double-pipes
    const timeInfo = parseTimeInfo(rawLine);
    const dateInfo = parseDateInfo(rawLine, referenceDate);

    // Determine date (never fabricate if neither line nor section header provides one)
    let date = '';
    let dateCertainty: FieldCertainty = 'unknown';
    let deadline = '';
    let deadlineCertainty: FieldCertainty = 'unknown';

    if (dateInfo.date) {
      date = dateInfo.date;
      dateCertainty = dateInfo.certainty;
      if (dateInfo.isDeadline) {
        deadline = dateInfo.date;
        deadlineCertainty = dateInfo.certainty;
      }
    } else if (activeHeaderDate) {
      date = activeHeaderDate;
      dateCertainty = 'inferred';
    }

    // Determine recurrence
    const hasWeekdayContext = Boolean(dateInfo.weekdayKey !== undefined || activeHeaderWeekday);
    const recurInfo = detectRecurrence(rawLine, contentKind, hasWeekdayContext);

    // Determine priority (only when explicitly indicated)
    const prioInfo = detectPriority(rawLine);

    // Clean title while keeping sets/reps/room details intact
    const removeTokens: string[] = [];
    if (timeInfo.matchedText) removeTokens.push(timeInfo.matchedText);
    if (dateInfo.matchedText && !/^(today|tonight|tomorrow)$/i.test(dateInfo.matchedText)) {
      removeTokens.push(dateInfo.matchedText);
    }
    const { title, extraDetails } = cleanTaskTitle(rawLine, removeTokens);
    if (title.length < 2) continue;

    // Classify category using existing LEVEL UP classifier + screenshot context
    const localClass = classifyLocally(title);
    let category: TaskCategory = localClass.category;
    let categoryCertainty: FieldCertainty = 'unknown';

    if (localClass.category !== 'general' && localClass.confidence >= 0.85) {
      category = localClass.category;
      categoryCertainty = 'explicit';
    } else if (kindDefaultCat) {
      category = kindDefaultCat;
      categoryCertainty = 'inferred';
    } else {
      category = 'general';
      categoryCertainty = 'unknown';
    }

    // Preserve workout sets/reps or room codes in description
    const descParts: string[] = [];
    if (extraDetails) descParts.push(extraDetails);
    if (activeHeaderWeekday && dateCertainty === 'inferred') {
      descParts.push(`From ${activeHeaderWeekday.label} section`);
    }
    if (dateInfo.isDeadline && deadline) {
      descParts.push(`Deadline: ${deadline}`);
    }
    if (isCheckedDone) {
      descParts.push('Marked done in screenshot');
    }

    const fieldSources: ExtractedFieldSources = {
      date: dateCertainty,
      startTime: timeInfo.startCertainty,
      durationMin: timeInfo.durationCertainty,
      category: categoryCertainty,
      recurrence: recurInfo.certainty,
      priority: prioInfo.certainty,
      deadline: deadlineCertainty,
    };

    const uncertainFields: string[] = [];
    if (!date) uncertainFields.push('date');
    else if (dateCertainty === 'inferred') uncertainFields.push('date');
    if (!timeInfo.startTime) uncertainFields.push('startTime');
    if (categoryCertainty === 'unknown') uncertainFields.push('category');

    const needsClarification = uncertainFields.length > 0;
    const clarificationHints: string[] = [];
    if (!date) clarificationHints.push('date not visible');
    else if (dateCertainty === 'inferred') clarificationHints.push('date inferred from weekday');
    if (!timeInfo.startTime) clarificationHints.push('time not visible');
    if (categoryCertainty === 'unknown') clarificationHints.push('confirm category');

    entries.push({
      id: makeId('ocr'),
      title,
      description: descParts.join(' · '),
      date,
      startTime: timeInfo.startTime,
      endTime: timeInfo.endTime,
      durationMin: timeInfo.durationMin,
      recurrence: recurInfo.recurrence,
      category,
      priority: prioInfo.priority,
      deadline,
      selected: !isCheckedDone,
      rawLine,
      fieldSources,
      uncertainFields,
      needsClarification,
      clarificationNote: clarificationHints.length > 0 ? clarificationHints.join(', ') : undefined,
    });

    if (entries.length >= 60) {
      warnings.push('Showing the first 60 detected items from this screenshot.');
      break;
    }
  }

  return {
    contentKind,
    processingMode,
    fallbackReason: options?.fallbackReason,
    ocrConfidence: options?.ocrConfidence,
    entries,
    rawTextLineCount: lines.length,
    warnings,
  };
}

/** Normalizes a task title for duplicate detection. */
export function normalizeTaskTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function titleSimilarity(a: string, b: string): number {
  const na = normalizeTaskTitle(a);
  const nb = normalizeTaskTitle(b);
  if (!na || !nb) return 0;
  if (na === nb) return 1;
  if (na.includes(nb) || nb.includes(na)) {
    const minLen = Math.min(na.length, nb.length);
    const maxLen = Math.max(na.length, nb.length);
    return minLen / maxLen;
  }
  const setA = new Set(na.split(' ').filter((w) => w.length > 1));
  const setB = new Set(nb.split(' ').filter((w) => w.length > 1));
  if (setA.size === 0 || setB.size === 0) return 0;
  let overlap = 0;
  for (const w of setA) {
    if (setB.has(w)) overlap++;
  }
  return overlap / Math.max(setA.size, setB.size);
}

/**
 * Detects exact and likely duplicates against existing LEVEL UP tasks.
 * Never deletes or overwrites existing tasks — lets the user skip, keep both, or edit.
 */
export function detectDuplicateTasks(
  candidates: ExtractedScreenshotTask[],
  existingTasks: TaskItem[],
  fallbackDate?: string
): Record<string, DuplicateMatch> {
  const matches: Record<string, DuplicateMatch> = {};
  const defaultDate = fallbackDate && isValidIsoDate(fallbackDate) ? fallbackDate : todayISO();

  for (const cand of candidates) {
    const candTitleNorm = normalizeTaskTitle(cand.title);
    if (!candTitleNorm) continue;
    const candDate = cand.date && isValidIsoDate(cand.date) ? cand.date : defaultDate;
    const candTime = cand.startTime && isValidTimeHHMM(cand.startTime) ? cand.startTime : '';
    const candRecur = cand.recurrence || 'none';

    let best: DuplicateMatch | null = null;

    for (const existing of existingTasks) {
      const exTitleNorm = normalizeTaskTitle(existing.title);
      if (!exTitleNorm) continue;
      const sim = titleSimilarity(cand.title, existing.title);
      if (sim < 0.72) continue;

      const sameDate = existing.scheduledDate === candDate;
      const sameTime = (existing.scheduledTime || '') === candTime;
      const sameRecur = (existing.recurrence || 'none') === candRecur;
      const sameCat = existing.category === cand.category;

      if (candTitleNorm === exTitleNorm && sameDate && sameTime && sameRecur) {
        best = {
          candidateId: cand.id,
          existingTaskId: existing.id,
          existingTitle: existing.title,
          existingDate: existing.scheduledDate,
          existingTime: existing.scheduledTime,
          existingRecurrence: existing.recurrence,
          existingCategory: existing.category,
          strength: 'exact',
          reason: `Exact match with existing task on ${existing.scheduledDate}${existing.scheduledTime ? ` at ${existing.scheduledTime}` : ''}.`,
        };
        break;
      }

      if (
        (candTitleNorm === exTitleNorm && (sameTime || sameRecur || (sameDate && sameCat))) ||
        (sim >= 0.8 && sameDate && sameCat && (sameTime || !candTime))
      ) {
        const candidateMatch: DuplicateMatch = {
          candidateId: cand.id,
          existingTaskId: existing.id,
          existingTitle: existing.title,
          existingDate: existing.scheduledDate,
          existingTime: existing.scheduledTime,
          existingRecurrence: existing.recurrence,
          existingCategory: existing.category,
          strength: 'likely',
          reason: sameDate
            ? `Similar task already scheduled for ${existing.scheduledDate}${existing.scheduledTime ? ` at ${existing.scheduledTime}` : ''}.`
            : `Matching ${sameRecur && candRecur !== 'none' ? `${candRecur} ` : ''}task exists on ${existing.scheduledDate}.`,
        };
        if (!best || best.strength !== 'exact') {
          best = candidateMatch;
        }
      }
    }

    if (best) {
      matches[cand.id] = best;
    }
  }

  return matches;
}

/**
 * Converts a reviewed ExtractedScreenshotTask into a genuine LEVEL UP TaskItem.
 * Preserves user edits and avoids fabricating missing times or durations.
 */
export function buildTaskFromExtractedEntry(
  entry: ExtractedScreenshotTask,
  fallbackDate: string,
  enableAlarm: boolean
): TaskItem {
  const nowIso = new Date().toISOString();
  const safeDate = entry.date && isValidIsoDate(entry.date)
    ? entry.date
    : isValidIsoDate(fallbackDate)
      ? fallbackDate
      : todayISO();
  const safeTime = entry.startTime && isValidTimeHHMM(entry.startTime) ? entry.startTime : undefined;
  const safeDuration = Number.isFinite(entry.durationMin) && entry.durationMin >= 5 && entry.durationMin <= 720
    ? Math.round(entry.durationMin)
    : undefined;

  const noteParts: string[] = [];
  if (entry.description.trim()) noteParts.push(entry.description.trim());
  if (entry.deadline && isValidIsoDate(entry.deadline) && !entry.description.includes(entry.deadline)) {
    noteParts.push(`Deadline: ${entry.deadline}`);
  }
  if (entry.priority) {
    noteParts.push(`Priority: ${entry.priority}`);
  }

  const category = CATEGORY_META[entry.category] ? entry.category : 'general';
  return {
    id: makeId('tsk'),
    title: entry.title.trim().slice(0, 140),
    notes: noteParts.length > 0 ? noteParts.join(' · ') : undefined,
    category,
    workspaceType: CATEGORY_META[category].workspace,
    status: 'pending',
    targetMinutes: safeDuration,
    scheduledDate: safeDate,
    scheduledTime: safeTime,
    recurrence: entry.recurrence || 'none',
    alarmEnabled: Boolean(enableAlarm && safeTime),
    classificationReason: entry.fieldSources.category === 'explicit'
      ? `Imported from screenshot (${CATEGORY_META[category].label}).`
      : `Imported from screenshot — reviewed as ${CATEGORY_META[category].label}.`,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

/** Validates an entry payload returned from an optional online AI backend. */
function normalizeOnlineEntries(
  rawEntries: unknown,
  contentKind: ScreenshotContentKind,
  referenceDate: string
): ExtractedScreenshotTask[] {
  if (!Array.isArray(rawEntries)) return [];
  const validCategories = new Set<string>(Object.keys(CATEGORY_META));
  const validRecur = new Set<string>(['none', 'daily', 'weekdays', 'weekly']);
  const out: ExtractedScreenshotTask[] = [];

  for (const item of rawEntries.slice(0, 60)) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const title = typeof obj.title === 'string' ? obj.title.trim().slice(0, 140) : '';
    if (title.length < 2) continue;

    const rawDate = typeof obj.date === 'string' ? obj.date.trim() : '';
    const date = rawDate && isValidIsoDate(rawDate) ? rawDate : '';
    const rawTime = typeof obj.startTime === 'string' ? obj.startTime.trim() : '';
    const startTime = rawTime && isValidTimeHHMM(rawTime) ? rawTime : '';
    const rawEnd = typeof obj.endTime === 'string' ? obj.endTime.trim() : '';
    const endTime = rawEnd && isValidTimeHHMM(rawEnd) ? rawEnd : '';
    const rawDur = Number(obj.durationMin);
    const durationMin = Number.isFinite(rawDur) && rawDur >= 5 && rawDur <= 720 ? Math.round(rawDur) : 0;
    const rawCat = typeof obj.category === 'string' ? obj.category.trim() : '';
    const category: TaskCategory = validCategories.has(rawCat)
      ? (rawCat as TaskCategory)
      : defaultCategoryForKind(contentKind) || 'general';
    const rawRecur = typeof obj.recurrence === 'string' ? obj.recurrence.trim() : 'none';
    const recurrence = validRecur.has(rawRecur)
      ? (rawRecur as NonNullable<TaskItem['recurrence']>)
      : 'none';
    const rawDeadline = typeof obj.deadline === 'string' ? obj.deadline.trim() : '';
    const deadline = rawDeadline && isValidIsoDate(rawDeadline) ? rawDeadline : '';
    const rawPrio = typeof obj.priority === 'string' ? obj.priority.trim().toLowerCase() : '';
    const priority: TaskPriorityLevel | '' =
      rawPrio === 'high' || rawPrio === 'medium' || rawPrio === 'low' ? rawPrio : '';
    const description = typeof obj.description === 'string' ? obj.description.trim().slice(0, 200) : '';

    const uncertainRaw = Array.isArray(obj.uncertainFields)
      ? obj.uncertainFields.filter((x): x is string => typeof x === 'string')
      : [];
    const uncertainFields = new Set<string>(uncertainRaw);
    if (!date) uncertainFields.add('date');
    if (!startTime) uncertainFields.add('startTime');
    if (!validCategories.has(rawCat) || category === 'general') uncertainFields.add('category');

    out.push({
      id: makeId('ocr'),
      title,
      description,
      date,
      startTime,
      endTime,
      durationMin,
      recurrence,
      category,
      priority,
      deadline,
      selected: true,
      rawLine: title,
      fieldSources: {
        date: date ? 'explicit' : 'unknown',
        startTime: startTime ? 'explicit' : 'unknown',
        durationMin: durationMin > 0 ? 'explicit' : 'unknown',
        category: validCategories.has(rawCat) && category !== 'general' ? 'inferred' : 'unknown',
        recurrence: recurrence !== 'none' ? 'inferred' : 'unknown',
        priority: priority ? 'inferred' : 'unknown',
        deadline: deadline ? 'explicit' : 'unknown',
      },
      uncertainFields: Array.from(uncertainFields),
      needsClarification: uncertainFields.size > 0,
      clarificationNote: uncertainFields.size > 0
        ? Array.from(uncertainFields).map((f) => (f === 'startTime' ? 'time not visible' : f === 'date' ? 'date not visible' : `confirm ${f}`)).join(', ')
        : undefined,
    });
  }

  // Silence unused warning if referenceDate is checked later
  void referenceDate;
  return out;
}

/**
 * Main entry point for Screenshot-to-Task processing.
 *
 * CRITICAL FIX:
 * - Never exits early or blocks local OCR simply because `VITE_API_BASE_URL` is missing!
 * - Only contacts the online AI backend when ALL three are true:
 *   1. `isOnline === true`
 *   2. `hasConfiguredApiBase()` is true
 *   3. User explicitly gave consent (`allowOnlineAi === true`)
 * - On missing backend, offline, timeout, HTTP error, or unusable response, automatically
 *   falls back to on-device local OCR (`scanTimetableImageLocally`).
 */
export async function extractTasksFromScreenshot(
  file: File | Blob,
  options: ScreenshotExtractOptions
): Promise<ScreenshotExtractionResult> {
  const {
    isOnline,
    allowOnlineAi = false,
    referenceDate = todayISO(),
    signal,
    onProgress,
    headers,
    hasApiBaseFn = hasConfiguredApiBase,
    fetchFn = fetch,
    localOcrFn = scanTimetableImageLocally,
    buildUploadDataUrlFn = buildConsentedUploadDataUrl,
    onlineTimeoutMs = 8000,
  } = options;

  // Validate file first before attempting either online or offline processing
  if (file instanceof File || ('type' in file && 'size' in file)) {
    const check = validateScreenshotFile(file as File);
    if (!check.ok) {
      throw new ScreenshotOcrError(check.code, check.message);
    }
  }

  if (signal?.aborted) {
    throw new ScreenshotOcrError('cancelled', 'Screenshot scan was cancelled.');
  }

  const canTryOnline = Boolean(allowOnlineAi && isOnline && hasApiBaseFn());
  let fallbackReason: string | undefined;

  if (canTryOnline) {
    const timeoutController = new AbortController();
    const timer = globalThis.setTimeout(() => timeoutController.abort(), onlineTimeoutMs);
    const onOuterAbort = () => timeoutController.abort();
    if (signal) signal.addEventListener('abort', onOuterAbort, { once: true });

    try {
      onProgress?.('trying_online', 0.15, 'Sending screenshot to AI backend (with your consent)...');
      const dataUrl = await buildUploadDataUrlFn(file, timeoutController.signal);

      const res = await fetchFn(apiUrl('/api/ai/screenshot-tasks'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(headers || {}),
        },
        body: JSON.stringify({
          consentConfirmed: true,
          dataUrl,
          referenceDate,
        }),
        signal: timeoutController.signal,
      });

      if (signal?.aborted) {
        throw new ScreenshotOcrError('cancelled', 'Screenshot scan was cancelled.');
      }

      if (res.ok) {
        const payload = (await res.json()) as {
          contentKind?: string;
          entries?: unknown;
          warnings?: unknown;
        };
        const validKinds = new Set<string>(Object.keys(SCREENSHOT_KIND_LABELS));
        const contentKind: ScreenshotContentKind =
          typeof payload.contentKind === 'string' && validKinds.has(payload.contentKind)
            ? (payload.contentKind as ScreenshotContentKind)
            : 'general_tasks';
        const entries = normalizeOnlineEntries(payload.entries, contentKind, referenceDate);
        if (entries.length > 0) {
          onProgress?.('done', 1, 'Finished extracting tasks.');
          return {
            contentKind,
            processingMode: 'online_ai',
            entries,
            rawTextLineCount: entries.length,
            warnings: Array.isArray(payload.warnings)
              ? payload.warnings.filter((w): w is string => typeof w === 'string')
              : [],
          };
        }
        fallbackReason = 'Online AI returned no tasks, so switched to on-device reader.';
      } else {
        fallbackReason = 'Online AI backend was unavailable, so switched to on-device reader.';
      }
    } catch (err) {
      if (err instanceof ScreenshotOcrError && err.code === 'cancelled') {
        throw err;
      }
      if (signal?.aborted) {
        throw new ScreenshotOcrError('cancelled', 'Screenshot scan was cancelled.');
      }
      fallbackReason = 'Online AI could not be reached, so switched to on-device reader.';
    } finally {
      globalThis.clearTimeout(timer);
      if (signal) signal.removeEventListener('abort', onOuterAbort);
    }
  }

  // Run on-device offline OCR (always available — zero backend required!)
  const ocrResult = await localOcrFn(file, { signal, onProgress });
  onProgress?.('extracting', 0.96, 'Understanding tasks and schedules...');
  const parsed = extractTasksFromText(ocrResult.text, {
    referenceDate,
    processingMode: fallbackReason ? 'local_fallback' : 'local_offline',
    fallbackReason,
    ocrConfidence: ocrResult.confidence,
  });
  onProgress?.('done', 1, `Found ${parsed.entries.length} task${parsed.entries.length === 1 ? '' : 's'}.`);
  return parsed;
}
