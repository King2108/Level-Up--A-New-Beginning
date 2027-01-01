import { CATEGORY_META, type AlarmEntry, type TaskCategory, type TaskItem } from '../types/levelup';
import { makeId, todayISO } from './storage';
import { addDaysToKey, toLocalDateKey } from './streak';

export interface ImportedScheduleEntry {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD (first matching occurrence date)
  startTime: string; // HH:MM (24h)
  endTime?: string; // HH:MM (24h)
  durationMin: number;
  recurrence: NonNullable<TaskItem['recurrence']>;
  daysOfWeek?: number[]; // 0=Sun..6=Sat
  category: TaskCategory;
  room?: string;
  confidence?: number;
}

const VALID_CATEGORIES = new Set<TaskCategory>([
  'btech_study',
  'gate_prep',
  'reading',
  'running_jog',
  'running_sprint',
  'gym',
  'meditation',
  'health_habit',
  'family',
  'relationship',
  'social',
  'general',
]);

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

const DAY_TOKEN_MAP: Record<string, number> = {
  su: 0,
  sun: 0,
  sunday: 0,
  mo: 1,
  mon: 1,
  monday: 1,
  tu: 2,
  tue: 2,
  tues: 2,
  tuesday: 2,
  we: 3,
  wed: 3,
  wednesday: 3,
  th: 4,
  thu: 4,
  thur: 4,
  thurs: 4,
  thursday: 4,
  fr: 5,
  fri: 5,
  friday: 5,
  sa: 6,
  sat: 6,
  saturday: 6,
};

function sanitizeText(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

export function normalizeDaysOfWeek(raw: unknown): number[] {
  if (!Array.isArray(raw)) return [];
  const out = new Set<number>();
  for (const item of raw) {
    if (typeof item === 'number' && Number.isInteger(item) && item >= 0 && item <= 6) {
      out.add(item);
    } else if (typeof item === 'string') {
      const key = item.trim().toLowerCase();
      if (key in DAY_TOKEN_MAP) out.add(DAY_TOKEN_MAP[key]);
      else {
        const n = Number(key);
        if (Number.isInteger(n) && n >= 0 && n <= 6) out.add(n);
      }
    }
  }
  return Array.from(out).sort((a, b) => a - b);
}

export function normalizeTimeHHMM(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const s = raw.trim().toLowerCase().replace(/\./g, ':');
  // 24h HH:MM or H:MM
  const m24 = s.match(/^(\d{1,2}):(\d{2})$/);
  if (m24) {
    const h = Number(m24[1]);
    const min = Number(m24[2]);
    if (h >= 0 && h <= 23 && min >= 0 && min <= 59) {
      return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
    }
    return null;
  }
  // 12h HH:MM AM/PM or H AM/PM
  const m12 = s.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)$/);
  if (m12) {
    let h = Number(m12[1]);
    const min = Number(m12[2] || '0');
    const ap = m12[3];
    if (h < 1 || h > 12 || min < 0 || min > 59) return null;
    if (ap === 'pm' && h < 12) h += 12;
    if (ap === 'am' && h === 12) h = 0;
    return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
  }
  return null;
}

export function timeToMinutes(hhmm: string): number | null {
  const norm = normalizeTimeHHMM(hhmm);
  if (!norm) return null;
  const [h, m] = norm.split(':').map(Number);
  return h * 60 + m;
}

export function weekdayForDateKey(dateKey: string): number | null {
  const norm = toLocalDateKey(dateKey);
  if (!norm) return null;
  const [y, m, d] = norm.split('-').map(Number);
  const dt = new Date(y, m - 1, d, 12, 0, 0);
  return Number.isNaN(dt.getTime()) ? null : dt.getDay();
}

export function deriveRecurrenceFromDays(
  days: number[],
  fallback: NonNullable<TaskItem['recurrence']> = 'none'
): NonNullable<TaskItem['recurrence']> {
  if (days.length === 0) return fallback;
  if (days.length === 7) return 'daily';
  if (days.length === 5 && days.every((d, i) => d === i + 1)) return 'weekdays';
  return 'weekly';
}

export function formatDaysShort(
  days?: number[],
  recurrence?: TaskItem['recurrence']
): string {
  const norm = normalizeDaysOfWeek(days);
  if (norm.length === 7 || recurrence === 'daily') return 'Every day';
  if (
    (norm.length === 5 && norm.every((d, i) => d === i + 1)) ||
    (norm.length === 0 && recurrence === 'weekdays')
  ) {
    return 'Mon–Fri';
  }
  if (norm.length > 0) {
    return norm.map((d) => DAY_LABELS[d]).join(', ');
  }
  if (recurrence === 'weekly') return 'Weekly';
  return 'One-time';
}

export function getNextOccurrenceDate(
  daysOfWeek: number[] | undefined,
  recurrence: TaskItem['recurrence'],
  fromDateKey = todayISO()
): string {
  const startKey = toLocalDateKey(fromDateKey) || todayISO();
  const normDays = normalizeDaysOfWeek(daysOfWeek);
  if (normDays.length === 0 && (!recurrence || recurrence === 'none')) {
    return startKey;
  }
  for (let offset = 0; offset < 7; offset++) {
    const candidate = addDaysToKey(startKey, offset);
    const wd = weekdayForDateKey(candidate);
    if (wd === null) continue;
    if (normDays.length > 0) {
      if (normDays.includes(wd)) return candidate;
    } else if (recurrence === 'daily') {
      return candidate;
    } else if (recurrence === 'weekdays') {
      if (wd >= 1 && wd <= 5) return candidate;
    } else if (recurrence === 'weekly') {
      return startKey;
    }
  }
  return startKey;
}

