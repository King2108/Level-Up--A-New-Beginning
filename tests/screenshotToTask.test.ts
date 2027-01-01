import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTaskFromExtractedEntry,
  detectDuplicateTasks,
  detectScreenshotContentKind,
  extractTasksFromScreenshot,
  extractTasksFromText,
  isValidIsoDate,
  isValidTimeHHMM,
  normalizeTaskTitle,
  parseDateInfo,
  parseTimeInfo,
} from '../src/lib/screenshotTaskExtractor';
import {
  ScreenshotOcrError,
  validateScreenshotFile,
} from '../src/lib/timetableOcr';
import { parseIcsTimetable } from '../src/lib/timetableImport';
import type { TaskItem } from '../src/types/levelup';

const REF_DATE = '2027-01-04'; // Monday

function makeFakeImageFile(name = 'shot.png', type = 'image/png', size = 2048): File {
  const bytes = new Uint8Array(size);
  return new File([bytes], name, { type });
}

test('1. Offline screenshot processing works with isOnline=false', async () => {
  let fetchCalled = false;
  let localCalled = false;

  const result = await extractTasksFromScreenshot(makeFakeImageFile(), {
    isOnline: false,
    allowOnlineAi: true,
    referenceDate: REF_DATE,
    hasApiBaseFn: () => true,
    fetchFn: async () => {
      fetchCalled = true;
      throw new Error('Should never fetch while offline');
    },
    localOcrFn: async () => {
      localCalled = true;
      return {
        text: '- Read Atomic Habits 30 min\n- Pushups 3x15',
        confidence: 88,
        width: 1080,
        height: 1920,
        durationMs: 250,
      };
    },
  });

  assert.equal(fetchCalled, false);
  assert.equal(localCalled, true);
  assert.equal(result.processingMode, 'local_offline');
  assert.equal(result.entries.length, 2);
  assert.equal(result.entries[0].category, 'reading');
  assert.equal(result.entries[1].category, 'gym');
});

test('2. Missing API backend configuration never blocks local OCR', async () => {
  let fetchCalled = false;
  const result = await extractTasksFromScreenshot(makeFakeImageFile(), {
    isOnline: true,
    allowOnlineAi: true,
    referenceDate: REF_DATE,
    hasApiBaseFn: () => false,
    fetchFn: async () => {
      fetchCalled = true;
      throw new Error('Should not call fetch without configured backend');
    },
    localOcrFn: async () => ({
      text: 'Monday\n09:00 - 10:00 Engineering Maths Lecture | Room 101',
      confidence: 92,
      width: 1200,
      height: 800,
      durationMs: 180,
    }),
  });

  assert.equal(fetchCalled, false);
  assert.equal(result.processingMode, 'local_offline');
  assert.equal(result.entries.length, 1);
  assert.equal(result.entries[0].category, 'btech_study');
  assert.equal(result.entries[0].startTime, '09:00');
  assert.equal(result.entries[0].durationMin, 60);
});

test('3. Backend unavailable / HTTP 503 / timeout automatically falls back to local OCR', async () => {
  const result = await extractTasksFromScreenshot(makeFakeImageFile(), {
    isOnline: true,
    allowOnlineAi: true,
    referenceDate: REF_DATE,
    hasApiBaseFn: () => true,
    buildUploadDataUrlFn: async () => 'data:image/jpeg;base64,AAAA',
    fetchFn: async () =>
      new Response(JSON.stringify({ error: 'Service unavailable' }), {
        status: 503,
        headers: { 'Content-Type': 'application/json' },
      }),
    localOcrFn: async () => ({
      text: '- Study DSA trees 1 hour\n- Evening jog 5km',
      confidence: 86,
      width: 1080,
      height: 2400,
      durationMs: 220,
    }),
  });

  assert.equal(result.processingMode, 'local_fallback');
  assert.ok(result.fallbackReason && result.fallbackReason.length > 0);
  assert.equal(result.entries.length, 2);
  assert.equal(result.entries[0].category, 'btech_study');
  assert.equal(result.entries[1].category, 'running_jog');
});

