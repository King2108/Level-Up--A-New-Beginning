export type MainRoute =
  | 'home'
  | 'tasks'
  | 'planning'
  | 'discipline'
  | 'wellbeing'
  | 'wakeup'
  | 'scans'
  | 'ai'
  | 'stats'
  | 'settings';

export type TaskCategory =
  | 'btech_study'
  | 'gate_prep'
  | 'reading'
  | 'running_jog'
  | 'running_sprint'
  | 'gym'
  | 'meditation'
  | 'health_habit'
  | 'family'
  | 'relationship'
  | 'social'
  | 'general';

export type WorkspaceType =
  | 'study'
  | 'gate'
  | 'reading'
  | 'running'
  | 'gym'
  | 'meditation'
  | 'health'
  | 'social'
  | 'general';

export type TaskStatus = 'pending' | 'in_progress' | 'completed' | 'missed';

export type RunType = 'easy' | 'endurance' | 'tempo' | 'interval' | 'sprint';

export type SparkStyle =
  | 'cinematic_aura'
  | 'anime_evolution'
  | 'stickman_evolution'
  | 'nature_calm'
  | 'minimal_motion'
  | 'abstract_energy'
  | 'dynamic_ai';

export type SparkIntensity = 'subtle' | 'balanced' | 'vivid';
export type SparkSpeed = 'slow' | 'normal' | 'dynamic';
export type SparkBackground = 'adaptive' | 'midnight' | 'aurora' | 'minimal';

export type AccentTheme = 'orange' | 'gold' | 'graphite' | 'cyan' | 'emerald' | 'purple';

export type FontScale = 'compact' | 'comfortable' | 'large';

export interface TaskItem {
  id: string;
  title: string;
  notes?: string;
  category: TaskCategory;
  workspaceType: WorkspaceType;
  status: TaskStatus;
  targetMinutes?: number;
  targetDistanceKm?: number;
  runType?: RunType;
  scheduledDate: string; // YYYY-MM-DD
  scheduledTime?: string; // HH:mm
  recurrence?: 'none' | 'daily' | 'weekdays' | 'weekly';
  daysOfWeek?: number[];
  recurringSeriesId?: string;
  attendanceStatus?: AttendanceStatus;
  alarmEnabled?: boolean;
  classificationReason?: string;
  startedAt?: string;
  abandonedAt?: string;
  completedAt?: string;
  previousStatus?: TaskStatus;
  createdAt: string;
  updatedAt: string;
}

export type AttendanceStatus = 'present' | 'absent' | 'cancelled';

export interface AttendanceRecord {
  id: string;
  subject: string;
  date: string; // YYYY-MM-DD
  time?: string; // HH:mm
  status: AttendanceStatus;
  taskId?: string;
  note?: string;
  createdAt: string;
  updatedAt: string;
}

export interface BodyMeasurementEntry {
  id: string;
  date: string; // YYYY-MM-DD
  weightKg?: number;
  bodyFatPct?: number;
  waistCm?: number;
  chestCm?: number;
  hipsCm?: number;
  armsCm?: number;
  thighsCm?: number;
  note?: string;
  createdAt: string;
  updatedAt: string;
}

export type ExamDeadlineKind = 'exam' | 'gate' | 'assignment' | 'project';