export function inferCategoryFromTitle(title: string): TaskCategory {
  const lower = title.toLowerCase();
  if (/gym|workout|lift|strength|push|pull|leg/.test(lower)) return 'gym';
  if (/sprint/.test(lower)) return 'running_sprint';
  if (/run|jog|cardio|5k|10k/.test(lower)) return 'running_jog';
  if (/gate/.test(lower)) return 'gate_prep';
  if (/read|book|chapter/.test(lower)) return 'reading';
  if (/meditat|breath|yoga/.test(lower)) return 'meditation';
  if (/call|dinner|friend|family|date/.test(lower)) return 'social';
  return 'btech_study';
}

function unfoldIcsLines(raw: string): string[] {
  const normalized = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = normalized.split('\n');
  const out: string[] = [];
  for (const line of lines) {
    if ((line.startsWith(' ') || line.startsWith('\t')) && out.length > 0) {
      out[out.length - 1] += line.slice(1);
    } else {
      out.push(line);
    }
  }
  return out;
}

function parseIcsDateTime(raw: string): { date: string; time: string; ms: number } | null {
  const val = raw.trim();
  const dtMatch = val.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/i);
  if (dtMatch) {
    const [, y, m, d, hh, mm, ss = '00', isUtc] = dtMatch;
    if (isUtc) {
      const dt = new Date(
        Date.UTC(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), Number(ss))
      );
      return {
        date: `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
          dt.getDate()
        ).padStart(2, '0')}`,
        time: `${String(dt.getHours()).padStart(2, '0')}:${String(dt.getMinutes()).padStart(2, '0')}`,
        ms: dt.getTime(),
      };
    }
    const dt = new Date(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), Number(ss));
    return {
      date: `${y}-${m}-${d}`,
      time: `${hh}:${mm}`,
      ms: dt.getTime(),
    };
  }
  const dMatch = val.match(/^(\d{4})(\d{2})(\d{2})$/);
  if (dMatch) {
    const [, y, m, d] = dMatch;
    return {
      date: `${y}-${m}-${d}`,
      time: '09:00',
      ms: new Date(Number(y), Number(m) - 1, Number(d), 9, 0).getTime(),
    };
  }
  return null;
}

function parseIcsByDay(rruleUpper: string): number[] {
  const match = rruleUpper.match(/(?:^|;)BYDAY=([A-Z0-9,+-]+)/);
  if (!match) return [];
  const days = new Set<number>();
  for (const part of match[1].split(',')) {
    const code = part.replace(/^[+-]?\d+/, '').toLowerCase();
    if (code in DAY_TOKEN_MAP) {
      days.add(DAY_TOKEN_MAP[code]);
    }
  }
  return Array.from(days).sort((a, b) => a - b);
}

/**
 * Parses standard .ics calendar exports (Google Calendar, college portals, Apple Calendar)
 * entirely offline with zero external network calls or OAuth setup required.
 */
export function parseIcsTimetable(rawText: string): ImportedScheduleEntry[] {
  const lines = unfoldIcsLines(rawText);
  const events: ImportedScheduleEntry[] = [];
  let inEvent = false;
  let summary = '';
  let location = '';
  let dtStart: { date: string; time: string; ms: number } | null = null;
  let dtEnd: { date: string; time: string; ms: number } | null = null;
  let rrule = '';

  const flush = () => {
    if (!summary || !dtStart) return;
    let durationMin = 60;
    if (dtEnd && dtEnd.ms > dtStart.ms) {
      durationMin = Math.max(15, Math.min(360, Math.round((dtEnd.ms - dtStart.ms) / 60000)));
    }
    const upperRule = rrule.toUpperCase();
    let daysOfWeek = parseIcsByDay(upperRule);
    let recurrence: NonNullable<TaskItem['recurrence']> = 'none';
    if (upperRule.includes('FREQ=DAILY')) {
      recurrence = 'daily';
      daysOfWeek = [0, 1, 2, 3, 4, 5, 6];
    } else if (daysOfWeek.length > 0) {
      recurrence = deriveRecurrenceFromDays(daysOfWeek, 'weekly');
    } else if (upperRule.includes('FREQ=WEEKLY')) {
      recurrence = 'weekly';
      const wd = weekdayForDateKey(dtStart.date);
      if (wd !== null) daysOfWeek = [wd];
    }

    const cleanTitle = sanitizeText(
      summary.replace(/\\,/g, ',').replace(/\\;/g, ';').replace(/\\n/g, ' '),
      120
    );
    if (!cleanTitle) return;

    const cleanRoom = sanitizeText(location.replace(/\\,/g, ',').replace(/\\;/g, ';'), 40);
    events.push({
      id: makeId('imp'),
      title: cleanTitle,
      date: dtStart.date || todayISO(),
      startTime: dtStart.time,
      endTime: dtEnd?.time,
      durationMin,
      recurrence,
      ...(daysOfWeek.length > 0 ? { daysOfWeek } : {}),
      ...(cleanRoom ? { room: cleanRoom } : {}),
      category: inferCategoryFromTitle(cleanTitle),
    });
  };

  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') {
      inEvent = true;
      summary = '';
      location = '';
      dtStart = null;
      dtEnd = null;
      rrule = '';
      continue;
    }
    if (line === 'END:VEVENT') {
      if (inEvent) flush();
      inEvent = false;
      continue;
    }
    if (!inEvent) continue;
    const colon = line.indexOf(':');
    if (colon <= 0) continue;
    const keyPart = line.slice(0, colon).toUpperCase();
    const valuePart = line.slice(colon + 1);
    const key = keyPart.split(';')[0];

    if (key === 'SUMMARY') summary = valuePart;
    else if (key === 'LOCATION') location = valuePart;
    else if (key === 'DTSTART') dtStart = parseIcsDateTime(valuePart);
    else if (key === 'DTEND') dtEnd = parseIcsDateTime(valuePart);
    else if (key === 'RRULE') rrule = valuePart;
  }

  return events.slice(0, 80);
}

const DAY_NAME_RE_SRC =
  '(?:sun(?:day)?|mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:r|rs|rsday)?|fri(?:day)?|sat(?:urday)?)';

