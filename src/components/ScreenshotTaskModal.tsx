import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  Check,
  CheckCircle2,
  ClipboardPaste,
  Edit3,
  ImagePlus,
  Loader2,
  ShieldCheck,
  Trash2,
  WifiOff,
  X,
} from 'lucide-react';
import {
  CATEGORY_META,
  type TaskCategory,
  type TaskItem,
} from '../types/levelup';
import { hasConfiguredApiBase } from '../lib/api';
import { auth } from '../lib/firebase';
import { buildAIRequestHeaders } from '../lib/aiJobs';
import { useBackInterceptor } from '../lib/backNavigation';
import { todayISO } from '../lib/storage';
import {
  buildTaskFromExtractedEntry,
  detectDuplicateTasks,
  extractTasksFromScreenshot,
  extractTasksFromText,
  SCREENSHOT_KIND_LABELS,
  type DuplicateResolution,
  type ExtractedScreenshotTask,
  type ScreenshotExtractionResult,
  type TaskPriorityLevel,
} from '../lib/screenshotTaskExtractor';
import { ScreenshotOcrError } from '../lib/timetableOcr';
import { OptionSelect } from './OptionSelect';

interface ScreenshotTaskModalProps {
  open: boolean;
  isOnline: boolean;
  existingTasks: TaskItem[];
  defaultDate?: string;
  sourceLabel?: 'Tasks' | 'Plan';
  onClose: () => void;
  onAddTask: (task: TaskItem, createAlarm?: boolean) => void;
  onOpenTasksView?: () => void;
}

type ModalPhase = 'input' | 'processing' | 'review' | 'done';

