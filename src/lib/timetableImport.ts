import { CATEGORY_META, type TaskCategory, type TaskItem } from '../types/levelup';
import { makeId, todayISO } from './storage';

export interface ImportedScheduleEntry {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  startTime: string; // HH:MM
  durationMin: number;
  recurrence: NonNullable<TaskItem['recurrence']>;
  category: TaskCategory;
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
  // Format: YYYYMMDDTHHMMSSZ or YYYYMMDDTHHMMSS or YYYYMMDD
  const dtMatch = val.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z)?$/i);
  if (dtMatch) {
    const [, y, m, d, hh, mm, ss = '00', isUtc] = dtMatch;
    if (isUtc) {
      const dt = new Date(Date.UTC(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), Number(ss)));
      return {
        date: `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`,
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
    return { date: `${y}-${m}-${d}`, time: '09:00', ms: new Date(Number(y), Number(m) - 1, Number(d), 9, 0).getTime() };
  }
  return null;
}

function inferCategoryFromTitle(title: string): TaskCategory {
  const lower = title.toLowerCase();
  if (/gym|workout|lift|strength|push|pull|leg/.test(lower)) return 'gym';
  if (/sprint/.test(lower)) return 'running_sprint';
  if (/run|jog|cardio|5k|10k/.test(lower)) return 'running_jog';
  if (/gate/.test(lower)) return 'gate_prep';
  if (/read|book|chapter/.test(lower)) return 'reading';
  if (/meditat|breath|yoga/.test(lower)) return 'meditation';
  if (/call|dinner|friend|family|date/.test(lower)) return 'social';
  if (/lab|lecture|class|math|dsa|os|dbms|exam|study|quiz|tutorial|cs|ee|ece|me|civil/.test(lower)) {
    return 'btech_study';
  }
  return 'btech_study';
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
  let dtStart: { date: string; time: string; ms: number } | null = null;
  let dtEnd: { date: string; time: string; ms: number } | null = null;
  let rrule = '';

  const flush = () => {
    if (!summary || !dtStart) return;
    let durationMin = 60;
    if (dtEnd && dtEnd.ms > dtStart.ms) {
      durationMin = Math.max(15, Math.min(360, Math.round((dtEnd.ms - dtStart.ms) / 60000)));
    }
    let recurrence: NonNullable<TaskItem['recurrence']> = 'none';
    const upperRule = rrule.toUpperCase();
    if (upperRule.includes('FREQ=DAILY')) recurrence = 'daily';
    else if (upperRule.includes('BYDAY=MO,TU,WE,TH,FR')) recurrence = 'weekdays';
    else if (upperRule.includes('FREQ=WEEKLY')) recurrence = 'weekly';

    events.push({
      id: makeId('imp'),
      title: summary.replace(/\\,/g, ',').replace(/\\;/g, ';').replace(/\\n/g, ' ').trim().slice(0, 120),
      date: dtStart.date || todayISO(),
      startTime: dtStart.time,
      durationMin,
      recurrence,
      category: inferCategoryFromTitle(summary),
    });
  };

  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') {
      inEvent = true;
      summary = '';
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
    else if (key === 'DTSTART') dtStart = parseIcsDateTime(valuePart);
    else if (key === 'DTEND') dtEnd = parseIcsDateTime(valuePart);
    else if (key === 'RRULE') rrule = valuePart;
  }

  return events.slice(0, 60);
}

export function buildTaskFromImportedEntry(entry: ImportedScheduleEntry, enableAlarm: boolean): TaskItem {
  const nowIso = new Date().toISOString();
  return {
    id: makeId('tsk'),
    title: entry.title,
    category: entry.category,
    workspaceType: CATEGORY_META[entry.category].workspace,
    status: 'pending',
    targetMinutes: entry.durationMin,
    scheduledDate: entry.date,
    scheduledTime: entry.startTime,
    recurrence: entry.recurrence,
    alarmEnabled: enableAlarm,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}
