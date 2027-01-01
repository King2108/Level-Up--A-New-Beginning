import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildTaskFromImportedEntry,
  formatImportedTaskTitle,
  parseTimetableText,
} from '../src/lib/timetableImport';

test('parseTimetableText splits a multi-slot single paragraph into separate tasks with accurate days and times', () => {
  const paragraph =
    'Monday: 9:00-10:00 Math, 10:00-11:00 Physics; Tuesday: 14:00-16:00 DBMS Lab. Wed 9:00-10:00 Computer Networks';
  const entries = parseTimetableText(paragraph, '2027-01-04');

  assert.equal(entries.length, 4);
  assert.equal(entries[0].title, 'Math');
  assert.equal(entries[0].startTime, '09:00');
  assert.deepEqual(entries[0].daysOfWeek, [1]);

  assert.equal(entries[1].title, 'Physics');
  assert.equal(entries[1].startTime, '10:00');
  assert.deepEqual(entries[1].daysOfWeek, [1]);

  assert.equal(entries[2].title, 'DBMS Lab');
  assert.equal(entries[2].startTime, '14:00');
  assert.equal(entries[2].durationMin, 120);
  assert.deepEqual(entries[2].daysOfWeek, [2]);

  assert.equal(entries[3].title, 'Computer Networks');
  assert.equal(entries[3].startTime, '09:00');
  assert.deepEqual(entries[3].daysOfWeek, [3]);
});

test('parseTimetableText handles shared AM/PM, 11-1pm rollover, dotted times, pipes, bullets, and skips lunch', () => {
  const compact =
    'Mon 9-10am DSA, 10-11am OS, 11-1pm Signals, 12-1pm Lunch, 2-4pm CN Lab';
  const compactEntries = parseTimetableText(compact, '2027-01-04');
  assert.equal(compactEntries.length, 4);
  assert.equal(compactEntries[0].startTime, '09:00');
  assert.equal(compactEntries[1].startTime, '10:00');
  assert.equal(compactEntries[2].startTime, '11:00');
  assert.equal(compactEntries[2].endTime, '13:00');
  assert.equal(compactEntries[2].durationMin, 120);
  assert.equal(compactEntries[3].startTime, '14:00');
  assert.equal(compactEntries[3].endTime, '16:00');

  const piped = '9.00-10.00 Math | 10.15-11.15 Physics • 1.30-2.30 Workshop';
  const pipedEntries = parseTimetableText(piped, '2027-01-04');
  assert.equal(pipedEntries.length, 3);
  assert.equal(pipedEntries[0].title, 'Math');
  assert.equal(pipedEntries[1].startTime, '10:15');
  assert.equal(pipedEntries[2].startTime, '13:30');
});

test('parseTimetableText handles single start times and titles placed before time ranges without merging', () => {
  const singleTimes = '9:00 AM Math, 10:30 AM Physics, 5:00 PM Gym';
  const singleEntries = parseTimetableText(singleTimes, '2027-01-04');
  assert.equal(singleEntries.length, 3);
  assert.equal(singleEntries[0].title, 'Math');
  assert.equal(singleEntries[1].startTime, '10:30');
  assert.equal(singleEntries[2].category, 'gym');

  const beforeTitles = 'Math 09:00-10:00, OS 10:00-11:00, DBMS 11:00-12:00';
  const beforeEntries = parseTimetableText(beforeTitles, '2027-01-04');
  assert.equal(beforeEntries.length, 3);
  assert.equal(beforeEntries[0].title, 'Math');
  assert.equal(beforeEntries[1].title, 'OS');
  assert.equal(beforeEntries[2].title, 'DBMS');
});

