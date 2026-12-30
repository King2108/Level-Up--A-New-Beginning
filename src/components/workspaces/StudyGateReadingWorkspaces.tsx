import React, { useEffect, useState } from 'react';
import { ArrowLeft, BookOpen, Check, GraduationCap, Pause, Play, Plus, RotateCcw, Share2, Target } from 'lucide-react';
import type { BookRecord, GateMockTest, GateTopic, StudyRecord } from '../../types/levelup';
import { makeId, todayISO } from '../../lib/storage';

// 1. BTech Academic Study Workspace (kept strictly separate from personal reading)
export const StudyWorkspace: React.FC<{
  records: StudyRecord[];
  linkedTaskId?: string;
  onAddRecord: (rec: StudyRecord, markTaskId?: string) => void;
  onOpenCardStudio: (rec: StudyRecord) => void;
  onBack: () => void;
}> = ({ records, linkedTaskId, onAddRecord, onOpenCardStudio, onBack }) => {
  const [subject, setSubject] = useState('Engineering Mathematics');
  const [topic, setTopic] = useState('');
  const [kind, setKind] = useState<StudyRecord['kind']>('revision');
  const [notes, setNotes] = useState('');
  const [timerSec, setTimerSec] = useState(0);
  const [running, setRunning] = useState(false);
  const [manualMin, setManualMin] = useState(45);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setTimerSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [running]);

  const handleSave = () => {
    if (!subject.trim()) return;
    const dur = timerSec >= 60 ? Math.round(timerSec / 60) : Math.max(1, manualMin);
    onAddRecord(
      {
        id: makeId('std'),
        subject: subject.trim(),
        topic: topic.trim() || 'Focused session',
        kind,
        durationMin: dur,
        notes: notes.trim(),
        completed: true,
        date: todayISO(),
        createdAt: new Date().toISOString(),
      },
      linkedTaskId
    );
    setTopic('');
    setNotes('');
    setTimerSec(0);
    setRunning(false);
  };

  return (
    <div className="space-y-5 animate-lu-rise">
      <button
        type="button"
        onClick={onBack}
        className="min-h-[44px] px-3 rounded-xl text-sm text-[var(--muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-2)] flex items-center gap-2 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" /> Back to Tasks
      </button>

      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-xl font-semibold">BTech Academic Study</h2>
            <p className="text-xs text-[var(--muted)]">
              Coursework, problem-solving, assignments & revision — distinct from personal reading.
            </p>
          </div>
          <GraduationCap className="w-5 h-5 text-[var(--accent)]" />
        </div>

        {/* Focus Timer */}
        <div className="rounded-xl bg-[var(--surface-2)]/70 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="font-mono-num text-3xl font-semibold text-[var(--fg)]">
            {String(Math.floor(timerSec / 60)).padStart(2, '0')}:{String(timerSec % 60).padStart(2, '0')}
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setRunning((r) => !r)}
              className="min-h-[40px] px-4 rounded-xl bg-[var(--accent)] text-white text-xs font-medium flex items-center gap-1.5 cursor-pointer"
            >
              {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              {running ? 'Pause' : 'Start Focus'}
            </button>
            <button
              type="button"
              onClick={() => {
                setRunning(false);
                setTimerSec(0);
              }}
              aria-label="Reset timer"
              className="min-h-[40px] px-3 rounded-xl border border-[var(--border)] text-[var(--muted)] cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="Subject (e.g., Engineering Mathematics)"
            className="min-h-[42px] px-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-sm text-[var(--fg)]"
          />
          <input
            type="text"
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Topic / chapter"
            className="min-h-[42px] px-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-sm text-[var(--fg)]"
          />
          <select
            value={kind}
            onChange={(e) => setKind(e.target.value as StudyRecord['kind'])}
            className="min-h-[42px] px-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-sm text-[var(--fg)]"
          >
            <option value="lecture">Lecture / Notes</option>
            <option value="practice">Problem Solving</option>
            <option value="assignment">Assignment</option>
            <option value="revision">Revision</option>
            <option value="exam">Exam Prep</option>
          </select>
          <input
            type="number"
            min="5"
            value={manualMin}
            onChange={(e) => setManualMin(parseInt(e.target.value, 10) || 30)}
            placeholder="Minutes (if not using timer)"
            className="min-h-[42px] px-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 font-mono-num text-sm text-[var(--fg)]"
          />
        </div>

        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={2}
          placeholder="Key formulas, doubts, or revision notes..."
          className="w-full p-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-sm text-[var(--fg)]"
        />

        <button
          type="button"
          onClick={handleSave}
          className="min-h-[44px] px-5 rounded-xl bg-[var(--accent)] text-white text-sm font-medium cursor-pointer"
        >
          Save Study Session
        </button>
      </div>

      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
        <h3 className="font-display text-base font-semibold">Study History</h3>
        {records.length === 0 ? (
          <p className="text-sm text-[var(--muted)]">No academic study sessions logged yet.</p>
        ) : (
          <div className="divide-y divide-[var(--border)]">
            {[...records].reverse().map((r) => (
              <div key={r.id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[var(--fg)] truncate">
                    {r.subject} — {r.topic}
                  </div>
                  <div className="text-xs text-[var(--muted)]">
                    {r.date} · {r.kind} · {r.durationMin} min
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenCardStudio(r)}
                  className="min-h-[36px] px-3 rounded-lg text-xs text-[var(--accent)] hover:bg-[var(--accent-soft)] flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Share2 className="w-3.5 h-3.5" /> Card
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

// 2. GATE Preparation Workspace
export const GateWorkspace: React.FC<{
  topics: GateTopic[];
  mocks: GateMockTest[];
  linkedTaskId?: string;
  onSaveTopic: (t: GateTopic, markTaskId?: string) => void;
  onAddMock: (m: GateMockTest, markTaskId?: string) => void;
  onBack: () => void;
}> = ({ topics, mocks, linkedTaskId, onSaveTopic, onAddMock, onBack }) => {
  const [subject, setSubject] = useState('Algorithms');
  const [topicName, setTopicName] = useState('');
  const [mockTitle, setMockTitle] = useState('');
  const [score, setScore] = useState('52');
  const [maxScore, setMaxScore] = useState('100');
  const [accuracy, setAccuracy] = useState('72');
  const [weakTopics, setWeakTopics] = useState('');

  const weakList = topics.filter(
    (t) => typeof t.accuracyPct === 'number' && t.accuracyPct < 65
  );

  return (
    <div className="space-y-5 animate-lu-rise">
      <button
        type="button"
        onClick={onBack}
        className="min-h-[44px] px-3 rounded-xl text-sm text-[var(--muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-2)] flex items-center gap-2 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" /> Back to Tasks
      </button>

      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-xl font-semibold">GATE Preparation</h2>
            <p className="text-xs text-[var(--muted)]">
              Syllabus progress, mock tests, accuracy & weak-topic identification.
            </p>
          </div>
          <Target className="w-5 h-5 text-[var(--gold)]" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <input
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder="GATE Subject"
            className="min-h-[42px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-sm text-[var(--fg)]"
          />
          <input
            type="text"
            value={topicName}
            onChange={(e) => setTopicName(e.target.value)}
            placeholder="Syllabus topic"
            className="min-h-[42px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-sm text-[var(--fg)]"
          />
          <button
            type="button"
            onClick={() => {
              if (!topicName.trim()) return;
              onSaveTopic({
                id: makeId('gt'),
                subject: subject.trim() || 'General',
                topic: topicName.trim(),
                status: 'studying',
                questionsSolved: 0,
                updatedAt: new Date().toISOString(),
              });
              setTopicName('');
            }}
            className="min-h-[42px] px-4 rounded-xl bg-[var(--accent)] text-white text-sm font-medium flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Add Topic
          </button>
        </div>

        {weakList.length > 0 && (
          <div className="rounded-xl bg-[var(--surface-2)]/70 p-3.5 text-xs text-[var(--fg)]">
            <span className="font-medium text-[var(--gold)]">Weak topics to revise: </span>
            {weakList.map((w) => `${w.topic} (${w.accuracyPct}%)`).join(' · ')}
          </div>
        )}

        <div className="divide-y divide-[var(--border)]">
          {topics.length === 0 ? (
            <p className="py-3 text-sm text-[var(--muted)]">Add your GATE syllabus topics to track completion and accuracy.</p>
          ) : (
            topics.map((t) => (
              <div key={t.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-medium text-[var(--fg)]">{t.topic}</span>
                  <span className="text-[var(--muted)]"> · {t.subject}</span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={t.accuracyPct ?? ''}
                    placeholder="Acc %"
                    onChange={(e) =>
                      onSaveTopic({
                        ...t,
                        accuracyPct: e.target.value === '' ? undefined : Math.min(100, Math.max(0, Number(e.target.value))),
                        updatedAt: new Date().toISOString(),
                      })
                    }
                    className="w-16 min-h-[34px] px-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/60 font-mono-num text-[var(--fg)]"
                  />
                  <select
                    value={t.status}
                    onChange={(e) =>
                      onSaveTopic(
                        { ...t, status: e.target.value as GateTopic['status'], updatedAt: new Date().toISOString() },
                        e.target.value === 'revised' || e.target.value === 'mastered' ? linkedTaskId : undefined
                      )
                    }
                    className="min-h-[34px] px-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/60 text-[var(--fg)]"
                  >
                    <option value="todo">To Do</option>
                    <option value="studying">Studying</option>
                    <option value="revised">Revised</option>
                    <option value="mastered">Mastered</option>
                  </select>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Mock Tests */}
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
        <h3 className="font-display text-base font-semibold">Mock Tests</h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <input
            type="text"
            value={mockTitle}
            onChange={(e) => setMockTitle(e.target.value)}
            placeholder="Mock test name"
            className="col-span-2 min-h-[40px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-sm text-[var(--fg)]"
          />
          <input
            type="number"
            value={score}
            onChange={(e) => setScore(e.target.value)}
            placeholder="Score"
            className="min-h-[40px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 font-mono-num text-sm text-[var(--fg)]"
          />
          <input
            type="number"
            value={accuracy}
            onChange={(e) => setAccuracy(e.target.value)}
            placeholder="Acc %"
            className="min-h-[40px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 font-mono-num text-sm text-[var(--fg)]"
          />
        </div>
        <div className="flex gap-2">
          <input
            type="text"
            value={weakTopics}
            onChange={(e) => setWeakTopics(e.target.value)}
            placeholder="Weak topics noticed in this test..."
            className="flex-1 min-h-[40px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-sm text-[var(--fg)]"
          />
          <button
            type="button"
            onClick={() => {
              if (!mockTitle.trim()) return;
              onAddMock(
                {
                  id: makeId('mock'),
                  title: mockTitle.trim(),
                date: todayISO(),
                score: Number(score) || 0,
                maxScore: Number(maxScore) || 100,
                accuracyPct: Number(accuracy) || 0,
                durationMin: 180,
                weakTopics: weakTopics.trim(),
                createdAt: new Date().toISOString(),
              }, linkedTaskId);
              setMockTitle('');
              setWeakTopics('');
            }}
            className="min-h-[40px] px-4 rounded-xl bg-[var(--accent)] text-white text-xs font-medium cursor-pointer"
          >
            Log Mock
          </button>
        </div>
        {mocks.length > 0 && (
          <div className="divide-y divide-[var(--border)] pt-2">
            {[...mocks].reverse().map((m) => (
              <div key={m.id} className="py-2.5 flex items-center justify-between text-xs">
                <div>
                  <div className="font-medium text-[var(--fg)]">{m.title}</div>
                  <div className="text-[var(--muted)]">{m.date} {m.weakTopics ? `· Weak: ${m.weakTopics}` : ''}</div>
                </div>
                <span className="font-mono-num text-[var(--gold)]">
                  {m.score}/{m.maxScore} · {m.accuracyPct}%
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

// 3. Personal Reading Workspace
export const ReadingWorkspace: React.FC<{
  books: BookRecord[];
  linkedTaskId?: string;
  onSaveBook: (b: BookRecord, markTaskId?: string) => void;
  onOpenCardStudio: (b: BookRecord) => void;
  onBack: () => void;
}> = ({ books, linkedTaskId, onSaveBook, onOpenCardStudio, onBack }) => {
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [totalPages, setTotalPages] = useState('300');
  const [noteInput, setNoteInput] = useState<Record<string, string>>({});

  return (
    <div className="space-y-5 animate-lu-rise">
      <button
        type="button"
        onClick={onBack}
        className="min-h-[44px] px-3 rounded-xl text-sm text-[var(--muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-2)] flex items-center gap-2 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" /> Back to Tasks
      </button>

      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-xl font-semibold">Personal Reading</h2>
            <p className="text-xs text-[var(--muted)]">
              Books, chapters, pages & key ideas — kept separate from academic studying.
            </p>
          </div>
          <BookOpen className="w-5 h-5 text-[var(--accent-2)]" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Book title (e.g., Atomic Habits)"
            className="sm:col-span-2 min-h-[42px] px-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-sm text-[var(--fg)]"
          />
          <input
            type="text"
            value={author}
            onChange={(e) => setAuthor(e.target.value)}
            placeholder="Author"
            className="min-h-[42px] px-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-sm text-[var(--fg)]"
          />
          <button
            type="button"
            onClick={() => {
              if (!title.trim()) return;
              onSaveBook({
                id: makeId('bk'),
                title: title.trim(),
                author: author.trim() || 'Unknown',
                totalPages: Math.max(1, parseInt(totalPages, 10) || 250),
                currentPage: 0,
                totalChapters: 10,
                chaptersCompleted: 0,
                totalMinutes: 0,
                notes: [],
                finished: false,
                updatedAt: new Date().toISOString(),
              });
              setTitle('');
              setAuthor('');
            }}
            className="min-h-[42px] px-4 rounded-xl bg-[var(--accent)] text-white text-sm font-medium cursor-pointer"
          >
            Add Book
          </button>
        </div>
        <input
          type="number"
          min="1"
          value={totalPages}
          onChange={(e) => setTotalPages(e.target.value)}
          placeholder="Total pages"
          className="w-36 min-h-[38px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 font-mono-num text-xs text-[var(--fg)]"
        />
      </div>

      {books.length === 0 ? (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 text-center text-sm text-[var(--muted)]">
          Add a book above to track pages, reading time, and lasting ideas.
        </div>
      ) : (
        <div className="space-y-4">
          {books.map((b) => {
            const pct = Math.min(100, Math.round((b.currentPage / Math.max(1, b.totalPages)) * 100));
            return (
              <div key={b.id} className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display text-base font-semibold text-[var(--fg)]">{b.title}</h3>
                    <p className="text-xs text-[var(--muted)]">
                      {b.author} · {b.currentPage}/{b.totalPages} pages ({pct}%) · {b.totalMinutes} min
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenCardStudio(b)}
                      className="min-h-[36px] px-3 rounded-lg text-xs text-[var(--accent-2)] hover:bg-[var(--surface-2)] cursor-pointer"
                    >
                      Card
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onSaveBook(
                          {
                            ...b,
                            finished: !b.finished,
                            currentPage: !b.finished ? b.totalPages : b.currentPage,
                            updatedAt: new Date().toISOString(),
                          },
                          !b.finished ? linkedTaskId : undefined
                        )
                      }
                      className={`min-h-[36px] px-3 rounded-lg text-xs flex items-center gap-1 cursor-pointer ${
                        b.finished ? 'bg-[var(--emerald)] text-white' : 'bg-[var(--surface-2)] text-[var(--fg)]'
                      }`}
                    >
                      <Check className="w-3.5 h-3.5" /> {b.finished ? 'Finished' : 'Mark Done'}
                    </button>
                  </div>
                </div>

                <div className="w-full h-2 rounded-full bg-[var(--surface-2)] overflow-hidden">
                  <div className="h-full bg-[var(--accent-2)] transition-all" style={{ width: `${pct}%` }} />
                </div>

                <div className="flex flex-wrap gap-2 items-center text-xs">
                  <button
                    type="button"
                    onClick={() =>
                      onSaveBook(
                        {
                          ...b,
                          currentPage: Math.min(b.totalPages, b.currentPage + 10),
                          totalMinutes: b.totalMinutes + 20,
                          updatedAt: new Date().toISOString(),
                        },
                        linkedTaskId
                      )
                    }
                    className="min-h-[36px] px-3 rounded-lg bg-[var(--surface-2)] text-[var(--fg)] cursor-pointer"
                  >
                    +10 pages / +20m
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onSaveBook(
                        {
                          ...b,
                          chaptersCompleted: b.chaptersCompleted + 1,
                          updatedAt: new Date().toISOString(),
                        },
                        linkedTaskId
                      )
                    }
                    className="min-h-[36px] px-3 rounded-lg bg-[var(--surface-2)] text-[var(--fg)] cursor-pointer"
                  >
                    +1 chapter ({b.chaptersCompleted})
                  </button>
                </div>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={noteInput[b.id] || ''}
                    onChange={(e) => setNoteInput((n) => ({ ...n, [b.id]: e.target.value }))}
                    placeholder="Capture an important idea from this book..."
                    className="flex-1 min-h-[38px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-xs text-[var(--fg)]"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const txt = (noteInput[b.id] || '').trim();
                      if (!txt) return;
                      onSaveBook({
                        ...b,
                        notes: [{ id: makeId('bn'), text: txt, createdAt: new Date().toISOString() }, ...b.notes],
                        updatedAt: new Date().toISOString(),
                      });
                      setNoteInput((n) => ({ ...n, [b.id]: '' }));
                    }}
                    className="min-h-[38px] px-3.5 rounded-xl bg-[var(--accent-soft)] text-xs font-medium text-[var(--fg)] cursor-pointer"
                  >
                    Save Idea
                  </button>
                </div>

                {b.notes.length > 0 && (
                  <ul className="space-y-1 pt-1 text-xs text-[var(--muted)]">
                    {b.notes.slice(0, 4).map((n) => (
                      <li key={n.id}>• {n.text}</li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
