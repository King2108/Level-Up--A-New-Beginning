import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  ExternalLink,
  Pause,
  Play,
  Plus,
  ShieldAlert,
  Wind,
  X,
} from 'lucide-react';
import type { ExerciseDefinition, ExerciseIllustrationStyle } from '../../types/levelup';
import { CATEGORY_LABELS, CLASSIFICATION_LABELS, enrichExerciseWithGuidelines } from '../../data/exerciseGuidelines';
import { EXERCISE_GOAL_META, getCalisthenicsTrackerKind, getExerciseGoals } from '../../data/exerciseGoals';
import { EXERCISE_STYLE_META, resolveExerciseVisualSpec } from '../../data/exerciseVisuals';
import { useBackInterceptor } from '../../lib/backNavigation';
import { ExerciseDiagram } from './ExerciseDiagram';

interface ExerciseGuidelinesModalProps {
  exercise: ExerciseDefinition | null;
  globalStyle: ExerciseIllustrationStyle;
  onChangeGlobalStyle?: (style: ExerciseIllustrationStyle) => void;
  onAddToWorkout?: (exercise: ExerciseDefinition) => void;
  onLogReps?: (exercise: ExerciseDefinition) => void;
  onClose: () => void;
}

export const ExerciseGuidelinesModal: React.FC<ExerciseGuidelinesModalProps> = ({
  exercise,
  globalStyle,
  onChangeGlobalStyle,
  onAddToWorkout,
  onLogReps,
  onClose,
}) => {
  const [frame, setFrame] = useState<0 | 1 | 2>(1);
  const [playing, setPlaying] = useState(false);
  const [previewStyle, setPreviewStyle] = useState<ExerciseIllustrationStyle>(globalStyle);

  useEffect(() => {
    setPreviewStyle(globalStyle);
    setFrame(1);
    setPlaying(false);
  }, [exercise?.id, globalStyle]);

  useEffect(() => {
    if (!playing || !exercise) return;
    const timer = window.setInterval(() => {
      setFrame((f) => ((f + 1) % 3) as 0 | 1 | 2);
    }, 1050);
    return () => window.clearInterval(timer);
  }, [playing, exercise]);

  useBackInterceptor(Boolean(exercise), 60, () => {
    onClose();
    return true;
  });

  if (!exercise) return null;

  const ex = enrichExerciseWithGuidelines(exercise);
  const { spec, isDedicated } = resolveExerciseVisualSpec(ex);
  const frameLabels = ex.frameLabels || ['Start', 'Execution', 'Finish'];
  const activeStyleMeta = EXERCISE_STYLE_META.find((s) => s.id === previewStyle);
  const categoryLabel = ex.category ? CATEGORY_LABELS[ex.category] : ex.muscleGroup;
  const classLabel = ex.classification ? CLASSIFICATION_LABELS[ex.classification] : 'General Fitness';
  const diffLabel = ex.difficulty ? ex.difficulty[0].toUpperCase() + ex.difficulty.slice(1) : 'All Levels';
  const goalIds = getExerciseGoals(ex);
  const trackerKind = getCalisthenicsTrackerKind(ex);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`${ex.name} Guidelines`}
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[92vh] flex flex-col rounded-t-3xl sm:rounded-3xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3 border-b border-[var(--border)] flex items-start justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-semibold text-[var(--fg)] leading-tight">
              {ex.name}
            </h2>
            <p className="text-xs text-[var(--muted)] mt-0.5">
              {categoryLabel} · {diffLabel} · {ex.equipment} · {classLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close guidelines"
            className="min-w-[36px] min-h-[36px] rounded-xl hover:bg-[var(--surface-2)] text-[var(--muted)] flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-4 py-3.5 space-y-4 text-sm">
          {/* Interactive Visualisation Stage */}
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/35 p-3.5 space-y-2.5">
            <div className="flex flex-col sm:flex-row items-center gap-4">
              <ExerciseDiagram
                id={ex.id}
                name={ex.name}
                muscleGroup={ex.muscleGroup}
                style={previewStyle}
                frame={frame}
                showFrameLabel
                className="w-44 h-44 sm:w-48 sm:h-48"
              />

              <div className="flex-1 w-full space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[var(--fg)]">
                    Movement Progression
                  </span>
                  <button
                    type="button"
                    onClick={() => setPlaying((p) => !p)}
                    className="min-h-[34px] px-3 rounded-lg bg-[var(--surface)] border border-[var(--border)] text-xs font-medium text-[var(--fg)] inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {playing ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    {playing ? 'Pause' : 'Play Sequence'}
                  </button>
                </div>

                {/* Start / Mid / Finish frame selector */}
                <div className="grid grid-cols-3 gap-1.5">
                  {([0, 1, 2] as const).map((idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        setPlaying(false);
                        setFrame(idx);
                      }}
                      className={`min-h-[38px] px-2 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                        frame === idx
                          ? 'bg-orange-500 text-white'
                          : 'bg-[var(--surface)] text-[var(--muted)] border border-[var(--border)] hover:text-[var(--fg)]'
                      }`}
                    >
                      {frameLabels[idx]}
                    </button>
                  ))}
                </div>

                {/* Style info & optional set as default */}
                <div className="text-xs text-[var(--muted)] leading-relaxed">
                  <span className="font-semibold text-[var(--fg)]">{activeStyleMeta?.name}:</span>{' '}
                  {activeStyleMeta?.description}
                  {activeStyleMeta?.techNote && (
                    <span className="block text-[11px] opacity-80 mt-0.5">{activeStyleMeta.techNote}</span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--muted)]">
                  <span>{isDedicated ? 'Dedicated exercise diagram' : 'General posture preview'}</span>
                  {ex.supportsBilateral && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Perform evenly Left &amp; Right</span>
                    </>
                  )}
                  {previewStyle !== globalStyle && onChangeGlobalStyle && (
                    <button
                      type="button"
                      onClick={() => onChangeGlobalStyle(previewStyle)}
                      className="text-orange-400 font-semibold hover:underline cursor-pointer inline-flex items-center gap-1"
                    >
                      <Check className="w-3 h-3" /> Set as default style
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Quick 7-Style Preview Switcher */}
            <div className="pt-2 border-t border-[var(--border)] flex gap-1.5 overflow-x-auto pb-0.5">
              {EXERCISE_STYLE_META.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setPreviewStyle(s.id)}
                  className={`min-h-[34px] px-3 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                    previewStyle === s.id
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)]'
                      : 'bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--fg)] border border-[var(--border)]'
                  }`}
                >
                  {s.shortLabel}
                </button>
              ))}
            </div>
          </div>

          {/* Discreet Educational Notice for Pelvic Floor / Rehab Education */}
          {(ex.disclaimerNote || ex.category === 'pelvic_floor' || ex.classification === 'rehab_education') && (
            <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3.5 text-xs text-[var(--fg)] flex items-start gap-2.5 leading-relaxed">
              <ShieldAlert className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div>
                {ex.disclaimerNote ||
                  'Educational wellness and general movement guide only — not a medical diagnosis or personalized rehabilitation plan. Stop if you feel sharp pain and consult a qualified doctor or physiotherapist after injury or persistent discomfort.'}
              </div>
            </div>
          )}

          {/* Purpose & Target Muscles */}
          <section className="space-y-2">
            <h3 className="font-display text-sm font-semibold text-[var(--fg)]">Purpose &amp; Muscles Worked</h3>
            <p className="text-xs text-[var(--muted)] leading-relaxed">{ex.purpose}</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 text-xs">
              <div className="border-t border-[var(--border)] pt-2">
                <div className="text-[var(--muted)]">Primary Muscles</div>
                <div className="font-medium text-[var(--fg)] mt-0.5">
                  {spec.primaryMuscles.map((m) => m.replace(/_/g, ' ')).join(' · ')}
                </div>
              </div>
              <div className="border-t border-[var(--border)] pt-2">
                <div className="text-[var(--muted)]">Secondary / Supporting</div>
                <div className="font-medium text-[var(--fg)] mt-0.5">
                  {ex.secondaryMuscles?.length
                    ? ex.secondaryMuscles.join(' · ')
                    : spec.secondaryMuscles.length
                      ? spec.secondaryMuscles.map((m) => m.replace(/_/g, ' ')).join(' · ')
                      : 'Stabilizing core & joints'}
                </div>
              </div>
            </div>
            {goalIds.length > 0 && (
              <div className="border-t border-[var(--border)] pt-2 text-xs">
                <div className="text-[var(--muted)]">Best-Suited Fitness Goals</div>
                <div className="font-medium text-orange-400 mt-0.5">
                  {goalIds.map((g) => EXERCISE_GOAL_META[g].label).join(' · ')}
                </div>
              </div>
            )}
          </section>

          {/* Starting Position & Execution Steps */}
          <section className="space-y-2.5 border-t border-[var(--border)] pt-4">
            <h3 className="font-display text-sm font-semibold text-[var(--fg)]">How to Perform</h3>
            <div className="text-xs">
              <span className="font-semibold text-[var(--fg)]">Starting Position: </span>
              <span className="text-[var(--muted)]">{ex.startingPosition}</span>
            </div>
            {ex.instructions && ex.instructions.length > 0 && (
              <ol className="space-y-1.5 text-xs text-[var(--fg)] list-decimal list-inside leading-relaxed">
                {ex.instructions.map((step, i) => (
                  <li key={i} className="text-[var(--muted)]">
                    <span className="text-[var(--fg)]">{step}</span>
                  </li>
                ))}
              </ol>
            )}
          </section>

          {/* Direction, ROM, Breathing & Prescription */}
          <section className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-[var(--border)] pt-4 text-xs">
            <div className="space-y-1">
              <div className="font-semibold text-[var(--fg)]">Movement Direction</div>
              <p className="text-[var(--muted)] leading-relaxed">{ex.movementDirection}</p>
            </div>
            <div className="space-y-1">
              <div className="font-semibold text-[var(--fg)]">Appropriate Range of Motion</div>
              <p className="text-[var(--muted)] leading-relaxed">{ex.rangeOfMotion}</p>
            </div>
            <div className="space-y-1">
              <div className="font-semibold text-[var(--fg)] inline-flex items-center gap-1.5">
                <Wind className="w-3.5 h-3.5 text-sky-400" /> Breathing Guidance
              </div>
              <p className="text-[var(--muted)] leading-relaxed">{ex.breathing}</p>
            </div>
            <div className="space-y-1">
              <div className="font-semibold text-[var(--fg)]">Suggested Sets / Reps / Hold</div>
              <p className="text-[var(--muted)] leading-relaxed">{ex.recommendedPrescription}</p>
            </div>
          </section>

          {/* Common Mistakes & Safety */}
          <section className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-[var(--border)] pt-4 text-xs">
            <div className="space-y-1.5">
              <div className="font-semibold text-[var(--fg)] inline-flex items-center gap-1.5">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-400" /> Common Mistakes
              </div>
              <ul className="space-y-1 text-[var(--muted)] list-disc list-inside leading-relaxed">
                {(ex.commonMistakes || []).map((m, i) => (
                  <li key={i}>{m}</li>
                ))}
              </ul>
            </div>
            <div className="space-y-1.5">
              <div className="font-semibold text-[var(--fg)] inline-flex items-center gap-1.5">
                <ShieldAlert className="w-3.5 h-3.5 text-orange-400" /> Safety &amp; When to Stop
              </div>
              <ul className="space-y-1 text-[var(--muted)] list-disc list-inside leading-relaxed">
                {(ex.safetyNotes || []).map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </div>
          </section>

          {/* Beginner Mod & Progressions */}
          <section className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-[var(--border)] pt-4 text-xs">
            <div className="space-y-1">
              <div className="font-semibold text-[var(--fg)]">Beginner Modification</div>
              <p className="text-[var(--muted)] leading-relaxed">{ex.beginnerModification}</p>
            </div>
            <div className="space-y-1">
              <div className="font-semibold text-[var(--fg)]">Progressions</div>
              <ul className="space-y-1 text-[var(--muted)] list-disc list-inside leading-relaxed">
                {(ex.progressions || []).map((p, i) => (
                  <li key={i}>{p}</li>
                ))}
              </ul>
            </div>
          </section>

          {/* Verified Research References */}
          {ex.references && ex.references.length > 0 && (
            <section className="border-t border-[var(--border)] pt-4 space-y-2 text-xs">
              <div className="font-semibold text-[var(--fg)] inline-flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5 text-[var(--accent)]" /> Verified Sources (Offline Summary)
              </div>
              <div className="space-y-2">
                {ex.references.map((ref, i) => (
                  <a
                    key={i}
                    href={ref.url}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-start justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/35 hover:bg-[var(--surface-2)]/70 p-2.5 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-[var(--fg)] leading-snug break-words">{ref.org}</div>
                      <div className="text-[11px] text-[var(--muted)]">{ref.title}</div>
                      <div className="text-[10px] text-[var(--muted)] opacity-75 font-mono-num mt-0.5">
                        Verified {ref.checkedDate}
                      </div>
                    </div>
                    <ExternalLink className="w-3.5 h-3.5 text-[var(--muted)] shrink-0 mt-0.5" />
                  </a>
                ))}
              </div>
            </section>
          )}
        </div>

        {/* Sticky Footer */}
        <div className="px-4 py-3 border-t border-[var(--border)] flex items-center justify-between gap-2.5 shrink-0 bg-[var(--surface)]">
          <span className="text-xs text-[var(--muted)]">
            Rest: <span className="font-mono-num text-[var(--fg)]">{ex.restSeconds}s</span> · Offline guide
          </span>
          <div className="flex flex-wrap items-center gap-2">
            {trackerKind && onLogReps && (
              <button
                type="button"
                onClick={() => {
                  onLogReps(ex);
                  onClose();
                }}
                className="min-h-[38px] px-3 rounded-xl border border-orange-500/40 bg-orange-500/15 text-orange-400 text-xs font-semibold cursor-pointer"
              >
                Log Reps
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              className="min-h-[38px] px-3.5 rounded-xl border border-[var(--border)] text-xs font-medium text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
            >
              Close
            </button>
            {onAddToWorkout && (
              <button
                type="button"
                onClick={() => {
                  onAddToWorkout(ex);
                  onClose();
                }}
                className="min-h-[38px] px-3.5 rounded-xl bg-orange-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Add to Workout
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
