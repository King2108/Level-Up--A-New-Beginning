import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Plus, Trash2 } from 'lucide-react';
import type { AttendanceRecord, AttendanceStatus } from '../types/levelup';
import { computeAttendanceSummary } from '../lib/attendance';
import { todayISO } from '../lib/storage';

interface AttendancePanelProps {
  records: AttendanceRecord[];
  targetPct: number;
  knownSubjects: string[];
  onSetTargetPct: (pct: number) => void;
  onLogAttendance: (entry: {
    subject: string;
    date: string;
    time?: string;
    status: AttendanceStatus;
    note?: string;
  }) => void;
  onDeleteRecord: (recordId: string) => void;
}

const TARGET_PRESETS = [65, 70, 75, 80, 85];

function statusColor(status: 'safe' | 'borderline' | 'warning' | 'danger' | 'no_data'): string {
  if (status === 'safe') return 'var(--emerald)';
  if (status === 'borderline' || status === 'warning') return 'var(--gold)';
  if (status === 'danger') return 'var(--danger)';
  return 'var(--muted)';
}

function statusBadgeLabel(
  status: 'safe' | 'borderline' | 'warning' | 'danger' | 'no_data',
  canSkip: number,
  mustAttend: number
): string {
  if (status === 'no_data') return 'No held classes';
  if (status === 'safe') return `Safe to skip ${canSkip}`;
  if (status === 'borderline') return 'On target · 0 skips left';
  if (!Number.isFinite(mustAttend)) return '100% no longer reachable';
  return `Attend next ${mustAttend}`;
}

