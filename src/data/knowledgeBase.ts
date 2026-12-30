export const KNOWLEDGE_BASE_VERSION = '1.0.0';

export interface KnowledgeArticle {
  id: string;
  domain: string;
  title: string;
  summary: string;
  takeaways: string[];
  keywords: string[];
  sourceNote: string;
}

export const KNOWLEDGE_BASE: KnowledgeArticle[] = [
  {
    id: 'learning-recall',
    domain: 'Academic Learning',
    title: 'Active Recall & Spaced Revision',
    summary:
      'Testing yourself without looking at notes strengthens long-term retention far better than passive rereading.',
    takeaways: [
      'Close the textbook after a section and write down every key formula or concept from memory.',
      'Revisit weak topics after 1 day, 3 days, 7 days, and 21 days.',
      'Interleave problem types instead of repeating the same solved pattern.',
    ],
    keywords: ['study', 'memory', 'recall', 'revision', 'exam', 'learning', 'engineering'],
    sourceNote: 'Cognitive learning science principles (retrieval practice & spacing effect).',
  },
  {
    id: 'gate-strategy',
    domain: 'BTech & GATE',
    title: 'High-Retention GATE Preparation Loop',
    summary:
      'Balance syllabus coverage with timed previous-year questions (PYQs) and honest error-log reviews.',
    takeaways: [
      'Keep academic BTech exams and GATE preparation logs separate so weak GATE topics stand out clearly.',
      'Track accuracy alongside speed; review every wrong or guessed mock-test question before taking the next test.',
      'Dedicate the final third of weekly study hours to revision rather than only new topics.',
    ],
    keywords: ['gate', 'btech', 'mock', 'syllabus', 'accuracy', 'math', 'engineering'],
    sourceNote: 'Structured competitive exam preparation framework.',
  },
  {
    id: 'reading-comprehension',
    domain: 'Personal Reading',
    title: 'Reading for Depth, Not Speed',
    summary:
      'Personal reading grows perspective when you pause to capture one idea in your own words.',
    takeaways: [
      'Log pages and one concise takeaway after each session rather than racing page counts.',
      'Keep non-academic books distinct from university coursework so reading stays enjoyable.',
      'Apply one small idea from a book before starting another.',
    ],
    keywords: ['read', 'book', 'atomic', 'chapter', 'comprehension', 'notes'],
    sourceNote: 'Reflective reading & personal knowledge synthesis practices.',
  },
  {
    id: 'running-types',
    domain: 'Running & Sprints',
    title: 'Easy Jogging vs. Tempo vs. Sprint Work',
    summary:
      'Not every run should feel hard. Separating easy aerobic runs from fast sprints prevents fatigue and builds speed safely.',
    takeaways: [
      'Easy jogging should allow relaxed conversational breathing; it builds aerobic endurance.',
      'Intervals and sprint workouts require a dynamic warm-up (8–12 min) and a gentle cooldown walk.',
      'Leave at least 48 hours of easier recovery between demanding sprint sessions.',
    ],
    keywords: ['run', 'jog', 'sprint', 'interval', 'pace', 'tempo', '5km', 'endurance'],
    sourceNote: 'Polarized endurance & sprint recovery guidelines.',
  },
  {
    id: 'gym-overload',
    domain: 'Gym & Strength',
    title: 'Progressive Overload & Recovery Balance',
    summary:
      'Meaningful strength progress comes from gradually adding reps, control, or load—paired with rest and protein.',
    takeaways: [
      'Compare today’s working sets against your previous logged session rather than chasing random numbers.',
      'Use warm-up sets to prepare joints; save drop sets and supersets for intentional overload blocks.',
      'After an unusually high volume day (such as 200 push-ups), prioritize sleep, hydration, and light mobility.',
    ],
    keywords: ['gym', 'strength', 'volume', 'pushup', 'pullup', 'overload', 'sets', 'reps', 'rest'],
    sourceNote: 'Evidence-based resistance training & recovery fundamentals.',
  },
  {
    id: 'nutrition-sleep',
    domain: 'Nutrition & Recovery',
    title: 'Sleep Consistency & Hydration Basics',
    summary:
      'Consistent sleep and adequate hydration multiply study focus, workout recovery, and mood regulation.',
    takeaways: [
      'Anchor wake time as consistently as bedtime whenever feasible.',
      'Hydrate early after waking and around training sessions.',
      'Aim for balanced whole meals containing protein, complex carbohydrates, fiber, and micronutrients.',
    ],
    keywords: ['sleep', 'water', 'hydration', 'nutrition', 'protein', 'recovery', 'tired'],
    sourceNote: 'General sleep hygiene & balanced sports nutrition guidance.',
  },
  {
    id: 'mental-wellbeing',
    domain: 'Mental Wellbeing',
    title: 'Down-Regulating Stress Quickly',
    summary:
      'Slow, rhythmic breathing and short walks help reset focus without forcing constant productivity.',
    takeaways: [
      'Try Box Breathing (4-4-4-4) before exams or 4-7-8 breathing before winding down.',
      'A missed day or lower-energy day is normal recovery feedback, not failure.',
      'Persistent distress deserves real support from trusted people or a licensed professional.',
    ],
    keywords: ['stress', 'calm', 'meditation', 'breathing', 'anxiety', 'rest', 'burnout'],
    sourceNote: 'Mindfulness & autonomic breathing fundamentals (non-diagnostic).',
  },
  {
    id: 'relationships-balance',
    domain: 'Relationships',
    title: 'Protecting Meaningful Connections',
    summary:
      'Calling family, investing in a partner, and seeing friends are core life pillars—not distractions from work.',
    takeaways: [
      'Keep phones away during dedicated quality time to make shorter moments feel genuinely present.',
      'Treat family calls, romantic plans, and friendships as distinct commitments worth honoring.',
      'Never share private relationship notes automatically.',
    ],
    keywords: ['family', 'mother', 'father', 'girlfriend', 'partner', 'friend', 'relationship', 'social'],
    sourceNote: 'Relational wellbeing & balanced life design.',
  },
  {
    id: 'habits-discipline',
    domain: 'Personal Development',
    title: 'Gentle Consistency Over Fragile Streaks',
    summary:
      'Resilient systems survive busy days and exams because they reward returning smoothly instead of guilt.',
    takeaways: [
      'Keep weekly flexible goals independent from fixed daily alarms so life stays adaptable.',
      'Measure progress against your own history—not someone else’s highlight reel.',
      'Make the first 2 minutes of a difficult task effortless to begin.',
    ],
    keywords: ['habit', 'streak', 'discipline', 'consistency', 'routine', 'procrastination', 'plan'],
    sourceNote: 'Behavioral habit formation principles.',
  },
  {
    id: 'life-admin',
    domain: 'Life Administration',
    title: 'Low-Friction Personal Organization',
    summary:
      'Capturing errands, appointments, and small financial check-ins frees working memory for deep work and rest.',
    takeaways: [
      'Batch minor errands into one calm weekly window instead of scattering reminders all day.',
      'Review upcoming week priorities once at the start of the week and reflect at the end.',
    ],
    keywords: ['admin', 'errand', 'appointment', 'finance', 'organize', 'weekly', 'monthly'],
    sourceNote: 'Personal systems & cognitive load management.',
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
    return { article, score };
  })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  return scored.length > 0 ? scored.map((s) => s.article) : KNOWLEDGE_BASE.slice(0, 2);
}
