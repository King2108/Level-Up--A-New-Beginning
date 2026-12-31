import React, { useState } from 'react';
import { Minus, Share2, Trash2, X } from 'lucide-react';
import type { CalisthenicsLog } from '../../types/levelup';
import { OptionSelect } from '../OptionSelect';

const PUSHUP_VARIATIONS = ['Standard', 'Diamond', 'Decline', 'Wide-Grip', 'Archer', 'Incline'];
const PULLUP_VARIATIONS = ['Standard Overhand', 'Chin-Up', 'Neutral Grip', 'Wide-Grip', 'Commando'];

interface CalisthenicsRepTrackerPanelProps {
  calEx: 'pushup' | 'pullup';
  calVar: string;
  calisthenicsLogs: CalisthenicsLog[];
  pushupTodayTotal: number;
  pullupTodayTotal: number;
  pushupBestSet: number;
  pullupBestSet: number;
  weightUnit: 'kg' | 'lb';
  toDisplayWeight: (kg: number) => number;
  onChangeEx: (next: 'pushup' | 'pullup') => void;
  onChangeVar: (next: string) => void;
  onLogSets: (
    sets: number[],
    loadType: 'bodyweight' | 'weighted' | 'assisted',
    rawLoad: number
  ) => void;
  onDeleteLog?: (id: string) => void;
  onOpenCardStudio: (kind: 'pushups' | 'pullups', payload: unknown) => void;
  onClose?: () => void;
}