test('4. Successful local OCR flow reports progress stages cleanly', async () => {
  const stages: string[] = [];
  const result = await extractTasksFromScreenshot(makeFakeImageFile('plan.jpg', 'image/jpeg', 4096), {
    isOnline: false,
    referenceDate: REF_DATE,
    onProgress: (stage, _pct, _msg) => {
      stages.push(stage);
    },
    localOcrFn: async (_file, opts) => {
      opts?.onProgress?.('preparing', 0.2, 'Optimizing...');
      opts?.onProgress?.('recognizing', 0.6, 'Reading...');
      return {
        text: '07:00 - 07:30 Morning Meditation',
        confidence: 95,
        width: 1220,
        height: 2712,
        durationMs: 300,
      };
    },
  });

  assert.ok(stages.includes('preparing'));
  assert.ok(stages.includes('recognizing'));
  assert.ok(stages.includes('extracting'));
  assert.ok(stages.includes('done'));
  assert.equal(result.entries.length, 1);
  assert.equal(result.entries[0].category, 'meditation');
  assert.equal(result.entries[0].durationMin, 30);
});

test('5. Empty OCR result propagates clear empty_ocr error', async () => {
  await assert.rejects(
    () =>
      extractTasksFromScreenshot(makeFakeImageFile(), {
        isOnline: false,
        referenceDate: REF_DATE,
        localOcrFn: async () => {
          throw new ScreenshotOcrError('empty_ocr', 'No readable text was found.');
        },
      }),
    (err: unknown) => err instanceof ScreenshotOcrError && err.code === 'empty_ocr'
  );
});

test('6. Incomplete extraction marks missing date/time/category uncertain without fabricating', () => {
  const result = extractTasksFromText('Buy notebook\nOrganize desk', {
    referenceDate: REF_DATE,
  });

  assert.equal(result.entries.length, 2);
  for (const entry of result.entries) {
    assert.equal(entry.date, '');
    assert.equal(entry.startTime, '');
    assert.equal(entry.durationMin, 0);
    assert.equal(entry.category, 'general');
    assert.equal(entry.fieldSources.date, 'unknown');
    assert.equal(entry.fieldSources.startTime, 'unknown');
    assert.equal(entry.fieldSources.category, 'unknown');
    assert.equal(entry.needsClarification, true);
    assert.ok(entry.uncertainFields.includes('date'));
    assert.ok(entry.uncertainFields.includes('startTime'));
    assert.ok(entry.uncertainFields.includes('category'));
  }
});

test('7. College timetable extraction detects kind, times, durations, and weekly recurrence', () => {
  const sample = `
College Timetable
Monday
09:00 - 10:00 Mathematics Lecture | Room 204
10:15 - 11:45 DSA Lab | Lab 3
Tuesday
11:00 - 12:00 Operating Systems Tutorial
`;
  const result = extractTasksFromText(sample, { referenceDate: REF_DATE });
  assert.equal(result.contentKind, 'timetable');
  assert.equal(result.entries.length, 3);
  assert.equal(result.entries[0].title, 'Mathematics Lecture');
  assert.equal(result.entries[0].description.includes('Room 204'), true);
  assert.equal(result.entries[0].startTime, '09:00');
  assert.equal(result.entries[0].durationMin, 60);
  assert.equal(result.entries[0].recurrence, 'weekly');
  assert.equal(result.entries[1].durationMin, 90);
  assert.equal(result.entries[2].category, 'btech_study');
});

test('8. Ordinary checklist extraction supports bullets, checkboxes, and numbered items', () => {
  const sample = `
To-Do List
[ ] Finish physics assignment due 15/01/2027
[x] Drink water morning
• Call mom at 7pm
1. Read 20 pages of Atomic Habits
`;
  const result = extractTasksFromText(sample, { referenceDate: REF_DATE });
  assert.equal(result.contentKind, 'checklist');
  assert.equal(result.entries.length, 4);
  assert.equal(result.entries[0].selected, true);
  assert.equal(result.entries[0].deadline, '2027-01-15');
  assert.equal(result.entries[1].selected, false); // Already checked off
  assert.equal(result.entries[2].category, 'family');
  assert.equal(result.entries[2].startTime, '19:00');
  assert.equal(result.entries[3].category, 'reading');
});

