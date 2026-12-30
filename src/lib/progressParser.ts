// Local offline free-form progress parser for LEVEL UP.
// Extracts only facts explicitly present in the user's text — never invents missing values.

export interface ParsedProgressResult {
  activityName: string;
  categorySuggestion: string;
  quantity: number;
  unit: string;
  sets: number;
  durationMin: number;
  subjectOrBook: string;
  pages: number;
  isAchievement: boolean;
  achievementTitle: string;
  confidence: number;
  note: string;
  offlineFallback?: boolean;
}

export const SUGGESTED_PROGRESS_CATEGORIES = [
  'Fitness',
  'Running',
  'Gym',
  'Academics',
  'GATE',
  'Reading',
  'Skills',
  'Hobbies',
  'Creativity',
  'Family',
  'Wellbeing',
  'Personal',
] as const;

export function parseProgressLocally(rawInput: string): ParsedProgressResult {
  const text = rawInput.trim();
  const lower = text.toLowerCase();

  let activityName = '';
  let categorySuggestion = '';
  let quantity = 0;
  let unit = '';
  let sets = 0;
  let durationMin = 0;
  let subjectOrBook = '';
  let pages = 0;
  let isAchievement = false;
  let achievementTitle = '';
  let note = '';

  // Duration extraction (hours / minutes)
  const hrMatch = lower.match(/(\d+(?:\.\d+)?)\s*(?:hr|hrs|hour|hours)\b/);
  const minMatch = lower.match(/(\d+(?:\.\d+)?)\s*(?:min|mins|minute|minutes)\b/);
  if (hrMatch) durationMin += Math.round(parseFloat(hrMatch[1]) * 60);
  if (minMatch) durationMin += Math.round(parseFloat(minMatch[1]));

  // Sets extraction
  const setsMatch = lower.match(/(\d+)\s*sets?\b/);
  if (setsMatch) sets = parseInt(setsMatch[1], 10);

  // Reading / pages / book title
  const pagesMatch = lower.match(/(\d+)\s*pages?\b/);
  if (pagesMatch) {
    pages = parseInt(pagesMatch[1], 10);
    quantity = pages;
    unit = 'pages';
  }
  const bookOfMatch = text.match(/\b(?:pages?|chapters?|reading|read)\s+(?:\d+\s+pages?\s+)?of\s+([^.,;!?]+)/i);
  if (bookOfMatch) {
    subjectOrBook = bookOfMatch[1].trim();
  }

  // Distance extraction (km / mi / m)
  const distMatch = lower.match(/(\d+(?:\.\d+)?)\s*(km|kilometers?|kilometres?|mi|miles?)\b/);
  if (distMatch && !quantity) {
    quantity = parseFloat(distMatch[1]);
    unit = distMatch[2].startsWith('mi') ? 'mi' : 'km';
  }

  // Rep / problem / generic numeric quantity extraction
  if (!quantity) {
    const repMatch = lower.match(/(\d+)\s*(push[\s-]?ups?|pull[\s-]?ups?|squats?|sit[\s-]?ups?|burpees?|dips?|reps?|problems?|questions?|exercises?|chapters?|steps?|laps?)\b/);
    if (repMatch) {
      quantity = parseInt(repMatch[1], 10);
      const rawUnit = repMatch[2];
      if (/push|pull|squat|sit|burpee|dip/.test(rawUnit)) {
        unit = 'reps';
      } else {
        unit = rawUnit;
      }
    }
  }

  // Activity name & optional category inference strictly from wording
  if (/push[\s-]?ups?/.test(lower)) {
    activityName = 'Push-ups';
    categorySuggestion = 'Fitness';
  } else if (/pull[\s-]?ups?/.test(lower)) {
    activityName = 'Pull-ups';
    categorySuggestion = 'Fitness';
  } else if (/squats?|plank|calisthenics|burpees?|dips?/.test(lower)) {
    activityName = 'Strength & Calisthenics';
    categorySuggestion = 'Fitness';
  } else if (/\b(?:jog|jogged|jogging|run|ran|running|sprint|sprinted)\b/.test(lower)) {
    activityName = /sprint/.test(lower) ? 'Sprint session' : /jog/.test(lower) ? 'Jogging' : 'Running';
    categorySuggestion = 'Running';
  } else if (/\b(?:gym|deadlift|bench|overhead press|workout|lifted|weights)\b/.test(lower)) {
    activityName = 'Gym workout';
    categorySuggestion = 'Gym';
  } else if (/\b(?:read|reading)\b/.test(lower) || pages > 0) {
    activityName = 'Personal reading';
    categorySuggestion = 'Reading';
  } else if (/\b(?:gate)\b/.test(lower)) {
    activityName = 'GATE preparation';
    categorySuggestion = 'GATE';
    const subj = text.match(/(?:for|on|in|studied|solved|revised)\s+([A-Z][A-Za-z0-9 &+\-]{2,40})/);
    if (subj) subjectOrBook = subj[1].trim();
  } else if (/\b(?:stud(?:y|ied|ying)|solved?|integrat(?:ion|ed)|math(?:ematics)?|assignment|lecture|revised|exam|coding|program(?:ming)?|algorithm)\b/.test(lower)) {
    const subjMatch = text.match(/\b(?:studied|studying|solved|revised|practised|practiced|learned)\s+(?:\d+\s+(?:difficult\s+)?)?(.+?)(?:\s+for\s+\d+|\s*[.,;!?]|$)/i);
    if (subjMatch) {
      const cleaned = subjMatch[1].replace(/^(?:a\s+new\s+|some\s+|about\s+)/i, '').trim();
      subjectOrBook = cleaned.slice(0, 60);
    }
    activityName = /solved?|problem|integration/.test(lower)
      ? 'Academic practice'
      : /program|coding|concept|algorithm/.test(lower)
      ? 'Learning & coding'
      : 'Study session';
    categorySuggestion = 'Academics';
  } else if (/\b(?:draw|drawing|sketch|paint|guitar|piano|music|write|writing|craft|cook|cooking)\b/.test(lower)) {
    const m = text.match(/\b(drawing|sketching|painting|guitar|piano|music|writing|cooking|drawing|sketch|paint|write|cook)\b/i);
    activityName = m ? m[1].charAt(0).toUpperCase() + m[1].slice(1).toLowerCase() + ' practice' : 'Creative practice';
    categorySuggestion = /draw|sketch|paint|music|guitar|piano/.test(lower) ? 'Creativity' : 'Hobbies';
  } else if (/\b(?:parent|mom|mother|dad|father|sister|brother|family|helped|girlfriend|friend)\b/.test(lower)) {
    activityName = text.replace(/[.!?]+$/, '').slice(0, 64);
    categorySuggestion = 'Family';
  } else if (/\b(?:meditat|breath|walk|stretch|yoga|nap|slept|rested|journal)\b/.test(lower)) {
    activityName = text.replace(/[.!?]+$/, '').slice(0, 64);
    categorySuggestion = 'Wellbeing';
  } else {
    // Preserve the user's exact words without forcing a category
    activityName = text.replace(/[.!?]+$/, '').slice(0, 68);
    categorySuggestion = '';
  }

  // Achievement cue detection (strictly user-phrased)
  if (/\b(?:personal record|pr\b|pb\b|best|milestone|first time|completed a difficult|breakthrough|finished|achieved|new record)\b/i.test(text)) {
    isAchievement = true;
    achievementTitle = activityName;
  }

  const matchedSignals = [quantity > 0, sets > 0, durationMin > 0, !!subjectOrBook, !!categorySuggestion].filter(Boolean).length;
  const confidence = Math.min(0.9, 0.35 + matchedSignals * 0.14);

  if (categorySuggestion === '') {
    note = 'Saved as uncategorised free-form progress — edit or add a category anytime.';
  }

  return {
    activityName: activityName || text.slice(0, 64),
    categorySuggestion,
    quantity,
    unit,
    sets,
    durationMin,
    subjectOrBook,
    pages,
    isAchievement,
    achievementTitle,
    confidence,
    note,
    offlineFallback: true,
  };
}
