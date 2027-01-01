export const KNOWLEDGE_BASE_VERSION = '3.0.0';

export type KnowledgeDomainKey =
  | 'physical'
  | 'discipline'
  | 'academic'
  | 'reading'
  | 'productivity'
  | 'psychology'
  | 'longterm'
  | 'levelup_system';

export interface KnowledgeArticle {
  id: string;
  domainKey?: KnowledgeDomainKey;
  domain: string;
  title: string;
  summary: string;
  takeaways: string[];
  keywords: string[];
  sourceNote: string;
  version?: string;
  keyConcepts?: string[];
  examples?: string[];
  formulas?: string[];
  references?: string[];
  reviewDate?: string;
  warnings?: string[];
}

export const KNOWLEDGE_DOMAIN_LABELS: Record<KnowledgeDomainKey, string> = {
  physical: 'A. Physical Development',
  discipline: 'B. Discipline & Behaviour',
  academic: 'C. Academic & Intellectual',
  reading: 'D. Reading & Knowledge',
  productivity: 'E. Productivity & Life',
  psychology: 'F. Psychology & Growth',
  longterm: 'G. Long-Term Development',
  levelup_system: 'H. LEVEL UP System Rules',
};

export const KNOWLEDGE_BASE: KnowledgeArticle[] = [
  // =========================================================================
  // A. PHYSICAL DEVELOPMENT
  // =========================================================================
  {
    id: 'phys-progressive-overload',
    domainKey: 'physical',
    domain: 'Physical Development',
    title: 'Progressive Overload & Hypertrophy',
    summary:
      'Muscle hypertrophy and strength require gradually increasing mechanical tension over time—not chasing random exhaustion every workout.',
    takeaways: [
      'Use double progression: keep load fixed until you hit the top of your target rep range (e.g. 3×12 with clean form), then add 2.5–5% load and build back up from the bottom (3×8).',
      'Weekly effective volume for most natural lifters sits around 10–20 hard sets per muscle group (1–3 reps in reserve, RIR) split across 2+ sessions.',
      'Track total session volume (sets × reps × load) against your own prior logged sessions; deload 30–40% volume every 5–8 weeks if joints ache or performance drops.',
      'Form and full range of motion beat ego weight—controlled eccentrics (2–3 s lowering) produce more stimulus with lower injury risk.',
    ],
    keywords: [
      'progressive overload', 'hypertrophy', 'strength', 'muscle', 'sets', 'reps',
      'gym', 'workout', 'lifting', 'weight', 'volume', 'rir', 'deload', 'programming',
      'pushup', 'pullup', 'calisthenics',
    ],
    sourceNote: 'Foundational exercise science & resistance training guidelines (Schoenfeld / NSCA principles).',
    version: '2.0.0',
  },
  {
    id: 'phys-running-cardio',
    domainKey: 'physical',
    domain: 'Physical Development',
    title: 'Cardiovascular Fitness, Running & Sprints',
    summary:
      'Separating easy aerobic volume from hard threshold or sprint work builds endurance and speed while minimizing overtraining and shin/knee injuries.',
    takeaways: [
      'Follow an ~80/20 split: roughly 80% of running time at an easy conversational pace (Zone 2) and ~20% for tempo, intervals, or sprints.',
      'Increase weekly running distance by no more than ~10% per week to let tendons and bones adapt safely.',
      'Always precede sprint or interval sessions with 8–12 minutes of dynamic warm-up (leg swings, skips, build-up strides) and finish with a gentle cooldown walk.',
      'Leave at least 48 hours between demanding sprint sessions or hard leg strength days.',
    ],
    keywords: [
      'run', 'running', 'jog', 'jogging', 'sprint', 'interval', 'pace', 'tempo',
      'cardio', 'endurance', 'vo2', 'zone 2', '5km', '10km', 'stamina', 'heart rate',
    ],
    sourceNote: 'Polarized endurance training & running injury-prevention guidelines.',
    version: '2.0.0',
  },
  {
    id: 'phys-recovery-mobility',
    domainKey: 'physical',
    domain: 'Physical Development',
    title: 'Recovery, Sleep, Mobility & Injury Prevention',
    summary:
      'Training only creates the stimulus; adaptation actually happens during sleep, hydration, protein intake, and low-stress recovery.',
    takeaways: [
      'Aim for 7–9 hours of consistent sleep—keep wake time steady even after a late study night to protect circadian rhythm.',
      'Use brief daily mobility (hips, thoracic spine, ankles, shoulders — 5–10 minutes) and reserve static stretching for post-workout cooldowns.',
      'Distinguish normal muscle soreness (DOMS: dull, symmetric, fades with warm-up) from injury warning signs (sharp, one-sided, joint swelling, worsening under load).',
      'After an unusually high-volume day, prioritize electrolytes, whole-food protein, walking, and light mobility instead of stacking another maximal session.',
    ],
    keywords: [
      'recovery', 'rest', 'sleep', 'mobility', 'flexibility', 'stretch', 'injury',
      'soreness', 'doms', 'pain', 'joint', 'warm up', 'cooldown', 'overtraining', 'tired',
    ],
    sourceNote: 'Sports recovery, sleep hygiene, and musculoskeletal injury-prevention principles.',
    version: '2.0.0',
  },
  {
    id: 'phys-nutrition-basics',
    domainKey: 'physical',
    domain: 'Physical Development',
    title: 'Nutrition Fundamentals & Hydration',
    summary:
      'Sustainable energy for workouts and studying comes from protein adequacy, whole-food carbohydrates, micronutrients, and steady hydration—not crash diets.',
    takeaways: [
      'For active strength/running training, target roughly 1.6–2.0 g protein per kg of bodyweight daily spread across 3–4 meals.',
      'Pair complex carbohydrates (rice, oats, millets, potatoes, fruit) before/after intense training or long study blocks to sustain glycogen and focus.',
      'Keep hydration steady: drink a glass of water shortly after waking and replace sweat losses around running or gym sessions (pale-yellow urine is a simple check).',
      'Fat loss or muscle gain works best gradually (~0.25–0.5 kg/week shift) rather than extreme deficits that tank mood, immunity, and academics.',
    ],
    keywords: [
      'nutrition', 'protein', 'diet', 'calories', 'carbs', 'fat', 'water', 'hydration',
      'electrolytes', 'meal', 'breakfast', 'energy', 'cut', 'bulk', 'health',
    ],
    sourceNote: 'Evidence-based general sports nutrition fundamentals (non-clinical).',
    version: '2.0.0',
  },

  // =========================================================================
  // B. DISCIPLINE & BEHAVIOURAL DEVELOPMENT
  // =========================================================================
  {
    id: 'disc-habit-formation',
    domainKey: 'discipline',
    domain: 'Discipline & Behaviour',
    title: 'Habit Formation & Sustainable Routines',
    summary:
      'Habits stick when you make them obvious, tiny to start, and rewarding to repeat—never by relying on raw willpower all day.',
    takeaways: [
      'Use the cue → craving → response → reward loop: attach a new habit to an existing anchor ("After morning water, I review 3 flashcards").',
      'Apply the 2-minute rule on low-energy days: scale the entry barrier down (open the book, put on shoes) to preserve identity and momentum.',
      'Design your environment first: keep study books visible and push distracting apps off the home screen or behind friction.',
      'Focus on "never miss twice" instead of perfection—returning smoothly after a missed day keeps long-term routines intact.',
    ],
    keywords: [
      'habit', 'habits', 'routine', 'morning routine', 'consistency', 'willpower',
      'cue', 'anchor', 'system', 'atomic', 'discipline', 'daily', 'identity',
    ],
    sourceNote: 'Behavioral psychology & habit loop research (implementation intentions & cue-routine design).',
    version: '2.0.0',
  },
  {
    id: 'disc-procrastination',
    domainKey: 'discipline',
    domain: 'Discipline & Behaviour',
    title: 'Overcoming Procrastination & Emotional Resistance',
    summary:
      'Procrastination is rarely laziness—it is usually emotion regulation: avoiding discomfort, ambiguity, boredom, or fear of doing something imperfectly.',
    takeaways: [
      'Name the friction before acting: is the task too vague, too huge, boring, or intimidating? Shrink it to one concrete first verb ("solve PYQ #1", not "study signals").',
      'Commit to just 5–10 minutes with a timer; starting drops amygdala resistance and lets momentum carry you forward.',
      'Use "if–then" implementation intentions ("If I feel stuck on a proof at 7 PM, I will copy the definitions and try one simpler example").',
      'Replace harsh self-criticism after slipping with calm diagnosis—guilt increases stress and drives even more avoidance.',
    ],
    keywords: [
      'procrastination', 'procrastinate', 'lazy', 'delay', 'avoid', 'stuck', 'start',
      'resistance', 'overwhelmed', 'motivation', 'distracted', 'excuse',
    ],
    sourceNote: 'Empirical procrastination psychology (emotion-regulation model & implementation intentions).',
    version: '2.0.0',
  },
  {
    id: 'disc-attention-dopamine',
    domainKey: 'discipline',
    domain: 'Discipline & Behaviour',
    title: 'Attention Management, Dopamine & Digital Distraction',
    summary:
      'High-frequency social scrolling conditions the brain for rapid novelty rewards, making deep study feel artificially slow until you recalibrate.',
    takeaways: [
      'Keep your phone physically out of reach (or in another room / grayscale) during deep focus blocks—even silent presence lowers working memory capacity.',
      'Avoid starting the morning with endless feeds; protect the first 30–60 minutes for water, movement, sunlight, or one priority task.',
      'Separate effort from cheap dopamine: save entertainment as a deliberate post-block reward rather than alternating every 2 minutes.',
      'Batch checking messages into 2–3 scheduled windows instead of constant micro-interruptions (context-switching costs 10–20 minutes of refocused depth).',
    ],
    keywords: [
      'dopamine', 'scrolling', 'reels', 'instagram', 'youtube', 'shorts', 'phone',
      'attention', 'focus', 'deep work', 'distraction', 'urge', 'impulse', 'self-control',
      'digital', 'screen time', 'addiction', 'reward',
    ],
    sourceNote: 'Cognitive attention-residue & behavioral reward-prediction principles.',
    version: '2.0.0',
  },

  // =========================================================================
  // C. ACADEMIC & INTELLECTUAL DEVELOPMENT
  // =========================================================================
  {
    id: 'acad-active-recall-sr',
    domainKey: 'academic',
    domain: 'Academic & Intellectual',
    title: 'Active Recall & Spaced Repetition',
    summary:
      'Retrieval practice (testing yourself) plus expanding review intervals creates far stronger long-term memory than highlighting or passive rereading.',
    takeaways: [
      'After reading a section, close the notes and write out every definition, derivation, or diagram from memory—then check gaps in red ink.',
      'Use an expanding review schedule: Day 1 → Day 3 → Day 7 → Day 21 → Day 45, prioritizing items you hesitated on.',
      'Interleave problem types (mix chapters during practice) so your brain learns *which* method applies, not just mechanical repetition.',
      'Use the Feynman check: explain a concept in plain words as if teaching a classmate; any vague sentence exposes the exact gap to fix.',
    ],
    keywords: [
      'active recall', 'spaced repetition', 'flashcards', 'anki', 'memory', 'retention',
      'study', 'revision', 'exam', 'interleaving', 'feynman', 'learn', 'learning',
    ],
    sourceNote: 'Cognitive learning science (testing effect, spacing effect, and desirable difficulties).',
    version: '2.0.0',
  },
  {
    id: 'acad-btech-engineering-math',
    domainKey: 'academic',
    domain: 'Academic & Intellectual',
    title: 'Mastering BTech Engineering, Math, Physics & CS',
    summary:
      'Technical mastery combines visual intuition, clean first-principles derivations, and timed problem solving—not memorizing formulas in isolation.',
    takeaways: [
      'For engineering math (linear algebra, calculus, ODEs, Laplace/Fourier transforms, probability): ask "what geometric or physical change does this operator measure?" before memorizing identities.',
      'For physics & core engineering (circuits, signals, thermodynamics, mechanics): always verify units/dimensions, limiting cases (x→0, x→∞), and sign conventions.',
      'For programming & computer science (DSA, OS, DBMS, networks): trace small examples by hand first, state time/space complexity explicitly, and implement from scratch without copying.',
      'Maintain a single "Error & Trap Notebook" recording *why* you missed a question (concept gap, algebra slip, misread condition, or time pressure).',
    ],
    keywords: [
      'btech', 'gate', 'engineering', 'math', 'mathematics', 'calculus', 'linear algebra',
      'eigenvalue', 'laplace', 'fourier', 'probability', 'physics', 'chemistry',
      'programming', 'coding', 'dsa', 'algorithm', 'computer science', 'os', 'dbms',
      'circuits', 'signals', 'derivation', 'formula', 'pyq', 'mock', 'syllabus',
    ],
    sourceNote: 'STEM problem-solving pedagogy & GATE/BTech technical mastery framework.',
    version: '2.0.0',
  },
  {
    id: 'acad-problem-solving',
    domainKey: 'academic',
    domain: 'Academic & Intellectual',
    title: 'Step-by-Step Problem Solving & Critical Thinking',
    summary:
      'Difficult problems become tractable when you separate understanding, planning, execution, and sanity-checking.',
    takeaways: [
      'Step 1 (Understand): rewrite knowns, unknowns, constraints, and draw a diagram or table.',
      'Step 2 (Plan): recall analogous solved problems and break large questions into 2–3 smaller sub-problems.',
      'Step 3 (Execute): work cleanly step by step so sign or logic bugs stand out instantly.',
      'Step 4 (Check & Generalize): test boundary values, verify reasonableness, and note the general pattern for next time.',
    ],
    keywords: [
      'problem solving', 'critical thinking', 'logic', 'step by step', 'hard concept',
      'understand', 'difficult', 'reasoning', 'proof', 'analysis', 'mental model',
    ],
    sourceNote: 'Polya heuristic problem-solving & critical reasoning framework.',
    version: '2.0.0',
  },

  // =========================================================================
  // D. READING & KNOWLEDGE DEVELOPMENT
  // =========================================================================
  {
    id: 'read-deep-retention',
    domainKey: 'reading',
    domain: 'Reading & Knowledge',
    title: 'Deep Reading, Note-Taking & Applying Books',
    summary:
      'Reading changes your thinking only when you engage actively—summarizing in your own words, questioning claims, and testing one idea in real life.',
    takeaways: [
      'Preview a book’s table of contents and central question first so chapters plug into an organized mental map.',
      'Take brief atomic notes in your own words (3 bullets max per chapter: core idea, evidence/example, how I might test it).',
      'Question the author: what assumptions are made, what counterexamples exist, and where does this connect to engineering or life?',
      'Keep recreational/non-academic reading distinct from university coursework so intellectual curiosity stays self-driven.',
    ],
    keywords: [
      'reading', 'read', 'book', 'books', 'chapter', 'notes', 'note taking',
      'comprehension', 'retention', 'apply', 'curiosity', 'critical reading',
      'independent thinking', 'synthesis', 'highlight',
    ],
    sourceNote: 'Analytical reading & personal knowledge management fundamentals.',
    version: '2.0.0',
  },

  // =========================================================================
  // E. PRODUCTIVITY & LIFE MANAGEMENT
  // =========================================================================
  {
    id: 'prod-planning-prioritization',
    domainKey: 'productivity',
    domain: 'Productivity & Life',
    title: 'Goal Setting, Planning & Prioritization',
    summary:
      'Clear plans separate urgent noise from high-leverage priorities, leaving realistic margin for recovery and unexpected events.',
    takeaways: [
      'Limit each day to 1–3 Must-Win priorities (plus smaller support tasks); long unprioritized wish-lists cause decision fatigue.',
      'Align horizons: monthly outcomes → weekly flexible targets → daily scheduled actions.',
      'Time-block demanding cognitive work (math, coding, design) during your highest-energy window and batch admin/errands into one low-energy block.',
      'Run a 10-minute weekly review: what worked, what drained energy, what carries forward, and what should be dropped.',
    ],
    keywords: [
      'goal', 'goals', 'plan', 'planning', 'schedule', 'time management', 'priority',
      'prioritize', 'productivity', 'decision', 'project', 'balance', 'weekly review',
      'organize', 'task', 'tasks', 'burnout', 'margin',
    ],
    sourceNote: 'Personal systems, prioritization, and sustainable time-blocking principles.',
    version: '2.0.0',
  },

  // =========================================================================
  // F. PSYCHOLOGY & PERSONAL DEVELOPMENT
  // =========================================================================
  {
    id: 'psych-emotional-resilience',
    domainKey: 'psychology',
    domain: 'Psychology & Growth',
    title: 'Emotional Regulation, Confidence & Resilience',
    summary:
      'Steadiness under pressure comes from recognizing emotions early, slowing physiological arousal, and keeping self-worth anchored in effort and values.',
    takeaways: [
      'Slow exhales down-regulate stress quickly: Box Breathing (4-4-4-4) before exams or 4-7-8 breathing before sleep.',
      'Separate events from identity: "I bombed this mock" is actionable feedback; "I’m terrible at this" is an unhelpful distortion.',
      'Build real confidence through kept promises to yourself—small completed commitments prove capability faster than positive slogans.',
      'For persistent anxiety, depression, or crisis distress, always reach out to trusted friends/family or a licensed mental health professional.',
    ],
    keywords: [
      'emotion', 'emotional', 'regulation', 'stress', 'anxiety', 'confidence',
      'resilience', 'setback', 'failure', 'self-awareness', 'meditation', 'calm',
      'breathing', 'mindset', 'responsibility', 'mental health', 'overwhelmed',
    ],
    sourceNote: 'Evidence-informed emotional regulation & non-clinical resilience strategies.',
    version: '2.0.0',
  },
  {
    id: 'psych-communication-relationships',
    domainKey: 'psychology',
    domain: 'Psychology & Growth',
    title: 'Communication, Social Skills & Healthy Relationships',
    summary:
      'Strong relationships with family, partner, and friends are foundational pillars of a well-built life—not distractions from achievement.',
    takeaways: [
      'Listen to understand before replying: reflect back what the other person said and ask one thoughtful follow-up question.',
      'State boundaries and needs clearly and calmly ("I need 90 minutes to finish this lab, then I’m fully free to talk").',
      'Protect phone-free quality time—20 minutes of undivided presence outperforms hours of distracted company.',
      'Repair disagreements early by owning your part without defensiveness.',
    ],
    keywords: [
      'communication', 'social', 'relationship', 'relationships', 'family', 'parents',
      'mother', 'father', 'friend', 'friends', 'partner', 'girlfriend', 'boundaries',
      'listening', 'conversation', 'respect', 'conflict', 'trust',
    ],
    sourceNote: 'Interpersonal communication & healthy relationship fundamentals.',
    version: '2.0.0',
  },

  // =========================================================================
  // G. LONG-TERM DEVELOPMENT
  // =========================================================================
  {
    id: 'long-career-finance',
    domainKey: 'longterm',
    domain: 'Long-Term Development',
    title: 'Career Skills, Compounding & Financial Literacy',
    summary:
      'Long-term independence grows from building rare, demonstrable skills alongside calm, disciplined financial habits early in adulthood.',
    takeaways: [
      'Build real portfolio proof: complete small, end-to-end engineering projects, write clear READMEs, and explain trade-offs you actually made.',
      'Stack complementary skills (e.g. core engineering + clear writing + systems thinking + communication) rather than chasing shallow buzzwords.',
      'Financial literacy basics: track income vs expenses, build a simple emergency buffer before risky bets, avoid high-interest debt, and understand compounding early.',
      'Review long-term direction quarterly: assess physical health, learning velocity, relationships, and skills objectively—adjust direction calmly.',
    ],
    keywords: [
      'career', 'job', 'internship', 'skills', 'portfolio', 'finance', 'financial',
      'money', 'saving', 'budget', 'investing', 'compound', 'long term', 'future',
      'assessment', 'growth', 'resume', 'interview',
    ],
    sourceNote: 'Career capital & foundational personal finance literacy (educational, not financial advice).',
    version: '2.0.0',
  },

  // =========================================================================
  // H. DEDICATED LEVEL UP SYSTEM ARCHITECTURE & RULES (Verified from Codebase)
  // =========================================================================
  {
    id: 'lu-philosophy-modules',
    domainKey: 'levelup_system',
    domain: 'LEVEL UP System Rules',
    title: 'LEVEL UP Philosophy & How Modules Connect',
    summary:
      'LEVEL UP is a local-first personal development ecosystem uniting physical, academic, reading, discipline, social, and reflection tracking in one place.',
    takeaways: [
      'Main navigation modules: Home (clock, Daily Completion, Current/Best Streak, Daily Spark), Tasks (daily checklist & quick add), Plan (daily/weekly/monthly goals & dedicated workspaces), Discipline (Focus & Scrolling tracker, Morning Routine, overrides), Stats (progress analytics & Activity Card Studio), and Settings (cloud sync, notifications, APK updates, backups).',
      'LEVEL UP AI lives in the top-right header alongside Notifications and Account Centre so every screen stays uncluttered.',
      'Recording a workout updates Physical Development statistics, your progress log history, and qualifies the day for your streak—whereas simply creating a planned task does NOT.',
      'Academic study (BTech/GATE records & mock tests) is tracked strictly separately from recreational Reading books so intellectual progress stays accurate.',
    ],
    keywords: [
      'level up', 'levelup', 'module', 'modules', 'home', 'tasks', 'plan', 'planning',
      'discipline', 'stats', 'statistics', 'activity card', 'philosophy', 'app',
      'how does this app', 'how to use', 'features',
    ],
    sourceNote: 'Verified from actual LEVEL UP codebase architecture.',
    version: '2.0.0',
  },
  {
    id: 'lu-streaks-progress-rules',
    domainKey: 'levelup_system',
    domain: 'LEVEL UP System Rules',
    title: 'Streak Eligibility, Planned vs Completed & Progress Rules',
    summary:
      'LEVEL UP streaks are strictly earned from real completed activity on valid local calendar dates—never from opening the app or creating empty plans.',
    takeaways: [
      'What counts toward a streak (local YYYY-MM-DD timezone, DST-safe): completed tasks, logged runs, gym sessions, non-zero calisthenics logs, BTech study records, GATE study/mocks, reading progress, meditations, meaningful relationship entries, non-empty journals, progress entries, or recorded recovery.',
      'What is strictly excluded: opening/logging into the app, pending/incomplete/missed tasks, empty progress entries, zero-rep logs, untouched books/topics, and weekly/monthly goal rollup flags (to prevent double-counting).',
      'Milestones are recognized at 3, 7, 14, 21, 30, 50, 100, and 365 qualified days; Best Streak preserves your highest historical run across sync merges.',
      'Daily Completion on Home reflects completed vs planned daily tasks for today and opens Tasks when tapped.',
    ],
    keywords: [
      'streak', 'streaks', 'best streak', 'milestone', 'daily completion', 'qualify',
      'eligible', 'count', 'progress', 'planned', 'completed', 'achievement',
      'timezone', 'reset',
    ],
    sourceNote: 'Verified directly from src/lib/streak.ts and src/lib/storage.ts.',
    version: '2.0.0',
  },
  {
    id: 'lu-privacy-sync-security',
    domainKey: 'levelup_system',
    domain: 'LEVEL UP System Rules',
    title: 'Privacy Boundaries, Secret Chamber, Sync & Offline AI',
    summary:
      'All core data is stored locally first, cloud sync is optional and non-destructive, and private vaults remain strictly isolated from AI context.',
    takeaways: [
      'Secret Chamber and Urge Control use local encrypted storage (Web Crypto) and are completely isolated from ordinary AI context, prompts, and Firestore cloud sync.',
      'Cloud sync merges local and remote records safely by ID across tasks, goals, workouts, study, books, journals, Discipline records, notification history/stats, and AI conversations without silently overwriting newer work.',
      'Local Recovery Snapshots in Account Centre allow restoring previous states locally if needed.',
      'On Android, LEVEL UP AI runs quantized open-weight Qwen2.5 models (Apache 2.0) directly on-device via MediaPipe Tasks GenAI (Apache 2.0), never silently retraining model weights on your private conversations.',
      'Online AI enhancement is optional and only used when explicitly enabled/configured and internet is available.',
    ],
    keywords: [
      'privacy', 'secret chamber', 'urge control', 'encrypted', 'sync', 'cloud',
      'firebase', 'backup', 'snapshot', 'offline ai', 'local ai', 'model',
      'notification', 'notifications', 'gps', 'running tracker', 'update',
    ],
    sourceNote: 'Verified from LEVEL UP codebase (crypto, syncEngine, localAi, and Android plugin).',
    version: '2.0.0',
  },
  {
    id: 'lu-navigation-home-tasks',
    domainKey: 'levelup_system',
    domain: 'LEVEL UP System Rules',
    title: 'Navigation, Header Shortcuts, Home Screen & Tasks',
    summary:
      'LEVEL UP uses a 6-tab bottom bar on phones (sidebar on desktop) plus 4 top header shortcuts so every feature is 1–2 taps away.',
    takeaways: [
      'Bottom navigation tabs: Home, Tasks, Plan (Planning), Discipline, Stats (Statistics), and Settings.',
      'Top header shortcuts: double-tap the LEVEL UP logo/title to return Home anytime; tap the Bell icon for Notification Centre; tap the Sparkles icon to open LEVEL UP AI; single-tap the Account icon for Google Account Centre (double-tap opens the private Secret Chamber gate).',
      'Home screen shows the live clock, Daily Completion progress bar (tap it to open Tasks), Current Streak & Best Streak cards, Daily Spark quote/animation, and Weekly Consistency (7-day strip). Home intentionally shows zero task lists.',
      'Tasks tab shows Today / Pending / Completed / All filters at the top, natural-language Add Activity (detects category, duration, distance, date & time instantly as you type — tap + Add now for 1-tap save or Preview to edit), Log Progress, and 9 Activity Workspaces below.',
    ],
    keywords: [
      'navigate', 'navigation', 'home', 'header', 'double tap', 'logo', 'bell',
      'tasks', 'task', 'add activity', 'interpret', 'preview', 'add now', 'log progress', 'filter',
      'bottom bar', 'tab', 'tabs', 'where is', 'how to open', 'daily spark', 'shortcut',
    ],
    sourceNote: 'Verified from Header.tsx, Navigation.tsx, HomeView.tsx, and TasksView.tsx.',
    version: '2.2.0',
  },
  {
    id: 'lu-activity-workspaces',
    domainKey: 'levelup_system',
    domain: 'LEVEL UP System Rules',
    title: 'All 9 Activity Workspaces Inside Tasks',
    summary:
      'Open any specialized tracker from the Activity Workspaces grid in the Tasks tab.',
    takeaways: [
      'Running GPS: Easy Jog, Endurance, Tempo, Intervals, and Sprint modes with live GPS tracking, auto-pause, audio cues, splits, and Activity Card sharing.',
      'Gym & Push-Ups: 4 sub-tabs (Workout, Calisthenics, Routines, History) with an exercise library, progressive overload weight/rep suggestions from past sessions (tap Apply), live rest timer countdown in the Android notification shade (with Skip Rest & completion alert), and Push-Up / Pull-Up tracking.',
      'BTech Study & GATE Prep: separate academic workspaces with a built-in focus timer, subject/topic/session logging, and mock test tracking — kept strictly separate from Personal Reading.',
      'Personal Reading tracks books, pages, chapters, and reading minutes. Breathing offers Box 4-4-4-4, Calm 4-7-8, and Open Timer. Sleep & Water logs hydration and sleep. People tracks meaningful time with family/friends/partner. Journal logs hobbies, skills, and reflections.',
    ],
    keywords: [
      'workspace', 'workspaces', 'running gps', 'easy jog', 'tempo', 'sprint', 'intervals',
      'gym', 'pushups', 'push-ups', 'pullups', 'pull-ups', 'calisthenics', 'rest timer',
      'progressive overload', 'overload hint', 'btech study', 'gate prep', 'personal reading',
      'breathing', 'box breathing', '4-7-8', 'sleep', 'water', 'hydration', 'people', 'journal',
    ],
    sourceNote: 'Verified from TasksView.tsx and src/components/workspaces/*.tsx.',
    version: '2.2.0',
  },
  {
    id: 'lu-planning-stats-cards',
    domainKey: 'levelup_system',
    domain: 'LEVEL UP System Rules',
    title: 'Planning Centre, Timetable Import, Stats & Activity Card Studio',
    summary:
      'Plan separates daily schedules from weekly and monthly goals (with offline .ics timetable import), Stats reads only real logged records, and Activity Card Studio creates shareable images.',
    takeaways: [
      'Plan (Planning Centre) has 3 independent tabs: Daily Schedule (date, time, duration, category, recurrence, optional alarm, overlap warnings, plus Import College Timetable / Calendar (.ics) to parse Google Calendar or college portal .ics files offline), Weekly Goals, and Monthly Goals.',
      'Stats (Statistics & Progress) switches between Daily, Weekly, and Monthly views showing real completion %, running distance, gym volume, push-ups/pull-ups, study hours, reading hours, goal progress, streak milestones, and category bars.',
      'Activity Card Studio (open from Settings → Activity Card Studio or Share buttons inside workouts/study) turns real sessions into 9:16 Story or Square cards across 9 templates: Running, Sprinting, Gym, Push-Ups, Pull-Ups, Reading, Study, Free-Form, and Achievement.',
      'Saved cards: on Android, tapping Save to Gallery stores PNG/JPEG cards directly in Pictures/LEVEL UP (visible in Gallery / Google Photos → Albums → LEVEL UP and Internal Storage → Pictures → LEVEL UP). On browsers, it saves to your Downloads folder.',
    ],
    keywords: [
      'plan', 'planning', 'daily schedule', 'weekly goals', 'monthly goals', 'overlap',
      'conflict', 'recurrence', 'ics', 'timetable', 'calendar import', 'stats', 'statistics',
      'activity card', 'card studio', 'share card', 'story', '9:16', 'export image', 'save to gallery',
      'downloaded cards', 'pictures', 'gallery', 'where stored', 'saved cards',
    ],
    sourceNote: 'Verified from PlanningView.tsx, StatisticsView.tsx, ActivityCardStudio.tsx, and LevelUpMediaPlugin.java.',
    version: '2.2.0',
  },
  {
    id: 'lu-discipline-module',
    domainKey: 'levelup_system',
    domain: 'LEVEL UP System Rules',
    title: 'Discipline Tab: Focus, Scrolling, Pause Screen & Urge Control',
    summary:
      'The Discipline tab organizes self-control into 5 focused sub-tabs with optional background monitoring, an opt-in Pause Screen, and zero silent changes.',
    takeaways: [
      'Overview: shows active Intervention Mode (Adaptive Level 1, 2, or 3), adaptive suggestions (applied only when you tap Apply), planned vs completed routine counts, and Pause Restrictions / Resume Guidance.',
      'Focus & Scrolling: add tracked distraction apps (including Manhwa safe entertainment), set daily minute limits, log usage/opens, use the intentionality check-in prompt, and run the built-in Focus Session Timer.',
      'Morning Routine: switch between Full, Short (busy/low-energy day), Weekend, and Custom sequences, add/reorder steps, and log reading steps with pages/chapters.',
      'Urge Control: local PIN/biometric-protected encrypted vault with custom triggers and a delay challenge timer (never shared with AI or cloud sync). Controls & Android holds the Optional Pause Screen toggle (5–20s breathing countdown when opening a tracked app via Android Accessibility — checks package name only, never reads screen content).',
    ],
    keywords: [
      'discipline', 'overview', 'intervention', 'level 1', 'level 2', 'level 3',
      'pause restrictions', 'focus', 'scrolling', 'doomscrolling', 'tracked apps',
      'app limit', 'manhwa', 'morning routine', 'urge control', 'controls', 'android',
      'pause screen', 'pause overlay', 'accessibility', 'breathing countdown',
    ],
    sourceNote: 'Verified from DisciplineView.tsx, PauseOverlayActivity.java, and PauseOverlayAccessibilityService.java.',
    version: '2.2.0',
  },
  {
    id: 'lu-settings-updates-backups',
    domainKey: 'levelup_system',
    domain: 'LEVEL UP System Rules',
    title: 'Settings, Alarms, Quiet Hours, Backups & APK Updates',
    summary:
      'Settings Centre controls appearance, Daily Spark animations, alarms, notification intelligence, AI privacy, JSON backups, and native in-app APK updates.',
    takeaways: [
      'Appearance & Daily Spark: switch Midnight Dark / Clean Light, Accent Color (Purple, Cyan, Gold, Emerald), Typography Scale, plus Daily Spark Animation Style, Intensity, Speed, Background Style, Reduce Motion, and Disable Animations.',
      'Alarms & Notifications: choose alarm sound (Resonant Bell, Sharp Pulse, Gentle Rise) and test it, set Quiet Hours Start/End and toggle Respect quiet hours, toggle Vibrate, Achievement alerts, LEVEL UP AI reply alerts, and manage smart rules in Notification Intelligence.',
      'AI Context & Privacy + Units: individually toggle what LEVEL UP AI may read (daily schedule/goals, running & gym counts, study/GATE/reading progress), switch km/mi and kg/lb, and set your Activity Card Signature.',
      'Data Backup & Account Centre: Export/Import JSON Backup directly in Settings; open Google Account Centre (bottom of Settings or top-right Account icon) to sign in, sync, review conflicts, or restore local Recovery Snapshots.',
      'App Version & Updates: tap Check for Updates or What’s New & History. Toggle Automatic update checks and Wi-Fi-only download. On Android, APKs download & verify inside LEVEL UP via WorkManager with Update Now, Tonight at 12:00 AM, or Later; enable "Install unknown apps" if prompted.',
    ],
    keywords: [
      'settings', 'theme', 'dark', 'light', 'accent', 'font', 'spark animation',
      'reduce motion', 'alarm', 'sound', 'quiet hours', 'vibrate', 'permission',
      'ai privacy', 'units', 'km', 'mi', 'kg', 'lb', 'backup', 'export json',
      'import json', 'account centre', 'apk update', 'check for updates', 'tonight',
      'midnight', 'wifi only', 'unknown apps', 'release notes', 'whats new', 'recovery snapshot',
    ],
    sourceNote: 'Verified from SettingsView.tsx, AccountCentreModal.tsx, and NotificationCentreModal.tsx.',
    version: '2.1.0',
  },
  {
    id: 'lu-ai-history-local',
    domainKey: 'levelup_system',
    domain: 'LEVEL UP System Rules',
    title: 'How to Use LEVEL UP AI, Offline Models & Chat History',
    summary:
      'LEVEL UP AI runs local-first on Android with quantized Qwen2.5 models, pairs with local RAG over this knowledge library, and keeps permanent chat history.',
    takeaways: [
      'Top bar inside LEVEL UP AI: tap the CPU icon (or status subtitle) to open Local AI & Offline Models, New to start a fresh chat, History to search/rename/delete/sync past chats, and Knowledge to browse bundled Domains A–H.',
      'In Local AI & Offline Models: download Qwen2.5 1.5B Instruct (~1.5 GB, balanced) or Qwen2.5 0.5B Instruct (~521 MB, compact), pause/resume, verify SHA-256 checksum, switch active model, choose Auto/GPU/CPU backend, pick Fast/Balanced/Quality profile, preload/unload memory, or manage Wi-Fi-only downloads.',
      'Local Knowledge Library inside that modal shows article counts per Domain A–H, Check Updates (HTTPS JSON packs with SHA-256 verification; auto-update OFF by default), and Reset Pack.',
      'Routing priority: local AI handles general knowledge, BTech/math/coding, planning, and LEVEL UP app help offline; online enhancement is used when configured and connected (especially for live web/news/weather questions); every message is tagged with its real source (Local AI, Online AI, or offline knowledge).',
    ],
    keywords: [
      'level up ai', 'lu ai', 'cpu icon', 'local ai', 'install model', 'download model',
      'qwen', 'mediapipe', 'gpu', 'cpu', 'preload', 'unload', 'profile', 'balanced',
      'fast', 'quality', 'history', 'rename chat', 'delete chat', 'new chat', 'rag',
      'knowledge library', 'offline chat', 'source tag', 'online ai',
    ],
    sourceNote: 'Verified from AICompanionView.tsx, LocalAiSettingsModal.tsx, localAi.ts, and localRag.ts.',
    version: '2.2.0',
  },
  {
    id: 'lu-storage-files-locations',
    domainKey: 'levelup_system',
    domain: 'LEVEL UP System Rules',
    title: 'Where Files, Downloaded Cards, Backups, Scans & Models Are Stored',
    summary:
      'Exact storage locations inside LEVEL UP and on your Android phone or browser for Activity Cards, JSON backups, Local AI models, Body Scans, and APK updates.',
    takeaways: [
      'Downloaded Activity Cards (Save to Gallery in Activity Card Studio): On Android APK, saved via MediaStore into Pictures/LEVEL UP (e.g. Pictures/LEVEL UP/LEVEL-UP-...png), so they show up in Gallery / Google Photos → Albums → LEVEL UP and File Manager → Internal Storage → Pictures → LEVEL UP. On desktop/mobile browsers, saved to your browser’s default Downloads folder. Tapping Share opens the share sheet directly without saving an extra copy.',
      'App data, tasks, workouts, & AI chats: stored locally first inside the device’s IndexedDB database (plus a fast localStorage mirror) and optionally synced to your Google account in Firebase Firestore.',
      'Exported JSON backups & Local AI models: Export JSON Backup (Settings → Data Backup) downloads a .json file to your Downloads folder; local Qwen2.5 AI models and APK update installers stay inside LEVEL UP’s private app storage on Android (manage/unload/delete models via LEVEL UP AI → CPU icon).',
      'Body & Posture Scan photos (if local photo saving is enabled): kept strictly inside IndexedDB on your device and excluded from cloud sync by default.',
    ],
    keywords: [
      'where', 'stored', 'store', 'storage', 'folder', 'location', 'path', 'saved',
      'downloaded cards', 'download card', 'activity card', 'gallery', 'pictures', 'level up',
      'mediastore', 'downloads', 'json backup', 'snapshots', 'qwen', 'model file', 'scan photos',
      'body scan', 'apk file',
    ],
    sourceNote: 'Verified from LevelUpMediaPlugin.java, nativeMedia.ts, localDb.ts, scanMediaDb.ts, and SettingsView.tsx.',
    version: '2.2.0',
  },
  {
    id: 'lu-background-widget-wakeup-rollover',
    domainKey: 'levelup_system',
    domain: 'LEVEL UP System Rules',
    title: 'Closed-App Background Features, Home Widget, Quick Tile, Rollover & Wake-Up Missions',
    summary:
      'How LEVEL UP keeps working when closed on Android plus quick tools like the Home-Screen Widget, Quick Settings Tile, and Morning Rollover.',
    takeaways: [
      'Works while LEVEL UP is closed (Android APK): Task alarms & Wake-Up Missions (full-screen alarm over lock screen with Math, Typing, Walk/Steps, Shake, or QR/Barcode dismissal), smart scheduled reminders, Digital Wellbeing screen-time checks & alerts, Discipline usage alerts & optional Pause Screen, AI reply alerts, Cloud Sync retries, and automatic APK update checks.',
      'For best reliability when closed: grant Notifications, Exact Alarms, Usage Access, and set Battery Optimization to Unrestricted in Settings / Wellbeing / Discipline.',
      'Android Home-Screen Widget & Quick Settings Tile: add the LEVEL UP widget on your Android launcher to see today’s Done/Left tasks, streak, and water glasses with one-tap +1 Water (queued offline and synced on reopen) and Open Tasks; add the LEVEL UP Focus tile in your Android Quick Settings shade to jump straight to Discipline.',
      'Morning Rollover Check-In: automatically appears once each morning after 5:00 AM if yesterday’s or earlier tasks are still unfinished, letting you move each task to Today, Tomorrow, Drop, or Move all to Today.',
    ],
    keywords: [
      'closed', 'background', 'battery', 'unrestricted', 'workmanager', 'alarmmanager',
      'widget', 'home screen widget', 'water widget', 'quick settings', 'quick tile', 'tile',
      'morning rollover', 'rollover', 'unfinished tasks', 'overdue', 'wake up mission', 'wakeup',
      'digital wellbeing', 'usage stats', 'screen time', 'wellbeing',
    ],
    sourceNote: 'Verified from AndroidManifest.xml, LevelUpWidgetProvider.java, LevelUpQuickTileService.java, MorningRolloverModal.tsx, and WellbeingMonitorEngine.java.',
    version: '2.2.0',
  },
  {
    id: 'acad-eng-math-gate-formulas',
    domainKey: 'academic',
    domain: 'Academic & Intellectual',
    title: 'Engineering Mathematics & GATE Core Reference',
    summary:
      'High-yield foundations across linear algebra, calculus, ODEs, transforms, and probability used throughout BTech coursework and GATE.',
    takeaways: [
      'Linear Algebra: eigenvalues satisfy det(A - lambda*I) = 0; trace(A) = sum of eigenvalues and det(A) = product of eigenvalues. Rank-nullity: rank(A) + nullity(A) = number of columns.',
      'Transforms: Laplace handles initial-value linear ODEs and stability (poles in LHP); Fourier series/transforms analyze frequency spectra of periodic/aperiodic signals.',
      'Probability & Statistics: use Bayes theorem to update beliefs from observed evidence; distinguish independent events P(A intersect B) = P(A)P(B) from mutually exclusive events.',
      'For GATE mocks, categorize every wrong answer as concept gap, formula recall slip, misread condition, or time pressure.',
    ],
    keywords: [
      'eigenvalue', 'determinant', 'trace', 'rank', 'nullity', 'laplace', 'fourier',
      'bayes', 'probability', 'ode', 'differential equation', 'calculus', 'gate formula',
      'engineering math', 'matrix', 'integral', 'vector calculus', 'formula',
    ],
    keyConcepts: ['rank-nullity theorem', 'eigenvalues & eigenvectors', 'Laplace transform', 'Bayes theorem', 'mean value theorem'],
    formulas: [
      'det(A - λI) = 0; trace(A) = Σλᵢ; det(A) = Πλᵢ',
      'P(A|B) = P(B|A)P(A) / P(B)',
      'rank(A) + nullity(A) = n',
    ],
    examples: ['For a 2x2 matrix [[3, 1], [0, 5]], eigenvalues are 3 and 5, trace = 8, determinant = 15.'],
    references: ['Kreyszig — Advanced Engineering Mathematics', 'MIT OCW 18.06 Linear Algebra', 'Standard GATE Engineering Mathematics Syllabus'],
    sourceNote: 'Standard undergraduate engineering mathematics reference.',
    reviewDate: '2027-01-01',
    version: '3.0.0',
  },
  {
    id: 'acad-physics-foundations',
    domainKey: 'academic',
    domain: 'Academic & Intellectual',
    title: 'Physics Fundamentals: Mechanics, Thermodynamics & EM',
    summary:
      'Solve physics problems reliably using conservation laws, free-body diagrams, dimensional checks, and limiting-case verification.',
    takeaways: [
      'Start mechanics problems with a clean free-body diagram and coordinate axes; check whether energy or momentum is conserved before grinding kinematics.',
      'Thermodynamics: track system boundaries and sign conventions explicitly (heat in, work out). First Law: delta U = Q - W; Second Law limits maximum Carnot efficiency.',
      'Electromagnetism & circuits: verify units (V, A, ohm, F, H, Wb) and test limiting cases (t -> 0, t -> infinity, R -> 0, omega -> infinity).',
    ],
    keywords: [
      'physics', 'mechanics', 'kinematics', 'newton', 'energy', 'momentum', 'torque',
      'thermodynamics', 'entropy', 'carnot', 'electromagnetism', 'maxwell', 'circuit',
      'waves', 'optics', 'quantum', 'units', 'dimensions', 'free body diagram',
    ],
    keyConcepts: ['conservation of energy', 'conservation of momentum', 'First & Second Laws of Thermodynamics', 'dimensional analysis'],
    formulas: [
      'F_net = dp/dt; K = (1/2)mv²',
      'ΔU = Q - W; η_Carnot = 1 - T_c/T_h (Kelvin)',
      'V = IR; P = VI = I²R',
    ],
    examples: ['Always convert Celsius to Kelvin before plugging temperatures into Carnot efficiency (T_c/T_h).'],
    references: ['Halliday, Resnick & Walker — Fundamentals of Physics', 'I.E. Irodov / H.C. Verma problem-solving methodology'],
    sourceNote: 'Core undergraduate physics reference.',
    reviewDate: '2027-01-01',
    version: '3.0.0',
  },
  {
    id: 'acad-chemistry-foundations',
    domainKey: 'academic',
    domain: 'Academic & Intellectual',
    title: 'Chemistry Fundamentals: Stoichiometry, Equilibrium & Organic Logic',
    summary:
      'Master general and engineering chemistry through balanced equations, mole ratios, thermodynamics, and electron-flow reasoning.',
    takeaways: [
      'Stoichiometry: balance first, convert quantities to moles, identify the limiting reagent, then compute theoretical vs percent yield.',
      'Equilibrium & acids/bases: compare reaction quotient Q against equilibrium constant K to predict reaction direction; apply Le Chatelier principle calmly.',
      'Organic chemistry: track electronegativity, resonance, sterics, and nucleophile -> electrophile arrows instead of memorizing isolated reactions.',
    ],
    keywords: [
      'chemistry', 'stoichiometry', 'molarity', 'mole', 'limiting reagent', 'equilibrium',
      'ph', 'acid', 'base', 'le chatelier', 'organic', 'reaction', 'thermochemistry',
      'enthalpy', 'gibbs', 'electrochemistry', 'nernst', 'ideal gas',
    ],
    keyConcepts: ['limiting reagent', 'Gibbs free energy', 'Le Chatelier principle', 'nucleophile/electrophile'],
    formulas: [
      'PV = nRT; M = n / V_liters',
      'ΔG = ΔH - TΔS (spontaneous when ΔG < 0)',
      'pH = -log10[H⁺]',
    ],
    examples: ['If Q < K at a given temperature, the forward reaction proceeds to reach equilibrium.'],
    references: ['OpenStax Chemistry 2e', 'Atkins — Physical Chemistry fundamentals'],
    sourceNote: 'Core general & engineering chemistry reference.',
    reviewDate: '2027-01-01',
    version: '3.0.0',
  },
  {
    id: 'acad-btech-cs-core',
    domainKey: 'academic',
    domain: 'Academic & Intellectual',
    title: 'Computer Science Core: DSA, OS, DBMS & Networks',
    summary:
      'Core mental models for technical interviews, university exams, and GATE CS across algorithms, operating systems, databases, and networking.',
    takeaways: [
      'DSA: recognize invariants first (sorted array -> binary search, optimal substructure + overlapping subproblems -> DP, shortest unweighted path -> BFS). Always state Big-O time and space.',
      'OS: master process vs thread, CPU scheduling trade-offs, deadlock conditions (Coffman 4), virtual memory paging/TLB, and synchronization primitives (mutex vs semaphore).',
      'DBMS: practice SQL joins/aggregations, normalization (1NF–BCNF), ACID properties, B+ tree indexing, and conflict serializability.',
      'Networks: trace packets cleanly through OSI/TCP-IP layers, CIDR subnetting, TCP 3-way handshake, congestion control, and DNS/HTTP.',
    ],
    keywords: [
      'dsa', 'algorithm', 'big o', 'complexity', 'dynamic programming', 'bfs', 'dfs',
      'binary search', 'operating system', 'os', 'deadlock', 'paging', 'mutex', 'semaphore',
      'dbms', 'sql', 'acid', 'normalization', 'bcnf', 'networks', 'tcp', 'udp', 'dns', 'http',
    ],
    keyConcepts: ['Big-O analysis', 'ACID transactions', 'deadlock prevention', 'virtual memory', 'TCP reliability'],
    formulas: ['Binary search: T(n) = T(n/2) + O(1) => O(log n)', 'Merge sort: T(n) = 2T(n/2) + O(n) => O(n log n)'],
    examples: ['Checking whether a transaction schedule is conflict-serializable reduces to checking for cycles in its precedence graph.'],
    references: ['CLRS — Introduction to Algorithms', 'Silberschatz — Operating System Concepts', 'Kurose & Ross — Computer Networking'],
    sourceNote: 'Core undergraduate CS/GATE reference.',
    reviewDate: '2027-01-01',
    version: '3.0.0',
  },
  {
    id: 'phys-calisthenics-safety',
    domainKey: 'physical',
    domain: 'Physical Development',
    title: 'Calisthenics Progression, Volume Landmarks & Safety Signals',
    summary:
      'Build push-ups, pull-ups, and bodyweight strength cleanly using leverage progressions, full control, and realistic joint recovery.',
    takeaways: [
      'Progress bodyweight moves by changing leverage (incline -> floor -> deficit/archer push-ups; dead hang -> band/negative -> strict pull-ups) before adding external weight.',
      'Stop a set when rep speed collapses or shoulders/elbows shift out of control (leave 1–2 reps in reserve on most sets).',
      'Respect tendon adaptation: connective tissue adapts slower than muscle; avoid doubling weekly push-up/pull-up volume overnight.',
    ],
    keywords: [
      'calisthenics', 'pushup', 'push-ups', 'pullup', 'pull-ups', 'bodyweight',
      'chinup', 'dip', 'tendon', 'elbow', 'shoulder', 'overuse', 'form', 'progression',
    ],
    keyConcepts: ['leverage progression', 'reps in reserve (RIR)', 'tendon adaptation'],
    formulas: ['Total bodyweight reps = sum(sets); weekly volume change guideline <= 10-15%'],
    warnings: ['Sharp joint pain, numbness, tingling, or swelling that worsens under load is an injury warning sign — stop and consult a qualified medical professional or physiotherapist.'],
    references: ['NSCA Resistance Training Guidelines', 'Progressive calisthenics principles'],
    sourceNote: 'Evidence-informed bodyweight training & safety reference (non-clinical).',
    reviewDate: '2027-01-01',
    version: '3.0.0',
  },
  {
    id: 'lu-hybrid-ai-modes-search',
    domainKey: 'levelup_system',
    domain: 'LEVEL UP System Rules',
    title: 'Hybrid AI Modes (AUTO / OFFLINE / ONLINE), Web Search & Specialist Tools',
    summary:
      'Understand exactly which AI engine answers your message, when Google Search is used, and how LEVEL UP keeps your private data protected.',
    takeaways: [
      'AUTO mode: chooses intelligently between your on-device Qwen model and online Gemini Helium, escalating to Gemini only when online is configured, connected, and the task needs live web info or deeper reasoning.',
      'OFFLINE mode: strictly uses your installed on-device Qwen model and the local Knowledge Library — never sends your message to cloud AI or Google Search.',
      'ONLINE mode: strictly uses Gemini Helium over HTTPS (with Google Search grounding if you enable the Web Search toggle or ask for current web info). Never pretends a local reply came from online AI.',
      'Every assistant response displays an honest engine badge (e.g. OFFLINE · Qwen2.5 1.5B, ONLINE · Gemini Helium, ONLINE · Gemini Helium · Google Search, AUTO · Escalated to Gemini, or OFFLINE · Knowledge Library).',
      'Note: Chat Cloud Sync (in Account Centre / Sync badge) is completely separate from Web Search and Online AI.',
    ],
    keywords: [
      'auto mode', 'offline mode', 'online mode', 'engine selector', 'gemini helium',
      'google search', 'web search', 'citations', 'sources', 'escalated', 'badge',
      'hybrid ai', 'specialist tools', 'no ai model', 'backend url', 'privacy',
    ],
    keyConcepts: ['AUTO / OFFLINE / ONLINE modes', 'per-response engine badges', 'Web Search vs Chat Sync', 'deterministic specialist tools'],
    warnings: ['On Android APK, Online AI requires a configured VITE_API_BASE_URL backend and internet access. Offline AI requires installing a Qwen2.5 model from the CPU icon.'],
    sourceNote: 'Verified from aiOrchestrator.ts, specialistTools.ts, localRag.ts, server/aiJobs.ts, and AICompanionView.tsx.',
    reviewDate: '2027-01-01',
    version: '3.0.0',
  },
];

