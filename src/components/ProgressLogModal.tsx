import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Award,
  Camera,
  Edit3,
  History,
  Link2,
  Loader2,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type { LevelUpState, ProgressLogEntry } from '../types/levelup';
import {
  parseProgressLocally,
  SUGGESTED_PROGRESS_CATEGORIES,
  type ParsedProgressResult,
} from '../lib/progressParser';
import { makeId, todayISO } from '../lib/storage';
import { apiUrl, hasConfiguredApiBase } from '../lib/api';
import { buildAIRequestHeaders } from '../lib/aiJobs';
import { auth } from '../lib/firebase';
import type { CardSeed } from './ActivityCardStudio';
import { OptionSelect } from './OptionSelect';

interface ProgressLogModalProps {
  state: LevelUpState;
  isOnline: boolean;
  onSaveEntry: (entry: ProgressLogEntry, newCustomCategory?: string) => void;
  onDeleteEntry: (id: string) => void;
  onOpenCardStudio: (seed: CardSeed) => void;
  onClose: () => void;
}

function nowHHMM(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

async function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 760;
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
          reject(new Error('Canvas unavailable'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.72));
      };
      img.onerror = () => reject(new Error('Invalid image'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Read failed'));
    reader.readAsDataURL(file);
  });
}

export function buildCardSeedFromProgress(entry: ProgressLogEntry): CardSeed {
  const metrics: { key: string; label: string; value: string; enabled: boolean }[] = [];
  if (entry.quantity && entry.quantity > 0) {
    metrics.push({
      key: 'qty',
      label: entry.unit ? entry.unit.toUpperCase() : 'Quantity',
      value: `${entry.quantity}${entry.unit ? ` ${entry.unit}` : ''}`,
      enabled: true,
    });
  }
  if (entry.sets && entry.sets > 0) {
    metrics.push({ key: 'sets', label: 'Sets', value: String(entry.sets), enabled: true });
  }
  if (entry.durationMin && entry.durationMin > 0) {
    const h = Math.floor(entry.durationMin / 60);
    const m = entry.durationMin % 60;
    metrics.push({
      key: 'dur',
      label: 'Duration',
      value: h > 0 ? `${h}h ${m}m` : `${m}m`,
      enabled: true,
    });
  }
  if (entry.pages && entry.pages > 0 && entry.unit !== 'pages') {
    metrics.push({ key: 'pages', label: 'Pages', value: String(entry.pages), enabled: true });
  }
  if (entry.subjectOrBook) {
    metrics.push({ key: 'subject', label: 'Focus', value: entry.subjectOrBook, enabled: true });
  }
  if (entry.category) {
    metrics.push({ key: 'cat', label: 'Category', value: entry.category, enabled: true });
  }
  if (metrics.length === 0) {
    metrics.push({ key: 'date', label: 'Logged Date', value: entry.date, enabled: true });
  }

  return {
    template: entry.isAchievement ? 'achievement' : 'progress',
    title: entry.activityName || entry.rawText.slice(0, 60),
    subtitle: entry.rawText !== entry.activityName ? entry.rawText : entry.notes || 'Spontaneous progress log',
    metrics,
    sourceKind: 'progress',
    sourceId: entry.id,
    achievementTitle: entry.achievementTitle || (entry.isAchievement ? entry.activityName : undefined),
    photoDataUrl: entry.photoDataUrl,
    dateLabel: new Date(`${entry.date}T12:00:00`).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }),
  };
}