export const CalisthenicsRepTrackerPanel: React.FC<CalisthenicsRepTrackerPanelProps> = ({
  calEx,
  calVar,
  calisthenicsLogs,
  pushupTodayTotal,
  pullupTodayTotal,
  pushupBestSet,
  pullupBestSet,
  weightUnit,
  toDisplayWeight,
  onChangeEx,
  onChangeVar,
  onLogSets,
  onDeleteLog,
  onOpenCardStudio,
  onClose,
}) => {
  const [calLoadType, setCalLoadType] = useState<'bodyweight' | 'weighted' | 'assisted'>(
    'bodyweight'
  );
  const [calLoadInput, setCalLoadInput] = useState('');
  const [calLiveCount, setCalLiveCount] = useState(0);
  const [calQueuedSets, setCalQueuedSets] = useState<number[]>([]);
  const [calRepsInput, setCalRepsInput] = useState('20, 20, 15');

  const submitSets = (setsOverride?: number[]) => {
    const sets =
      setsOverride ||
      calRepsInput
        .split(/[,\s]+/)
        .map((n) => parseInt(n.trim(), 10))
        .filter((n) => Number.isFinite(n) && n > 0 && n <= 500);
    if (sets.length === 0) return;
    const rawLoad = parseFloat(calLoadInput) || 0;
    onLogSets(sets, calLoadType, rawLoad);
    setCalQueuedSets([]);
    setCalLiveCount(0);
  };

  return (
    <div className="rounded-2xl border border-orange-500/40 bg-[var(--surface)] p-3.5 sm:p-4 space-y-3">
      <div className="flex items-start justify-between gap-2.5">
        <div>
          <h3 className="font-display text-base font-semibold text-[var(--fg)]">
            Push-Up &amp; Pull-Up Rep Tracker
          </h3>
          <p className="text-xs text-[var(--muted)]">
            All variations, rep history, best sets, and card sharing live right inside Exercises.
          </p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close rep tracker"
            className="min-w-[32px] min-h-[32px] rounded-xl hover:bg-[var(--surface-2)] text-[var(--muted)] flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Totals */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/35 p-3 space-y-0.5">
          <div className="text-xs text-[var(--muted)]">Push-Ups Today</div>
          <div className="font-mono-num text-2xl font-semibold text-[var(--accent-2)]">
            {pushupTodayTotal}
          </div>
          <div className="text-[11px] text-[var(--muted)]">Best set: {pushupBestSet} reps</div>
        </div>
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/35 p-3 space-y-0.5">
          <div className="text-xs text-[var(--muted)]">Pull-Ups Today</div>
          <div className="font-mono-num text-2xl font-semibold text-[var(--gold)]">
            {pullupTodayTotal}
          </div>
          <div className="text-[11px] text-[var(--muted)]">Best set: {pullupBestSet} reps</div>
        </div>
      </div>

      {/* Movement Toggle */}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => {
            onChangeEx('pushup');
            onChangeVar('Standard');
          }}
          className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold cursor-pointer ${
            calEx === 'pushup'
              ? 'bg-orange-500 text-white'
              : 'bg-[var(--surface-2)] text-[var(--muted)]'
          }`}
        >
          Push-Ups
        </button>
        <button
          type="button"
          onClick={() => {
            onChangeEx('pullup');
            onChangeVar('Standard Overhand');
          }}
          className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold cursor-pointer ${
            calEx === 'pullup'
              ? 'bg-orange-500 text-white'
              : 'bg-[var(--surface-2)] text-[var(--muted)]'
          }`}
        >
          Pull-Ups / Chin-Ups
        </button>
      </div>

      {/* Variation & Load */}
      <div className="flex flex-wrap items-end gap-2.5">
        <OptionSelect
          label="Variation"
          fitContent
          value={calVar}
          onChange={onChangeVar}
          options={(calEx === 'pushup' ? PUSHUP_VARIATIONS : PULLUP_VARIATIONS).map((v) => ({
            value: v,
            label: v,
          }))}
          className="text-xs"
          triggerClassName="min-h-[36px] min-w-[130px] text-xs"
        />
        <OptionSelect<'bodyweight' | 'weighted' | 'assisted'>
          label="Load"
          fitContent
          value={calLoadType}
          onChange={setCalLoadType}
          options={[
            { value: 'bodyweight', label: 'Bodyweight' },
            { value: 'weighted', label: 'Weighted (+)' },
            { value: 'assisted', label: 'Assisted (-)' },
          ]}
          className="text-xs"
          triggerClassName="min-h-[36px] min-w-[116px] text-xs"
        />
        {calLoadType !== 'bodyweight' && (
          <label className="space-y-1">
            <span className="text-[var(--muted)] block text-xs">Extra ({weightUnit})</span>
            <input
              type="number"
              min="0"
              value={calLoadInput}
              onChange={(e) => setCalLoadInput(e.target.value)}
              placeholder={weightUnit}
              className="w-24 min-h-[36px] px-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-xs font-mono-num text-[var(--fg)] text-center"
            />
          </label>
        )}
      </div>

      {/* Interactive Live Rep Counter */}
      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/40 p-3.5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[var(--fg)]">Quick Set Rep Counter</span>
          {calQueuedSets.length > 0 && (
            <span className="text-xs font-mono-num text-orange-400">
              Queued: {calQueuedSets.join(' · ')} ({calQueuedSets.reduce((a, b) => a + b, 0)} reps)
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setCalLiveCount((c) => Math.max(0, c - 1))}
            aria-label="Subtract 1 rep"
            className="min-w-[42px] min-h-[42px] rounded-xl bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center cursor-pointer"
          >
            <Minus className="w-4 h-4" />
          </button>
          <div className="min-w-[60px] text-center font-mono-num text-2xl font-semibold text-[var(--fg)]">
            {calLiveCount}
          </div>
          {[1, 5, 10].map((inc) => (
            <button
              key={inc}
              type="button"
              onClick={() => setCalLiveCount((c) => c + inc)}
              className="min-h-[42px] px-3 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs font-mono-num font-semibold cursor-pointer"
            >
              +{inc}
            </button>
          ))}
          <button
            type="button"
            disabled={calLiveCount <= 0}
            onClick={() => {
              if (calLiveCount <= 0) return;
              setCalQueuedSets((q) => [...q, calLiveCount]);
              setCalLiveCount(0);
            }}
            className="min-h-[42px] px-3.5 rounded-xl bg-orange-500/20 border border-orange-500/40 text-orange-400 text-xs font-semibold cursor-pointer disabled:opacity-40 ml-auto"
          >
            Queue Set
          </button>
        </div>

        {calQueuedSets.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => submitSets(calQueuedSets)}
              className="min-h-[38px] px-4 rounded-xl bg-orange-500 text-white text-xs font-semibold cursor-pointer"
            >
              Save Queued Sets ({calQueuedSets.reduce((a, b) => a + b, 0)} reps)
            </button>
            <button
              type="button"
              onClick={() => setCalQueuedSets([])}
              className="min-h-[38px] px-3 rounded-xl border border-[var(--border)] text-xs text-[var(--muted)] cursor-pointer"
            >
              Clear Queue
            </button>
          </div>
        )}
      </div>

      {/* Direct Multi-Set Text Entry */}
      <div className="space-y-1.5">
        <label className="text-xs text-[var(--muted)]">
          Or enter sets directly (comma-separated, e.g. 25, 25, 20)
        </label>
        <div className="flex gap-2">
          <input
            type="text"
            value={calRepsInput}
            onChange={(e) => setCalRepsInput(e.target.value)}
            className="flex-1 min-h-[42px] px-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 font-mono-num text-sm text-[var(--fg)]"
          />
          <button
            type="button"
            onClick={() => submitSets()}
            className="min-h-[42px] px-4 rounded-xl bg-orange-500 text-white text-xs font-semibold cursor-pointer shrink-0"
          >
            Log Sets
          </button>
        </div>
      </div>

      {(pushupTodayTotal > 0 || pullupTodayTotal > 0) && (
        <button
          type="button"
          onClick={() =>
            onOpenCardStudio(calEx === 'pushup' ? 'pushups' : 'pullups', {
              total: calEx === 'pushup' ? pushupTodayTotal : pullupTodayTotal,
              bestSet: calEx === 'pushup' ? pushupBestSet : pullupBestSet,
            })
          }
          className="min-h-[40px] px-4 rounded-xl bg-[var(--accent-soft)] text-xs font-medium text-[var(--fg)] inline-flex items-center gap-2 cursor-pointer"
        >
          <Share2 className="w-4 h-4 text-[var(--accent)]" />
          Generate {calEx === 'pushup' ? 'Push-Up' : 'Pull-Up'} Card
        </button>
      )}

      {/* Historical Logs */}
      <div className="pt-2 border-t border-[var(--border)] space-y-2">
        <h4 className="text-xs font-semibold text-[var(--fg)]">
          Recent History ({calisthenicsLogs.length} saved logs)
        </h4>
        {calisthenicsLogs.length === 0 ? (
          <p className="text-xs text-[var(--muted)]">No push-up or pull-up sets logged yet.</p>
        ) : (
          <div className="divide-y divide-[var(--border)] max-h-56 overflow-y-auto">
            {[...calisthenicsLogs]
              .reverse()
              .slice(0, 15)
              .map((l) => (
                <div
                  key={l.id}
                  className="py-2 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-medium text-[var(--fg)] capitalize">{l.exercise}s</span>
                    <span className="text-[var(--muted)]">
                      {' '}
                      · {l.variation} · {l.loadType}
                      {l.loadKg > 0 ? ` (${toDisplayWeight(l.loadKg)}${weightUnit})` : ''} ·{' '}
                      {l.date}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono-num text-[var(--fg)]">
                      {l.sets.join(' + ')} = {l.sets.reduce((a, b) => a + b, 0)}
                    </span>
                    {onDeleteLog && (
                      <button
                        type="button"
                        onClick={() => onDeleteLog(l.id)}
                        aria-label="Delete log"
                        className="min-w-[30px] min-h-[30px] rounded-lg hover:bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--danger)] flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
          </div>
        )}
      </div>
    </div>
  );
};
