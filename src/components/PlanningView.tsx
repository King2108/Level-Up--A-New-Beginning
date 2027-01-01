import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CalendarPlus,
  CheckCircle2,
  ClipboardPaste,
  ImagePlus,
  Loader2,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  CATEGORY_META,
  type AttendanceStatus,
  type AutoPlanPreferences,
  type ExamDeadline,
  type FlexibleGoal,
  type LevelUpState,
  type TaskCategory,
  type TaskItem,
} from '../types/levelup';
import { getISOWeekKey, getMonthKey, makeId, todayISO } from '../lib/storage';
import { toLocalDateKey } from '../lib/streak';
import { isLectureTask } from '../lib/attendance';
import { apiUrl, hasConfiguredApiBase } from '../lib/api';
import { buildAIRequestHeaders } from '../lib/aiJobs';
import { auth } from '../lib/firebase';
import {
  buildTaskFromImportedEntry,
  deriveRecurrenceFromDays,
  formatDaysShort,
  formatImportedTaskTitle,
  getNextOccurrenceDate,
  parseIcsTimetable,
  parseTimetableText,
  verifyTimetableEntries,
  weekdayForDateKey,
  type ImportedScheduleEntry,
} from '../lib/timetableImport';
import { scanTimetableImageLocally } from '../lib/timetableOcr';
import { OptionSelect } from './OptionSelect';
import { SectionHeader } from './BrandMark';
import { AttendancePanel } from './AttendancePanel';
import { ExamsPanel } from './ExamsPanel';
import { FreeSlotPlannerCard } from './FreeSlotPlannerCard';

interface PlanningViewProps {
  state: LevelUpState;
  onAddDailyTask: (task: TaskItem, withAlarm: boolean) => void;
  onImportTimetableTasks?: (tasks: TaskItem[], withAlarms: boolean) => void;
  onAddScheduledBatch?: (tasks: TaskItem[], withAlarms: boolean) => void;
  onRescheduleTask: (taskId: string, date: string, time: string) => void;
  onSaveGoal: (goal: FlexibleGoal) => void;
  onDeleteGoal: (goalId: string) => void;
  onSaveReviewNote: (periodKey: string, note: string) => void;
  onLogAttendance?: (entry: {
    subject: string;
    date: string;
    time?: string;
    status: AttendanceStatus;
    note?: string;
  }) => void;
  onDeleteAttendanceRecord?: (recordId: string) => void;
  onSetAttendanceTargetPct?: (pct: number) => void;
  onSaveExamDeadline?: (exam: ExamDeadline) => void;
  onDeleteExamDeadline?: (examId: string) => void;
  onScheduleExamStudyToday?: (exam: ExamDeadline) => void;
  onUpdateAutoPlanPrefs?: (prefs: AutoPlanPreferences) => void;
}

async function compressTimetableImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 1600;
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w >= h) {
            h = Math.round((h * maxDim) / w);
            w = maxDim;
          } else {
            w = Math.round((w * maxDim) / h);
            h = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Could not prepare image for reading.'));
          return;
        }
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.84));
      };
      img.onerror = () => reject(new Error('Could not open that image file.'));
      img.src = typeof reader.result === 'string' ? reader.result : '';
    };
    reader.onerror = () => reject(new Error('Could not read that image file.'));
    reader.readAsDataURL(file);
  });
}

