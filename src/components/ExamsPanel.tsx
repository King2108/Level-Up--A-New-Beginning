import React, { useMemo, useState } from 'react';
import { CalendarPlus, CheckCircle2, Minus, Pencil, Plus, Trash2, X } from 'lucide-react';
import type { ExamDeadline, ExamDeadlineKind } from '../types/levelup';
import { sortExamDeadlines, type ExamPaceStatus } from '../lib/examDeadlines';
import { makeId, todayISO } from '../lib/storage';
import { OptionSelect } from './OptionSelect';

interface ExamsPanelProps {
  exams: ExamDeadline[];
  onSaveExam: (exam: ExamDeadline) => void;
  onDeleteExam: (examId: string) => void;
  onScheduleStudyToday: (exam: ExamDeadline) => void;
}

const KIND_OPTIONS: Array<{ value: ExamDeadlineKind; label: string }> = [
  { value: 'exam', label: 'Exam' },
  { value: 'gate', label: 'GATE' },
  { value: 'assignment', label: 'Assignment' },
  { value: 'project', label: 'Project' },
];

function countdownColor(status: ExamPaceStatus): string {
  if (status === 'completed') return 'var(--emerald)';
  if (status === 'overdue' || status === 'today' || status === 'urgent') return 'var(--danger)';
  if (status === 'soon') return 'var(--gold)';
  return 'var(--accent-text)';
}

function countdownLabel(daysRemaining: number, status: ExamPaceStatus): string {
  if (status === 'completed') return 'Done';
  if (daysRemaining < 0) return `${Math.abs(daysRemaining)}d overdue`;
  if (daysRemaining === 0) return 'Today';
  if (daysRemaining === 1) return 'Tomorrow';
  return `${daysRemaining}d left`;
}