const TIME_TOKEN_SRC = '(?:\\d{1,2}[:.]\\d{2}\\s*(?:am|pm)?|\\d{1,2}\\s*(?:am|pm))';
const TIME_RANGE_SRC =
  `(?<![:\\d])(\\d{1,2}(?:[:.]\\d{2})?\\s*(?:am|pm)?)\\s*(?:-|–|—|~|to)\\s*(\\d{1,2}(?:[:.]\\d{2})?\\s*(?:am|pm)?)(?![:\\d])`;

const SKIP_TITLE_RE =
  /^(lunch|lunch break|break|short break|tea break|coffee break|recess|free|free period|blank|tiffin|empty|holiday|off|n\/a|none|-+)$/i;
const SKIP_PHRASE_RE =
  /\b(?:lunch(?:\s+break)?|short\s+break|tea\s+break|coffee\s+break|dinner\s+break|breakfast\s+break|recess|free\s+period|no\s+class(?:es)?|tiffin)\b/i;

function parseDaysFromTextPrefix(segment: string): { days: number[]; remainder: string } {
  let rest = segment.trim();
  const days = new Set<number>();

  // Strip optional natural-language lead-in like "on ", "and on ", "every ", "for "
  rest = rest.replace(/^(?:and\s+|then\s+|also\s+)?(?:on|every|for)\s+/i, '');

  // Range e.g. Mon-Fri, Mon to Fri, Monday through Friday
  const rangeMatch = rest.match(
    new RegExp(`^(${DAY_NAME_RE_SRC})\\s*(?:-|–|—|to|through|thru)\\s*(${DAY_NAME_RE_SRC})\\b[:.,\\-–—\\s]*`, 'i')
  );
  if (rangeMatch) {
    const start = DAY_TOKEN_MAP[rangeMatch[1].toLowerCase()];
    const end = DAY_TOKEN_MAP[rangeMatch[2].toLowerCase()];
    if (start !== undefined && end !== undefined) {
      let cur = start;
      for (let i = 0; i < 7; i++) {
        days.add(cur);
        if (cur === end) break;
        cur = (cur + 1) % 7;
      }
      rest = rest.slice(rangeMatch[0].length);
      return { days: Array.from(days).sort((a, b) => a - b), remainder: rest };
    }
  }

  // Daily / Weekdays keywords
  const kwMatch = rest.match(/^(daily|everyday|every day|weekdays|weekends|all days)\b[:.,\-–—\s]*/i);
  if (kwMatch) {
    const kw = kwMatch[1].toLowerCase();
    const list =
      kw === 'weekdays'
        ? [1, 2, 3, 4, 5]
        : kw === 'weekends'
        ? [0, 6]
        : [0, 1, 2, 3, 4, 5, 6];
    return { days: list, remainder: rest.slice(kwMatch[0].length) };
  }

  // Comma/slash/and separated list e.g. "Mon, Wed, Fri 09:00-10:00 DSA" or "Mon & Wed"
  const listMatch = rest.match(
    new RegExp(`^(${DAY_NAME_RE_SRC}(?:\\s*(?:,|/|&|\\band\\b)\\s*${DAY_NAME_RE_SRC})*)\\b[:.,\\-–—\\s]*`, 'i')
  );
  if (listMatch) {
    const parts = listMatch[1].split(/,|\/|&|\band\b/i);
    for (const p of parts) {
      const code = DAY_TOKEN_MAP[p.trim().toLowerCase()];
      if (code !== undefined) days.add(code);
    }
    rest = rest.slice(listMatch[0].length);
  }

  return { days: Array.from(days).sort((a, b) => a - b), remainder: rest };
}

function normalizePastedTimeToken(raw: string, inheritMeridiem?: 'am' | 'pm'): string | null {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/\./g, ':')
    .replace(/\s+/g, '');
  if (!cleaned) return null;

  const hasMeridiem = /(am|pm)$/.test(cleaned);
  let candidate = cleaned;
  if (/^\d{1,2}$/.test(cleaned)) {
    candidate = `${cleaned}:00${inheritMeridiem || ''}`;
  } else if (/^\d{1,2}(am|pm)$/.test(cleaned)) {
    candidate = cleaned.replace(/^(\d{1,2})(am|pm)$/, '$1:00$2');
  } else if (!hasMeridiem && inheritMeridiem && /^\d{1,2}:\d{2}$/.test(cleaned)) {
    const h = Number(cleaned.split(':')[0]);
    if (h >= 1 && h <= 12) {
      candidate = `${cleaned}${inheritMeridiem}`;
    }
  }
  return normalizeTimeHHMM(candidate);
}

/**
 * Strips natural-language prose wrappers ("you have", "your only class is", "weekly schedule runs...")
 * and trailing room codes so task titles stay crisp like "EC1000", "CY1170", or "Engineering Mathematics".
 */