export const PlanningView: React.FC<PlanningViewProps> = ({
  state,
  onAddDailyTask,
  onImportTimetableTasks,
  onAddScheduledBatch,
  onRescheduleTask,
  onSaveGoal,
  onDeleteGoal,
  onSaveReviewNote,
  onLogAttendance,
  onDeleteAttendanceRecord,
  onSetAttendanceTargetPct,
  onSaveExamDeadline,
  onDeleteExamDeadline,
  onScheduleExamStudyToday,
  onUpdateAutoPlanPrefs,
}) => {
  const [level, setLevel] = useState<'daily' | 'weekly' | 'monthly' | 'attendance' | 'exams'>('daily');
  const [selectedDate, setSelectedDate] = useState(todayISO());
  const currentWeek = getISOWeekKey();
  const currentMonth = getMonthKey();

  // Daily add form
  const [dTitle, setDTitle] = useState('');
  const [dTime, setDTime] = useState('08:00');
  const [dDur, setDDur] = useState('60');
  const [dCat, setDCat] = useState<TaskCategory>('btech_study');
  const [dAlarm, setDAlarm] = useState(true);
  const [dRecur, setDRecur] = useState<TaskItem['recurrence']>('none');

  // Weekly/Monthly goal form
  const [gTitle, setGTitle] = useState('');
  const [gCat, setGCat] = useState<TaskCategory>('gym');
  const [gTarget, setGTarget] = useState('3');
  const [gUnit, setGUnit] = useState('sessions');

  // College Timetable import state (Screenshot / JPG, .ics, or Paste Text)
  const [importOpen, setImportOpen] = useState(false);
  const [importMode, setImportMode] = useState<'image' | 'ics' | 'text'>('image');
  const [importPreview, setImportPreview] = useState<ImportedScheduleEntry[]>([]);
  const [importAlarm, setImportAlarm] = useState(true);
  const [importRepeatWeekly, setImportRepeatWeekly] = useState(true);
  const [autoAddOnScan, setAutoAddOnScan] = useState(false);
  const [fallbackDaysMode, setFallbackDaysMode] = useState<'weekdays' | 'selected' | 'daily'>('weekdays');
  const [scanConsent, setScanConsent] = useState(false);
  const [scanningImage, setScanningImage] = useState(false);
  const [scanStatusLabel, setScanStatusLabel] = useState('');
  const [pasteText, setPasteText] = useState('');
  const [importMsg, setImportMsg] = useState('');
  const [importErr, setImportErr] = useState('');
  const icsInputRef = useRef<HTMLInputElement>(null);
  const imgInputRef = useRef<HTMLInputElement>(null);

  const applyFallbackDaysIfMissing = (entries: ImportedScheduleEntry[]): ImportedScheduleEntry[] => {
    const selectedWd = weekdayForDateKey(selectedDate);
    const fallbackDays =
      fallbackDaysMode === 'daily'
        ? [0, 1, 2, 3, 4, 5, 6]
        : fallbackDaysMode === 'selected' && selectedWd !== null
        ? [selectedWd]
        : [1, 2, 3, 4, 5];

    return entries.map((entry) => {
      if ((entry.daysOfWeek && entry.daysOfWeek.length > 0) || !importRepeatWeekly) {
        return entry;
      }
      const recurrence = deriveRecurrenceFromDays(fallbackDays, 'weekdays');
      return {
        ...entry,
        daysOfWeek: fallbackDays,
        recurrence,
        date: getNextOccurrenceDate(fallbackDays, recurrence, todayISO()),
      };
    });
  };

  const commitEntries = (entries: ImportedScheduleEntry[]) => {
    if (entries.length === 0) return;
    const tasksToCreate = entries.map((entry) =>
      buildTaskFromImportedEntry(entry, importAlarm, {
        repeatWeekly: importRepeatWeekly,
        referenceDate: todayISO(),
      })
    );
    if (onImportTimetableTasks) {
      onImportTimetableTasks(tasksToCreate, importAlarm);
    } else {
      for (const task of tasksToCreate) {
        onAddDailyTask(task, importAlarm);
      }
    }
    setImportPreview([]);
    setImportErr('');
    setImportMsg(
      `Added ${tasksToCreate.length} lecture${tasksToCreate.length === 1 ? '' : 's'} — ${
        importRepeatWeekly ? 'repeating automatically on matching days.' : 'scheduled once.'
      }`
    );
  };

  const handleImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportErr('');
    setImportMsg('');

    if (!scanConsent) {
      setImportErr('Tick the consent box above before uploading your timetable image.');
      return;
    }
    if (!hasConfiguredApiBase()) {
      setImportErr('Online timetable reader is unavailable right now. Use Paste Text or .ics offline.');
      return;
    }

    setScanningImage(true);
    setScanStatusLabel('Preparing image...');
    try {
      const dataUrl = await compressTimetableImage(file);

      // 1) Try online AI vision reader when a backend server is configured
      let onlineEntries: ImportedScheduleEntry[] | null = null;
      let onlineNote = '';
      if (hasConfiguredApiBase()) {
        try {
          setScanStatusLabel('Scanning with AI vision...');
          const headers = await buildAIRequestHeaders(auth.currentUser);
          const res = await fetch(apiUrl('/api/ai/parse-timetable'), {
            method: 'POST',
            headers,
            body: JSON.stringify({
              dataUrl,
              consentConfirmed: true,
              referenceDate: todayISO(),
            }),
          });
          const data = (await res.json().catch(() => ({}))) as {
            entries?: ImportedScheduleEntry[];
            note?: string;
            error?: string;
          };
          if (res.ok) {
            onlineEntries = verifyTimetableEntries(data.entries || [], todayISO()).entries;
            onlineNote = data.note || '';
          } else if (res.status !== 503 && res.status !== 404 && res.status !== 502) {
            throw new Error(data.error || 'Could not read timetable image.');
          }
        } catch (onlineErr) {
          // Fall back to local OCR below if the online endpoint cannot be reached
          if (onlineErr instanceof Error && /consent|invalid|too large/i.test(onlineErr.message)) {
            throw onlineErr;
          }
        }
      }

      if (onlineEntries !== null) {
        const normalized = applyFallbackDaysIfMissing(onlineEntries);
        if (normalized.length === 0) {
          setImportPreview([]);
          setImportErr(onlineNote || 'No lecture slots detected. Try a sharper, cropped screenshot.');
          return;
        }
        if (autoAddOnScan) {
          commitEntries(normalized);
          if (onlineNote) {
            setImportMsg((prev) => `${prev} (${onlineNote})`);
          }
        } else {
          setImportPreview(normalized);
          setImportMsg(
            `Detected ${normalized.length} lecture slot${normalized.length === 1 ? '' : 's'}${
              onlineNote ? ` — ${onlineNote}` : ' — review and tap Add All.'
            }`
          );
        }
        return;
      }

      // 2) Real client-side OCR fallback (works directly in standalone APK without backend URL or API key)
      const ocr = await scanTimetableImageLocally(dataUrl, todayISO(), (label, pct) => {
        setScanStatusLabel(`${label} ${pct > 0 && pct < 100 ? `(${pct}%)` : ''}`.trim());
      });
      const verifiedOcr = verifyTimetableEntries(ocr.entries, todayISO());
      const normalizedOcr = applyFallbackDaysIfMissing(verifiedOcr.entries);

      if (normalizedOcr.length > 0) {
        if (autoAddOnScan) {
          commitEntries(normalizedOcr);
          setImportMsg((prev) => `${prev} (read via on-device OCR — verify times if needed)`);
        } else {
          setImportPreview(normalizedOcr);
          setImportMsg(
            `Detected ${normalizedOcr.length} lecture slot${normalizedOcr.length === 1 ? '' : 's'} via on-device OCR — review and tap Add All.`
          );
        }
      } else if (ocr.rawText.trim().length > 0) {
        setPasteText(ocr.rawText);
        setImportMode('text');
        setImportPreview([]);
        setImportMsg(
          'Text extracted from your screenshot. Grid tables can need quick cleanup — check the lines below (like "Mon 09:00-10:00 Subject") and tap Detect Lecture Slots.'
        );
      } else {
        setImportPreview([]);
        setImportErr(
          'Could not read text from that image. Try a sharper, cropped screenshot or use Paste Text / .ics.'
        );
      }
    } catch (err) {
      setImportErr(err instanceof Error ? err.message : 'Could not scan timetable image.');
    } finally {
      setScanningImage(false);
      setScanStatusLabel('');
    }
  };

  const handleParseText = () => {
    setImportErr('');
    setImportMsg('');
    const parsed = parseTimetableText(pasteText, todayISO());
    const normalized = applyFallbackDaysIfMissing(parsed);
    if (normalized.length === 0) {
      setImportPreview([]);
      setImportErr(
        'No time slots found. Try formats like "Mon 09:00-10:00 Data Structures" or "Monday: 9:00-10:00 Math, 10:00-11:00 Physics".'
      );
      return;
    }
    if (autoAddOnScan) {
      commitEntries(normalized);
      setPasteText('');
    } else {
      setImportPreview(normalized);
      setImportMsg(`Detected ${normalized.length} lecture slot${normalized.length === 1 ? '' : 's'} — review and tap Add All.`);
    }
  };

  const handleIcsFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportErr('');
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      const parsed = parseIcsTimetable(text);
      if (parsed.length === 0) {
        setImportMsg('');
        setImportErr('No calendar events found in that file.');
        setImportPreview([]);
      } else {
        setImportPreview(parsed);
        setImportMsg(`Found ${parsed.length} event${parsed.length === 1 ? '' : 's'} — review and tap Add All.`);
      }
    };
    reader.onerror = () => {
      setImportMsg('');
      setImportErr('Could not read that calendar file.');
      setImportPreview([]);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleCommitImport = () => {
    if (importPreview.length === 0) return;
    commitEntries(importPreview);
  };

  const dailyTasks = useMemo(
    () =>
      state.tasks
        .filter((t) => toLocalDateKey(t.scheduledDate) === selectedDate)
        .sort((a, b) => (a.scheduledTime || '99:99').localeCompare(b.scheduledTime || '99:99')),
    [state.tasks, selectedDate]
  );

  // Detect simple time overlap conflicts on the selected day
  const conflicts = useMemo(() => {
    const msgs: string[] = [];
    const timed = dailyTasks.filter(
      (t) => !!t.scheduledTime && t.status !== 'missed' && t.status !== 'completed'
    );
    const parseMinutes = (raw?: string): number | null => {
      if (!raw) return null;
      const parts = raw.split(':');
      if (parts.length !== 2) return null;
      const h = Number(parts[0]);
      const m = Number(parts[1]);
      if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 23 || m < 0 || m > 59) {
        return null;
      }
      return h * 60 + m;
    };
    for (let i = 0; i < timed.length; i++) {
      for (let j = i + 1; j < timed.length; j++) {
        const a = timed[i];
        const b = timed[j];
        const aStart = parseMinutes(a.scheduledTime);
        const bStart = parseMinutes(b.scheduledTime);
        if (aStart === null || bStart === null) continue;
        const aDur = Number.isFinite(a.targetMinutes) && (a.targetMinutes || 0) > 0 ? a.targetMinutes! : 30;
        const bDur = Number.isFinite(b.targetMinutes) && (b.targetMinutes || 0) > 0 ? b.targetMinutes! : 30;
        const aEnd = aStart + aDur;
        const bEnd = bStart + bDur;
        if (Math.max(aStart, bStart) < Math.min(aEnd, bEnd)) {
          msgs.push(`Overlap between “${a.title}” (${a.scheduledTime}) and “${b.title}” (${b.scheduledTime}).`);
        }
      }
    }
    return msgs;
  }, [dailyTasks]);

  const weeklyGoals = state.goals.filter((g) => g.scope === 'weekly' && g.periodKey === currentWeek);
  const monthlyGoals = state.goals.filter((g) => g.scope === 'monthly' && g.periodKey === currentMonth);

  const handleAddDaily = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dTitle.trim()) return;
    const now = new Date().toISOString();
    onAddDailyTask(
      {
        id: makeId('tsk'),
        title: dTitle.trim(),
        category: dCat,
        workspaceType: CATEGORY_META[dCat].workspace,
        status: 'pending',
        targetMinutes: Math.max(5, parseInt(dDur, 10) || 30),
        scheduledDate: selectedDate,
        scheduledTime: dTime || undefined,
        recurrence: dRecur,
        alarmEnabled: dAlarm && !!dTime,
        createdAt: now,
        updatedAt: now,
      },
      dAlarm && !!dTime
    );
    setDTitle('');
  };

  const handleAddGoal = (scope: 'weekly' | 'monthly') => {
    if (!gTitle.trim()) return;
    const now = new Date().toISOString();
    onSaveGoal({
      id: makeId('goal'),
      scope,
      periodKey: scope === 'weekly' ? currentWeek : currentMonth,
      title: gTitle.trim(),
      category: gCat,
      targetValue: Math.max(1, parseFloat(gTarget) || 1),
      currentValue: 0,
      unit: gUnit.trim() || 'times',
      completed: false,
      createdAt: now,
      updatedAt: now,
    });
    setGTitle('');
  };

  return (
    <div className="space-y-3.5 animate-lu-rise min-w-0 max-w-full overflow-x-clip">
      <SectionHeader
        kicker="Time Architecture"
        title="Planning Centre"
      />

      {/* Independent Level Switcher */}
      <div
        role="tablist"
        aria-label="Planning layers"
        className="grid grid-cols-5 gap-1 p-1 rounded-xl lu-plate w-full max-w-full overflow-hidden sm:w-fit sm:inline-grid"
      >
        {([
          { id: 'daily', title: 'Daily', sub: '' },
          { id: 'weekly', title: 'Weekly', sub: currentWeek },
          { id: 'monthly', title: 'Monthly', sub: currentMonth },
          { id: 'attendance', title: 'Attend', sub: '' },
          { id: 'exams', title: 'Exams', sub: '' },
        ] as const).map((t) => (
          <button
            key={t.id}
            role="tab"
            type="button"
            aria-selected={level === t.id}
            onClick={() => setLevel(t.id)}
            className={`min-w-0 min-h-[42px] h-full px-1 sm:px-3.5 py-1.5 rounded-lg text-[11px] sm:text-xs font-medium leading-tight text-center flex flex-col items-center justify-center cursor-pointer transition-colors ${
              level === t.id ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold' : 'text-[var(--muted)] hover:text-[var(--fg)]'
            }`}
          >
            <span className="max-w-full truncate">{t.title}</span>
            {t.sub && (
              <span
                className={`hidden sm:block text-[9.5px] font-mono-num leading-tight mt-0.5 max-w-full truncate ${
                  level === t.id ? 'opacity-80' : 'text-[var(--muted)]/80'
                }`}
              >
                {t.sub}
              </span>
            )}
          </button>
        ))}
      </div>

      {level === 'daily' && (
        <div className="space-y-3">
          <form onSubmit={handleAddDaily} className="rounded-xl lu-plate p-3.5 sm:p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">Schedule Task for Date & Time</h3>
              <input
                type="date"
                value={selectedDate}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="min-h-[38px] px-3 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/60 text-xs text-[var(--fg)]"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              <input
                type="text"
                value={dTitle}
                onChange={(e) => setDTitle(e.target.value)}
                placeholder="Scheduled activity..."
                className="sm:col-span-2 min-h-[38px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-sm text-[var(--fg)]"
              />
              <OptionSelect<TaskCategory>
                value={dCat}
                title="Activity Category"
                onChange={setDCat}
                options={(Object.keys(CATEGORY_META) as TaskCategory[]).map((c) => ({
                  value: c,
                  label: CATEGORY_META[c].label,
                }))}
                triggerClassName="min-h-[38px] px-3 rounded-xl bg-[var(--surface-2)]/60 text-xs"
              />
              <input
                type="time"
                value={dTime}
                onChange={(e) => setDTime(e.target.value)}
                className="min-h-[38px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 font-mono-num text-xs text-[var(--fg)]"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2.5 text-xs">
                <label className="flex items-center gap-1.5 text-[var(--muted)]">
                  <span>Min</span>
                  <input
                    type="number"
                    min="5"
                    value={dDur}
                    onChange={(e) => setDDur(e.target.value)}
                    className="w-16 min-h-[34px] px-2 text-center rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/60 font-mono-num text-[var(--fg)]"
                  />
                </label>
                <OptionSelect<NonNullable<TaskItem['recurrence']>>
                  fitContent
                  value={dRecur || 'none'}
                  title="Recurrence"
                  onChange={setDRecur}
                  options={[
                    { value: 'none', label: 'One-time' },
                    { value: 'daily', label: 'Daily' },
                    { value: 'weekdays', label: 'Weekdays' },
                    { value: 'weekly', label: 'Weekly' },
                  ]}
                  triggerClassName="min-h-[34px] px-2.5 bg-[var(--surface-2)]/60 text-xs"
                />
                <label className="flex items-center gap-1.5 text-[var(--muted)] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={dAlarm}
                    onChange={(e) => setDAlarm(e.target.checked)}
                    className="accent-[var(--accent)]"
                  />
                  <Bell className="w-3.5 h-3.5" /> Alarm
                </label>
              </div>
              <button
                type="submit"
                className="min-h-[40px] px-5 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] font-semibold text-xs font-medium cursor-pointer"
              >
                Add to Schedule
              </button>
            </div>
          </form>

          {/* Collapsible College Timetable Auto-Import (Screenshot / JPG / .ics / Text) */}
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden">
            <button
              type="button"
              onClick={() => setImportOpen((o) => !o)}
              className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left cursor-pointer hover:bg-[var(--surface-2)]/50"
            >
              <span className="flex items-center gap-2 text-xs font-semibold text-[var(--fg)]">
                <CalendarPlus className="w-4 h-4 text-[var(--accent)]" />
                College Timetable Import (Screenshot / JPG / .ics)
              </span>
              <span className="text-[11px] text-[var(--muted)]">{importOpen ? 'Hide' : 'Open'}</span>
            </button>
            {importOpen && (
              <div className="px-3.5 pb-3.5 pt-2.5 border-t border-[var(--border)] space-y-3 text-xs">
                {/* Mode switcher */}
                <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[var(--surface-2)]/60 border border-[var(--border)]">
                  {([
                    { id: 'image', label: 'Photo / JPG', icon: ImagePlus },
                    { id: 'text', label: 'Paste Text', icon: ClipboardPaste },
                    { id: 'ics', label: '.ics File', icon: Upload },
                  ] as const).map((m) => {
                    const Icon = m.icon;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => {
                          setImportMode(m.id);
                          setImportErr('');
                          setImportMsg('');
                        }}
                        className={`min-h-[34px] px-2 rounded-md text-[11px] font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                          importMode === m.id
                            ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                            : 'text-[var(--muted)] hover:text-[var(--fg)]'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{m.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Shared auto-schedule options */}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] text-[var(--muted)]">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={importRepeatWeekly}
                      onChange={(e) => setImportRepeatWeekly(e.target.checked)}
                      className="accent-[var(--accent)]"
                    />
                    <span className="text-[var(--fg)]">Auto-repeat weekly in Tasks</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={autoAddOnScan}
                      onChange={(e) => setAutoAddOnScan(e.target.checked)}
                      className="accent-[var(--accent)]"
                    />
                    <span>Auto-add after scan</span>
                  </label>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={importAlarm}
                      onChange={(e) => setImportAlarm(e.target.checked)}
                      className="accent-[var(--accent)]"
                    />
                    <Bell className="w-3.5 h-3.5" />
                    <span>Set alarms</span>
                  </label>
                </div>

                {/* Image / Screenshot Mode */}
                {importMode === 'image' && (
                  <div className="space-y-2.5">
                    <label className="flex items-start gap-2 text-[11px] text-[var(--muted)] cursor-pointer leading-snug">
                      <input
                        type="checkbox"
                        checked={scanConsent}
                        onChange={(e) => setScanConsent(e.target.checked)}
                        className="accent-[var(--accent)] mt-0.5 shrink-0"
                      />
                      <span>
                        Allow one-time reading of this timetable image to extract lecture slots (never stored on the server).
                      </span>
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] text-[var(--muted)]">If no days shown:</span>
                      <OptionSelect<'weekdays' | 'selected' | 'daily'>
                        fitContent
                        value={fallbackDaysMode}
                        title="Default days when image omits weekdays"
                        onChange={setFallbackDaysMode}
                        options={[
                          { value: 'weekdays', label: 'Mon–Fri' },
                          { value: 'selected', label: 'Selected day' },
                          { value: 'daily', label: 'Every day' },
                        ]}
                        triggerClassName="min-h-[32px] px-2.5 bg-[var(--surface-2)] text-[11px]"
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        ref={imgInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(e) => void handleImageFile(e)}
                        className="hidden"
                      />
                      <button
                        type="button"
                        disabled={scanningImage || !scanConsent}
                        onClick={() => imgInputRef.current?.click()}
                        className="min-h-[38px] px-4 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
                      >
                        {scanningImage ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <ImagePlus className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {scanningImage
                            ? scanStatusLabel || 'Reading timetable...'
                            : 'Upload Screenshot / JPG'}
                        </span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Paste Text Mode (100% offline) */}
                {importMode === 'text' && (
                  <div className="space-y-2">
                    <textarea
                      value={pasteText}
                      onChange={(e) => setPasteText(e.target.value)}
                      rows={4}
                      placeholder={'Mon-Fri 09:00-10:00 Engineering Math\nMon,Wed,Fri 10:15-11:15 Data Structures\nTue 14:00-16:00 DBMS Lab'}
                      className="w-full p-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-xs text-[var(--fg)] font-mono-num"
                    />
                    <button
                      type="button"
                      disabled={!pasteText.trim()}
                      onClick={handleParseText}
                      className="min-h-[36px] px-4 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold cursor-pointer disabled:opacity-45"
                    >
                      Detect Lecture Slots
                    </button>
                  </div>
                )}

                {/* .ics File Mode (100% offline) */}
                {importMode === 'ics' && (
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={icsInputRef}
                      type="file"
                      accept=".ics,text/calendar"
                      onChange={handleIcsFile}
                      className="hidden"
                    />
                    <button
                      type="button"
                      onClick={() => icsInputRef.current?.click()}
                      className="min-h-[36px] px-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-[var(--fg)] text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5" /> Choose .ics file
                    </button>
                  </div>
                )}

                {importErr && <p className="text-[11px] text-[var(--danger)]">{importErr}</p>}
                {importMsg && <p className="text-[11px] text-[var(--emerald)]">{importMsg}</p>}

                {importPreview.length > 0 && (
                  <div className="space-y-2.5">
                    <div className="text-[11px] font-medium text-[var(--fg)]">
                      Confirm these {importPreview.length} lecture task{importPreview.length === 1 ? '' : 's'} (task name · allotted time):
                    </div>
                    <div className="max-h-56 overflow-y-auto divide-y divide-[var(--border)] rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/40">
                      {importPreview.map((ev) => (
                        <div key={ev.id} className="px-2.5 py-2 flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <div className="text-xs font-medium text-[var(--fg)] truncate">
                              {formatImportedTaskTitle(ev.title, ev.room)}
                            </div>
                            <div className="text-[10.5px] text-[var(--muted)] font-mono-num">
                              {ev.startTime}
                              {ev.endTime ? `–${ev.endTime}` : ''} · {ev.durationMin}m ·{' '}
                              {formatDaysShort(ev.daysOfWeek, ev.recurrence)}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setImportPreview((prev) => prev.filter((x) => x.id !== ev.id))}
                            aria-label={`Remove ${formatImportedTaskTitle(ev.title, ev.room)}`}
                            className="p-1 text-[var(--muted)] hover:text-[var(--danger)] cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleCommitImport}
                        className="min-h-[38px] px-4 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold cursor-pointer"
                      >
                        Confirm & Create {importPreview.length} Task{importPreview.length === 1 ? '' : 's'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setImportPreview([]);
                          setImportMsg('');
                          setImportErr('');
                        }}
                        className="min-h-[38px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--fg)] text-xs cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {onAddScheduledBatch && onUpdateAutoPlanPrefs && (
            <FreeSlotPlannerCard
              selectedDate={selectedDate}
              tasks={state.tasks}
              exams={state.examDeadlines || []}
              prefs={state.autoPlanPrefs}
              onUpdatePrefs={onUpdateAutoPlanPrefs}
              onAddBatchTasks={onAddScheduledBatch}
            />
          )}

          {conflicts.length > 0 && (
            <div className="rounded-xl border border-[var(--gold)]/40 bg-[var(--surface)] p-3.5 space-y-1">
              {conflicts.map((c, idx) => (
                <p key={idx} className="text-xs text-[var(--gold)] flex items-center gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  <span>{c}</span>
                </p>
              ))}
            </div>
          )}

          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] divide-y divide-[var(--border)]">
            {dailyTasks.length === 0 ? (
              <p className="p-6 text-sm text-[var(--muted)] text-center">
                No daily tasks scheduled for {selectedDate}.
              </p>
            ) : (
              dailyTasks.map((t) => {
                const isDone = t.status === 'completed';
                return (
                  <div key={t.id} className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
                    <div className="min-w-0">
                      <div className={`text-sm font-medium ${isDone ? 'line-through text-[var(--muted)]' : 'text-[var(--fg)]'}`}>
                        {t.title}
                      </div>
                      <div className="text-xs text-[var(--muted)] font-mono-num">
                        {t.scheduledTime || 'Flexible time'} · {t.targetMinutes || 30}m · {CATEGORY_META[t.category].label}
                        {t.alarmEnabled ? ' · Alarm on' : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {isDone ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-[var(--emerald)]">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Completed
                        </span>
                      ) : (
                        <input
                          type="time"
                          value={t.scheduledTime || ''}
                          onChange={(e) => onRescheduleTask(t.id, t.scheduledDate, e.target.value)}
                          aria-label="Reschedule time"
                          className="min-h-[34px] px-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/60 font-mono-num text-xs text-[var(--fg)]"
                        />
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {(level === 'weekly' || level === 'monthly') && (() => {
        const list = level === 'weekly' ? weeklyGoals : monthlyGoals;
        const periodKey = level === 'weekly' ? currentWeek : currentMonth;
        return (
          <div className="space-y-3">
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-2.5">
              <h3 className="text-sm font-semibold">
                {level === 'weekly' ? 'New Flexible Weekly Goal' : 'New Monthly Milestone'}
              </h3>
              <p className="text-xs text-[var(--muted)]">
                {level === 'weekly'
                  ? 'Complete anytime during this week — e.g., “Complete 3 gym sessions” or “Study Engineering Math 8 hours”.'
                  : 'Longer-term milestone for this month — e.g., “Finish Atomic Habits” or “Run 40 km total”.'}
              </p>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={gTitle}
                  onChange={(e) => setGTitle(e.target.value)}
                  placeholder="Goal description..."
                  className="flex-1 min-h-[38px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-sm text-[var(--fg)]"
                />
                <div className="flex items-center gap-2 shrink-0">
                  <input
                    type="number"
                    min="1"
                    value={gTarget}
                    onChange={(e) => setGTarget(e.target.value)}
                    placeholder="Target"
                    aria-label="Target value"
                    className="w-20 min-h-[38px] px-2.5 text-center rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 font-mono-num text-sm text-[var(--fg)]"
                  />
                  <input
                    type="text"
                    value={gUnit}
                    onChange={(e) => setGUnit(e.target.value)}
                    placeholder="Unit (hrs, km)"
                    className="flex-1 sm:w-32 min-h-[38px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-sm text-[var(--fg)]"
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <OptionSelect<TaskCategory>
                  fitContent
                  value={gCat}
                  title="Goal Category"
                  onChange={setGCat}
                  options={(Object.keys(CATEGORY_META) as TaskCategory[]).map((c) => ({
                    value: c,
                    label: CATEGORY_META[c].label,
                  }))}
                  triggerClassName="min-h-[36px] px-2.5 rounded-xl bg-[var(--surface-2)]/60 text-xs"
                />
                <button
                  type="button"
                  onClick={() => handleAddGoal(level)}
                  className="min-h-[38px] px-4 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] font-semibold text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" /> Add {level === 'weekly' ? 'Weekly' : 'Monthly'} Goal
                </button>
              </div>
            </div>

            {list.length === 0 ? (
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 text-center text-sm text-[var(--muted)]">
                No {level} goals for {periodKey} yet.
              </div>
            ) : (
              <div className="space-y-2.5">
                {list.map((g) => {
                  const pct = Math.min(100, Math.round((g.currentValue / Math.max(1, g.targetValue)) * 100));
                  return (
                    <div key={g.id} className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-[var(--fg)] flex items-center gap-2">
                            {g.completed && <CheckCircle2 className="w-4 h-4 text-[var(--emerald)]" />}
                            <span>{g.title}</span>
                          </div>
                          <div className="text-xs text-[var(--muted)] font-mono-num">
                            {CATEGORY_META[g.category].label} · {g.currentValue} / {g.targetValue} {g.unit} ({pct}%)
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => onDeleteGoal(g.id)}
                          aria-label="Delete goal"
                          className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg text-[var(--muted)] hover:text-[var(--danger)] cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="w-full h-2 rounded-full bg-[var(--surface-2)] overflow-hidden">
                        <div className="h-full bg-[var(--accent-2)] transition-all" style={{ width: `${pct}%` }} />
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {g.completed || g.currentValue >= g.targetValue ? (
                          <span className="min-h-[36px] inline-flex items-center gap-1.5 text-xs font-medium text-[var(--emerald)]">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Goal Reached
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              const nextVal = Math.min(g.targetValue, g.currentValue + 1);
                              onSaveGoal({
                                ...g,
                                currentValue: nextVal,
                                completed: nextVal >= g.targetValue,
                                updatedAt: new Date().toISOString(),
                              });
                            }}
                            className="min-h-[36px] px-3 rounded-lg bg-[var(--surface-2)] text-xs font-medium text-[var(--fg)] cursor-pointer"
                          >
                            +1 {g.unit}
                          </button>
                        )}
                        {g.currentValue > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              const nextVal = Math.max(0, g.currentValue - 1);
                              onSaveGoal({
                                ...g,
                                currentValue: nextVal,
                                completed: nextVal >= g.targetValue,
                                updatedAt: new Date().toISOString(),
                              });
                            }}
                            className="min-h-[36px] px-3 rounded-lg border border-[var(--border)] text-xs text-[var(--muted)] cursor-pointer"
                          >
                            -1
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Period Review */}
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-2">
              <h3 className="text-sm font-semibold">
                {level === 'weekly' ? 'End-of-Week Review' : 'Monthly Reflection'} ({periodKey})
              </h3>
              <textarea
                rows={3}
                value={state.reviewNotes[periodKey] || ''}
                onChange={(e) => onSaveReviewNote(periodKey, e.target.value)}
                placeholder="What went well? What small adjustment would make next period calmer and more consistent?"
                className="w-full p-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-sm text-[var(--fg)]"
              />
            </div>
          </div>
        );
      })()}

      {level === 'attendance' && (
        <AttendancePanel
          records={state.attendanceRecords || []}
          targetPct={state.attendanceTargetPct ?? 75}
          knownSubjects={Array.from(
            new Set(state.tasks.filter((t) => isLectureTask(t)).map((t) => t.title.trim()).filter(Boolean))
          )}
          onSetTargetPct={(pct) => onSetAttendanceTargetPct?.(pct)}
          onLogAttendance={(entry) => onLogAttendance?.(entry)}
          onDeleteRecord={(recordId) => onDeleteAttendanceRecord?.(recordId)}
        />
      )}

      {level === 'exams' && (
        <ExamsPanel
          exams={state.examDeadlines || []}
          onSaveExam={(exam) => onSaveExamDeadline?.(exam)}
          onDeleteExam={(examId) => onDeleteExamDeadline?.(examId)}
          onScheduleStudyToday={(exam) => onScheduleExamStudyToday?.(exam)}
        />
      )}
    </div>
  );
};