test('parseTimetableText accurately parses full natural-language weekly prose schedule with rooms and lunch break', () => {
  const prose =
    'weekly schedule runs Monday through Friday with a daily lunch break from 12:00 PM to 1:15 PM: on Monday, you have EC1000 at 11:05 AM (LAII009), MA1003 at 1:15 PM (LAII009), CY1001 at 3:15 PM (LAII104), and HS1300 at 4:20 PM (LAII101); on Tuesday, you have CE1010 from 8:00 AM to 10:55 AM (LA209), EC1000 at 11:05 AM (LAII009), CY1001 at 2:15 PM (LAII104), CH1400 at 3:15 PM (LA2-009), and HS1300 at 4:20 PM (LAII101); on Wednesday, your only class is CY1170 from 8:00 AM to 10:55 AM (UG LAB); on Thursday, your afternoon classes are CY1001 at 1:15 PM (LAII104), CH1400 at 2:15 PM (LA2-009), MA1003 at 3:15 PM (LAII009), and HS1300 at 4:20 PM (LAII101); and on Friday, you have EC1000 at 11:05 AM (LAII009), CH1400 at 1:15 PM (LA2-009), and MA1003 at 2:15 PM (LAII009)';

  const entries = parseTimetableText(prose, '2027-01-04');
  // 17 weekly occurrences merge into 13 clean recurring slots (EC1000 Mon/Tue/Fri & HS1300 Mon/Tue/Thu merged)
  const totalOccurrences = entries.reduce((sum, e) => sum + (e.daysOfWeek?.length || 1), 0);
  assert.equal(totalOccurrences, 17, JSON.stringify(entries, null, 2));
  assert.equal(entries.length, 13, JSON.stringify(entries, null, 2));

  // Verify lunch break is completely skipped
  assert.ok(!entries.some((e) => /lunch/i.test(e.title)));

  // Spot-check merged recurring slots, rooms, and exact times
  const ec = entries.find((e) => e.title === 'EC1000');
  assert.ok(ec);
  assert.equal(ec.startTime, '11:05');
  assert.equal(ec.room, 'LAII009');
  assert.deepEqual(ec.daysOfWeek, [1, 2, 5]);

  const hs = entries.find((e) => e.title === 'HS1300');
  assert.ok(hs);
  assert.equal(hs.startTime, '16:20');
  assert.equal(hs.room, 'LAII101');
  assert.deepEqual(hs.daysOfWeek, [1, 2, 4]);

  const ce = entries.find((e) => e.title === 'CE1010');
  assert.ok(ce);
  assert.equal(ce.startTime, '08:00');
  assert.equal(ce.endTime, '10:55');
  assert.equal(ce.durationMin, 175);
  assert.equal(ce.room, 'LA209');
  assert.deepEqual(ce.daysOfWeek, [2]);

  const cyLab = entries.find((e) => e.title === 'CY1170');
  assert.ok(cyLab);
  assert.equal(cyLab.startTime, '08:00');
  assert.equal(cyLab.endTime, '10:55');
  assert.equal(cyLab.durationMin, 175);
  assert.equal(cyLab.room, 'UG LAB');
  assert.deepEqual(cyLab.daysOfWeek, [3]);

  const chTue = entries.find((e) => e.title === 'CH1400' && e.startTime === '15:15');
  assert.ok(chTue);
  assert.equal(chTue.room, 'LA2-009');
  assert.deepEqual(chTue.daysOfWeek, [2]);

  const maFri = entries.find((e) => e.title === 'MA1003' && e.startTime === '14:15');
  assert.ok(maFri);
  assert.equal(maFri.room, 'LAII009');
  assert.deepEqual(maFri.daysOfWeek, [5]);

  // Verify exact created task format: "lecture name (room number)" at allotted time
  const ecTask = buildTaskFromImportedEntry(ec, true, {
    repeatWeekly: true,
    referenceDate: '2027-01-04',
  });
  assert.equal(ecTask.title, 'EC1000 (LAII009)');
  assert.equal(ecTask.scheduledTime, '11:05');
  assert.equal(ecTask.targetMinutes, 60);
  assert.deepEqual(ecTask.daysOfWeek, [1, 2, 5]);

  const cyLabTask = buildTaskFromImportedEntry(cyLab, true, {
    repeatWeekly: true,
    referenceDate: '2027-01-04',
  });
  assert.equal(cyLabTask.title, 'CY1170 (UG LAB)');
  assert.equal(cyLabTask.scheduledTime, '08:00');
  assert.equal(cyLabTask.targetMinutes, 175);
  assert.deepEqual(cyLabTask.daysOfWeek, [3]);

  // Never double-wraps if room is already inside brackets in title
  assert.equal(formatImportedTaskTitle('CY1170 (UG LAB)', 'UG LAB'), 'CY1170 (UG LAB)');
  assert.equal(formatImportedTaskTitle('Operating Systems', ''), 'Operating Systems');
});