function cleanSlotTitle(raw: string): { title: string; room?: string } {
  let text = raw
    .replace(/^[\s\-–—:|,;•·*]+|[\s\-–—:|,;•·*.]+$/g, '')
    .trim();

  // Strip stray leading numbered list markers like "1. " or "2) "
  text = text.replace(/^\d{1,2}[.)]\s+/, '').trim();

  // Strip prose lead-ins repeatedly in case they chain (e.g. "on Monday, you have EC1000 from")
  const leadInRe =
    /^(?:(?:and|then|also|with|plus|followed by)\s+|(?:on|every)\s+[a-z]+[,:\s]+|(?:your|the|my|our)\s+(?:weekly|daily|morning|afternoon|evening|only|first|next|last|other|remaining|scheduled)?\s*(?:schedule|timetable|class(?:es)?|lectures?|sessions?|courses?)?\s*(?:runs?|are|is|includes?|starts?|has|have)\s+|(?:you|we|i|students?)\s+(?:have|got|will have|take|attend)\s+|there\s+(?:is|are)\s+|(?:a\s+)?(?:daily|weekly)\s+|(?:at|from|on|in|for|starts?|begins?|class|lecture|session)\s+)/i;
  for (let i = 0; i < 6; i++) {
    const next = text.replace(leadInRe, '').replace(/^[\s\-–—:|,;•·*]+/, '').trim();
    if (next === text) break;
    text = next;
  }

  // Strip trailing connector prepositions like "from", "at", "starts at", "scheduled"
  text = text
    .replace(/\s+(?:from|at|on|in|to|then|and|starts?|begins?|scheduled|runs?|is|are|for)\s*$/i, '')
    .replace(/^[\s\-–—:|,;•·*]+|[\s\-–—:|,;•·*.]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  // Extract optional room tag in parentheses or "Room X"
  let room: string | undefined;
  const parenRoom = text.match(/\(([^()]{1,32})\)\s*$/);
  if (parenRoom) {
    const inner = parenRoom[1].replace(/^(?:room|rm|hall)\s+/i, '').trim();
    if (inner && /\d|\blab\b|\bhall\b|\broom\b|\blh\b|\blt\b/i.test(inner)) {
      room = sanitizeText(inner, 32);
      text = text.slice(0, parenRoom.index).trim();
    }
  } else {
    const namedRoom = text.match(/\b(?:room|rm|hall)\s+([A-Z0-9][-A-Z0-9/ ]{0,16})\s*$/i);
    if (namedRoom) {
      room = sanitizeText(namedRoom[1], 32);
      text = text.slice(0, namedRoom.index).trim();
    }
  }

  text = text.replace(/^[\s\-–—:|,;•·*]+|[\s\-–—:|,;•·*.]+$/g, '').trim();

  return {
    title: sanitizeText(text, 90),
    ...(room ? { room } : {}),
  };
}

function resolveRangeTimes(
  startRaw: string,
  endRaw: string,
  prevStartMin: number | null
): { startNorm: string; endNorm?: string; durationMin: number } | null {
  const endMeridiemMatch = endRaw.toLowerCase().match(/(am|pm)\s*$/);
  const startMeridiemMatch = startRaw.toLowerCase().match(/(am|pm)\s*$/);
  const endMeridiem = endMeridiemMatch ? (endMeridiemMatch[1] as 'am' | 'pm') : undefined;
  const startMeridiem = startMeridiemMatch ? (startMeridiemMatch[1] as 'am' | 'pm') : undefined;

  let startNorm = normalizePastedTimeToken(startRaw, !startMeridiem ? endMeridiem : undefined);
  let endNorm = normalizePastedTimeToken(endRaw, !endMeridiem ? startMeridiem : undefined);
  if (!startNorm) return null;

  let startMin = timeToMinutes(startNorm)!;
  let endMin = endNorm ? timeToMinutes(endNorm) : null;

  // Handle "11-1pm" where inheriting pm onto 11 turns it into 23:00 (should be 11:00 to 13:00)
  if (!startMeridiem && endMeridiem === 'pm' && endMin !== null && startMin >= endMin) {
    const morningStart = normalizePastedTimeToken(startRaw, 'am');
    if (morningStart) {
      const morningMin = timeToMinutes(morningStart)!;
      if (morningMin < endMin && endMin - morningMin <= 360) {
        startNorm = morningStart;
        startMin = morningMin;
      }
    }
  }

  // College timetable afternoon inference: bare hours 1:00–6:00 after a morning/noon slot are PM
  if (!startMeridiem && !endMeridiem && startMin >= 60 && startMin < 7 * 60) {
    if (prevStartMin !== null && prevStartMin >= 8 * 60 && startMin < 7 * 60) {
      startMin += 12 * 60;
      startNorm = `${String(Math.floor(startMin / 60)).padStart(2, '0')}:${String(startMin % 60).padStart(2, '0')}`;
      if (endMin !== null && endMin < 12 * 60) {
        endMin += 12 * 60;
        endNorm = `${String(Math.floor(endMin / 60)).padStart(2, '0')}:${String(endMin % 60).padStart(2, '0')}`;
      }
    }
  }

  // Handle bare wrap like "12:00-1:00"
  if (endMin !== null && endMin <= startMin) {
    if (endMin + 12 * 60 > startMin && endMin < 12 * 60) {
      endMin += 12 * 60;
      endNorm = `${String(Math.floor(endMin / 60)).padStart(2, '0')}:${String(endMin % 60).padStart(2, '0')}`;
    } else {
      endMin = null;
      endNorm = null;
    }
  }

  const durationMin =
    endMin !== null ? Math.max(15, Math.min(360, endMin - startMin)) : 60;

  return {
    startNorm,
    ...(endNorm ? { endNorm } : {}),
    durationMin,
  };
}

interface ParsedTimeToken {
  matchStart: number;
  matchEnd: number;
  /** End index including any immediately following room tag like "(LAII009)" */
  consumeEnd: number;
  kind: 'range' | 'single';
  startRaw: string;
  endRaw?: string;
  roomAfter?: string;
}

/**
 * Finds BOTH time ranges ("from 8:00 AM to 10:55 AM", "9:00-10:00") AND single times
 * ("at 11:05 AM", "1:15 PM") inside a clause in exact left-to-right order so mixed
 * prose sentences never drop later classes.
 */
function findAllTimeTokens(clause: string): ParsedTimeToken[] {
  const combinedRe = new RegExp(
    `(?:\\bfrom\\s+)?${TIME_RANGE_SRC}|(?:\\bat\\s+)?(?<![:\\d-])(${TIME_TOKEN_SRC})(?![:\\d])`,
    'gi'
  );
  const tokens: ParsedTimeToken[] = [];
  for (const m of clause.matchAll(combinedRe)) {
    const matchStart = m.index ?? 0;
    const matchEnd = matchStart + m[0].length;

    // Look immediately after the time token for a parenthesized room like "(LAII009)" or "(UG LAB)"
    const tail = clause.slice(matchEnd);
    const roomMatch = tail.match(/^\s*\(([^()]{1,32})\)/);
    let roomAfter: string | undefined;
    let consumeEnd = matchEnd;
    if (roomMatch) {
      const candidate = roomMatch[1].replace(/^(?:room|rm|hall)\s+/i, '').trim();
      if (candidate && /\d|\blab\b|\bhall\b|\broom\b|\blh\b|\blt\b/i.test(candidate)) {
        roomAfter = sanitizeText(candidate, 32);
        consumeEnd = matchEnd + roomMatch[0].length;
      }
    }

    if (m[1] && m[2]) {
      tokens.push({
        matchStart,
        matchEnd,
        consumeEnd,
        kind: 'range',
        startRaw: m[1],
        endRaw: m[2],
        roomAfter,
      });
    } else if (m[3]) {
      tokens.push({
        matchStart,
        matchEnd,
        consumeEnd,
        kind: 'single',
        startRaw: m[3],
        roomAfter,
      });
    }
  }
  return tokens;
}