export interface SparkQuote {
  id: string;
  text: string;
  author: string;
  theme: 'climbing' | 'running' | 'rising' | 'achievement' | 'calm';
  animationLabel: string;
  timeHint: 'any' | 'morning' | 'afternoon' | 'evening' | 'night';
}

export const SPARK_QUOTES: SparkQuote[] = [
  {
    id: 'q1',
    text: 'Small steps repeated calmly outlast every burst of intensity.',
    author: 'LEVEL UP Journal',
    theme: 'climbing',
    animationLabel: 'Steady ascent',
    timeHint: 'morning',
  },
  {
    id: 'q2',
    text: 'Consistency is forged on ordinary days when nobody is watching.',
    author: 'LEVEL UP Journal',
    theme: 'running',
    animationLabel: 'Momentum stride',
    timeHint: 'any',
  },
  {
    id: 'q3',
    text: 'Pause to breathe, reset your pace, and rise steadier than yesterday.',
    author: 'LEVEL UP Journal',
    theme: 'rising',
    animationLabel: 'Breath & rise',
    timeHint: 'afternoon',
  },
  {
    id: 'q4',
    text: 'Real strength includes protecting your sleep, your peace, and the people you love.',
    author: 'LEVEL UP Journal',
    theme: 'calm',
    animationLabel: 'Still tide & moon',
    timeHint: 'night',
  },
  {
    id: 'q5',
    text: 'Every honest rep, page, and focused hour compounds silently into mastery.',
    author: 'LEVEL UP Journal',
    theme: 'achievement',
    animationLabel: 'Embers to mastery',
    timeHint: 'evening',
  },
  {
    id: 'q6',
    text: 'Measure yourself against the person you were last month—nothing else matters.',
    author: 'LEVEL UP Journal',
    theme: 'climbing',
    animationLabel: 'Climbing higher',
    timeHint: 'any',
  },
  {
    id: 'q7',
    text: 'Start with two honest minutes; momentum carries the rest.',
    author: 'LEVEL UP Journal',
    theme: 'running',
    animationLabel: 'Forward surge',
    timeHint: 'morning',
  },
  {
    id: 'q8',
    text: 'Even a quiet rest day belongs to a disciplined life.',
    author: 'LEVEL UP Journal',
    theme: 'calm',
    animationLabel: 'Quiet canopy',
    timeHint: 'evening',
  },
  {
    id: 'q9',
    text: 'Your focus is rare energy—give it to what actually moves your life forward.',
    author: 'LEVEL UP Journal',
    theme: 'rising',
    animationLabel: 'Rising light',
    timeHint: 'any',
  },
  {
    id: 'q10',
    text: 'Celebrate earned milestones, then lace up again tomorrow.',
    author: 'LEVEL UP Journal',
    theme: 'achievement',
    animationLabel: 'Summit flare',
    timeHint: 'any',
  },
];

export function matchKnowledgeForQuery(query: string): KnowledgeArticle[] {
  const lower = query.toLowerCase();
  const scored = KNOWLEDGE_BASE.map((article) => {
    let score = 0;
    for (const kw of article.keywords) {
      if (lower.includes(kw)) score += 2;
    }
    if (lower.includes(article.domain.toLowerCase())) score += 1;
    if (lower.includes(article.title.toLowerCase())) score += 3;
    return { article, score };
  })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  return scored.length > 0 ? scored.map((s) => s.article) : KNOWLEDGE_BASE.slice(0, 2);
}