test('9. Category classification handles gym, GATE, running, reading, study, and deadlines', () => {
  assert.equal(detectScreenshotContentKind('Workout Plan\nBench Press 4x8\nPushups 3x15'), 'workout');
  assert.equal(detectScreenshotContentKind('Reading Plan\nChapter 3 Atomic Habits\n20 pages per day'), 'reading');
  assert.equal(detectScreenshotContentKind('Running Schedule\n5k tempo run\nInterval sprints'), 'running');
  assert.equal(detectScreenshotContentKind('Exam Schedule\nMid-sem assignment deadline 20 May'), 'deadline_exam');

  const gym = extractTasksFromText('Workout Plan\nBench Press 4x8\nSquats 5x5', { referenceDate: REF_DATE });
  assert.ok(gym.entries.every((e) => e.category === 'gym'));

  const gate = extractTasksFromText('GATE mock test 3 hours', { referenceDate: REF_DATE });
  assert.equal(gate.entries[0].category, 'gate_prep');
  assert.equal(gate.entries[0].durationMin, 180);
});

test('10. Date and time validation rejects impossible dates/times and handles valid formats', () => {
  assert.equal(isValidIsoDate('2027-01-15'), true);
  assert.equal(isValidIsoDate('2027-02-31'), false);
  assert.equal(isValidIsoDate('2027-13-01'), false);
  assert.equal(isValidTimeHHMM('09:30'), true);
  assert.equal(isValidTimeHHMM('23:59'), true);
  assert.equal(isValidTimeHHMM('25:99'), false);

  const badTime = parseTimeInfo('Meet at 25:99');
  assert.equal(badTime.startTime, '');

  const range12 = parseTimeInfo('Class 11:00 - 1:00 PM');
  assert.equal(range12.startTime, '11:00');
  assert.equal(range12.endTime, '13:00');
  assert.equal(range12.durationMin, 120);

  const dmy = parseDateInfo('Submit lab report by 18/01/2027', REF_DATE);
  assert.equal(dmy.date, '2027-01-18');
  assert.equal(dmy.isDeadline, true);

  const impossibleDmy = parseDateInfo('Exam on 31/02/2027', REF_DATE);
  assert.equal(impossibleDmy.date, '');
});

test('11. Weekly and daily recurrence detection', () => {
  const res = extractTasksFromText(
    'Every Monday DSA Revision 19:00\nDaily stretch 15 min\nWeekdays morning walk 06:30',
    { referenceDate: REF_DATE }
  );
  assert.equal(res.entries[0].recurrence, 'weekly');
  assert.equal(res.entries[1].recurrence, 'daily');
  assert.equal(res.entries[2].recurrence, 'weekdays');
});

test('12. Duplicate detection catches exact and normalized matches without mutating existing tasks', () => {
  const existing: TaskItem[] = [
    {
      id: 'tsk_1',
      title: 'Mathematics Lecture',
      category: 'btech_study',
      workspaceType: 'study',
      status: 'pending',
      scheduledDate: '2027-01-04',
      scheduledTime: '09:00',
      recurrence: 'weekly',
      createdAt: '2027-01-01T00:00:00Z',
      updatedAt: '2027-01-01T00:00:00Z',
    },
  ];
  assert.equal(normalizeTaskTitle('  Mathematics  Lecture! '), 'mathematics lecture');

  const extracted = extractTasksFromText('Monday\n09:00 - 10:00 Mathematics Lecture\n11:00 - 12:00 Physics Lab', {
    referenceDate: REF_DATE,
  });
  const timetable = extractTasksFromText(
    'College Timetable\nMonday\n09:00 - 10:00 Mathematics Lecture\n11:00 - 12:00 Physics Lab',
    { referenceDate: REF_DATE }
  );
  assert.ok(extracted.entries.length >= 2);
  const dups = detectDuplicateTasks(timetable.entries, existing, REF_DATE);
  assert.equal(dups[timetable.entries[0].id]?.strength, 'exact');
  assert.equal(dups[timetable.entries[1].id], undefined);
});

