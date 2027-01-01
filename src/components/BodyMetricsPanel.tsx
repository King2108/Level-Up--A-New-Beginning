import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Pencil, Plus, Trash2, X } from 'lucide-react';
import type { BodyMeasurementEntry } from '../types/levelup';
import {
  buildBodyMeasurementEntry,
  computeBodyMeasurementSummary,
  formatBodyWeight,
  kgToDisplayWeight,
  sortBodyMeasurementsDesc,
} from '../lib/bodyMeasurements';
import { makeId, todayISO } from '../lib/storage';

interface BodyMetricsPanelProps {
  entries: BodyMeasurementEntry[];
  weightUnit: 'kg' | 'lb';
  onSaveEntry: (entry: BodyMeasurementEntry) => void;
  onDeleteEntry: (entryId: string) => void;
}

function formatDelta(delta: number | undefined, unit: string): string | null {
  if (delta === undefined || !Number.isFinite(delta)) return null;
  if (delta === 0) return `0.0 ${unit}`;
  return `${delta > 0 ? '+' : ''}${delta.toFixed(1)} ${unit}`;
}

export const BodyMetricsPanel: React.FC<BodyMetricsPanelProps> = ({
  entries,
  weightUnit,
  onSaveEntry,
  onDeleteEntry,
}) => {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [date, setDate] = useState(todayISO());
  const [weight, setWeight] = useState('');
  const [bodyFatPct, setBodyFatPct] = useState('');
  const [waistCm, setWaistCm] = useState('');
  const [chestCm, setChestCm] = useState('');
  const [hipsCm, setHipsCm] = useState('');
  const [armsCm, setArmsCm] = useState('');
  const [thighsCm, setThighsCm] = useState('');
  const [note, setNote] = useState('');
  const [showMeasurements, setShowMeasurements] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const sortedEntries = useMemo(() => sortBodyMeasurementsDesc(entries), [entries]);
  const summary = useMemo(() => computeBodyMeasurementSummary(sortedEntries), [sortedEntries]);

  const resetForm = () => {
    setEditingId(null);
    setDate(todayISO());
    setWeight('');
    setBodyFatPct('');
    setWaistCm('');
    setChestCm('');
    setHipsCm('');
    setArmsCm('');
    setThighsCm('');
    setNote('');
    setError('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    const result = buildBodyMeasurementEntry(
      {
        id: editingId || undefined,
        date,
        weight,
        bodyFatPct,
        waistCm,
        chestCm,
        hipsCm,
        armsCm,
        thighsCm,
        note,
      },
      weightUnit,
      makeId
    );
    if (result.error || !result.entry) {
      setError(result.error || 'Could not save entry.');
      return;
    }
    const existing = editingId ? sortedEntries.find((item) => item.id === editingId) : undefined;
    const saved: BodyMeasurementEntry = existing
      ? { ...result.entry, createdAt: existing.createdAt }
      : result.entry;
    onSaveEntry(saved);
    setNotice(editingId ? 'Entry updated.' : 'Entry saved locally.');
    resetForm();
  };

  const startEdit = (entry: BodyMeasurementEntry) => {
    setEditingId(entry.id);
    setDate(entry.date);
    setWeight(
      entry.weightKg !== undefined ? String(kgToDisplayWeight(entry.weightKg, weightUnit)) : ''
    );
    setBodyFatPct(entry.bodyFatPct !== undefined ? String(entry.bodyFatPct) : '');
    setWaistCm(entry.waistCm !== undefined ? String(entry.waistCm) : '');
    setChestCm(entry.chestCm !== undefined ? String(entry.chestCm) : '');
    setHipsCm(entry.hipsCm !== undefined ? String(entry.hipsCm) : '');
    setArmsCm(entry.armsCm !== undefined ? String(entry.armsCm) : '');
    setThighsCm(entry.thighsCm !== undefined ? String(entry.thighsCm) : '');
    setNote(entry.note || '');
    setShowMeasurements(
      entry.bodyFatPct !== undefined ||
        entry.waistCm !== undefined ||
        entry.chestCm !== undefined ||
        entry.hipsCm !== undefined ||
        entry.armsCm !== undefined ||
        entry.thighsCm !== undefined
    );
    setError('');
    setNotice('');
  };

  // Build crisp inline SVG sparkline when at least 2 weight readings exist
  const chart = useMemo(() => {
    const pts = summary.weightSeriesAsc.map((p) => ({
      date: p.date,
      val: kgToDisplayWeight(p.weightKg, weightUnit),
    }));
    if (pts.length < 2) return null;
    const min = Math.min(...pts.map((p) => p.val));
    const max = Math.max(...pts.map((p) => p.val));
    const span = Math.max(max - min, 0.5);
    const padX = 10;
    const padY = 12;
    const width = 320;
    const height = 96;
    const coords = pts.map((p, idx) => {
      const x = padX + (idx / (pts.length - 1)) * (width - padX * 2);
      const y = height - padY - ((p.val - min) / span) * (height - padY * 2);
      return { x, y, ...p };
    });
    const polyline = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
    return { coords, polyline, min, max, width, height, firstDate: pts[0].date, lastDate: pts[pts.length - 1].date };
  }, [summary.weightSeriesAsc, weightUnit]);

  const weightDeltaDisplay =
    summary.weightDeltaKg !== undefined
      ? formatDelta(
          weightUnit === 'lb'
            ? Math.round(summary.weightDeltaKg * 2.20462 * 10) / 10
            : summary.weightDeltaKg,
          weightUnit
        )
      : null;
  const waistDeltaDisplay = formatDelta(summary.waistDeltaCm, 'cm');

  return (
    <div className="space-y-3">
      {/* Compact Summary Strip */}
      <div className="grid grid-cols-3 gap-2">
        <div className="lu-plate rounded-xl p-3 space-y-0.5 min-w-0">
          <div className="text-[11px] text-[var(--muted)]">Weight</div>
          <div className="font-mono-num text-sm sm:text-base font-bold text-[var(--fg)] truncate">
            {formatBodyWeight(summary.latestWeightKg, weightUnit)}
          </div>
          {weightDeltaDisplay && (
            <div className="text-[11px] font-mono-num text-[var(--accent-text)] truncate">
              {weightDeltaDisplay}
            </div>
          )}
        </div>
        <div className="lu-plate rounded-xl p-3 space-y-0.5 min-w-0">
          <div className="text-[11px] text-[var(--muted)]">Waist</div>
          <div className="font-mono-num text-sm sm:text-base font-bold text-[var(--fg)] truncate">
            {summary.latestWaistCm !== undefined ? `${summary.latestWaistCm.toFixed(1)} cm` : '—'}
          </div>
          {waistDeltaDisplay && (
            <div className="text-[11px] font-mono-num text-[var(--accent-text)] truncate">
              {waistDeltaDisplay}
            </div>
          )}
        </div>
        <div className="lu-plate rounded-xl p-3 space-y-0.5 min-w-0">
          <div className="text-[11px] text-[var(--muted)]">Logs</div>
          <div className="font-mono-num text-sm sm:text-base font-bold text-[var(--fg)]">
            {summary.totalEntries}
          </div>
          {summary.latestWeightDate && (
            <div className="text-[11px] font-mono-num text-[var(--muted)] truncate">
              {summary.latestWeightDate.slice(5)}
            </div>
          )}
        </div>
      </div>

      {/* Inline Weight Trend Chart */}
      {chart && (
        <div className="lu-plate rounded-xl p-3.5 space-y-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-medium text-[var(--fg)]">Weight Trend</span>
            <span className="font-mono-num text-[11px] text-[var(--muted)]">
              {chart.min.toFixed(1)}–{chart.max.toFixed(1)} {weightUnit}
            </span>
          </div>
          <svg
            viewBox={`0 0 ${chart.width} ${chart.height}`}
            className="w-full h-24 overflow-visible"
            role="img"
            aria-label="Body weight trend line"
          >
            <line
              x1="10"
              y1={chart.height - 12}
              x2={chart.width - 10}
              y2={chart.height - 12}
              stroke="var(--border)"
              strokeWidth="1"
            />
            <polyline
              fill="none"
              stroke="var(--accent)"
              strokeWidth="2.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              points={chart.polyline}
            />
            {chart.coords.map((c, idx) => (
              <circle
                key={`${c.date}-${idx}`}
                cx={c.x}
                cy={c.y}
                r={idx === chart.coords.length - 1 ? 4 : 2.5}
                fill={idx === chart.coords.length - 1 ? 'var(--accent)' : 'var(--fg)'}
              />
            ))}
          </svg>
          <div className="flex items-center justify-between text-[10px] font-mono-num text-[var(--muted)]">
            <span>{chart.firstDate}</span>
            <span>{chart.lastDate}</span>
          </div>
        </div>
      )}

      {/* Log Form */}
      <form onSubmit={handleSubmit} className="lu-plate rounded-xl p-3.5 sm:p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-sm font-semibold text-[var(--fg)]">
            {editingId ? 'Edit Measurement' : 'Log Measurement'}
          </h2>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs text-[var(--muted)] hover:text-[var(--fg)] flex items-center gap-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" /> Cancel
            </button>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <label className="space-y-1 text-xs">
            <span className="text-[var(--muted)]">Date</span>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full min-h-[38px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/70 text-xs text-[var(--fg)] font-mono-num"
            />
          </label>
          <label className="space-y-1 text-xs">
            <span className="text-[var(--muted)]">Weight ({weightUnit})</span>
            <input
              type="number"
              inputMode="decimal"
              step="0.1"
              value={weight}
              onChange={(e) => setWeight(e.target.value)}
              placeholder={weightUnit === 'lb' ? 'e.g. 160.0' : 'e.g. 72.5'}
              className="w-full min-h-[38px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/70 text-xs text-[var(--fg)] font-mono-num"
            />
          </label>
        </div>

        <button
          type="button"
          onClick={() => setShowMeasurements((v) => !v)}
          className="w-full min-h-[34px] px-3 rounded-lg bg-[var(--surface-2)]/60 border border-[var(--border)] text-xs text-[var(--muted)] hover:text-[var(--fg)] flex items-center justify-between cursor-pointer"
        >
          <span>Optional measurements (cm / %)</span>
          {showMeasurements ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>

        {showMeasurements && (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            <label className="space-y-1 text-xs">
              <span className="text-[var(--muted)]">Waist (cm)</span>
              <input
                type="number"
                inputMode="decimal"
                step="0.1"
                value={waistCm}
                onChange={(e) => setWaistCm(e.target.value)}
                placeholder="80.0"
                className="w-full min-h-[36px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/70 text-xs text-[var(--fg)] font-mono-num"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-[var(--muted)]">Chest (cm)</span>
              <input
                type="number"
                inputMode="decimal"
                step="0.1"
                value={chestCm}
                onChange={(e) => setChestCm(e.target.value)}
                placeholder="98.0"
                className="w-full min-h-[36px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/70 text-xs text-[var(--fg)] font-mono-num"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-[var(--muted)]">Hips (cm)</span>
              <input
                type="number"
                inputMode="decimal"
                step="0.1"
                value={hipsCm}
                onChange={(e) => setHipsCm(e.target.value)}
                placeholder="95.0"
                className="w-full min-h-[36px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/70 text-xs text-[var(--fg)] font-mono-num"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-[var(--muted)]">Arms (cm)</span>
              <input
                type="number"
                inputMode="decimal"
                step="0.1"
                value={armsCm}
                onChange={(e) => setArmsCm(e.target.value)}
                placeholder="34.0"
                className="w-full min-h-[36px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/70 text-xs text-[var(--fg)] font-mono-num"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-[var(--muted)]">Thighs (cm)</span>
              <input
                type="number"
                inputMode="decimal"
                step="0.1"
                value={thighsCm}
                onChange={(e) => setThighsCm(e.target.value)}
                placeholder="55.0"
                className="w-full min-h-[36px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/70 text-xs text-[var(--fg)] font-mono-num"
              />
            </label>
            <label className="space-y-1 text-xs">
              <span className="text-[var(--muted)]">Body Fat (%)</span>
              <input
                type="number"
                inputMode="decimal"
                step="0.1"
                value={bodyFatPct}
                onChange={(e) => setBodyFatPct(e.target.value)}
                placeholder="16.0"
                className="w-full min-h-[36px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/70 text-xs text-[var(--fg)] font-mono-num"
              />
            </label>
          </div>
        )}

        <input
          type="text"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={160}
          placeholder="Short note (optional, e.g. morning fasted)"
          className="w-full min-h-[36px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/70 text-xs text-[var(--fg)]"
        />

        {error && <p className="text-xs text-[var(--danger)]">{error}</p>}
        {notice && !error && <p className="text-xs text-[var(--emerald)]">{notice}</p>}

        <button
          type="submit"
          className="w-full min-h-[40px] rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{editingId ? 'Update Entry' : 'Save Entry'}</span>
        </button>
      </form>

      {/* History List */}
      <div className="lu-plate rounded-xl p-3.5 sm:p-4 space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-sm font-semibold text-[var(--fg)]">History</h2>
          <span className="text-[11px] font-mono-num text-[var(--muted)]">
            {sortedEntries.length} saved
          </span>
        </div>

        {sortedEntries.length === 0 ? (
          <p className="text-xs text-[var(--muted)] py-4 text-center">
            No entries yet. Log your first weight or measurement above.
          </p>
        ) : (
          <div className="space-y-2">
            {sortedEntries.map((entry) => {
              const parts: string[] = [];
              if (entry.bodyFatPct !== undefined) parts.push(`${entry.bodyFatPct.toFixed(1)}% BF`);
              if (entry.waistCm !== undefined) parts.push(`Waist ${entry.waistCm.toFixed(1)}cm`);
              if (entry.chestCm !== undefined) parts.push(`Chest ${entry.chestCm.toFixed(1)}cm`);
              if (entry.hipsCm !== undefined) parts.push(`Hips ${entry.hipsCm.toFixed(1)}cm`);
              if (entry.armsCm !== undefined) parts.push(`Arms ${entry.armsCm.toFixed(1)}cm`);
              if (entry.thighsCm !== undefined) parts.push(`Thighs ${entry.thighsCm.toFixed(1)}cm`);

              return (
                <div
                  key={entry.id}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/40 px-3 py-2.5 flex items-start justify-between gap-2"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono-num text-xs text-[var(--muted)]">{entry.date}</span>
                      {entry.weightKg !== undefined && (
                        <span className="font-mono-num text-sm font-semibold text-[var(--fg)]">
                          {formatBodyWeight(entry.weightKg, weightUnit)}
                        </span>
                      )}
                    </div>
                    {parts.length > 0 && (
                      <div className="text-[11px] text-[var(--muted)] leading-snug">
                        {parts.join(' · ')}
                      </div>
                    )}
                    {entry.note && (
                      <div className="text-[11px] text-[var(--fg)]/80 leading-snug break-words">
                        {entry.note}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEdit(entry)}
                      aria-label={`Edit entry ${entry.date}`}
                      className="min-w-[32px] min-h-[32px] rounded-lg bg-[var(--surface)] border border-[var(--border)] text-[var(--muted)] hover:text-[var(--fg)] flex items-center justify-center cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (editingId === entry.id) resetForm();
                        onDeleteEntry(entry.id);
                      }}
                      aria-label={`Delete entry ${entry.date}`}
                      className="min-w-[32px] min-h-[32px] rounded-lg bg-[var(--surface)] border border-[var(--border)] text-[var(--muted)] hover:text-[var(--danger)] flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