export const ProgressLogModal: React.FC<ProgressLogModalProps> = ({
  state,
  isOnline,
  onSaveEntry,
  onDeleteEntry,
  onOpenCardStudio,
  onClose,
}) => {
  const [tab, setTab] = useState<'log' | 'history'>('log');
  const [editingId, setEditingId] = useState<string | null>(null);

  // Free-form entry fields (only rawText is required — zero forced dropdowns/categories)
  const [rawText, setRawText] = useState('');
  const [activityName, setActivityName] = useState('');
  const [category, setCategory] = useState('');
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState('');
  const [sets, setSets] = useState('');
  const [durationMin, setDurationMin] = useState('');
  const [subjectOrBook, setSubjectOrBook] = useState('');
  const [pages, setPages] = useState('');
  const [date, setDate] = useState(todayISO());
  const [time, setTime] = useState(nowHHMM());
  const [notes, setNotes] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(undefined);
  const [isAchievement, setIsAchievement] = useState(false);
  const [achievementTitle, setAchievementTitle] = useState('');
  const [linkedTaskId, setLinkedTaskId] = useState('');
  const [showDetails, setShowDetails] = useState(false);

  const [analyzing, setAnalyzing] = useState(false);
  const [aiStatus, setAiStatus] = useState('');
  const [aiParsed, setAiParsed] = useState(false);
  const [feedback, setFeedback] = useState('');
  const [photoError, setPhotoError] = useState('');

  // History filtering
  const [searchQuery, setSearchQuery] = useState('');
  const [catFilter, setCatFilter] = useState('__all__');

  const progressLogs = state.progressLogs || [];
  const customCategories = state.customProgressCategories || [];

  const allCategories = useMemo(() => {
    return Array.from(new Set([...SUGGESTED_PROGRESS_CATEGORIES, ...customCategories]));
  }, [customCategories]);

  const resetForm = () => {
    setEditingId(null);
    setRawText('');
    setActivityName('');
    setCategory('');
    setQuantity('');
    setUnit('');
    setSets('');
    setDurationMin('');
    setSubjectOrBook('');
    setPages('');
    setDate(todayISO());
    setTime(nowHHMM());
    setNotes('');
    setPhotoDataUrl(undefined);
    setIsAchievement(false);
    setAchievementTitle('');
    setLinkedTaskId('');
    setAiStatus('');
    setAiParsed(false);
    setPhotoError('');
    setShowDetails(false);
  };

  const applyParsedResult = (parsed: ParsedProgressResult, sourceLabel: string) => {
    if (parsed.activityName) setActivityName(parsed.activityName);
    if (parsed.categorySuggestion) setCategory(parsed.categorySuggestion);
    if (parsed.quantity > 0) setQuantity(String(parsed.quantity));
    if (parsed.unit) setUnit(parsed.unit);
    if (parsed.sets > 0) setSets(String(parsed.sets));
    if (parsed.durationMin > 0) setDurationMin(String(parsed.durationMin));
    if (parsed.subjectOrBook) setSubjectOrBook(parsed.subjectOrBook);
    if (parsed.pages > 0) setPages(String(parsed.pages));
    if (parsed.isAchievement) {
      setIsAchievement(true);
      if (parsed.achievementTitle) setAchievementTitle(parsed.achievementTitle);
    }
    setShowDetails(true);
    setAiParsed(!parsed.offlineFallback);
    setAiStatus(
      `${sourceLabel}${parsed.note ? ` — ${parsed.note}` : ' — review or edit any detail before saving.'}`
    );
  };

  const handleAnalyze = async () => {
    const trimmed = rawText.trim();
    if (!trimmed) return;
    setFeedback('');

    // Apply local structured extraction instantly (0ms) so the form is editable right away
    applyParsedResult(parseProgressLocally(trimmed), 'Parsed instantly');

    if (!isOnline || !hasConfiguredApiBase()) {
      setAnalyzing(false);
      return;
    }

    setAnalyzing(true);
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 3000);
    try {
      const headers = await buildAIRequestHeaders(auth.currentUser);
      const res = await fetch(apiUrl('/api/ai/parse-progress'), {
        method: 'POST',
        headers,
        body: JSON.stringify({
          text: trimmed,
          existingCategories: customCategories,
        }),
        signal: controller.signal,
      });
      if (res.ok && !controller.signal.aborted) {
        const data = (await res.json()) as ParsedProgressResult;
        applyParsedResult(data, 'Refined with AI (original entry preserved)');
      }
    } catch {
      // Instant local parse is already active — no interruption needed
    } finally {
      window.clearTimeout(timeoutId);
      setAnalyzing(false);
    }
  };

  const handlePhotoSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoError('');
    try {
      const compressed = await compressImageToDataUrl(file);
      setPhotoDataUrl(compressed);
    } catch {
      setPhotoError('Could not load that image. Try a JPG or PNG.');
    }
  };

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = rawText.trim() || activityName.trim();
    if (!raw) {
      setFeedback('Type anything you accomplished first — no category or details required.');
      return;
    }

    const nowIso = new Date().toISOString();
    const trimmedCategory = category.trim();
    const isNewCustom =
      trimmedCategory.length > 0 &&
      !allCategories.some((c) => c.toLowerCase() === trimmedCategory.toLowerCase());

    const existing = editingId ? progressLogs.find((p) => p.id === editingId) : undefined;
    const entry: ProgressLogEntry = {
      id: editingId || makeId('prg'),
      rawText: raw,
      activityName: activityName.trim() || raw.slice(0, 68),
      category: trimmedCategory || undefined,
      quantity: quantity.trim() !== '' && Number(quantity) > 0 ? Number(quantity) : undefined,
      unit: unit.trim() || undefined,
      sets: sets.trim() !== '' && Number(sets) > 0 ? Math.round(Number(sets)) : undefined,
      durationMin: durationMin.trim() !== '' && Number(durationMin) > 0 ? Math.round(Number(durationMin)) : undefined,
      subjectOrBook: subjectOrBook.trim() || undefined,
      pages: pages.trim() !== '' && Number(pages) > 0 ? Math.round(Number(pages)) : undefined,
      date: date || todayISO(),
      time: time || undefined,
      notes: notes.trim() || undefined,
      photoDataUrl,
      isAchievement: isAchievement || undefined,
      achievementTitle: isAchievement ? achievementTitle.trim() || activityName.trim() || raw.slice(0, 50) : undefined,
      linkedTaskId: linkedTaskId || undefined,
      aiParsed,
      createdAt: existing?.createdAt || nowIso,
      updatedAt: nowIso,
    };

    onSaveEntry(entry, isNewCustom ? trimmedCategory : undefined);
    setFeedback(editingId ? 'Progress entry updated.' : 'Progress logged independently — your tasks were not changed.');
    resetForm();
    setTab('history');
  };

  const startEdit = (entry: ProgressLogEntry) => {
    setEditingId(entry.id);
    setRawText(entry.rawText);
    setActivityName(entry.activityName);
    setCategory(entry.category || '');
    setQuantity(entry.quantity ? String(entry.quantity) : '');
    setUnit(entry.unit || '');
    setSets(entry.sets ? String(entry.sets) : '');
    setDurationMin(entry.durationMin ? String(entry.durationMin) : '');
    setSubjectOrBook(entry.subjectOrBook || '');
    setPages(entry.pages ? String(entry.pages) : '');
    setDate(entry.date);
    setTime(entry.time || '');
    setNotes(entry.notes || '');
    setPhotoDataUrl(entry.photoDataUrl);
    setIsAchievement(Boolean(entry.isAchievement));
    setAchievementTitle(entry.achievementTitle || '');
    setLinkedTaskId(entry.linkedTaskId || '');
    setAiParsed(Boolean(entry.aiParsed));
    setShowDetails(true);
    setAiStatus('Editing saved entry — original text is preserved.');
    setFeedback('');
    setTab('log');
  };

  const filteredHistory = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...progressLogs]
      .filter((entry) => {
        if (catFilter === '__uncategorised__' && entry.category) return false;
        if (catFilter === '__achievements__' && !entry.isAchievement) return false;
        if (
          catFilter !== '__all__' &&
          catFilter !== '__uncategorised__' &&
          catFilter !== '__achievements__' &&
          (entry.category || '').toLowerCase() !== catFilter.toLowerCase()
        ) {
          return false;
        }
        if (!q) return true;
        return (
          entry.rawText.toLowerCase().includes(q) ||
          entry.activityName.toLowerCase().includes(q) ||
          (entry.category || '').toLowerCase().includes(q) ||
          (entry.subjectOrBook || '').toLowerCase().includes(q) ||
          (entry.notes || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }, [progressLogs, searchQuery, catFilter]);

  const usedCategories = useMemo(() => {
    return Array.from(
      new Set(progressLogs.map((p) => p.category).filter((c): c is string => Boolean(c && c.trim())))
    );
  }, [progressLogs]);

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [onClose]);

  return createPortal(
    <div
      className="fixed inset-0 z-[70] bg-black/75 flex items-end sm:items-center justify-center px-0 sm:px-4 pt-[max(0.75rem,env(safe-area-inset-top,0px))] pb-[env(safe-area-inset-bottom,0px)] sm:pb-4"
      role="dialog"
      aria-modal="true"
      aria-label="Free-Form Progress Logger"
      onClick={onClose}
    >
      <div
        className="isolate w-full sm:max-w-2xl max-h-[88vh] flex flex-col rounded-t-2xl sm:rounded-2xl lu-plate-elevated overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-[var(--border)] flex items-center justify-between gap-2.5 shrink-0">
          <div>
            <h2 className="font-display text-base sm:text-lg font-semibold text-[var(--fg)]">Log Progress</h2>
            <p className="text-xs text-[var(--muted)]">
              Record anything you accomplished in your own words — no categories required.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close progress logger"
            className="min-w-[36px] min-h-[36px] rounded-xl hover:bg-[var(--surface-2)] flex items-center justify-center text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="px-4 pt-2.5 flex gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setTab('log')}
            className={`min-h-[34px] px-3.5 rounded-xl text-xs font-medium flex items-center gap-1.5 cursor-pointer ${
              tab === 'log'
                ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                : 'bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--fg)]'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{editingId ? 'Edit Entry' : 'New Entry'}</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('history')}
            className={`min-h-[34px] px-3.5 rounded-xl text-xs font-medium flex items-center gap-1.5 cursor-pointer ${
              tab === 'history'
                ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                : 'bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--fg)]'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>History ({progressLogs.length})</span>
          </button>
        </div>

        {/* Body */}
        <div className="p-3.5 sm:p-4 overflow-y-auto flex-1 space-y-3">
          {feedback && (
            <div className="rounded-xl border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-3.5 py-2.5 text-xs text-[var(--fg)]">
              {feedback}
            </div>
          )}

          {tab === 'log' ? (
            <form onSubmit={handleSave} className="space-y-4">
              <div className="space-y-2">
                <label className="block text-xs font-medium text-[var(--fg)]">
                  What did you accomplish?
                </label>
                <textarea
                  rows={3}
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  placeholder='e.g. "I just did 73 push-ups in 4 sets", "Read 35 pages of Atomic Habits", "Helped my parents", or anything completely new...'
                  className="w-full rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/60 p-3.5 text-sm text-[var(--fg)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)] resize-none"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={analyzing || !rawText.trim()}
                    onClick={handleAnalyze}
                    className="min-h-[38px] px-4 rounded-xl border border-[var(--accent)]/50 bg-[var(--accent-soft)] text-xs font-medium text-[var(--fg)] flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                  >
                    {analyzing ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Sparkles className="w-3.5 h-3.5 text-[var(--accent-2)]" />
                    )}
                    <span>{analyzing ? 'Understanding…' : 'Understand with AI (optional)'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowDetails((s) => !s)}
                    className="text-xs text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
                  >
                    {showDetails ? 'Hide optional details' : 'Add optional details'}
                  </button>
                </div>
                {aiStatus && <p className="text-xs text-[var(--accent-2)]">{aiStatus}</p>}
              </div>

              {showDetails && (
                <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/40 p-3 sm:p-3.5 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <label className="block space-y-1 text-xs">
                      <span className="text-[var(--muted)]">Activity name (optional)</span>
                      <input
                        type="text"
                        value={activityName}
                        onChange={(e) => setActivityName(e.target.value)}
                        placeholder="Defaults to your text"
                        className="w-full min-h-[38px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--fg)]"
                      />
                    </label>
                    <label className="block space-y-1 text-xs">
                      <span className="text-[var(--muted)]">Category (optional — or type your own)</span>
                      <input
                        type="text"
                        value={category}
                        onChange={(e) => setCategory(e.target.value)}
                        placeholder="Leave empty for uncategorised"
                        className="w-full min-h-[38px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--fg)]"
                      />
                    </label>
                  </div>

                  {/* Optional expandable suggested chips */}
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setCategory('')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] cursor-pointer ${
                        category === ''
                          ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                          : 'bg-[var(--surface)] text-[var(--muted)] border border-[var(--border)]'
                      }`}
                    >
                      Uncategorised
                    </button>
                    {allCategories.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategory(cat)}
                        className={`px-2.5 py-1 rounded-lg text-[11px] cursor-pointer ${
                          category.toLowerCase() === cat.toLowerCase()
                            ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                            : 'bg-[var(--surface)] text-[var(--muted)] border border-[var(--border)]'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-end gap-2.5">
                    <label className="block space-y-1 text-xs">
                      <span className="text-[var(--muted)] block">Qty</span>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        value={quantity}
                        onChange={(e) => setQuantity(e.target.value)}
                        placeholder="73"
                        className="w-20 min-h-[34px] px-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] font-mono-num text-center text-xs text-[var(--fg)]"
                      />
                    </label>
                    <label className="block space-y-1 text-xs flex-1 min-w-[110px]">
                      <span className="text-[var(--muted)] block">Unit</span>
                      <input
                        type="text"
                        value={unit}
                        onChange={(e) => setUnit(e.target.value)}
                        placeholder="reps, km, pages"
                        className="w-full min-h-[34px] px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--fg)]"
                      />
                    </label>
                    <label className="block space-y-1 text-xs">
                      <span className="text-[var(--muted)] block">Sets</span>
                      <input
                        type="number"
                        min="0"
                        value={sets}
                        onChange={(e) => setSets(e.target.value)}
                        placeholder="4"
                        className="w-16 min-h-[34px] px-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] font-mono-num text-center text-xs text-[var(--fg)]"
                      />
                    </label>
                    <label className="block space-y-1 text-xs">
                      <span className="text-[var(--muted)] block">Duration (min)</span>
                      <input
                        type="number"
                        min="0"
                        value={durationMin}
                        onChange={(e) => setDurationMin(e.target.value)}
                        placeholder="40"
                        className="w-20 min-h-[34px] px-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] font-mono-num text-center text-xs text-[var(--fg)]"
                      />
                    </label>
                  </div>

                  <div className="flex flex-wrap items-end gap-2.5">
                    <label className="block space-y-1 text-xs flex-1 min-w-[180px]">
                      <span className="text-[var(--muted)] block">Subject / Book / Focus (optional)</span>
                      <input
                        type="text"
                        value={subjectOrBook}
                        onChange={(e) => setSubjectOrBook(e.target.value)}
                        placeholder="e.g. Atomic Habits or Engineering Math"
                        className="w-full min-h-[34px] px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--fg)]"
                      />
                    </label>
                    <label className="block space-y-1 text-xs">
                      <span className="text-[var(--muted)] block">Pages</span>
                      <input
                        type="number"
                        min="0"
                        value={pages}
                        onChange={(e) => setPages(e.target.value)}
                        placeholder="35"
                        className="w-20 min-h-[34px] px-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] font-mono-num text-center text-xs text-[var(--fg)]"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <label className="block space-y-1 text-xs">
                      <span className="text-[var(--muted)]">Date</span>
                      <input
                        type="date"
                        value={date}
                        onChange={(e) => setDate(e.target.value)}
                        className="w-full min-h-[38px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--fg)]"
                      />
                    </label>
                    <label className="block space-y-1 text-xs">
                      <span className="text-[var(--muted)]">Time</span>
                      <input
                        type="time"
                        value={time}
                        onChange={(e) => setTime(e.target.value)}
                        className="w-full min-h-[38px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--fg)]"
                      />
                    </label>
                  </div>

                  <label className="block space-y-1 text-xs">
                    <span className="text-[var(--muted)]">Notes (optional)</span>
                    <textarea
                      rows={2}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="How it went, key takeaway, or context..."
                      className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2.5 text-xs text-[var(--fg)] resize-none"
                    />
                  </label>

                  {/* Achievement Flag */}
                  <div className="space-y-2">
                    <label className="flex items-center gap-2 text-xs text-[var(--fg)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isAchievement}
                        onChange={(e) => setIsAchievement(e.target.checked)}
                        className="accent-[var(--gold)]"
                      />
                      <Award className="w-3.5 h-3.5 text-[var(--gold)]" />
                      <span>Mark as a personal achievement or milestone</span>
                    </label>
                    {isAchievement && (
                      <input
                        type="text"
                        value={achievementTitle}
                        onChange={(e) => setAchievementTitle(e.target.value)}
                        placeholder="Optional custom achievement title"
                        className="w-full min-h-[38px] px-3 rounded-xl border border-[var(--gold)]/40 bg-[var(--surface)] text-xs text-[var(--fg)]"
                      />
                    )}
                  </div>

                  {/* Optional photo & optional read-only task link */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
                    <div className="space-y-1.5">
                      <span className="text-xs text-[var(--muted)] flex items-center gap-1.5">
                        <Camera className="w-3.5 h-3.5" /> Photo (optional)
                      </span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handlePhotoSelect}
                        className="text-[11px] text-[var(--muted)] max-w-full"
                      />
                      {photoError && <p className="text-[11px] text-[var(--danger)]">{photoError}</p>}
                      {photoDataUrl && (
                        <div className="relative inline-block">
                          <img
                            src={photoDataUrl}
                            alt="Progress attachment"
                            className="h-16 w-auto rounded-lg border border-[var(--border)] object-cover"
                          />
                          <button
                            type="button"
                            onClick={() => setPhotoDataUrl(undefined)}
                            aria-label="Remove photo"
                            className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-black/80 text-white flex items-center justify-center cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="block space-y-1 text-xs">
                      <span className="text-[var(--muted)] flex items-center gap-1.5">
                        <Link2 className="w-3.5 h-3.5" /> Link to existing task (optional)
                      </span>
                      <OptionSelect
                        title="Link to Existing Task"
                        value={linkedTaskId}
                        options={[
                          { value: '', label: 'None — keep fully independent' },
                          ...state.tasks.slice(0, 40).map((t) => ({
                            value: t.id,
                            label: `${t.title} (${t.scheduledDate})`,
                          })),
                        ]}
                        onChange={(val) => setLinkedTaskId(val)}
                        triggerClassName="min-h-[38px] rounded-xl bg-[var(--surface)] text-xs"
                      />
                      <span className="text-[10px] text-[var(--muted)] block">
                        Reference only — never creates or auto-completes tasks.
                      </span>
                    </div>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                {editingId && (
                  <button
                    type="button"
                    onClick={resetForm}
                    className="min-h-[38px] px-3.5 rounded-xl bg-[var(--surface-2)] text-xs text-[var(--muted)] cursor-pointer"
                  >
                    Cancel edit
                  </button>
                )}
                <button
                  type="submit"
                  className="min-h-[38px] px-5 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] font-semibold text-sm font-medium cursor-pointer"
                >
                  {editingId ? 'Save Changes' : 'Save Progress'}
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-4">
              {/* History search & optional category filter */}
              <div className="flex flex-col sm:flex-row gap-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-[var(--muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search your logged progress..."
                    className="w-full min-h-[38px] pl-9 pr-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-xs text-[var(--fg)]"
                  />
                </div>
                <OptionSelect
                  title="Filter by Category"
                  value={catFilter}
                  options={[
                    { value: '__all__', label: `All entries (${progressLogs.length})` },
                    { value: '__uncategorised__', label: 'Uncategorised' },
                    { value: '__achievements__', label: 'Achievements' },
                    ...usedCategories.map((c) => ({ value: c, label: c })),
                  ]}
                  onChange={(val) => setCatFilter(val)}
                  className="sm:w-52 shrink-0 text-xs"
                  triggerClassName="min-h-[38px] rounded-xl bg-[var(--surface)] text-xs"
                />
              </div>

              {filteredHistory.length === 0 ? (
                <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/30 p-8 text-center space-y-2">
                  <p className="text-sm font-medium text-[var(--fg)]">No progress entries yet</p>
                  <p className="text-xs text-[var(--muted)]">
                    Switch to New Entry and type anything you accomplished in your own words.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {filteredHistory.map((entry) => (
                    <div
                      key={entry.id}
                      className="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/35 p-3.5 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-[var(--fg)]">
                              {entry.activityName}
                            </span>
                            {entry.category ? (
                              <span className="text-[11px] text-[var(--accent-2)]">
                                {entry.category}
                              </span>
                            ) : (
                              <span className="text-[11px] text-[var(--muted)]">Uncategorised</span>
                            )}
                            {entry.isAchievement && (
                              <Award className="w-3.5 h-3.5 text-[var(--gold)]" aria-label="Achievement" />
                            )}
                          </div>
                          {entry.rawText !== entry.activityName && (
                            <p className="text-xs text-[var(--fg)]/85">{entry.rawText}</p>
                          )}
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-[var(--muted)] font-mono-num">
                            <span>
                              {entry.date}
                              {entry.time ? ` · ${entry.time}` : ''}
                            </span>
                            {entry.quantity ? (
                              <span>
                                · {entry.quantity} {entry.unit || ''}
                              </span>
                            ) : null}
                            {entry.sets ? <span>· {entry.sets} sets</span> : null}
                            {entry.durationMin ? <span>· {entry.durationMin}m</span> : null}
                            {entry.subjectOrBook ? <span>· {entry.subjectOrBook}</span> : null}
                          </div>
                          {entry.notes && (
                            <p className="text-xs text-[var(--muted)] italic">{entry.notes}</p>
                          )}
                        </div>
                        {entry.photoDataUrl && (
                          <img
                            src={entry.photoDataUrl}
                            alt={entry.activityName}
                            className="w-14 h-14 rounded-xl border border-[var(--border)] object-cover shrink-0"
                          />
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-end gap-1.5 pt-1 border-t border-[var(--border)]/60">
                        <button
                          type="button"
                          onClick={() => onOpenCardStudio(buildCardSeedFromProgress(entry))}
                          className="min-h-[34px] px-3 rounded-lg bg-[var(--accent-soft)] text-[11px] font-medium text-[var(--fg)] cursor-pointer"
                        >
                          Create Card
                        </button>
                        <button
                          type="button"
                          onClick={() => startEdit(entry)}
                          className="min-h-[34px] px-2.5 rounded-lg bg-[var(--surface)] text-[11px] text-[var(--muted)] hover:text-[var(--fg)] flex items-center gap-1 cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3" /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteEntry(entry.id)}
                          aria-label="Delete progress entry"
                          className="min-w-[34px] min-h-[34px] rounded-lg bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--danger)] flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