function preprocessTimetableParagraph(rawText: string): string[] {
  let text = rawText
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    // Split obvious separators: bullets, pipes, semicolons
    .replace(/[•·▪◦■]+/g, '\n')
    .replace(/\s*\|\s*/g, '\n')
    .replace(/\s*;\s*/g, '\n')
    // Split right after a colon that follows AM/PM/time (e.g. "1:15 PM: on Monday...")
    .replace(/(\b(?:am|pm))\s*:\s+/gi, '$1\n')
    // Split before natural-language day clauses like "on Monday,", "and on Friday,", "every Tuesday:"
    .replace(
      new RegExp(`(?<!\\n)(?:,\\s*|\\.\\s*|\\s+)(?:and\\s+|then\\s+|also\\s+)?(?=(?:on|every)\\s+${DAY_NAME_RE_SRC}\\b)`, 'gi'),
      '\n'
    )
    // Break before inline weekday headings like ". Tuesday: " or " Wed 09:00"
    // while keeping "Mon-Fri", "Mon, Wed, Fri", and "Mon & Wed" intact!
    .replace(
      new RegExp(
        `(?<![\\n,\\/&\\-–—])\\s+(?=(?:${DAY_NAME_RE_SRC})(?:\\s*(?:-|–|—|to|through|thru)\\s*${DAY_NAME_RE_SRC})?\\s*[:\\-]\\s*(?:\\d|${TIME_TOKEN_SRC}))`,
        'gi'
      ),
      '\n'
    )
    .replace(
      new RegExp(
        `(?<=[a-zA-Z0-9).])\\s+(?=(?:${DAY_NAME_RE_SRC})(?:\\s*(?:,|/|&)\\s*${DAY_NAME_RE_SRC})*\\s+(?:\\d{1,2}[:.]\\d{2}|\\d{1,2}\\s*(?:am|pm)|\\d{1,2}\\s*(?:-|–|—|to)\\s*\\d{1,2}))`,
        'gi'
      ),
      '\n'
    )
    // Break after sentence-ending periods right before a weekday heading
    .replace(new RegExp(`\\.\\s+(?=${DAY_NAME_RE_SRC}\\b[:\\s])`, 'gi'), '\n')
    // Put standalone "Monday: ..." inline heading on its own line
    .replace(new RegExp(`^(${DAY_NAME_RE_SRC})\\s*:\\s*`, 'gim'), '$1:\n');

  // Split comma-separated lists ONLY when followed by a time range/token (e.g. "Math, 10:00-11:00 Physics")
  text = text.replace(
    new RegExp(`,\\s*(?=${TIME_TOKEN_SRC}\\s*(?:-|–|—|~|to)\\s*\\d{1,2}|\\d{1,2}:\\d{2}|\\d{1,2}\\s*(?:am|pm)\\b)`, 'gi'),
    '\n'
  );

  return text
    .split('\n')
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
}

/**
 * Deterministic offline parser for pasted college timetables — handles structured lines,
 * compact multi-slot rows, AND full natural-language prose paragraphs with mixed ranges
 * ("from 8:00 AM to 10:55 AM") and single times ("at 11:05 AM (LAII009)").
 * Automatically merges identical (title + startTime + endTime + room) across weekdays.
 */
