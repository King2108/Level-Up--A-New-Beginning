import React, { useEffect, useState } from 'react';
import { ArrowLeft, Droplets, Heart, Moon, Pause, Play, Wind } from 'lucide-react';
import type {
  DailyHabitLog,
  JournalEntry,
  MeditationSession,
  RelationshipLog,
} from '../../types/levelup';
import { makeId, todayISO } from '../../lib/storage';

// Meditation & Breathing Workspace
export const MeditationWorkspace: React.FC<{
  sessions: MeditationSession[];
  linkedTaskId?: string;
  onSave: (s: MeditationSession, markTaskId?: string) => void;
  onBack: () => void;
}> = ({ sessions, linkedTaskId, onSave, onBack }) => {
  const [mode, setMode] = useState<'timer' | 'box' | '4-7-8'>('box');
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [reflection, setReflection] = useState('');

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => window.clearInterval(id);
  }, [running]);

  const phaseLabel = (() => {
    if (!running) return 'Ready when you are';
    if (mode === 'box') {
      const p = elapsed % 16;
      return p < 4 ? 'Inhale (4s)' : p < 8 ? 'Hold (4s)' : p < 12 ? 'Exhale (4s)' : 'Hold (4s)';
    }
    if (mode === '4-7-8') {
      const p = elapsed % 19;
      return p < 4 ? 'Inhale (4s)' : p < 11 ? 'Hold (7s)' : 'Slow Exhale (8s)';
    }
    return 'Steady open breath';
  })();

  return (
    <div className="space-y-5 animate-lu-rise">
      <button type="button" onClick={onBack} className="min-h-[44px] px-3 rounded-xl text-sm text-[var(--muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-2)] flex items-center gap-2 cursor-pointer">
        <ArrowLeft className="w-4 h-4" /> Back to Tasks
      </button>

      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 space-y-5 text-center">
        <div className="flex justify-center gap-2">
          {([
            { id: 'box', label: 'Box 4-4-4-4' },
            { id: '4-7-8', label: 'Calm 4-7-8' },
            { id: 'timer', label: 'Open Timer' },
          ] as const).map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMode(m.id)}
              className={`min-h-[38px] px-3.5 rounded-xl text-xs font-medium cursor-pointer ${
                mode === m.id ? 'bg-[var(--accent)] text-white' : 'bg-[var(--surface-2)] text-[var(--muted)]'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="flex flex-col items-center justify-center py-6 space-y-4">
          <div
            className="w-36 h-36 rounded-full border border-[var(--accent-2)]/40 bg-[var(--surface-2)]/70 flex flex-col items-center justify-center transition-transform duration-700"
            style={{
              transform: running && (phaseLabel.startsWith('Inhale') || phaseLabel.startsWith('Hold')) ? 'scale(1.12)' : 'scale(0.95)',
            }}
          >
            <Wind className="w-6 h-6 text-[var(--accent-2)] mb-1" />
            <span className="font-mono-num text-2xl font-semibold">
              {String(Math.floor(elapsed / 60)).padStart(2, '0')}:{String(elapsed % 60).padStart(2, '0')}
            </span>
          </div>
          <p className="text-sm font-medium text-[var(--fg)]">{phaseLabel}</p>
        </div>

        <div className="flex justify-center gap-2.5">
          <button
            type="button"
            onClick={() => setRunning((r) => !r)}
            className="min-h-[44px] px-5 rounded-xl bg-[var(--accent)] text-white text-sm font-medium flex items-center gap-2 cursor-pointer"
          >
            {running ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            {running ? 'Pause' : 'Begin'}
          </button>
          {elapsed >= 10 && (
            <button
              type="button"
              onClick={() => {
                onSave(
                  {
                    id: makeId('med'),
                    mode,
                    durationSec: elapsed,
                    reflection: reflection.trim(),
                    createdAt: new Date().toISOString(),
                  },
                  linkedTaskId
                );
                setRunning(false);
                setElapsed(0);
                setReflection('');
              }}
              className="min-h-[44px] px-5 rounded-xl bg-[var(--emerald)] text-white text-sm font-medium cursor-pointer"
            >
              Finish & Save
            </button>
          )}
        </div>
        <input
          type="text"
          value={reflection}
          onChange={(e) => setReflection(e.target.value)}
          placeholder="Optional post-session reflection..."
          className="w-full max-w-md mx-auto min-h-[40px] px-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-xs text-[var(--fg)]"
        />
        <p className="text-[11px] text-[var(--muted)]">Non-clinical stress-management tool. Does not diagnose mental health conditions.</p>
      </div>

      {sessions.length > 0 && (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-2">
          <h3 className="text-sm font-semibold">Recent Sessions</h3>
          <div className="divide-y divide-[var(--border)]">
            {[...sessions].reverse().slice(0, 8).map((s) => (
              <div key={s.id} className="py-2 flex items-center justify-between text-xs">
                <span className="text-[var(--fg)]">{s.mode.toUpperCase()} {s.reflection ? `· ${s.reflection}` : ''}</span>
                <span className="font-mono-num text-[var(--muted)]">{Math.round(s.durationSec / 60)}m</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

// Sleep & Health Habits Workspace
export const HealthWorkspace: React.FC<{
  habits: Record<string, DailyHabitLog>;
  onUpdateHabit: (log: DailyHabitLog) => void;
  onBack: () => void;
}> = ({ habits, onUpdateHabit, onBack }) => {
  const today = todayISO();
  const current: DailyHabitLog = habits[today] || {
    date: today,
    waterGlasses: 0,
    waterTarget: 8,
    hygieneDone: [],
  };

  const HYGIENE_ITEMS = ['Morning water', 'Brush & oral care', 'Sunlight break', 'Post-workout shower', 'Evening wind-down'];

  const toggleItem = (item: string) => {
    const exists = current.hygieneDone.includes(item);
    onUpdateHabit({
      ...current,
      hygieneDone: exists ? current.hygieneDone.filter((i) => i !== item) : [...current.hygieneDone, item],
    });
  };

  return (
    <div className="space-y-5 animate-lu-rise">
      <button type="button" onClick={onBack} className="min-h-[44px] px-3 rounded-xl text-sm text-[var(--muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-2)] flex items-center gap-2 cursor-pointer">
        <ArrowLeft className="w-4 h-4" /> Back to Tasks
      </button>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold">Hydration</h2>
            <Droplets className="w-5 h-5 text-[var(--accent-2)]" />
          </div>
          <div className="font-mono-num text-3xl font-semibold">
            {current.waterGlasses} <span className="text-sm font-normal text-[var(--muted)]">/ {current.waterTarget} glasses</span>
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => onUpdateHabit({ ...current, waterGlasses: current.waterGlasses + 1 })}
              className="min-h-[42px] px-5 rounded-xl bg-[var(--accent-2)] text-slate-950 text-sm font-medium cursor-pointer"
            >
              +1 Glass
            </button>
            <button
              type="button"
              onClick={() => onUpdateHabit({ ...current, waterGlasses: Math.max(0, current.waterGlasses - 1) })}
              className="min-h-[42px] px-4 rounded-xl bg-[var(--surface-2)] text-sm text-[var(--fg)] cursor-pointer"
            >
              -1
            </button>
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-semibold">Sleep Log</h2>
            <Moon className="w-5 h-5 text-[var(--accent)]" />
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <label className="text-xs text-[var(--muted)] space-y-1">
              <span>Sleep time</span>
              <input
                type="time"
                value={current.sleepTime || ''}
                onChange={(e) => onUpdateHabit({ ...current, sleepTime: e.target.value })}
                className="w-full min-h-[38px] px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/60 text-sm text-[var(--fg)]"
              />
            </label>
            <label className="text-xs text-[var(--muted)] space-y-1">
              <span>Hours slept</span>
              <input
                type="number"
                min="0"
                max="16"
                step="0.5"
                value={current.sleepHours ?? ''}
                onChange={(e) => onUpdateHabit({ ...current, sleepHours: parseFloat(e.target.value) || undefined })}
                placeholder="e.g., 7.5"
                className="w-full min-h-[38px] px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/60 font-mono-num text-sm text-[var(--fg)]"
              />
            </label>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
        <h3 className="font-display text-base font-semibold">Daily Health & Hygiene Habits</h3>
        <div className="divide-y divide-[var(--border)]">
          {HYGIENE_ITEMS.map((item) => {
            const done = current.hygieneDone.includes(item);
            return (
              <label key={item} className="py-3 flex items-center justify-between cursor-pointer text-sm">
                <span className={done ? 'line-through text-[var(--muted)]' : 'text-[var(--fg)]'}>{item}</span>
                <input
                  type="checkbox"
                  checked={done}
                  onChange={() => toggleItem(item)}
                  className="w-5 h-5 accent-[var(--emerald)]"
                />
              </label>
            );
          })}
        </div>
      </div>
    </div>
  );
};

// Family, Girlfriend & Friends Workspace (strictly distinct categories & private)
export const SocialWorkspace: React.FC<{
  logs: RelationshipLog[];
  linkedTaskId?: string;
  onAddLog: (log: RelationshipLog, markTaskId?: string) => void;
  onBack: () => void;
}> = ({ logs, linkedTaskId, onAddLog, onBack }) => {
  const [category, setCategory] = useState<'family' | 'relationship' | 'social'>('family');
  const [subtype, setSubtype] = useState('Called family');
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');

  const SUBTYPES = {
    family: ['Called family', 'Visited family', 'Quality time together'],
    relationship: ['Quality time together', 'Shared plan / date', 'Deep check-in'],
    social: ['Met friends', 'Group activity', 'Checked in on a friend'],
  };

  return (
    <div className="space-y-5 animate-lu-rise">
      <button type="button" onClick={onBack} className="min-h-[44px] px-3 rounded-xl text-sm text-[var(--muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-2)] flex items-center gap-2 cursor-pointer">
        <ArrowLeft className="w-4 h-4" /> Back to Tasks
      </button>

      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-display text-xl font-semibold">People & Meaningful Time</h2>
            <p className="text-xs text-[var(--muted)]">
              Family, romantic quality time, and friendships tracked separately and never auto-shared.
            </p>
          </div>
          <Heart className="w-5 h-5 text-pink-400" />
        </div>

        <div className="flex flex-wrap gap-2">
          {([
            { id: 'family', label: 'Family' },
            { id: 'relationship', label: 'Partner / Relationship' },
            { id: 'social', label: 'Friends & Social' },
          ] as const).map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                setCategory(c.id);
                setSubtype(SUBTYPES[c.id][0]);
              }}
              className={`min-h-[40px] px-4 rounded-xl text-xs font-medium cursor-pointer ${
                category === c.id ? 'bg-[var(--accent)] text-white' : 'bg-[var(--surface-2)] text-[var(--muted)]'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <select
            value={subtype}
            onChange={(e) => setSubtype(e.target.value)}
            className="min-h-[42px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-sm text-[var(--fg)]"
          >
            {SUBTYPES[category].map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Brief note (e.g., Called mother)"
            className="min-h-[42px] px-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-sm text-[var(--fg)]"
          />
        </div>
        <textarea
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Private reflection or memory (optional)..."
          className="w-full p-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-sm text-[var(--fg)]"
        />
        <button
          type="button"
          onClick={() => {
            onAddLog(
              {
                id: makeId('rel'),
                category,
                subtype,
                title: title.trim() || subtype,
                notes: notes.trim(),
                date: todayISO(),
                createdAt: new Date().toISOString(),
              },
              linkedTaskId
            );
            setTitle('');
            setNotes('');
          }}
          className="min-h-[42px] px-5 rounded-xl bg-[var(--accent)] text-white text-sm font-medium cursor-pointer"
        >
          Save Private Memory
        </button>
      </div>

      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-2">
        <h3 className="text-sm font-semibold">Saved Moments</h3>
        {logs.length === 0 ? (
          <p className="text-sm text-[var(--muted)]">No connection records saved yet.</p>
        ) : (
          <div className="divide-y divide-[var(--border)]">
            {[...logs].reverse().map((l) => (
              <div key={l.id} className="py-2.5 text-xs flex justify-between gap-3">
                <div>
                  <span className="font-medium text-[var(--fg)]">{l.title}</span>
                  <span className="text-[var(--muted)]"> · {l.category === 'relationship' ? 'Partner' : l.category} · {l.subtype}</span>
                </div>
                <span className="text-[var(--muted)] font-mono-num shrink-0">{l.date}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

// General Tasks, Hobbies & Journaling Workspace
export const JournalWorkspace: React.FC<{
  entries: JournalEntry[];
  linkedTaskId?: string;
  onAddEntry: (e: JournalEntry, markTaskId?: string) => void;
  onBack: () => void;
}> = ({ entries, linkedTaskId, onAddEntry, onBack }) => {
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [tag, setTag] = useState<JournalEntry['tag']>('reflection');

  return (
    <div className="space-y-5 animate-lu-rise">
      <button type="button" onClick={onBack} className="min-h-[44px] px-3 rounded-xl text-sm text-[var(--muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-2)] flex items-center gap-2 cursor-pointer">
        <ArrowLeft className="w-4 h-4" /> Back to Tasks
      </button>

      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
        <h2 className="font-display text-xl font-semibold">Hobbies, Skills & Journal</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Entry title"
            className="sm:col-span-2 min-h-[42px] px-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-sm text-[var(--fg)]"
          />
          <select
            value={tag}
            onChange={(e) => setTag(e.target.value as JournalEntry['tag'])}
            className="min-h-[42px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-sm text-[var(--fg)]"
          >
            <option value="reflection">Reflection</option>
            <option value="hobby">Hobby</option>
            <option value="skill">Skill Growth</option>
            <option value="responsibility">Responsibility</option>
          </select>
        </div>
        <textarea
          rows={4}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Write freely without pressure..."
          className="w-full p-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-sm text-[var(--fg)]"
        />
        <button
          type="button"
          onClick={() => {
            if (!content.trim()) return;
            onAddEntry(
              {
                id: makeId('jr'),
                date: todayISO(),
                title: title.trim() || 'Daily reflection',
                content: content.trim(),
                tag,
                createdAt: new Date().toISOString(),
              },
              linkedTaskId
            );
            setTitle('');
            setContent('');
          }}
          className="min-h-[42px] px-5 rounded-xl bg-[var(--accent)] text-white text-sm font-medium cursor-pointer"
        >
          Save Entry
        </button>
      </div>

      {entries.length > 0 && (
        <div className="space-y-3">
          {[...entries].reverse().map((e) => (
            <div key={e.id} className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-1.5">
              <div className="flex justify-between text-xs text-[var(--muted)]">
                <span className="font-medium text-[var(--fg)]">{e.title}</span>
                <span>{e.date} · {e.tag}</span>
              </div>
              <p className="text-sm text-[var(--muted)] whitespace-pre-wrap">{e.content}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