export const ScreenshotTaskModal: React.FC<ScreenshotTaskModalProps> = ({
  open,
  isOnline,
  existingTasks,
  defaultDate,
  sourceLabel = 'Tasks',
  onClose,
  onAddTask,
  onOpenTasksView,
}) => {
  const [inputMode, setInputMode] = useState<'image' | 'paste'>('image');
  const [phase, setPhase] = useState<ModalPhase>('input');
  const [allowOnlineAi, setAllowOnlineAi] = useState(false); // Explicitly OFF by default for privacy
  const [pasteText, setPasteText] = useState('');
  const [progressPct, setProgressPct] = useState(0);
  const [progressMsg, setProgressMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [result, setResult] = useState<ScreenshotExtractionResult | null>(null);
  const [entries, setEntries] = useState<ExtractedScreenshotTask[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [dupChoices, setDupChoices] = useState<Record<string, DuplicateResolution>>({});
  const [fallbackDate, setFallbackDate] = useState(defaultDate || todayISO());
  const [enableAlarms, setEnableAlarms] = useState(false);
  const [summary, setSummary] = useState<{ added: number; skippedDuplicates: number }>({
    added: 0,
    skippedDuplicates: 0,
  });

  const fileInputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const canOfferOnlineAi = isOnline && hasConfiguredApiBase();

  useBackInterceptor(open, 70, () => {
    handleClose();
    return true;
  });

  useEffect(() => {
    if (!open) return;
    setFallbackDate(defaultDate || todayISO());
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open, defaultDate]);

  useEffect(() => {
    // Cleanup any running scan on unmount
    return () => {
      abortRef.current?.abort();
      abortRef.current = null;
    };
  }, []);

  const duplicateMap = useMemo(() => {
    if (phase !== 'review' || entries.length === 0) return {};
    return detectDuplicateTasks(entries, existingTasks, fallbackDate);
  }, [phase, entries, existingTasks, fallbackDate]);

  const resetToInput = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setPhase('input');
    setProgressPct(0);
    setProgressMsg('');
    setErrorMsg('');
    setResult(null);
    setEntries([]);
    setEditingId(null);
    setDupChoices({});
  };

  const handleClose = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    resetToInput();
    setPasteText('');
    onClose();
  };

  const handleCancelProcessing = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setPhase('input');
    setProgressPct(0);
    setProgressMsg('');
    setErrorMsg('Scan cancelled. You can choose another screenshot or paste text instead.');
  };

  const applyExtractionResult = (res: ScreenshotExtractionResult) => {
    setResult(res);
    setEntries(res.entries);
    const initialDupChoices: Record<string, DuplicateResolution> = {};
    const dups = detectDuplicateTasks(res.entries, existingTasks, fallbackDate);
    for (const [id, match] of Object.entries(dups)) {
      initialDupChoices[id] = match.strength === 'exact' ? 'skip' : 'skip';
    }
    setDupChoices(initialDupChoices);
    setEditingId(null);
    setPhase('review');
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Reset input immediately so picking the exact same screenshot again triggers onChange
    e.target.value = '';
    if (!file) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setErrorMsg('');
    setPhase('processing');
    setProgressPct(5);
    setProgressMsg('Checking screenshot...');

    try {
      const useOnlineAi = Boolean(canOfferOnlineAi && allowOnlineAi);
      const headers = useOnlineAi ? await buildAIRequestHeaders(auth.currentUser) : undefined;
      const extracted = await extractTasksFromScreenshot(file, {
        isOnline,
        allowOnlineAi: useOnlineAi,
        headers,
        referenceDate: fallbackDate,
        signal: controller.signal,
        onProgress: (_stage, progress, message) => {
          if (controller.signal.aborted) return;
          setProgressPct(Math.max(4, Math.min(100, Math.round(progress * 100))));
          setProgressMsg(message);
        },
      });

      if (controller.signal.aborted) return;
      if (extracted.entries.length === 0) {
        setPhase('input');
        setErrorMsg(
          'Text was read, but no clear tasks or schedule entries were found. Try cropping closer to the list or paste the text directly.'
        );
        return;
      }
      applyExtractionResult(extracted);
    } catch (err) {
      if (controller.signal.aborted || (err instanceof ScreenshotOcrError && err.code === 'cancelled')) {
        return;
      }
      setPhase('input');
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Could not read that screenshot. Please try another image or paste the text.'
      );
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
    }
  };

  const handleParsePastedText = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = pasteText.trim();
    if (!trimmed) {
      setErrorMsg('Paste a timetable, checklist, workout plan, or task notes first.');
      return;
    }
    setErrorMsg('');
    const extracted = extractTasksFromText(trimmed, {
      referenceDate: fallbackDate,
      processingMode: 'local_offline',
    });
    if (extracted.entries.length === 0) {
      setErrorMsg('No clear task lines were found in that text. Put one task per line and try again.');
      return;
    }
    applyExtractionResult(extracted);
  };

  const updateEntry = (id: string, patch: Partial<ExtractedScreenshotTask>) => {
    setEntries((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        const next: ExtractedScreenshotTask = { ...item, ...patch };
        // Clear uncertainty flags for fields the user explicitly filled or changed
        const nextSources = { ...item.fieldSources };
        if (patch.date !== undefined) nextSources.date = patch.date ? 'explicit' : 'unknown';
        if (patch.startTime !== undefined) nextSources.startTime = patch.startTime ? 'explicit' : 'unknown';
        if (patch.durationMin !== undefined) nextSources.durationMin = patch.durationMin > 0 ? 'explicit' : 'unknown';
        if (patch.category !== undefined) nextSources.category = 'explicit';
        if (patch.recurrence !== undefined) nextSources.recurrence = 'explicit';
        if (patch.priority !== undefined) nextSources.priority = patch.priority ? 'explicit' : 'unknown';
        if (patch.deadline !== undefined) nextSources.deadline = patch.deadline ? 'explicit' : 'unknown';

        const remainingUncertain: string[] = [];
        if (!next.date) remainingUncertain.push('date');
        if (!next.startTime) remainingUncertain.push('startTime');
        if (nextSources.category === 'unknown') remainingUncertain.push('category');

        next.fieldSources = nextSources;
        next.uncertainFields = remainingUncertain;
        next.needsClarification = remainingUncertain.length > 0;
        next.clarificationNote = remainingUncertain.length > 0
          ? remainingUncertain
              .map((f) => (f === 'startTime' ? 'time not visible' : f === 'date' ? 'date not visible' : `confirm ${f}`))
              .join(', ')
          : undefined;
        return next;
      })
    );
  };

  const removeEntry = (id: string) => {
    setEntries((prev) => prev.filter((x) => x.id !== id));
    if (editingId === id) setEditingId(null);
  };

  const toggleAllSelected = (selected: boolean) => {
    setEntries((prev) => prev.map((x) => ({ ...x, selected })));
  };

  const entriesToCreate = useMemo(() => {
    return entries.filter((item) => {
      if (!item.selected || !item.title.trim()) return false;
      const dup = duplicateMap[item.id];
      if (!dup) return true;
      const resolution = dupChoices[item.id] ?? 'skip';
      return resolution === 'keep_both' || resolution === 'edit';
    });
  }, [entries, duplicateMap, dupChoices]);

  const skippedDuplicateCount = useMemo(() => {
    return entries.filter((item) => {
      if (!item.selected) return false;
      const dup = duplicateMap[item.id];
      if (!dup) return false;
      return (dupChoices[item.id] ?? 'skip') === 'skip';
    }).length;
  }, [entries, duplicateMap, dupChoices]);

  const handleAddSelected = () => {
    if (entriesToCreate.length === 0) return;
    let added = 0;
    for (const item of entriesToCreate) {
      const task = buildTaskFromExtractedEntry(item, fallbackDate, enableAlarms);
      onAddTask(task, Boolean(enableAlarms && task.scheduledTime));
      added++;
    }
    setSummary({ added, skippedDuplicates: skippedDuplicateCount });
    setPhase('done');
  };

  if (!open) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[110] bg-black/80 flex items-end sm:items-center justify-center p-2.5 sm:p-4 pt-[max(0.75rem,env(safe-area-inset-top,0px))] pb-[max(0.75rem,env(safe-area-inset-bottom,0px))]"
      role="dialog"
      aria-modal="true"
      aria-label="Import tasks from screenshot"
      onClick={handleClose}
    >
      <div
        className="w-full max-w-2xl max-h-[92vh] rounded-2xl border border-[var(--border)] bg-[var(--surface)] shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-[var(--border)] flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h2 className="font-display text-base font-semibold text-[var(--fg)] leading-tight">
              Screenshot to Tasks
            </h2>
            <p className="text-[11px] text-[var(--muted)] leading-snug mt-0.5">
              Timetables, study plans, to-do lists, workouts, reading, exams &amp; routines.
            </p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close screenshot importer"
            className="min-w-[36px] min-h-[36px] rounded-xl text-[var(--muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-2)] flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 overflow-y-auto flex-1 space-y-3.5 text-xs">
          {phase === 'input' && (
            <>
              {/* Mode switcher: Screenshot vs Paste Text */}
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[var(--surface-2)]/70 border border-[var(--border)]">
                <button
                  type="button"
                  onClick={() => {
                    setInputMode('image');
                    setErrorMsg('');
                  }}
                  className={`min-h-[36px] px-3 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    inputMode === 'image'
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                      : 'text-[var(--muted)] hover:text-[var(--fg)]'
                  }`}
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                  <span>Upload Screenshot</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setInputMode('paste');
                    setErrorMsg('');
                  }}
                  className={`min-h-[36px] px-3 rounded-lg text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                    inputMode === 'paste'
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                      : 'text-[var(--muted)] hover:text-[var(--fg)]'
                  }`}
                >
                  <ClipboardPaste className="w-3.5 h-3.5" />
                  <span>Paste Text</span>
                </button>
              </div>

              {errorMsg && (
                <div className="rounded-xl border border-[var(--gold)]/45 bg-[var(--gold)]/10 p-3 flex items-start gap-2 text-[var(--gold)] leading-relaxed">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {inputMode === 'image' ? (
                <div className="space-y-3">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/jpg,image/png,image/webp"
                    onChange={handleFileChange}
                    className="hidden"
                  />

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full min-h-[124px] rounded-xl border border-dashed border-[var(--accent)]/55 bg-[var(--surface-2)]/40 hover:bg-[var(--surface-2)]/75 p-4 flex flex-col items-center justify-center gap-2 text-center cursor-pointer transition-colors"
                  >
                    <div className="w-10 h-10 rounded-xl bg-[var(--accent)]/15 text-[var(--accent)] flex items-center justify-center">
                      <ImagePlus className="w-5 h-5" />
                    </div>
                    <div className="space-y-0.5">
                      <div className="text-sm font-semibold text-[var(--fg)]">
                        Choose Screenshot from Gallery
                      </div>
                      <div className="text-[11px] text-[var(--muted)]">
                        Supports JPG, PNG, and WebP · portrait or landscape · dark or light mode
                      </div>
                    </div>
                  </button>

                  {/* Privacy & Processing Disclosure */}
                  <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/45 p-3 space-y-2">
                    <div className="flex items-start gap-2">
                      <ShieldCheck className="w-4 h-4 text-[var(--emerald)] shrink-0 mt-0.5" />
                      <div className="space-y-0.5 leading-relaxed">
                        <div className="font-semibold text-[var(--fg)]">
                          On-device &amp; private by default
                        </div>
                        <p className="text-[11px] text-[var(--muted)]">
                          Screenshots are read locally on your device — works offline with no internet or backend required. Images stay in memory only and are cleared right after reading.
                        </p>
                      </div>
                    </div>

                    {canOfferOnlineAi ? (
                      <label className="pt-2 border-t border-[var(--border)] flex items-start gap-2 cursor-pointer text-[11px] text-[var(--muted)] leading-relaxed">
                        <input
                          type="checkbox"
                          checked={allowOnlineAi}
                          onChange={(e) => setAllowOnlineAi(e.target.checked)}
                          className="mt-0.5 accent-[var(--accent)]"
                        />
                        <span>
                          <strong className="text-[var(--fg)]">Optional:</strong> Send this screenshot to the configured online AI server for complex tables (never saved or logged; automatically falls back to local OCR if unavailable).
                        </span>
                      </label>
                    ) : (
                      <div className="pt-2 border-t border-[var(--border)] flex items-center gap-1.5 text-[11px] text-[var(--muted)]">
                        <WifiOff className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {isOnline
                            ? 'Using on-device OCR (no online AI backend configured).'
                            : 'Offline mode — on-device OCR is ready to use.'}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <form onSubmit={handleParsePastedText} className="space-y-2.5">
                  <p className="text-[11px] text-[var(--muted)] leading-relaxed">
                    Paste a college timetable, WhatsApp task list, gym workout, or study plan (one item per line). Parsed 100% offline.
                  </p>
                  <textarea
                    rows={7}
                    value={pasteText}
                    onChange={(e) => setPasteText(e.target.value)}
                    placeholder={`Example:\nMonday\n09:00 - 10:00 Maths Lecture | Room 204\n10:30 - 12:00 DSA Lab\n- Pushups 3x15\n- Read Atomic Habits 30 min\n- Assignment due 15 May`}
                    className="w-full p-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-xs text-[var(--fg)] leading-relaxed focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
                  />
                  <div className="flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={handleClose}
                      className="min-h-[38px] px-4 rounded-xl border border-[var(--border)] text-[var(--muted)] font-medium cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={!pasteText.trim()}
                      className="min-h-[38px] px-4 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] font-semibold disabled:opacity-50 cursor-pointer"
                    >
                      Extract Tasks
                    </button>
                  </div>
                </form>
              )}
            </>
          )}

          {phase === 'processing' && (
            <div className="py-10 px-3 flex flex-col items-center justify-center text-center space-y-4">
              <Loader2 className="w-8 h-8 animate-spin text-[var(--accent)]" />
              <div className="space-y-1 max-w-sm">
                <div className="text-sm font-semibold text-[var(--fg)]">
                  {progressMsg || 'Reading screenshot...'}
                </div>
                <p className="text-[11px] text-[var(--muted)]">
                  First scan on a device may take a few seconds while the offline text reader warms up.
                </p>
              </div>
              <div className="w-full max-w-xs h-2 rounded-full bg-[var(--surface-2)] overflow-hidden">
                <div
                  className="h-full bg-[var(--accent)] transition-all duration-200"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <button
                type="button"
                onClick={handleCancelProcessing}
                className="min-h-[38px] px-4 rounded-xl border border-[var(--border)] text-xs font-medium text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
              >
                Cancel Scan
              </button>
            </div>
          )}

          {phase === 'review' && result && (
            <div className="space-y-3">
              {/* Honest processing source & detected screenshot kind */}
              <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/50 p-3 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-semibold text-[var(--fg)]">
                      Detected: {SCREENSHOT_KIND_LABELS[result.contentKind]}
                    </span>
                    <span className="text-[var(--muted)]">·</span>
                    <span className="text-[var(--muted)]">{entries.length} found</span>
                  </div>
                  <span
                    className={`text-[10.5px] font-medium px-2 py-0.5 rounded-md ${
                      result.processingMode === 'online_ai'
                        ? 'bg-[var(--accent)]/15 text-[var(--accent-text)]'
                        : 'bg-[var(--emerald)]/15 text-[var(--emerald)]'
                    }`}
                  >
                    {result.processingMode === 'online_ai'
                      ? 'Processed with online AI'
                      : result.processingMode === 'local_fallback'
                        ? 'Local OCR fallback'
                        : 'Processed locally on device'}
                  </span>
                </div>
                {result.fallbackReason && (
                  <p className="text-[11px] text-[var(--gold)]">{result.fallbackReason}</p>
                )}
                {result.warnings.map((w, i) => (
                  <p key={i} className="text-[11px] text-[var(--gold)] flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>{w}</span>
                  </p>
                ))}
              </div>

              {/* Bulk selection + default date for entries missing a visible date */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => toggleAllSelected(true)}
                    className="text-[11px] font-medium text-[var(--accent-text)] hover:underline cursor-pointer"
                  >
                    Select all
                  </button>
                  <span className="text-[var(--border)]">|</span>
                  <button
                    type="button"
                    onClick={() => toggleAllSelected(false)}
                    className="text-[11px] font-medium text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
                  >
                    Deselect all
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-2.5 text-[11px]">
                  <label className="flex items-center gap-1.5 text-[var(--muted)]">
                    <span>Missing date →</span>
                    <input
                      type="date"
                      value={fallbackDate}
                      onChange={(e) => setFallbackDate(e.target.value)}
                      className="min-h-[30px] px-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)] text-[var(--fg)] font-mono-num"
                    />
                  </label>
                  <label className="flex items-center gap-1.5 text-[var(--muted)] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={enableAlarms}
                      onChange={(e) => setEnableAlarms(e.target.checked)}
                      className="accent-[var(--accent)]"
                    />
                    <Bell className="w-3 h-3" /> Alarms
                  </label>
                </div>
              </div>

              {/* Extracted Task Cards */}
              <div className="space-y-2">
                {entries.map((entry) => {
                  const meta = CATEGORY_META[entry.category] || CATEGORY_META.general;
                  const dup = duplicateMap[entry.id];
                  const dupChoice = dupChoices[entry.id] ?? 'skip';
                  const isEditing = editingId === entry.id;

                  return (
                    <div
                      key={entry.id}
                      className={`rounded-xl border p-3 space-y-2 transition-colors ${
                        entry.selected
                          ? 'border-[var(--border)] bg-[var(--surface-2)]/35'
                          : 'border-[var(--border)]/60 bg-[var(--surface)] opacity-60'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <input
                          type="checkbox"
                          checked={entry.selected}
                          onChange={(e) => updateEntry(entry.id, { selected: e.target.checked })}
                          aria-label={`Select ${entry.title}`}
                          className="mt-1 accent-[var(--accent)] w-4 h-4 shrink-0 cursor-pointer"
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-start justify-between gap-2">
                            <div className="text-[13px] font-medium text-[var(--fg)] leading-snug break-words">
                              {entry.title}
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                type="button"
                                onClick={() => setEditingId(isEditing ? null : entry.id)}
                                aria-label="Edit task"
                                className="min-w-[30px] min-h-[30px] rounded-lg hover:bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--fg)] flex items-center justify-center cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => removeEntry(entry.id)}
                                aria-label="Remove task"
                                className="min-w-[30px] min-h-[30px] rounded-lg hover:bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--danger)] flex items-center justify-center cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {entry.description && (
                            <p className="text-[11px] text-[var(--muted)] leading-snug">{entry.description}</p>
                          )}

                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[var(--muted)]">
                            <span className="font-medium" style={{ color: meta.color }}>
                              {meta.label}
                            </span>
                            <span className="font-mono-num">
                              {entry.date || 'Date not set'}
                            </span>
                            <span className="font-mono-num">
                              {entry.startTime ? `${entry.startTime}${entry.endTime ? `–${entry.endTime}` : ''}` : 'Flexible time'}
                            </span>
                            {entry.durationMin > 0 && (
                              <span className="font-mono-num">{entry.durationMin}m</span>
                            )}
                            {entry.recurrence !== 'none' && (
                              <span className="capitalize">Repeats: {entry.recurrence}</span>
                            )}
                            {entry.priority && (
                              <span className="capitalize text-[var(--gold)]">Priority: {entry.priority}</span>
                            )}
                          </div>

                          {entry.needsClarification && entry.clarificationNote && !isEditing && (
                            <div className="text-[10.5px] text-[var(--gold)] flex items-center gap-1 pt-0.5">
                              <AlertTriangle className="w-3 h-3 shrink-0" />
                              <span>Needs review: {entry.clarificationNote}</span>
                            </div>
                          )}

                          {/* Duplicate Protection Banner */}
                          {dup && (
                            <div className="mt-1.5 rounded-lg border border-[var(--gold)]/40 bg-[var(--gold)]/10 p-2 space-y-1.5">
                              <div className="text-[11px] text-[var(--gold)] flex items-start gap-1.5 leading-snug">
                                <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                <span>
                                  <strong>{dup.strength === 'exact' ? 'Duplicate found:' : 'Likely duplicate:'}</strong>{' '}
                                  {dup.reason}
                                </span>
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setDupChoices((prev) => ({ ...prev, [entry.id]: 'skip' }))}
                                  className={`min-h-[28px] px-2.5 rounded-md text-[10.5px] font-medium cursor-pointer border ${
                                    dupChoice === 'skip'
                                      ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-transparent'
                                      : 'border-[var(--border)] bg-[var(--surface)] text-[var(--fg)]'
                                  }`}
                                >
                                  Skip Duplicate
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setDupChoices((prev) => ({ ...prev, [entry.id]: 'keep_both' }))}
                                  className={`min-h-[28px] px-2.5 rounded-md text-[10.5px] font-medium cursor-pointer border ${
                                    dupChoice === 'keep_both'
                                      ? 'bg-[var(--accent)] text-[var(--accent-fg)] border-transparent'
                                      : 'border-[var(--border)] bg-[var(--surface)] text-[var(--fg)]'
                                  }`}
                                >
                                  Keep Both
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDupChoices((prev) => ({ ...prev, [entry.id]: 'edit' }));
                                    setEditingId(entry.id);
                                  }}
                                  className="min-h-[28px] px-2.5 rounded-md text-[10.5px] font-medium cursor-pointer border border-[var(--border)] bg-[var(--surface)] text-[var(--fg)]"
                                >
                                  Edit Entry
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Inline Edit Panel */}
                      {isEditing && (
                        <div className="pt-2.5 mt-2 border-t border-[var(--border)] space-y-2">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            <input
                              type="text"
                              value={entry.title}
                              onChange={(e) => updateEntry(entry.id, { title: e.target.value })}
                              aria-label="Edit title"
                              placeholder="Task title"
                              className="min-h-[36px] px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--fg)]"
                            />
                            <OptionSelect<TaskCategory>
                              value={entry.category}
                              title="Task Category"
                              onChange={(cat) => updateEntry(entry.id, { category: cat })}
                              options={(Object.keys(CATEGORY_META) as TaskCategory[]).map((cat) => ({
                                value: cat,
                                label: CATEGORY_META[cat].label,
                              }))}
                              triggerClassName="min-h-[36px] text-xs"
                            />
                          </div>

                          <input
                            type="text"
                            value={entry.description}
                            onChange={(e) => updateEntry(entry.id, { description: e.target.value })}
                            aria-label="Edit description"
                            placeholder="Optional notes, room number, sets/reps..."
                            className="w-full min-h-[34px] px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--fg)]"
                          />

                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            <label className="space-y-0.5 text-[10.5px] text-[var(--muted)]">
                              <span>Date</span>
                              <input
                                type="date"
                                value={entry.date}
                                onChange={(e) => updateEntry(entry.id, { date: e.target.value })}
                                className="w-full min-h-[34px] px-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--fg)] font-mono-num"
                              />
                            </label>
                            <label className="space-y-0.5 text-[10.5px] text-[var(--muted)]">
                              <span>Start time</span>
                              <input
                                type="time"
                                value={entry.startTime}
                                onChange={(e) => updateEntry(entry.id, { startTime: e.target.value })}
                                className="w-full min-h-[34px] px-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--fg)] font-mono-num"
                              />
                            </label>
                            <label className="space-y-0.5 text-[10.5px] text-[var(--muted)]">
                              <span>Duration (min)</span>
                              <input
                                type="number"
                                min="0"
                                max="720"
                                value={entry.durationMin || ''}
                                placeholder="Optional"
                                onChange={(e) =>
                                  updateEntry(entry.id, {
                                    durationMin: Math.max(0, Math.min(720, parseInt(e.target.value, 10) || 0)),
                                  })
                                }
                                className="w-full min-h-[34px] px-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--fg)] font-mono-num"
                              />
                            </label>
                            <OptionSelect<NonNullable<TaskItem['recurrence']>>
                              label="Recurrence"
                              value={entry.recurrence}
                              title="Recurrence"
                              onChange={(val) => updateEntry(entry.id, { recurrence: val })}
                              options={[
                                { value: 'none', label: 'One-time' },
                                { value: 'daily', label: 'Daily' },
                                { value: 'weekdays', label: 'Weekdays' },
                                { value: 'weekly', label: 'Weekly' },
                              ]}
                              triggerClassName="min-h-[34px] text-xs"
                            />
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <OptionSelect<string>
                              label="Priority (optional)"
                              value={entry.priority || ''}
                              title="Priority"
                              onChange={(val) =>
                                updateEntry(entry.id, { priority: val as TaskPriorityLevel | '' })
                              }
                              options={[
                                { value: '', label: 'Not set' },
                                { value: 'low', label: 'Low' },
                                { value: 'medium', label: 'Medium' },
                                { value: 'high', label: 'High' },
                              ]}
                              triggerClassName="min-h-[34px] text-xs"
                            />
                            <label className="space-y-0.5 text-[10.5px] text-[var(--muted)]">
                              <span>Deadline (optional)</span>
                              <input
                                type="date"
                                value={entry.deadline}
                                onChange={(e) => updateEntry(entry.id, { deadline: e.target.value })}
                                className="w-full min-h-[34px] px-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--fg)] font-mono-num"
                              />
                            </label>
                          </div>

                          <div className="flex justify-end">
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="min-h-[32px] px-3 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-[11px] font-semibold flex items-center gap-1 cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" /> Done Editing
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {phase === 'done' && (
            <div className="py-8 px-3 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-[var(--emerald)]/15 text-[var(--emerald)] flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <h3 className="font-display text-lg font-semibold text-[var(--fg)]">
                  Added {summary.added} task{summary.added === 1 ? '' : 's'}
                </h3>
                <p className="text-xs text-[var(--muted)] max-w-sm mx-auto leading-relaxed">
                  {summary.skippedDuplicates > 0
                    ? `Skipped ${summary.skippedDuplicates} duplicate entr${summary.skippedDuplicates === 1 ? 'y' : 'ies'}. `
                    : ''}
                  You can find them now in <strong className="text-[var(--fg)]">Tasks</strong> and <strong className="text-[var(--fg)]">Plan</strong>.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                {onOpenTasksView && sourceLabel !== 'Tasks' && (
                  <button
                    type="button"
                    onClick={() => {
                      handleClose();
                      onOpenTasksView();
                    }}
                    className="min-h-[40px] px-4 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>Open Tasks</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={resetToInput}
                  className="min-h-[40px] px-4 rounded-xl border border-[var(--border)] text-xs font-medium text-[var(--fg)] cursor-pointer"
                >
                  Scan Another
                </button>
                <button
                  type="button"
                  onClick={handleClose}
                  className="min-h-[40px] px-4 rounded-xl bg-[var(--surface-2)] text-xs font-medium text-[var(--fg)] cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Sticky Footer during Review */}
        {phase === 'review' && (
          <div className="px-4 py-3 border-t border-[var(--border)] bg-[var(--surface)] flex flex-wrap items-center justify-between gap-2 shrink-0">
            <button
              type="button"
              onClick={resetToInput}
              className="min-h-[40px] px-3.5 rounded-xl border border-[var(--border)] text-xs font-medium text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
            >
              Cancel
            </button>
            <div className="flex items-center gap-2">
              {skippedDuplicateCount > 0 && (
                <span className="text-[11px] text-[var(--gold)]">
                  Skipping {skippedDuplicateCount} dup{skippedDuplicateCount === 1 ? '' : 's'}
                </span>
              )}
              <button
                type="button"
                disabled={entriesToCreate.length === 0}
                onClick={handleAddSelected}
                className="min-h-[40px] px-4 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold disabled:opacity-50 cursor-pointer"
              >
                Add Selected Tasks ({entriesToCreate.length})
              </button>
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body
  );
};