test('13 & 14. User edits and selected-task creation produce genuine TaskItems', () => {
  const extracted = extractTasksFromText('Buy textbook\nGym push day 18:00 60 min', {
    referenceDate: REF_DATE,
  });
  const edited = {
    ...extracted.entries[0],
    title: 'Buy Engineering Maths Textbook',
    category: 'btech_study' as const,
    date: '2027-01-06',
    startTime: '14:30',
    durationMin: 45,
    selected: true,
    fieldSources: { ...extracted.entries[0].fieldSources, category: 'explicit' as const },
  };
  const unselected = { ...extracted.entries[1], selected: false };
  const selectedList = [edited, unselected].filter((x) => x.selected);
  assert.equal(selectedList.length, 1);

  const built = buildTaskFromExtractedEntry(selectedList[0], REF_DATE, true);
  assert.equal(built.title, 'Buy Engineering Maths Textbook');
  assert.equal(built.category, 'btech_study');
  assert.equal(built.workspaceType, 'study');
  assert.equal(built.scheduledDate, '2027-01-06');
  assert.equal(built.scheduledTime, '14:30');
  assert.equal(built.targetMinutes, 45);
  assert.equal(built.alarmEnabled, true);
});

test('15. Image validation rejects unsupported formats, empty files, and oversized images', () => {
  const badExt = validateScreenshotFile({ name: 'doc.pdf', type: 'application/pdf', size: 1024 });
  assert.equal(badExt.ok, false);
  if (!badExt.ok) assert.equal(badExt.code, 'unsupported_format');

  const empty = validateScreenshotFile({ name: 'empty.png', type: 'image/png', size: 0 });
  assert.equal(empty.ok, false);
  if (!empty.ok) assert.equal(empty.code, 'corrupted_image');

  const huge = validateScreenshotFile({ name: 'huge.png', type: 'image/png', size: 30 * 1024 * 1024 });
  assert.equal(huge.ok, false);
  if (!huge.ok) assert.equal(huge.code, 'file_too_large');

  const validWebp = validateScreenshotFile({ name: 'shot.webp', type: 'image/webp', size: 500_000 });
  assert.equal(validWebp.ok, true);
});

test('16. Privacy & consent: never uploads screenshot when allowOnlineAi is false', async () => {
  let uploaded = false;
  const res = await extractTasksFromScreenshot(makeFakeImageFile(), {
    isOnline: true,
    allowOnlineAi: false,
    referenceDate: REF_DATE,
    hasApiBaseFn: () => true,
    buildUploadDataUrlFn: async () => {
      uploaded = true;
      return 'data:image/jpeg;base64,AAAA';
    },
    fetchFn: async () => {
      uploaded = true;
      return new Response('{}', { status: 200 });
    },
    localOcrFn: async () => ({
      text: 'Read Chapter 2 tomorrow 8pm',
      confidence: 90,
      width: 1080,
      height: 1920,
      durationMs: 200,
    }),
  });

  assert.equal(uploaded, false);
  assert.equal(res.processingMode, 'local_offline');
});

test('Regression: existing offline .ics timetable import keeps working', () => {
  const ics = [
    'BEGIN:VCALENDAR',
    'BEGIN:VEVENT',
    'SUMMARY:Algorithms Lecture',
    'DTSTART:20270104T090000',
    'DTEND:20270104T100000',
    'RRULE:FREQ=WEEKLY',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
  const events = parseIcsTimetable(ics);
  assert.equal(events.length, 1);
  assert.equal(events[0].title, 'Algorithms Lecture');
  assert.equal(events[0].durationMin, 60);
  assert.equal(events[0].recurrence, 'weekly');
});