export function parseTimetableText(
  rawText: string,
  defaultDateKey = todayISO()
): ImportedScheduleEntry[] {
  const lines = preprocessTimetableParagraph(rawText);
  const results: ImportedScheduleEntry[] = [];
  const mergeMap = new Map<string, ImportedScheduleEntry>();
  let activeHeaderDays: number[] = [];
  let prevStartMin: number | null = null;

  const pushEntry = (
    rawTitle: string,
    startNorm: string,
    endNorm: string | undefined,
    durationMin: number,
    days: number[],
    roomHint?: string,
    skipCheckText?: string
  ) => {
    if (skipCheckText && SKIP_PHRASE_RE.test(skipCheckText)) return;

    const { title, room } = cleanSlotTitle(rawTitle);
    const finalRoom = roomHint || room;
    if (!title || SKIP_TITLE_RE.test(title) || SKIP_PHRASE_RE.test(title)) return;
    if (/^(time|slot|subject|day|timetable|schedule|period|date|monday|tuesday|wednesday|thursday|friday|saturday|sunday|classes?|lectures?)$/i.test(title)) {
      return;
    }

    const startMin = timeToMinutes(startNorm);
    if (startMin !== null) prevStartMin = startMin;

    const mergeKey = `${title.toLowerCase()}|${startNorm}|${endNorm || ''}|${(finalRoom || '').toLowerCase()}`;
    const existing = mergeMap.get(mergeKey);
    if (existing && days.length > 0 && existing.daysOfWeek && existing.daysOfWeek.length > 0) {
      const mergedDays = normalizeDaysOfWeek([...existing.daysOfWeek, ...days]);
      existing.daysOfWeek = mergedDays;
      existing.recurrence = deriveRecurrenceFromDays(mergedDays, 'weekly');
      existing.date = getNextOccurrenceDate(mergedDays, existing.recurrence, defaultDateKey);
      return;
    }

    const recurrence = days.length > 0 ? deriveRecurrenceFromDays(days, 'weekly') : 'none';
    const firstDate = getNextOccurrenceDate(days, recurrence, defaultDateKey);

    const entry: ImportedScheduleEntry = {
      id: makeId('imp'),
      title,
      date: firstDate,
      startTime: startNorm,
      ...(endNorm ? { endTime: endNorm } : {}),
      durationMin,
      recurrence,
      ...(days.length > 0 ? { daysOfWeek: [...days] } : {}),
      category: inferCategoryFromTitle(title),
      ...(finalRoom ? { room: finalRoom } : {}),
    };
    mergeMap.set(mergeKey, entry);
    results.push(entry);
  };

  for (const line of lines) {
    if (results.length >= 80) break;

    // Standalone weekday heading like "Monday" or "Tuesday:"
    const bareDayKey = line.replace(/[:\s\-–—]+$/, '').toLowerCase();
    if (bareDayKey in DAY_TOKEN_MAP) {
      activeHeaderDays = [DAY_TOKEN_MAP[bareDayKey]];
      prevStartMin = null;
      continue;
    }
    if (bareDayKey === 'weekdays' || bareDayKey === 'mon-fri' || bareDayKey === 'monday-friday') {
      activeHeaderDays = [1, 2, 3, 4, 5];
      prevStartMin = null;
      continue;
    }
    if (bareDayKey === 'daily' || bareDayKey === 'everyday' || bareDayKey === 'every day') {
      activeHeaderDays = [0, 1, 2, 3, 4, 5, 6];
      prevStartMin = null;
      continue;
    }

    const { days: prefixDays, remainder } = parseDaysFromTextPrefix(line);
    if (prefixDays.length > 0) {
      activeHeaderDays = prefixDays;
      prevStartMin = null;
    }
    const days = prefixDays.length > 0 ? prefixDays : activeHeaderDays;
    if (!remainder.trim()) continue;

    const tokens = findAllTimeTokens(remainder);
    if (tokens.length === 0) continue;

    // If this line is just a single-slot intro mentioning a break (e.g. "weekly schedule runs Monday through Friday with a daily lunch break from 12:00 PM to 1:15 PM"),
    // skip it AND reset header days so intro "Monday through Friday" doesn't bleed onto Monday's classes.
    if (tokens.length <= 1 && SKIP_PHRASE_RE.test(remainder)) {
      if (/weekly\s+schedule|monday\s+(?:through|to|-)\s+friday/i.test(remainder)) {
        activeHeaderDays = [];
      }
      continue;
    }

    // Decide whether titles sit BEFORE each time ("EC1000 at 11:05 AM (LAII009)")
    // or AFTER each time ("09:00-10:00 Engineering Mathematics")
    let titleComesBefore: boolean;
    if (tokens.length === 1) {
      const t = tokens[0];
      const beforeClean = cleanSlotTitle(remainder.slice(0, t.matchStart)).title;
      const afterClean = cleanSlotTitle(remainder.slice(t.consumeEnd)).title;
      // Prefer "before" if the clause uses "at"/"from" prose OR if before text is meaningful and after is empty/short
      const hasProsePrep = /\b(?:at|from)\s*$/i.test(remainder.slice(0, t.matchStart + 5));
      titleComesBefore =
        (hasProsePrep && beforeClean.length > 0) ||
        (beforeClean.length > 0 && afterClean.length === 0) ||
        beforeClean.length > afterClean.length;
    } else {
      const firstBefore = cleanSlotTitle(remainder.slice(0, tokens[0].matchStart)).title;
      const lastAfter = cleanSlotTitle(remainder.slice(tokens[tokens.length - 1].consumeEnd)).title;
      const usesAtFrom = /\b(?:at|from)\s+\d/i.test(remainder);
      titleComesBefore = usesAtFrom || (firstBefore.length > 0 && lastAfter.length === 0);
    }

    for (let i = 0; i < tokens.length; i++) {
      if (results.length >= 80) break;
      const t = tokens[i];
      let startNorm: string | null = null;
      let endNorm: string | undefined;
      let durationMin = 60;

      if (t.kind === 'range' && t.endRaw) {
        const resolved = resolveRangeTimes(t.startRaw, t.endRaw, prevStartMin);
        if (!resolved) continue;
        startNorm = resolved.startNorm;
        endNorm = resolved.endNorm;
        durationMin = resolved.durationMin;
      } else {
        startNorm = normalizePastedTimeToken(t.startRaw);
        if (!startNorm) continue;
        const sm = timeToMinutes(startNorm);
        // Bare hour afternoon inference for single times following a morning slot
        if (sm !== null && !/(am|pm)/i.test(t.startRaw) && sm >= 60 && sm < 7 * 60 && prevStartMin !== null && prevStartMin >= 8 * 60) {
          const adj = sm + 12 * 60;
          startNorm = `${String(Math.floor(adj / 60)).padStart(2, '0')}:${String(adj % 60).padStart(2, '0')}`;
        }
      }

      const segmentRaw = titleComesBefore
        ? remainder.slice(i > 0 ? tokens[i - 1].consumeEnd : 0, t.matchStart)
        : remainder.slice(t.consumeEnd, i + 1 < tokens.length ? tokens[i + 1].matchStart : remainder.length);

      pushEntry(segmentRaw, startNorm, endNorm, durationMin, days, t.roomAfter, segmentRaw);
    }
  }

  // Sort cleanly by earliest weekday, then start time
  results.sort((a, b) => {
    const aDay = a.daysOfWeek?.[0] ?? 9;
    const bDay = b.daysOfWeek?.[0] ?? 9;
    if (aDay !== bDay) return aDay - bDay;
    return a.startTime.localeCompare(b.startTime) || a.title.localeCompare(b.title);
  });

  return results;
}

/**
 * Strictly validates and normalizes AI-extracted or imported timetable slots
 * so malformed times, bogus days, or empty/break cells never enter the schedule.
 */