export const AttendancePanel: React.FC<AttendancePanelProps> = ({
  records,
  targetPct,
  knownSubjects,
  onSetTargetPct,
  onLogAttendance,
  onDeleteRecord,
}) => {
  const [subject, setSubject] = useState('');
  const [date, setDate] = useState(todayISO());
  const [status, setStatus] = useState<AttendanceStatus>('present');
  const [historyOpen, setHistoryOpen] = useState(false);

  const summary = useMemo(
    () => computeAttendanceSummary(records, targetPct),
    [records, targetPct]
  );

  const subjectSuggestions = useMemo(() => {
    const set = new Set<string>();
    for (const s of knownSubjects) {
      if (s.trim()) set.add(s.trim());
    }
    for (const s of summary.subjects) {
      if (s.subject.trim()) set.add(s.subject.trim());
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [knownSubjects, summary.subjects]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = subject.trim();
    if (!clean) return;
    onLogAttendance({ subject: clean, date, status });
    setSubject('');
  };

  return (
    <div className="space-y-3">
      {/* Overall Summary Card */}
      <div className="rounded-xl lu-plate p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold">Attendance</h3>
          </div>
          <div className="flex items-center gap-1 rounded-lg bg-[var(--surface-2)]/70 p-0.5">
            {TARGET_PRESETS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => onSetTargetPct(preset)}
                className={`min-h-[28px] px-2 rounded-md text-[11px] font-mono-num font-medium cursor-pointer transition-colors ${
                  targetPct === preset
                    ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                    : 'text-[var(--muted)] hover:text-[var(--fg)]'
                }`}
              >
                {preset}%
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div
              className="font-mono-num text-3xl font-bold leading-none"
              style={{ color: statusColor(summary.status) }}
            >
              {summary.totalHeld === 0 ? '—' : `${summary.percentage.toFixed(1)}%`}
            </div>
            <div className="text-xs font-mono-num text-[var(--muted)] mt-1">
              {summary.present}P · {summary.absent}A · {summary.cancelled}C · Target {summary.targetPct}%
            </div>
          </div>
          <div
            className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-[var(--surface-2)]/80"
            style={{ color: statusColor(summary.status) }}
          >
            {statusBadgeLabel(summary.status, summary.canSkip, summary.mustAttend)}
          </div>
        </div>

        <div className="relative w-full h-2 rounded-full bg-[var(--surface-2)] overflow-hidden">
          <div
            className="h-full transition-all"
            style={{
              width: `${summary.totalHeld === 0 ? 0 : Math.min(100, summary.percentage)}%`,
              backgroundColor: statusColor(summary.status),
            }}
          />
          <div
            className="absolute top-0 bottom-0 w-0.5 bg-[var(--fg)]/60"
            style={{ left: `${Math.min(99, summary.targetPct)}%` }}
            aria-hidden="true"
          />
        </div>
      </div>

      {/* Quick Manual Log */}
      <form onSubmit={handleSubmit} className="rounded-xl lu-plate p-3.5 sm:p-4 space-y-2.5">
        <div className="text-xs font-semibold text-[var(--fg)]">Quick Log</div>
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
          <input
            type="text"
            list="attendance-subjects"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Subject name"
            className="sm:col-span-5 min-h-[38px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-sm text-[var(--fg)]"
          />
          <datalist id="attendance-subjects">
            {subjectSuggestions.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="sm:col-span-3 min-h-[38px] px-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 font-mono-num text-xs text-[var(--fg)]"
          />
          <div className="sm:col-span-2 grid grid-cols-3 gap-1">
            {([
              { id: 'present', label: 'P', title: 'Present', active: 'bg-[var(--emerald)] text-black' },
              { id: 'absent', label: 'A', title: 'Absent', active: 'bg-[var(--danger)] text-white' },
              { id: 'cancelled', label: 'C', title: 'Cancelled', active: 'bg-[var(--gold)] text-black' },
            ] as const).map((opt) => (
              <button
                key={opt.id}
                type="button"
                title={opt.title}
                onClick={() => setStatus(opt.id)}
                className={`min-h-[38px] rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                  status === opt.id
                    ? opt.active
                    : 'border border-[var(--border)] bg-[var(--surface-2)]/60 text-[var(--muted)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <button
            type="submit"
            disabled={!subject.trim()}
            className="sm:col-span-2 min-h-[38px] px-3 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold flex items-center justify-center gap-1 disabled:opacity-50 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Log
          </button>
        </div>
      </form>

      {/* Per-Subject Breakdown */}
      {summary.subjects.length === 0 ? (
        <div className="rounded-xl lu-plate p-5 text-center text-xs text-[var(--muted)]">
          No classes logged yet. Tap P / A / C on any lecture in Tasks or add one above.
        </div>
      ) : (
        <div className="space-y-2">
          {summary.subjects.map((sub) => (
            <div key={sub.subjectKey} className="rounded-xl lu-plate p-3.5 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[var(--fg)] truncate">{sub.subject}</div>
                  <div className="text-xs font-mono-num text-[var(--muted)]">
                    {sub.present}/{sub.totalHeld} held
                    {sub.cancelled > 0 ? ` · ${sub.cancelled} cancelled` : ''}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div
                    className="font-mono-num text-sm font-bold"
                    style={{ color: statusColor(sub.status) }}
                  >
                    {sub.totalHeld === 0 ? '—' : `${sub.percentage.toFixed(1)}%`}
                  </div>
                  <div className="text-[11px] font-medium" style={{ color: statusColor(sub.status) }}>
                    {statusBadgeLabel(sub.status, sub.canSkip, sub.mustAttend)}
                  </div>
                </div>
              </div>
              <div className="relative w-full h-1.5 rounded-full bg-[var(--surface-2)] overflow-hidden">
                <div
                  className="h-full transition-all"
                  style={{
                    width: `${sub.totalHeld === 0 ? 0 : Math.min(100, sub.percentage)}%`,
                    backgroundColor: statusColor(sub.status),
                  }}
                />
                <div
                  className="absolute top-0 bottom-0 w-0.5 bg-[var(--fg)]/50"
                  style={{ left: `${Math.min(99, summary.targetPct)}%` }}
                  aria-hidden="true"
                />
              </div>
              <div className="flex items-center justify-end gap-1.5">
                {(['present', 'absent', 'cancelled'] as AttendanceStatus[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => onLogAttendance({ subject: sub.subject, date: todayISO(), status: st })}
                    className="min-h-[30px] px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/60 text-[11px] font-medium text-[var(--fg)] hover:border-[var(--accent)] cursor-pointer"
                  >
                    + {st === 'present' ? 'P' : st === 'absent' ? 'A' : 'C'}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Collapsible History */}
      {records.length > 0 && (
        <div className="rounded-xl lu-plate overflow-hidden">
          <button
            type="button"
            onClick={() => setHistoryOpen((v) => !v)}
            className="w-full px-3.5 py-2.5 flex items-center justify-between text-xs font-medium text-[var(--fg)] cursor-pointer hover:bg-[var(--surface-2)]/40"
          >
            <span>Recent Logs ({records.length})</span>
            {historyOpen ? <ChevronUp className="w-4 h-4 text-[var(--muted)]" /> : <ChevronDown className="w-4 h-4 text-[var(--muted)]" />}
          </button>
          {historyOpen && (
            <div className="divide-y divide-[var(--border)] border-t border-[var(--border)] max-h-72 overflow-y-auto">
              {records.slice(0, 60).map((r) => (
                <div key={r.id} className="px-3.5 py-2 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <div className="font-medium text-[var(--fg)] truncate">{r.subject}</div>
                    <div className="font-mono-num text-[var(--muted)]">
                      {r.date}
                      {r.time ? ` · ${r.time}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className="font-bold uppercase text-[10px] px-1.5 py-0.5 rounded bg-[var(--surface-2)]"
                      style={{
                        color:
                          r.status === 'present'
                            ? 'var(--emerald)'
                            : r.status === 'absent'
                            ? 'var(--danger)'
                            : 'var(--gold)',
                      }}
                    >
                      {r.status}
                    </span>
                    <button
                      type="button"
                      onClick={() => onDeleteRecord(r.id)}
                      aria-label="Delete attendance record"
                      className="p-1 text-[var(--muted)] hover:text-[var(--danger)] cursor-pointer"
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
  );
};