export interface ExamDeadline {
  id: string;
  title: string;
  subject?: string;
  kind: ExamDeadlineKind;
  examDate: string; // YYYY-MM-DD
  totalUnits: number;
  completedUnits: number;
  unitLabel: string;
  dailyTargetOverride?: number;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AutoPlanPreferences {
  dayStartTime: string; // HH:mm
  dayEndTime: string; // HH:mm
  bufferMin: number;
  includeGate: boolean;
  includeBtech: boolean;
  includeWorkout: boolean;
  includeReading: boolean;
  updatedAt: string;
}

export type PersonalMemoryCategory =
  | 'correction'
  | 'long_term_goal'
  | 'preference'
  | 'constraint'
  | 'temporary';

export interface PersonalMemoryEntry {
  id: string;
  category: PersonalMemoryCategory;
  content: string;
  expiresAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface FlexibleGoal {
  id: string;
  scope: 'weekly' | 'monthly';
  periodKey: string; // YYYY-Www or YYYY-MM
  title: string;
  category: TaskCategory;
  targetValue: number;
  currentValue: number;
  unit: string;
  completed: boolean;
  notes?: string;
  reviewNotes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface GpsPoint {
  lat: number;
  lng: number;
  alt: number | null;
  ts: number;
  accuracy: number;
}

export interface RunSplit {
  index: number; // km or mi index
  distanceM: number;
  durationSec: number;
  paceSecPerUnit: number;
}

export interface RunRecord {
  id: string;
  taskId?: string;
  runType: RunType;
  title: string;
  points: GpsPoint[];
  distanceM: number;
  targetDistanceM?: number;
  elapsedSec: number;
  movingSec: number;
  elevationGainM: number;
  splits: RunSplit[];
  avgAccuracyM: number;
  rpe?: number;
  notes?: string;
  createdAt: string;
}

export type SetType = 'warmup' | 'working' | 'drop' | 'superset';

export type ExerciseInputMode =
  | 'weight_reps'
  | 'bodyweight_reps'
  | 'weighted_or_assisted'
  | 'timed_hold';

export type ExerciseEquipment =
  | 'Barbell'
  | 'Dumbbell'
  | 'Bodyweight'
  | 'Cable'
  | 'Machine'
  | 'Kettlebell'
  | 'Resistance Band'
  | 'Pull-Up Bar'
  | 'Cardio Machine'
  | 'Mat / Floor'
  | 'Wall'
  | 'None';

export type ExerciseIllustrationStyle =
  | 'stickman'
  | 'muscle_anatomy'
  | 'vector_2d'
  | 'model_3d'
  | 'biomechanics'
  | 'muscle_map'
  | 'hybrid';

export type ExerciseCategory =
  | 'strength'
  | 'calisthenics'
  | 'cardio'
  | 'mobility'
  | 'flexibility'
  | 'plyometrics'
  | 'balance'
  | 'yoga'
  | 'pelvic_floor'
  | 'rehab_education';

export type ExerciseDifficulty = 'beginner' | 'intermediate' | 'advanced';

export type ExerciseClassification =
  | 'general_fitness'
  | 'mobility'
  | 'flexibility'
  | 'rehab_education';

export type ExerciseGoalId =
  | 'v_taper'
  | 'six_pack_abs'
  | 'hypertrophy'
  | 'strength'
  | 'fat_loss_support'
  | 'chest'
  | 'broad_shoulders'
  | 'back'
  | 'arms'
  | 'legs'
  | 'glutes'
  | 'athletic_performance'
  | 'calisthenics_skills'
  | 'flexibility_mobility'
  | 'movement_posture'
  | 'general_fitness';

export interface ExerciseReference {
  org: string;
  title: string;
  url: string;
  checkedDate: string;
}

export interface ExerciseDefinition {
  id: string;
  name: string;
  muscleGroup: string;
  secondaryMuscles?: string[];
  equipment: ExerciseEquipment;
  inputMode: ExerciseInputMode;
  restSeconds: number;
  instructions?: string[];
  variations?: string[];
  isCustom?: boolean;
  // Extended guideline & classification fields (all optional for backward compatibility)
  category?: ExerciseCategory;
  difficulty?: ExerciseDifficulty;
  classification?: ExerciseClassification;
  purpose?: string;
  startingPosition?: string;
  movementDirection?: string;
  rangeOfMotion?: string;
  breathing?: string;
  recommendedPrescription?: string;
  commonMistakes?: string[];
  safetyNotes?: string[];
  beginnerModification?: string;
  progressions?: string[];
  references?: ExerciseReference[];
  supportsBilateral?: boolean;
  frameLabels?: [string, string, string];
  illustrationId?: string;
  disclaimerNote?: string;
  goals?: ExerciseGoalId[];
}

export interface ExerciseSet {
  id: string;
  type: SetType;
  weightKg: number;
  reps: number;
  durationSec?: number;
  rpe?: number;
  completed: boolean;
  variation?: string;
  assisted?: boolean;
}

export interface WorkoutExercise {
  id: string;
  name: string;
  muscleGroup: string;
  equipment?: ExerciseEquipment;
  inputMode?: ExerciseInputMode;
  restSeconds: number;
  notes?: string;
  sets: ExerciseSet[];
}

export type WeekdayKey = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

export interface WeeklyWorkoutDay {
  day: WeekdayKey;
  label: string;
  isRestDay: boolean;
  routineId?: string;
  exercises: WorkoutExercise[];
  notes?: string;
  scheduledTime?: string; // HH:mm optional preferred time
}

export interface WeeklyWorkoutPlan {
  id: string;
  name: string;
  syncToTasks: boolean;
  days: Record<WeekdayKey, WeeklyWorkoutDay>;
  updatedAt: string;
}

export interface GymRoutine {
  id: string;
  name: string;
  notes?: string;
  programId?: string;
  exercises: WorkoutExercise[];
  updatedAt: string;
}

export interface GymSession {
  id: string;
  taskId?: string;
  routineId?: string;
  programId?: string;
  plannedDay?: WeekdayKey;
  scheduledDate?: string; // YYYY-MM-DD local date fulfilled
  fromWeeklyPlan?: boolean;
  routineName: string;
  durationSec: number;
  totalVolumeKg: number;
  exercises: WorkoutExercise[];
  personalRecords?: string[];
  notes?: string;
  createdAt: string;
}

export interface ActiveProgramHistoryEntry {
  programId: string;
  programName: string;
  adoptedAt: string;
  endedAt: string;
  completedSessionsCount: number;
  status: 'paused' | 'completed' | 'switched' | 'discontinued';
}

export interface ActiveWorkoutProgramState {
  programId: string;
  programName: string;
  adoptedAt: string;
  status: 'active' | 'paused';
  adoptionMode: 'replaced_weekly' | 'added_to_routines';
  targetSessionsPerWeek: number;
  baselineSessionCount: number;
  history: ActiveProgramHistoryEntry[];
  updatedAt: string;
}

export interface CalisthenicsLog {
  id: string;
  taskId?: string;
  exercise: 'pushup' | 'pullup';
  variation: string;
  loadType: 'bodyweight' | 'weighted' | 'assisted';
  loadKg: number;
  sets: number[];
  date: string; // YYYY-MM-DD
  createdAt: string;
}

export interface StudyRecord {
  id: string;
  taskId?: string;
  subject: string;
  topic: string;
  kind: 'lecture' | 'practice' | 'assignment' | 'revision' | 'exam';
  durationMin: number;
  notes?: string;
  completed: boolean;
  date: string;
  createdAt: string;
}

export interface GateTopic {
  id: string;
  taskId?: string;
  subject: string;
  topic: string;
  status: 'todo' | 'studying' | 'revised' | 'mastered';
  accuracyPct?: number;
  questionsSolved: number;
  updatedAt: string;
}

export interface GateMockTest {
  id: string;
  taskId?: string;
  title: string;
  date: string;
  score: number;
  maxScore: number;
  accuracyPct: number;
  durationMin: number;
  weakTopics: string;
  createdAt: string;
}

export interface BookReadingSession {
  id: string;
  date: string; // YYYY-MM-DD
  minutes: number;
  pages: number;
  chapters?: number;
  note?: string;
  createdAt: string;
}

export interface BookRecord {
  id: string;
  taskId?: string;
  title: string;
  author: string;
  totalPages: number;
  currentPage: number;
  totalChapters: number;
  chaptersCompleted: number;
  totalMinutes: number;
  dailyGoalMinutes?: number;
  readingSessions?: BookReadingSession[];
  notes: { id: string; text: string; createdAt: string }[];
  finished: boolean;
  updatedAt: string;
}

export interface MeditationSession {
  id: string;
  taskId?: string;
  mode: 'timer' | 'box' | '4-7-8';
  durationSec: number;
  reflection?: string;
  createdAt: string;
}

export interface DailyHabitLog {
  date: string; // YYYY-MM-DD
  waterGlasses: number;
  waterTarget: number;
  sleepHours?: number;
  sleepTime?: string;
  wakeTime?: string;
  hygieneDone: string[];
  recoveryNote?: string;
}

export interface RelationshipLog {
  id: string;
  taskId?: string;
  category: 'family' | 'relationship' | 'social';
  subtype: string;
  title: string;
  durationMin?: number;
  notes?: string;
  date: string;
  createdAt: string;
}

export interface JournalEntry {
  id: string;
  taskId?: string;
  date: string;
  title: string;
  content: string;
  tag: 'reflection' | 'hobby' | 'skill' | 'responsibility';
  createdAt: string;
}

export interface AlarmEntry {
  id: string;
  taskId?: string;
  label: string;
  time: string; // HH:mm
  date?: string; // YYYY-MM-DD if one-time
  recurrence: 'none' | 'daily' | 'weekdays' | 'weekly';
  daysOfWeek?: number[];
  sound: 'pulse' | 'bell' | 'rise';
  vibrate: boolean;
  snoozeMinutes: number;
  enabled: boolean;
  lastTriggeredKey?: string;
}

export interface AchievementRecord {
  id: string;
  key: string;
  title: string;
  message: string;
  recoveryNote: string;
  earnedAt: string;
}

export interface StreakHistorySpan {
  startDate: string; // YYYY-MM-DD (local)
  endDate: string;   // YYYY-MM-DD (local)
  length: number;
  isCurrent: boolean;
}

export interface StreakRecordMeta {
  bestStreak: number;
  qualifiedDays: string[]; // sorted unique YYYY-MM-DD local dates
  updatedAt: string;
}

export type AIJobStatus =
  | 'queued'
  | 'processing'
  | 'streaming'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface AIJobMetrics {
  ttftMs?: number;
  totalMs?: number;
  model: string;
  thinkingLevel: AIThinkingLevel;
  chunkCount: number;
  contextChars: number;
  historyCount: number;
  retried?: boolean;
  searchUsed?: boolean;
  escalatedFrom?: string;
  toolsUsed?: string[];
}

export interface AIGenerationJob {
  jobId: string;
  idempotencyKey: string;
  conversationId: string;
  userMessageId: string;
  assistantMessageId: string;
  status: AIJobStatus;
  content: string;
  error?: string;
  errorCode?: string;
  citations?: AICitation[];
  searchUsed?: boolean;
  createdAt: string;
  updatedAt: string;
  startedAt?: string;
  firstTokenAt?: string;
  completedAt?: string;
  metrics: AIJobMetrics;
}

export interface LocalAIJobRecord {
  jobId: string;
  idempotencyKey: string;
  ownerUid?: string;
  conversationId: string;
  userMessageId: string;
  assistantMessageId: string;
  status: AIJobStatus;
  content: string;
  error?: string;
  errorCode?: string;
  contextSummary?: string;
  knowledgeExcerpts?: string;
  createdAt: string;
  updatedAt: string;
  notified?: boolean;
  /** True if POST /api/ai/chat/jobs has not succeeded yet (e.g. sent while offline/dropping) */
  needsSubmit?: boolean;
  searchEnabled?: boolean;
  escalatedFrom?: string;
  engineMode?: AIEngineMode;
  toolsUsed?: string[];
  thinkingLevel?: AIThinkingLevel;
  citations?: AICitation[];
  searchUsed?: boolean;
  engineLabel?: string;
}

export type AIEngineMode = 'auto' | 'offline' | 'online';

export type AIThinkingLevel = 'minimal' | 'low' | 'medium' | 'high';

export interface AICitation {
  url: string;
  title?: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: string;
  offline?: boolean;
  jobId?: string;
  status?: 'sending' | 'streaming' | 'completed' | 'failed' | 'interrupted' | 'cancelled';
  error?: string;
  source?: 'local_llm' | 'online_server' | 'offline_kb';
  modelName?: string;
  backendUsed?: string;
  metrics?: {
    loadTimeMs?: number;
    firstTokenMs?: number;
    totalMs?: number;
    tokensPerSec?: number;
  };
  needsLiveInfoNote?: boolean;
  /** Selected mode when this message was answered */
  engineMode?: AIEngineMode;
  /** Honest user-visible badge identifying the real engine that produced this reply */
  engineLabel?: string;
  /** Set when AUTO tried a local engine first and escalated to online Gemini */
  escalatedFrom?: string;
  escalatedReason?: string;
  /** True only when live Google Search grounding was actually enabled and invoked */
  searchUsed?: boolean;
  /** Legacy alias synced to cloud chat history */
  webSearchUsed?: boolean;
  /** Real validated web citation links returned by Google Search grounding */
  citations?: AICitation[];
  /** Legacy alias for web citation links in cloud chat history */
  sources?: AICitation[];
  /** Adaptive reasoning level selected by Gemini Helium backend */
  thinkingLevel?: AIThinkingLevel;
  /** Deterministic LEVEL UP specialist tools attached as source of truth */
  toolsUsed?: string[];
  /** True when local knowledge retrieval found insufficient coverage */
  insufficientKnowledge?: boolean;
  /** Short distinction note separating retrieved facts from reasoning */
  groundingNote?: string;
}

export type AIConversationSyncStatus = 'local' | 'syncing' | 'synced' | 'error';

export interface AIConversation {
  id: string;
  ownerUid?: string;
  title: string;
  titleAuto?: boolean;
  messages: ChatMessage[];
  messageCount: number;
  preview: string;
  createdAt: string;
  updatedAt: string;
  lastSyncedAt?: string;
  syncStatus: AIConversationSyncStatus;
  syncError?: string;
}

export interface AIConversationTombstone {
  id: string;
  ownerUid?: string;
  deletedAt: string;
}

export interface RecoverySnapshot {
  id: string;
  label: string;
  createdAt: string;
  version: number;
  taskCount: number;
  payload: string;
}

export interface AppSettings {
  theme: 'dark' | 'light';
  accent: AccentTheme;
  fontScale: FontScale;
  sparkStyle: SparkStyle;
  sparkIntensity: SparkIntensity;
  sparkSpeed: SparkSpeed;
  sparkBackground: SparkBackground;
  disableSparkAnimation: boolean;
  reduceMotion: boolean;
  dailyReminderEnabled: boolean;
  dailyReminderTime: string;
  achievementNotifications: boolean;
  aiCompletionNotifications?: boolean;
  quietHoursEnabled: boolean;
  quietStart: string;
  quietEnd: string;
  alarmSound: 'pulse' | 'bell' | 'rise';
  alarmVibrate: boolean;
  alarmSnoozeMin: number;
  aiShareSchedule: boolean;
  aiShareFitness: boolean;
  aiShareStudy: boolean;
  /** Separate opt-in for personal reading records (books, pages, reading logs) */
  aiShareReading?: boolean;
  /** Separate opt-in for discipline focus sessions, morning routines, and streak consistency */
  aiShareDiscipline?: boolean;
  /** Separate opt-in for sleep, hydration, meditation, and reflection counts (never Secret Chamber or Urge Control) */
  aiShareWellbeing?: boolean;
  aiRecommendationTone: 'minimal' | 'balanced';
  weekStart: 'monday' | 'sunday';
  distanceUnit: 'km' | 'mi';
  weightUnit: 'kg' | 'lb';
  personalSignature: string;
  hideGpsOnCardsByDefault: boolean;
  showHealthCategoriesInStats: boolean;
  vaultBackupConsent: boolean;
  exerciseIllustrationStyle?: ExerciseIllustrationStyle;
  notificationSystem?: NotificationSystemSettings;
}

// --- Universal Intelligent Notification System ---

export type NotificationIntelligenceMode = 'essential' | 'balanced' | 'proactive' | 'custom';

export type NotificationCategoryId =
  | 'tasks'
  | 'planning'
  | 'streaks'
  | 'achievements'
  | 'running'
  | 'gym'
  | 'study'
  | 'reading'
  | 'wellbeing'
  | 'ai'
  | 'reports'
  | 'discipline'
  | 'system';

export type NotificationKind =
  | 'reminder'
  | 'achievement'
  | 'observation'
  | 'suggestion'
  | 'critical';

export type NotificationIntelligenceLevel = 'none' | 'low' | 'medium' | 'high';

export type NotificationFrequency = 'realtime' | 'hourly' | 'daily' | 'weekly' | 'monthly';

export type NotificationPriority = 'low' | 'normal' | 'high' | 'critical';

export type NotificationPreviewPrivacy = 'full' | 'title_only' | 'private';

export type NotificationActionType =
  | 'open_task'
  | 'complete_task'
  | 'open_planning'
  | 'open_stats'
  | 'open_running'
  | 'open_gym'
  | 'open_study'
  | 'open_reading'
  | 'open_wellbeing'
  | 'open_ai'
  | 'open_discipline'
  | 'view_achievement'
  | 'review_report'
  | 'snooze'
  | 'dismiss';

export interface NotificationCategoryConfig {
  enabled: boolean;
  intelligence: NotificationIntelligenceLevel;
  frequency: NotificationFrequency;
  preferredTime: string; // HH:mm
  minThreshold?: number;
  respectQuietHours: boolean;
  priority: NotificationPriority;
  groupInSummary: boolean;
}

export interface NotificationSystemSettings {
  mode: NotificationIntelligenceMode;
  maxDailyOrdinary: number;
  maxDailyAI: number;
  minCooldownMinutes: number;
  respectQuietHours: boolean;
  dndEnabled: boolean;
  deliveryMode: 'immediate' | 'scheduled';
  previewPrivacy: NotificationPreviewPrivacy;
  pauseNonEssential: boolean;
  weeklyReportDay: number; // 0=Sun..6=Sat
  weeklyReportTime: string; // HH:mm
  monthlyReportDay: number; // 1..28
  monthlyReportTime: string; // HH:mm
  categories: Record<NotificationCategoryId, NotificationCategoryConfig>;
}

export interface NotificationActionDescriptor {
  id: string;
  label: string;
  type: NotificationActionType;
  targetId?: string;
  snoozeMinutes?: number;
}

export interface NotificationRecord {
  id: string;
  dedupeKey: string;
  category: NotificationCategoryId;
  kind: NotificationKind;
  priority: NotificationPriority;
  title: string;
  body: string;
  privacySafeBody: string;
  createdAt: string;
  read: boolean;
  dismissed: boolean;
  acted?: boolean;
  snoozedUntil?: string;
  linkedType?: 'task' | 'goal' | 'run' | 'gym' | 'study' | 'book' | 'achievement' | 'report' | 'ai' | 'system';
  linkedId?: string;
  actions: NotificationActionDescriptor[];
  groupedCount?: number;
  sourceDataSummary?: string;
}

export interface NotificationDismissalStat {
  category: NotificationCategoryId;
  dismissCount: number;
  lastDismissedAt: string;
  cooldownFactor: number;
  mutedSuggested?: boolean;
}

export type SyncStatus =
  | 'local_only'
  | 'synced'
  | 'pending'
  | 'syncing'
  | 'error'
  | 'conflict';

export interface ProgressLogEntry {
  id: string;
  rawText: string;
  activityName: string;
  category?: string;
  quantity?: number;
  unit?: string;
  sets?: number;
  durationMin?: number;
  subjectOrBook?: string;
  pages?: number;
  date: string; // YYYY-MM-DD
  time?: string; // HH:mm
  notes?: string;
  photoDataUrl?: string;
  isAchievement?: boolean;
  achievementTitle?: string;
  linkedTaskId?: string;
  aiParsed?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CardDesignSnapshot {
  template: string;
  theme: string;
  accent: string;
  layout: string;
  format: 'story' | 'square' | 'portrait';
  fontStyle?: string;
  textScale?: string;
  glowIntensity?: string;
  borderStyle?: string;
  alignment?: string;
  spacing?: string;
  bgPreset?: string;
  tagline?: string;
  achievementTitle?: string;
  signature: string;
  showBranding: boolean;
  useArtworkBg: boolean;
  hideGpsEndpoints: boolean;
  showRoute?: boolean;
  routeStyle?: string;
  routeColor?: string;
  routeScale?: number;
  routeOffsetX?: number;
  routeOffsetY?: number;
  metricToggles?: Record<string, boolean>;
}

export interface SavedActivityCard {
  id: string;
  title: string;
  subtitle: string;
  dateLabel: string;
  sourceKind: 'run' | 'gym' | 'calisthenics' | 'study' | 'reading' | 'achievement' | 'progress' | 'custom';
  sourceId?: string;
  metrics: { key: string; label: string; value: string; enabled: boolean }[];
  routePoints?: GpsPoint[];
  thumbnailDataUrl?: string;
  design: CardDesignSnapshot;
  createdAt: string;
  updatedAt: string;
}

export interface LevelUpState {
  schemaVersion?: number;
  ownerUid?: string;
  version: number;
  updatedAt: string;
  deviceId: string;
  lastSyncedAt?: string;
  tasks: TaskItem[];
  goals: FlexibleGoal[];
  runs: RunRecord[];
  gymRoutines: GymRoutine[];
  gymSessions: GymSession[];
  weeklyWorkoutPlan?: WeeklyWorkoutPlan;
  activeWorkoutProgram?: ActiveWorkoutProgramState;
  calisthenicsLogs: CalisthenicsLog[];
  customExercises?: ExerciseDefinition[];
  studyRecords: StudyRecord[];
  gateTopics: GateTopic[];
  gateMocks: GateMockTest[];
  books: BookRecord[];
  meditations: MeditationSession[];
  habits: Record<string, DailyHabitLog>;
  relationships: RelationshipLog[];
  journals: JournalEntry[];
  alarms: AlarmEntry[];
  achievements: AchievementRecord[];
  chatHistory: ChatMessage[];
  progressLogs?: ProgressLogEntry[];
  customProgressCategories?: string[];
  savedCards?: SavedActivityCard[];
  streakRecord?: StreakRecordMeta;
  notificationHistory?: NotificationRecord[];
  notificationDismissStats?: Record<string, NotificationDismissalStat>;
  notificationSentKeys?: string[];
  discipline?: DisciplineState;
  wellbeing?: WellbeingConfig;
  wakeUpAlarms?: WakeUpAlarm[];
  wakeUpHistory?: WakeUpHistoryRecord[];
  wakeUpSettings?: WakeUpSettings;
  postureScans?: PostureScanRecord[];
  outfitScans?: OutfitScanRecord[];
  bodyScanSettings?: BodyScanSettings;
  bodyMeasurements?: BodyMeasurementEntry[];
  personalMemory?: PersonalMemoryEntry[];
  attendanceRecords?: AttendanceRecord[];
  attendanceTargetPct?: number;
  examDeadlines?: ExamDeadline[];
  autoPlanPrefs?: AutoPlanPreferences;
  settings: AppSettings;
  reviewNotes: Record<string, string>;
  hasLoadedSample?: boolean;
}

// --- Wellbeing & Real Android Screen-Time Intelligence ---

export type WellbeingAppCategory =
  | 'unclassified'
  | 'productive'
  | 'educational'
  | 'communication'
  | 'entertainment'
  | 'social'
  | 'system';

export interface WellbeingAppUsage {
  packageName: string;
  label: string;
  totalForegroundMs: number;
  todayForegroundMs: number;
  launchCount: number;
  todayLaunchCount: number;
  lastTimeUsed: number;
  isSelf?: boolean;
}

export interface WellbeingDailyTotal {
  date: string; // YYYY-MM-DD local
  totalForegroundMs: number;
  launchCount: number;
}

export interface WellbeingUsageSnapshot {
  collectedAt: number;
  rangeDays: number;
  dataSource: 'events' | 'daily_buckets';
  launchCountSource: 'events' | 'unavailable';
  screenOnTimeExact: false;
  todayTotalForegroundMs: number;
  todayLaunchCount: number;
  todaySwitchCount: number;
  todayLateNightMs: number;
  dailyTotals: WellbeingDailyTotal[];
  hourlyTodayMs: number[];
  apps: WellbeingAppUsage[];
  disclaimer: string;
}

export interface WellbeingConfig {
  /** Whether the user has opted into local UsageStatsManager collection inside LEVEL UP */
  trackingEnabled: boolean;
  /** Whether Android background polling (AlarmManager + WorkManager) runs while LEVEL UP is closed */
  backgroundMonitorEnabled?: boolean;
  /** Background polling interval in minutes (5–60, default 15) */
  backgroundCheckIntervalMin?: number;
  /** Separate explicit consent to include summarised screen-time metrics in AI prompts (OFF by default) */
  aiShareUsageData: boolean;
  /** Daily accumulated foreground time goal in minutes (0 = unset) */
  dailyTargetMin: number;
  /** Per-app daily foreground goals in minutes, keyed by Android packageName */
  perAppGoalsMin: Record<string, number>;
  /** User-assigned app categories — never auto-guessed purely from package name */
  appCategories: Record<string, WellbeingAppCategory>;
  /** Gentle break reminder interval in minutes while using LEVEL UP (0 = off) */
  breakReminderMin: number;
  /** Preferred start of evening digital wind-down window (HH:mm) */
  eveningWindDownStart: string;
  /** Whether user acknowledged the Usage Access permission explainer */
  consentAcknowledgedAt?: string;
  /** Last timestamp the permission explainer was dismissed */
  dismissedPermissionAt?: string;
  /** Latest real snapshot read from Android UsageStatsManager */
  lastSnapshot?: WellbeingUsageSnapshot;
  /** Compact local history keyed by YYYY-MM-DD (only populated from genuine Android readings) */
  dailyHistory: Record<string, WellbeingDailyTotal>;
  updatedAt: string;
}

// --- Discipline Module ---

export type DisciplineInterventionMode = 'adaptive' | 'gentle' | 'moderate' | 'strong' | 'paused';
export type DisciplineLevel = 1 | 2 | 3;
export type DistractionAppCategory = 'social' | 'video' | 'gaming' | 'news' | 'manhwa' | 'other';
export type RoutineVariant = 'full' | 'short' | 'weekend' | 'custom';
export type EnergyLevel = 'low' | 'medium' | 'high';
export type DayContextType = 'college' | 'holiday' | 'weekend' | 'exam' | 'recovery' | 'busy';

export interface DistractionTimeWindow {
  start: string; // HH:mm
  end: string;   // HH:mm
}

export interface DistractionAppRule {
  id: string;
  name: string;
  packageName?: string;
  category: DistractionAppCategory;
  dailyLimitMin: number;
  restrictedWindows: DistractionTimeWindow[];
  interventionEnabled: boolean;
  /** Entertainment-safe categories (e.g. Manhwa Reading) are not treated as harmful scrolling */
  isEntertainmentSafe: boolean;
  reopenAlertThreshold: number;
  customMessage?: string;
}

export interface AppUsageLog {
  id: string;
  appId: string;
  date: string; // YYYY-MM-DD
  minutes: number;
  openCount: number;
  interruptedCount: number;
  choseAlternativeCount: number;
  continuedCount: number;
  source: 'manual' | 'native_android';
  updatedAt: string;
}

export interface FocusSessionRecord {
  id: string;
  label: string;
  targetMinutes: number;
  actualMinutes: number;
  completed: boolean;
  energyLevel: EnergyLevel;
  distractionsAvoided: number;
  startedAt: string;
  endedAt?: string;
}

export interface RoutineStep {
  id: string;
  title: string;
  kind: 'wake' | 'reading' | 'exercise' | 'hygiene' | 'meal' | 'work' | 'custom';
  defaultMinutes: number;
  flexible: boolean;
  optionalMetrics?: 'reading' | 'workout' | 'none';
  notes?: string;
}

export interface MorningRoutineConfig {
  activeVariant: RoutineVariant;
  wakeWindowStart: string; // HH:mm
  wakeWindowEnd: string;   // HH:mm
  flexibleMode: boolean;
  variants: Record<RoutineVariant, RoutineStep[]>;
}

export interface RoutineCompletionLog {
  id: string;
  date: string; // YYYY-MM-DD
  variant: RoutineVariant;
  stepId: string;
  stepTitle: string;
  status: 'completed' | 'skipped' | 'rescheduled';
  durationMin?: number;
  pagesRead?: number;
  chaptersRead?: number;
  notes?: string;
  createdAt: string;
}

export interface DisciplineOverrideLog {
  id: string;
  date: string;
  appId?: string;
  reason: string;
  durationMin: number;
  createdAt: string;
}

export interface DisciplineDayContext {
  date: string;
  dayType: DayContextType;
  energyLevel: EnergyLevel;
  availableMorningMin: number;
}

export interface DisciplineNotificationPrefs {
  morningReading: boolean;
  workoutReminder: boolean;
  focusReminder: boolean;
  doomscrollIntervention: boolean;
  urgeReminder: boolean;
  consistencyRecognition: boolean;
  weeklySummary: boolean;
}

export interface DisciplineState {
  interventionMode: DisciplineInterventionMode;
  activeLevel: DisciplineLevel;
  adaptiveEnabled: boolean;
  pausedUntil?: string;
  interruptionMessage: string;
  exceptions: string[];
  trackedApps: DistractionAppRule[];
  appUsageLogs: AppUsageLog[];
  focusSessions: FocusSessionRecord[];
  morningRoutine: MorningRoutineConfig;
  routineLogs: RoutineCompletionLog[];
  overrideLogs: DisciplineOverrideLog[];
  dayContext: DisciplineDayContext;
  notificationPrefs: DisciplineNotificationPrefs;
  pauseOverlayEnabled?: boolean;
  pauseOverlaySeconds?: number;
  updatedAt: string;
}

// Isolated encrypted Private Urge Control vault (never stored in LevelUpState or Firestore)
export interface UrgeLogEntry {
  id: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  intensity: number; // 1-5
  triggers: string[];
  outcome: 'managed' | 'delayed' | 'slipped';
  alternativeUsed?: string;
  recoveryNote?: string;
  createdAt: string;
}

export interface UrgeVaultData {
  profile: 'urge_control';
  delayChallengeMinutes: number;
  customTriggers: string[];
  entries: UrgeLogEntry[];
  updatedAt: string;
}

// Secret Chamber isolated vault models
export interface HormoneLabRecord {
  id: string;
  testDate: string;
  marker: string;
  value: string;
  unit: string;
  referenceRange: string;
  notes?: string;
  createdAt: string;
}

export interface MaleHealthEntry {
  id: string;
  date: string;
  masturbationCount: number;
  sexualActivityCount: number;
  libido: number; // 1-5
  morningErection: 'unspecified' | 'yes' | 'no';
  energy: number;
  sleepHours: number;
  mood: string;
  stress: number;
  symptoms: string;
  notes?: string;
  createdAt: string;
}

export interface FemaleCycleEntry {
  id: string;
  startDate: string;
  endDate?: string;
  symptoms: string;
  painLevel: number; // 0-10
  mood: string;
  energy: number;
  pregnancyMode?: boolean;
  pregnancyNotes?: string;
  notes?: string;
  createdAt: string;
}

export interface MaleVaultData {
  profile: 'male';
  entries: MaleHealthEntry[];
  labs: HormoneLabRecord[];
  updatedAt: string;
}

export interface FemaleVaultData {
  profile: 'female';
  cycles: FemaleCycleEntry[];
  labs: HormoneLabRecord[];
  pregnancyTrackingEnabled: boolean;
  updatedAt: string;
}

export const CATEGORY_META: Record<
  TaskCategory,
  { label: string; shortLabel: string; workspace: WorkspaceType; color: string }
> = {
  btech_study: { label: 'BTech Study', shortLabel: 'BTech', workspace: 'study', color: '#8b5cf6' },
  gate_prep: { label: 'GATE Prep', shortLabel: 'GATE', workspace: 'gate', color: '#a855f7' },
  reading: { label: 'Personal Reading', shortLabel: 'Reading', workspace: 'reading', color: '#22d3ee' },
  running_jog: { label: 'Endurance / Jog', shortLabel: 'Jog', workspace: 'running', color: '#10b981' },
  running_sprint: { label: 'Sprint / Intervals', shortLabel: 'Sprint', workspace: 'running', color: '#f59e0b' },
  gym: { label: 'Gym & Strength', shortLabel: 'Gym', workspace: 'gym', color: '#f97316' },
  meditation: { label: 'Meditation & Calm', shortLabel: 'Calm', workspace: 'meditation', color: '#38bdf8' },
  health_habit: { label: 'Sleep & Health', shortLabel: 'Health', workspace: 'health', color: '#34d399' },
  family: { label: 'Family Connection', shortLabel: 'Family', workspace: 'social', color: '#fbbf24' },
  relationship: { label: 'Relationship Time', shortLabel: 'Partner', workspace: 'social', color: '#f472b6' },
  social: { label: 'Friends & Social', shortLabel: 'Friends', workspace: 'social', color: '#60a5fa' },
  general: { label: 'General & Growth', shortLabel: 'General', workspace: 'general', color: '#94a3b8' },
};

export const WORKSPACE_LABELS: Record<WorkspaceType, string> = {
  study: 'BTech Study Workspace',
  gate: 'GATE Preparation Workspace',
  reading: 'Personal Reading Workspace',
  running: 'Running GPS Tracker',
  gym: 'Gym & Calisthenics Workspace',
  meditation: 'Meditation & Breathing',
  health: 'Sleep & Health Habits',
  social: 'Family, Partner & Friends',
  general: 'Tasks & Journaling',
};

// ============================================================================
// Module 1: Wake-Up Missions (Independent Native Android + Web Alarm Engine)
// ============================================================================

export type WakeUpMissionType = 'pushup' | 'squat' | 'plank';
export type WakeUpDifficulty = 'gentle' | 'moderate' | 'challenging';
export type WakeUpAlarmSound = 'alarm_default' | 'bell' | 'pulse' | 'rise';
export type WakeUpDayNumber = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0=Sun..6=Sat
export type WakeUpBackupMissionType = 'breathing_hold' | 'tap_sequence';

export type WakeUpAlarmState =
  | 'scheduled'
  | 'triggered'
  | 'ringing'
  | 'mission_ready'
  | 'mission_in_progress'
  | 'mission_completed'
  | 'emergency_dismissal'
  | 'cancelled'
  | 'failed';

export interface WakeUpAlarm {
  id: string;
  label: string;
  time: string; // HH:mm
  enabled: boolean;
  repeatDays: WakeUpDayNumber[]; // Empty => one-time alarm
  oneTimeDate?: string; // YYYY-MM-DD local date when repeatDays is empty
  sound: WakeUpAlarmSound;
  soundUri?: string;
  soundTitle?: string;
  volumePct: number; // 10..100
  vibrate: boolean;
  difficulty: WakeUpDifficulty;
  eligibleExercises: WakeUpMissionType[];
  repTargets?: Partial<Record<'pushup' | 'squat', number>>;
  plankSeconds?: number;
  backupMissionType: WakeUpBackupMissionType;
  snoozeEnabled: boolean;
  snoozeMinutes: number;
  maxSnoozes: number;
  state: WakeUpAlarmState;
  lastMissionType?: WakeUpMissionType;
  nextTriggerAtMs?: number;
  lastTriggeredKey?: string; // YYYY-MM-DD_HH:mm
  snoozeUntilMs?: number;
  snoozeCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface WakeUpHistoryRecord {
  id: string;
  alarmId: string;
  alarmLabel: string;
  scheduledTime: string;
  triggeredAt: string;
  completedAt: string;
  durationSec: number;
  outcome: 'mission_completed' | 'backup_completed' | 'emergency_dismissal' | 'failed';
  missionType?: WakeUpMissionType;
  difficulty: WakeUpDifficulty;
  targetValue?: number;
  achievedValue?: number;
  unit?: 'reps' | 'seconds';
  snoozeCount: number;
  loggedToGym?: boolean;
  emergencyReason?: string;
  notes?: string;
}

export interface WakeUpSettings {
  defaultDifficulty: WakeUpDifficulty;
  defaultVolumePct: number;
  defaultSound: WakeUpAlarmSound;
  defaultVibrate: boolean;
  defaultEligibleExercises: WakeUpMissionType[];
  defaultBackupMission: WakeUpBackupMissionType;
  allowSnoozeByDefault: boolean;
  defaultSnoozeMinutes: number;
  defaultMaxSnoozes: number;
  gentleWarmupSec: number;
  voiceCuesEnabled: boolean;
  showLivePoseSkeleton: boolean;
  requireExplicitEmergencyConfirm: boolean;
  updatedAt: string;
}

// ============================================================================
// Module 2: Body, Posture & Outfit Scans (Camera Pose + Consent-Gated AI)
// ============================================================================

export type PostureViewMode = 'front' | 'side';
export type PostureConfidenceLevel = 'high' | 'moderate' | 'low';
export type PostureIndicatorStatus = 'balanced' | 'slight_variation' | 'notable_variation' | 'unavailable';

export interface PostureLandmarkSnapshot {
  id: number;
  name: string;
  x: number;
  y: number;
  visibility: number;
}

export type PostureIndicatorKey =
  | 'head_position'
  | 'shoulder_alignment'
  | 'hip_alignment'
  | 'trunk_alignment'
  | 'knee_alignment'
  | 'ankle_alignment'
  | 'overall_posture';

export interface PostureIndicator {
  key: PostureIndicatorKey;
  label: string;
  status: PostureIndicatorStatus;
  metricLabel: string;
  observation: string;
  cue?: string;
  confidence: number;
  recommendedExerciseIds: string[];
}

export interface PostureScanRecord {
  id: string;
  viewMode: PostureViewMode;
  createdAt: string;
  overallConfidence: number;
  confidenceLevel: PostureConfidenceLevel;
  visibilitySummary: string;
  missingLandmarks: string[];
  warnings: string[];
  landmarks: PostureLandmarkSnapshot[];
  dominantSide?: 'left' | 'right';
  framingQuality?: 'good' | 'incomplete' | 'too_close' | 'too_far' | 'tilted';
  framingNote?: string;
  alignmentBalancePct?: number;
  focusAreas?: string[];
  metrics: {
    headTiltDeg?: number;
    earShoulderAngleDeg?: number;
    shoulderTiltDeg?: number;
    shoulderHipWidthRatio?: number;
    hipTiltDeg?: number;
    trunkLeanDeg?: number;
    forwardHeadOffsetRatio?: number;
    pelvicKneeOffsetPct?: number;
    plumbLineOffsetPct?: number;
    kneeAngleDeg?: number;
    kneeSymmetryDeltaPct?: number;
    ankleSymmetryDeltaPct?: number;
  };
  indicators: PostureIndicator[];
  summary: string;
  recommendedExerciseIds: string[];
  hasStoredPhoto?: boolean;
  notes?: string;
}

export type OutfitOccasion =
  | 'casual'
  | 'smart_casual'
  | 'formal'
  | 'gym_activewear'
  | 'streetwear'
  | 'everyday'
  | 'special_occasion';

export interface OutfitPaletteSwatch {
  name: string;
  hex: string;
  zone: 'top' | 'mid' | 'bottom' | string;
}

export interface OutfitScanRecord {
  id: string;
  createdAt: string;
  occasion: OutfitOccasion;
  source: 'camera' | 'gallery';
  visibleItems: string[];
  occasionFit?: string;
  harmonyType?: string;
  paletteSwatches?: OutfitPaletteSwatch[];
  contrastLabel?: string;
  colorAnalysis: string;
  fitAndProportions: string;
  silhouetteBalance?: string;
  layeringAndAccessories: string;
  fabricAndTextureNotes?: string;
  footwearAndGroomingNote?: string;
  seasonAndWeatherFit?: string;
  whatWorksWell: string[];
  improvements: string[];
  quickUpgrades?: string[];
  colorPairingIdeas?: string[];
  alternativeIdeas: string[];
  missingOrUncertain?: string[];
  imageQualityNote?: string;
  processedVia: 'server_ai' | 'local_offline';
  hasStoredPhoto?: boolean;
  notes?: string;
}

export interface BodyScanSettings {
  storePhotosLocally: boolean;
  externalOutfitAiConsent: boolean;
  externalAiConsentTimestamp?: string;
  showPoseLandmarksOverlay: boolean;
  preferredPostureView: PostureViewMode;
  excludeScansFromCloudSync: boolean;
  updatedAt: string;
}