export function verifyTimetableEntries(
  rawInput: unknown,
  fallbackDateKey = todayISO()
): { entries: ImportedScheduleEntry[]; warnings: string[] } {
  const warnings: string[] = [];
  const obj = rawInput && typeof rawInput === 'object' ? (rawInput as Record<string, unknown>) : null;
  const rawList = Array.isArray(rawInput)
    ? rawInput
    : obj && Array.isArray(obj.entries)
    ? obj.entries
    : [];

  const entries: ImportedScheduleEntry[] = [];
  const seen = new Set<string>();

  for (const item of rawList) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const title = sanitizeText(rec.title, 120);
    if (!title || /^(break|lunch|lunch break|short break|recess|free|free period|empty|n\/a|-)$/i.test(title)) {
      continue;
    }

    const startTime = normalizeTimeHHMM(rec.startTime);
    if (!startTime) {
      warnings.push(`Skipped "${title}" because its start time could not be verified.`);
      continue;
    }

    const startMin = timeToMinutes(startTime)!;
    const endTimeCandidate = normalizeTimeHHMM(rec.endTime);
    let endTime = endTimeCandidate || undefined;
    let durationMin = 60;

    if (endTimeCandidate) {
      const endMin = timeToMinutes(endTimeCandidate)!;
      if (endMin > startMin && endMin - startMin <= 360) {
        durationMin = Math.max(15, endMin - startMin);
      } else {
        endTime = undefined;
      }
    }
    if (!endTime && typeof rec.durationMin === 'number' && Number.isFinite(rec.durationMin)) {
      durationMin = Math.max(15, Math.min(360, Math.round(rec.durationMin)));
    }
    if (!endTime) {
      const computedEnd = startMin + durationMin;
      if (computedEnd < 24 * 60) {
        endTime = `${String(Math.floor(computedEnd / 60)).padStart(2, '0')}:${String(
          computedEnd % 60
        ).padStart(2, '0')}`;
      }
    }

    const daysOfWeek = normalizeDaysOfWeek(rec.daysOfWeek);
    const recurrence =
      daysOfWeek.length > 0 ? deriveRecurrenceFromDays(daysOfWeek, 'weekly') : 'none';
    const date = getNextOccurrenceDate(daysOfWeek, recurrence, fallbackDateKey);

    const rawCat = typeof rec.category === 'string' ? rec.category.trim() : '';
    const category: TaskCategory = VALID_CATEGORIES.has(rawCat as TaskCategory)
      ? (rawCat as TaskCategory)
      : inferCategoryFromTitle(title);

    const room = sanitizeText(rec.room, 40);
    const confidence =
      typeof rec.confidence === 'number' && Number.isFinite(rec.confidence)
        ? Math.max(0, Math.min(1, rec.confidence))
        : undefined;

    const dedupeKey = `${title.toLowerCase()}|${startTime}|${daysOfWeek.join(',')}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    entries.push({
      id: makeId('imp'),
      title,
      date,
      startTime,
      ...(endTime ? { endTime } : {}),
      durationMin,
      recurrence,
      ...(daysOfWeek.length > 0 ? { daysOfWeek } : {}),
      category,
      ...(room ? { room } : {}),
      ...(confidence !== undefined ? { confidence } : {}),
    });

    if (entries.length >= 80) break;
  }

  entries.sort((a, b) => a.startTime.localeCompare(b.startTime) || a.title.localeCompare(b.title));
  return { entries, warnings };
}

/**
 * Formats a timetable lecture task name cleanly as:
 *   "lecture name (room number)"
 * Avoids double-wrapping if the title already ends with "(room)".
 */
export function formatImportedTaskTitle(title: string, room?: string): string {
  const cleanTitle = sanitizeText(title, 120);
  const cleanRoom = sanitizeText(room, 40);
  if (!cleanRoom) return cleanTitle;
  const suffix = `(${cleanRoom})`;
  if (cleanTitle.toLowerCase().endsWith(suffix.toLowerCase())) {
    return cleanTitle;
  }
  return `${cleanTitle} (${cleanRoom})`;
}

export function buildTaskFromImportedEntry(
  entry: ImportedScheduleEntry,
  enableAlarm: boolean,
  options: { repeatWeekly?: boolean; referenceDate?: string } = {}
): TaskItem {
  const nowIso = new Date().toISOString();
  const id = makeId('tsk');
  const normDays = normalizeDaysOfWeek(entry.daysOfWeek);
  const repeat = options.repeatWeekly !== false;

  let recurrence: NonNullable<TaskItem['recurrence']> = 'none';
  let daysOfWeek: number[] | undefined;

  if (repeat) {
    if (normDays.length > 0) {
      daysOfWeek = normDays;
      recurrence = deriveRecurrenceFromDays(normDays, 'weekly');
    } else if (entry.recurrence && entry.recurrence !== 'none') {
      recurrence = entry.recurrence;
      if (recurrence === 'daily') daysOfWeek = [0, 1, 2, 3, 4, 5, 6];
      else if (recurrence === 'weekdays') daysOfWeek = [1, 2, 3, 4, 5];
      else if (recurrence === 'weekly') {
        const wd = weekdayForDateKey(entry.date);
        if (wd !== null) daysOfWeek = [wd];
      }
    }
  }

  const baseDate = toLocalDateKey(options.referenceDate || entry.date) || todayISO();
  const scheduledDate =
    repeat && (recurrence !== 'none' || (daysOfWeek && daysOfWeek.length > 0))
      ? getNextOccurrenceDate(daysOfWeek, recurrence, baseDate)
      : toLocalDateKey(entry.date) || baseDate;

  const taskTitle = formatImportedTaskTitle(entry.title, entry.room);

  return {
    id,
    title: taskTitle,
    ...(entry.room ? { notes: `Room: ${entry.room}` } : {}),
    category: entry.category,
    workspaceType: CATEGORY_META[entry.category].workspace,
    status: 'pending',
    targetMinutes: entry.durationMin,
    scheduledDate,
    scheduledTime: entry.startTime,
    recurrence,
    ...(daysOfWeek && daysOfWeek.length > 0 ? { daysOfWeek } : {}),
    ...(recurrence !== 'none' ? { recurringSeriesId: id } : {}),
    alarmEnabled: enableAlarm,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

export function isRecurringTaskTemplate(task: TaskItem): boolean {
  if (task.daysOfWeek && task.daysOfWeek.length > 0) return true;
  return Boolean(task.recurrence && task.recurrence !== 'none');
}

export function taskMatchesDate(task: TaskItem, targetDateKey: string): boolean {
  const target = toLocalDateKey(targetDateKey);
  if (!target) return false;
  const start = toLocalDateKey(task.scheduledDate);
  if (!start || start > target) return false;
  if (start === target) return true;

  const targetWd = weekdayForDateKey(target);
  if (targetWd === null) return false;

  const normDays = normalizeDaysOfWeek(task.daysOfWeek);
  if (normDays.length > 0) return normDays.includes(targetWd);

  if (task.recurrence === 'daily') return true;
  if (task.recurrence === 'weekdays') return targetWd >= 1 && targetWd <= 5;
  if (task.recurrence === 'weekly') {
    const startWd = weekdayForDateKey(start);
    return startWd !== null && startWd === targetWd;
  }
  return false;
}

/**
 * Automatically spawns pending task instances for `targetDateKey` from any recurring
 * lecture/task series without duplicating existing (pending, completed, or missed) tasks.
 */
export function expandRecurringTasksForDate(
  tasks: TaskItem[],
  targetDateKey: string,
  makeIdFn: (prefix?: string) => string = makeId
): { nextTasks: TaskItem[]; addedCount: number; addedTasks: TaskItem[] } {
  const target = toLocalDateKey(targetDateKey);
  if (!target) return { nextTasks: tasks, addedCount: 0, addedTasks: [] };

  // Build earliest template per recurring series
  const seriesTemplates = new Map<string, TaskItem>();
  for (const task of tasks) {
    if (!isRecurringTaskTemplate(task)) continue;
    const seriesId = task.recurringSeriesId || task.id;
    const existing = seriesTemplates.get(seriesId);
    if (!existing) {
      seriesTemplates.set(seriesId, task);
    } else {
      const aDate = toLocalDateKey(task.scheduledDate) || '9999-99-99';
      const bDate = toLocalDateKey(existing.scheduledDate) || '9999-99-99';
      if (aDate < bDate) seriesTemplates.set(seriesId, task);
    }
  }

  if (seriesTemplates.size === 0) {
    return { nextTasks: tasks, addedCount: 0, addedTasks: [] };
  }

  const existingSeriesOnDay = new Set<string>();
  const existingSignatureOnDay = new Set<string>();
  for (const t of tasks) {
    if (toLocalDateKey(t.scheduledDate) !== target) continue;
    if (t.recurringSeriesId) existingSeriesOnDay.add(t.recurringSeriesId);
    existingSeriesOnDay.add(t.id);
    existingSignatureOnDay.add(
      `${t.title.trim().toLowerCase()}|${t.scheduledTime || ''}`
    );
  }

  const nowIso = new Date().toISOString();
  const addedTasks: TaskItem[] = [];

  for (const [seriesId, template] of seriesTemplates.entries()) {
    if (!taskMatchesDate(template, target)) continue;
    const sig = `${template.title.trim().toLowerCase()}|${template.scheduledTime || ''}`;
    if (existingSeriesOnDay.has(seriesId) || existingSignatureOnDay.has(sig)) continue;

    addedTasks.push({
      id: makeIdFn('tsk'),
      title: template.title,
      ...(template.notes ? { notes: template.notes } : {}),
      category: template.category,
      workspaceType: template.workspaceType,
      status: 'pending',
      ...(template.targetMinutes ? { targetMinutes: template.targetMinutes } : {}),
      ...(template.targetDistanceKm ? { targetDistanceKm: template.targetDistanceKm } : {}),
      ...(template.runType ? { runType: template.runType } : {}),
      scheduledDate: target,
      ...(template.scheduledTime ? { scheduledTime: template.scheduledTime } : {}),
      recurrence: template.recurrence,
      ...(template.daysOfWeek && template.daysOfWeek.length > 0
        ? { daysOfWeek: [...template.daysOfWeek] }
        : {}),
      recurringSeriesId: seriesId,
      alarmEnabled: template.alarmEnabled,
      createdAt: nowIso,
      updatedAt: nowIso,
    });
    existingSeriesOnDay.add(seriesId);
    existingSignatureOnDay.add(sig);
  }

  if (addedTasks.length === 0) {
    return { nextTasks: tasks, addedCount: 0, addedTasks: [] };
  }

  return {
    nextTasks: [...addedTasks, ...tasks],
    addedCount: addedTasks.length,
    addedTasks,
  };
}

/**
 * Checks whether a scheduled task alarm should ring on a given local date & weekday.
 * Fixes weekly alarms ringing every day and honors exact daysOfWeek arrays.
 */
export function alarmMatchesDay(
  alarm: Pick<AlarmEntry, 'date' | 'recurrence' | 'daysOfWeek'>,
  todayKey: string,
  dayOfWeek: number
): boolean {
  const normDays = normalizeDaysOfWeek(alarm.daysOfWeek);
  if (normDays.length > 0) {
    return normDays.includes(dayOfWeek);
  }
  if (alarm.recurrence === 'daily') return true;
  if (alarm.recurrence === 'weekdays') return dayOfWeek >= 1 && dayOfWeek <= 5;
  if (alarm.recurrence === 'weekly') {
    if (!alarm.date) return true;
    const wd = weekdayForDateKey(alarm.date);
    return wd === null || wd === dayOfWeek;
  }
  // One-time alarm
  if (!alarm.date) return true;
  return toLocalDateKey(alarm.date) === toLocalDateKey(todayKey);
}
