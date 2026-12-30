import {
  CATEGORY_META,
  type LevelUpState,
  type ProgressLogEntry,
  type StudyRecord,
  type TaskItem,
} from '../types/levelup';
import { toLocalDateKey } from './streak';

export const TASK_PROGRESS_PREFIX = 'prg_tsk_';
export const TASK_STUDY_PREFIX = 'std_tsk_';

export function autoProgressIdForTask(taskId: string): string {
  return `${TASK_PROGRESS_PREFIX}${taskId}`;
}

export function autoStudyIdForTask(taskId: string): string {
  return `${TASK_STUDY_PREFIX}${taskId}`;
}

/**
 * Removes auto-generated stub progress/study entries linked to a task
 * when the user undoes/deletes the task OR replaces it by saving a real
 * detailed workspace record. Never deletes standalone manual/workspace records.
 */
export function removeTaskAutoStubs(
  state: LevelUpState,
  taskId?: string
): Pick<LevelUpState, 'progressLogs' | 'studyRecords'> {
  if (!taskId) {
    return {
      progressLogs: state.progressLogs || [],
      studyRecords: state.studyRecords,
    };
  }
  const autoPrgId = autoProgressIdForTask(taskId);
  const autoStdId = autoStudyIdForTask(taskId);
  return {
    progressLogs: (state.progressLogs || []).filter((p) => p.id !== autoPrgId),
    studyRecords: state.studyRecords.filter((s) => s.id !== autoStdId),
  };
}

/**
 * Builds an idempotent structured progress entry ONLY from facts genuinely
 * recorded on the completed task (never fabricates fake GPS points, weights,
 * reps, or pages).
 *
 * Also creates a lightweight linked StudyRecord for BTech/GATE tasks when
 * completed via checkmark if no detailed StudyRecord was saved yet.
 */
export function attachStructuredProgressForCompletedTask(
  state: LevelUpState,
  task: TaskItem,
  completedAtIso: string
): Pick<LevelUpState, 'progressLogs' | 'studyRecords'> {
  const localDate = toLocalDateKey(completedAtIso) || toLocalDateKey(task.scheduledDate) || completedAtIso.slice(0, 10);
  const existingProgress = state.progressLogs || [];
  const existingStudy = state.studyRecords;

  // Avoid duplicate records if a real progress log or workspace session is already linked to this task
  const hasLinkedProgress = existingProgress.some((p) => p.linkedTaskId === task.id);
  const autoPrgId = autoProgressIdForTask(task.id);
  const hasLinkedRun = state.runs.some((r) => r.taskId === task.id);
  const hasLinkedGym = state.gymSessions.some((g) => g.taskId === task.id);
  const hasLinkedCalisthenics = state.calisthenicsLogs.some((c) => c.taskId === task.id);
  const hasLinkedStudy = existingStudy.some((s) => s.taskId === task.id);
  const hasLinkedGate =
    state.gateMocks.some((m) => m.taskId === task.id) ||
    state.gateTopics.some((t) => t.taskId === task.id);
  const hasLinkedBook = state.books.some((b) => b.taskId === task.id);
  const hasLinkedMed = state.meditations.some((m) => m.taskId === task.id);
  const hasLinkedSocial = state.relationships.some((r) => r.taskId === task.id);
  const hasLinkedJournal = state.journals.some((j) => j.taskId === task.id);

  const hasDetailedWorkspaceRecord =
    hasLinkedProgress ||
    hasLinkedRun ||
    hasLinkedGym ||
    hasLinkedCalisthenics ||
    hasLinkedStudy ||
    hasLinkedGate ||
    hasLinkedBook ||
    hasLinkedMed ||
    hasLinkedSocial ||
    hasLinkedJournal;

  let nextProgressLogs = existingProgress;
  if (!hasDetailedWorkspaceRecord) {
    const meta = CATEGORY_META[task.category] || CATEGORY_META.general;
    const distanceUnit = state.settings.distanceUnit || 'km';
    const entry: ProgressLogEntry = {
      id: autoPrgId,
      rawText: task.title,
      activityName: task.title,
      category: meta.label,
      quantity: task.targetDistanceKm && task.targetDistanceKm > 0 ? task.targetDistanceKm : undefined,
      unit: task.targetDistanceKm && task.targetDistanceKm > 0 ? distanceUnit : undefined,
      durationMin: task.targetMinutes && task.targetMinutes > 0 ? task.targetMinutes : undefined,
      date: localDate,
      time: task.scheduledTime,
      notes: task.notes || undefined,
      linkedTaskId: task.id,
      aiParsed: false,
      createdAt: completedAtIso,
      updatedAt: completedAtIso,
    };
    nextProgressLogs = [entry, ...existingProgress.filter((p) => p.id !== autoPrgId)];
  }

  // For academic tasks (BTech study / GATE prep) marked complete via checkmark,
  // also persist a structured StudyRecord when none exists for this task yet so
  // Study Hours and Study History reflect the completed session honestly.
  let nextStudyRecords = existingStudy;
  const isAcademic = task.category === 'btech_study' || task.category === 'gate_prep';
  const autoStdId = autoStudyIdForTask(task.id);
  const hasAutoStudy = existingStudy.some((s) => s.id === autoStdId || s.taskId === task.id);
  if (isAcademic && !hasAutoStudy && !hasLinkedGate && task.targetMinutes && task.targetMinutes > 0) {
    const rec: StudyRecord = {
      id: autoStdId,
      taskId: task.id,
      subject: task.category === 'gate_prep' ? 'GATE Preparation' : task.title,
      topic: task.title,
      kind: task.category === 'gate_prep' ? 'exam' : 'revision',
      durationMin: task.targetMinutes,
      notes: task.notes || undefined,
      completed: true,
      date: localDate,
      createdAt: completedAtIso,
    };
    nextStudyRecords = [...existingStudy, rec];
  }

  return {
    progressLogs: nextProgressLogs,
    studyRecords: nextStudyRecords,
  };
}