export const ExamsPanel: React.FC<ExamsPanelProps> = ({
  exams,
  onSaveExam,
  onDeleteExam,
  onScheduleStudyToday,
}) => {
  const todayKey = todayISO();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<ExamDeadlineKind>('exam');
  const [examDate, setExamDate] = useState(todayKey);
  const [totalUnits, setTotalUnits] = useState('10');
  const [unitLabel, setUnitLabel] = useState('chapters');

  const sorted = useMemo(() => sortExamDeadlines(exams, todayKey), [exams, todayKey]);

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setKind('exam');
    setExamDate(todayKey);
    setTotalUnits('10');
    setUnitLabel('chapters');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    if (!cleanTitle || !examDate) return;
    const nowIso = new Date().toISOString();
    const existing = editingId ? exams.find((x) => x.id === editingId) : undefined;
    const safeTotal = Math.max(1, Math.min(500, parseInt(totalUnits, 10) || 1));
    const safeDone = existing ? Math.min(existing.completedUnits, safeTotal) : 0;

    onSaveExam({
      id: existing ? existing.id : makeId('exm'),
      title: cleanTitle,
      kind,
      examDate,
      totalUnits: safeTotal,
      completedUnits: safeDone,
      unitLabel: unitLabel.trim() || 'units',
      createdAt: existing ? existing.createdAt : nowIso,
      updatedAt: nowIso,
    });
    resetForm();
  };

  const startEdit = (exam: ExamDeadline) => {
    setEditingId(exam.id);
    setTitle(exam.title);
    setKind(exam.kind);
    setExamDate(exam.examDate);
    setTotalUnits(String(exam.totalUnits));
    setUnitLabel(exam.unitLabel);
  };

  const adjustUnits = (exam: ExamDeadline, delta: number) => {
    const nextDone = Math.max(0, Math.min(exam.totalUnits, exam.completedUnits + delta));
    if (nextDone === exam.completedUnits) return;
    onSaveExam({
      ...exam,
      completedUnits: nextDone,
      updatedAt: new Date().toISOString(),
    });
  };

  return (
    <div className="space-y-3">
      {/* Add / Edit Exam or Deadline */}
      <form onSubmit={handleSubmit} className="rounded-xl lu-plate p-3.5 sm:p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">
            {editingId ? 'Edit Deadline' : 'Add Exam or Deadline'}
          </h3>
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
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Exam, GATE subject, or assignment"
            className="sm:col-span-5 min-h-[38px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-sm text-[var(--fg)]"
          />
          <div className="sm:col-span-3">
            <OptionSelect<ExamDeadlineKind>
              value={kind}
              title="Deadline Type"
              onChange={setKind}
              options={KIND_OPTIONS}
              triggerClassName="min-h-[38px] px-3 rounded-xl bg-[var(--surface-2)]/60 text-xs"
            />
          </div>
          <input
            type="date"
            value={examDate}
            onChange={(e) => setExamDate(e.target.value)}
            className="sm:col-span-4 min-h-[38px] px-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 font-mono-num text-xs text-[var(--fg)]"
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <input
              type="number"
              min="1"
              max="500"
              value={totalUnits}
              onChange={(e) => setTotalUnits(e.target.value)}
              aria-label="Total units"
              className="w-20 min-h-[36px] px-2.5 text-center rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 font-mono-num text-xs text-[var(--fg)]"
            />
            <input
              type="text"
              value={unitLabel}
              onChange={(e) => setUnitLabel(e.target.value)}
              placeholder="chapters / topics"
              className="w-32 min-h-[36px] px-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-xs text-[var(--fg)]"
            />
          </div>
          <button
            type="submit"
            disabled={!title.trim()}
            className="min-h-[36px] px-4 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            {editingId ? 'Save Changes' : 'Add Deadline'}
          </button>
        </div>
      </form>

      {/* Countdown List */}
      {sorted.length === 0 ? (
        <div className="rounded-xl lu-plate p-5 text-center text-xs text-[var(--muted)]">
          No exams or deadlines yet. Add one above to track countdown and daily pace.
        </div>
      ) : (
        <div className="space-y-2.5">
          {sorted.map((exam) => {
            const { pace } = exam;
            const isDone = pace.status === 'completed';
            return (
              <div key={exam.id} className="rounded-xl lu-plate p-3.5 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[var(--fg)] flex items-center gap-1.5">
                      {isDone && <CheckCircle2 className="w-4 h-4 text-[var(--emerald)] shrink-0" />}
                      <span className="truncate">{exam.title}</span>
                    </div>
                    <div className="text-xs font-mono-num text-[var(--muted)] mt-0.5">
                      {exam.kind.toUpperCase()} · {exam.examDate} · {exam.completedUnits}/{exam.totalUnits} {exam.unitLabel}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div
                      className="font-mono-num text-xs font-bold px-2 py-0.5 rounded-lg bg-[var(--surface-2)]"
                      style={{ color: countdownColor(pace.status) }}
                    >
                      {countdownLabel(pace.daysRemaining, pace.status)}
                    </div>
                    {!isDone && (
                      <div className="text-[11px] font-mono-num text-[var(--muted)] mt-1">
                        {pace.dailyTargetUnits} {exam.unitLabel}/day
                      </div>
                    )}
                  </div>
                </div>

                <div className="w-full h-1.5 rounded-full bg-[var(--surface-2)] overflow-hidden">
                  <div
                    className="h-full transition-all"
                    style={{
                      width: `${pace.progressPct}%`,
                      backgroundColor: isDone ? 'var(--emerald)' : countdownColor(pace.status),
                    }}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={exam.completedUnits <= 0}
                      onClick={() => adjustUnits(exam, -1)}
                      aria-label="Decrease completed units"
                      className="min-w-[32px] min-h-[32px] rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/60 flex items-center justify-center text-[var(--fg)] disabled:opacity-40 cursor-pointer"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={isDone}
                      onClick={() => adjustUnits(exam, 1)}
                      className="min-h-[32px] px-2.5 rounded-lg bg-[var(--surface-2)] text-xs font-medium text-[var(--fg)] flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      1 {exam.unitLabel}
                    </button>
                    {!isDone && (
                      <button
                        type="button"
                        onClick={() => onScheduleStudyToday(exam)}
                        className="min-h-[32px] px-2.5 rounded-lg bg-[var(--accent-soft)] text-[var(--accent-text)] text-xs font-semibold flex items-center gap-1 cursor-pointer"
                      >
                        <CalendarPlus className="w-3.5 h-3.5" />
                        Schedule Today
                      </button>
                    )}
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => startEdit(exam)}
                      aria-label="Edit deadline"
                      className="p-1.5 rounded-lg text-[var(--muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-2)] cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteExam(exam.id)}
                      aria-label="Delete deadline"
                      className="p-1.5 rounded-lg text-[var(--muted)] hover:text-[var(--danger)] hover:bg-[var(--surface-2)] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
