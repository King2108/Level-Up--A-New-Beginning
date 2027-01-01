import type { RunType, TaskCategory, WorkspaceType } from '../types/levelup';
import { addDaysToKey } from './streak';
import { todayISO } from './storage';

export interface ClassificationResult {
  title: string;
  category: TaskCategory;
  workspaceType: WorkspaceType;
  confidence: number;
  reason: string;
  targetMinutes: number;
  targetDistanceKm: number;
  runType: RunType | '';
  clarificationQuestion: string;
  suggestedDate?: string;
  suggestedTime?: string;
  offlineFallback?: boolean;
}

function extractDateTimeHints(lower: string): { suggestedDate?: string; suggestedTime?: string } {
  let suggestedDate: string | undefined;
  const today = todayISO();
  if (/\btomorrow\b|\btmrw\b|\btmr\b/.test(lower)) {
    suggestedDate = addDaysToKey(today, 1);
  } else if (/\btoday\b|\btonight\b/.test(lower)) {
    suggestedDate = today;
  }

  let suggestedTime: string | undefined;
  // Match 12-hour times like "6pm", "6:30 pm", "at 7am", "11:15am"
  const m12 = lower.match(/\b(?:at\s+)?(1[0-2]|0?[1-9])(?::([0-5]\d))?\s*(am|pm)\b/);
  if (m12) {
    let hour = parseInt(m12[1], 10);
    const min = m12[2] ? parseInt(m12[2], 10) : 0;
    const period = m12[3];
    if (period === 'pm' && hour < 12) hour += 12;
    if (period === 'am' && hour === 12) hour = 0;
    suggestedTime = `${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
  } else {
    // Match 24-hour times like "at 18:30" or "07:15"
    const m24 = lower.match(/\b(?:at\s+)?([01]?\d|2[0-3]):([0-5]\d)\b/);
    if (m24) {
      suggestedTime = `${String(parseInt(m24[1], 10)).padStart(2, '0')}:${m24[2]}`;
    }
  }

  return { suggestedDate, suggestedTime };
}

// Instant offline classifier (0ms) used as the primary parser across LEVEL UP
export function classifyLocally(rawText: string): ClassificationResult {
  const text = rawText.trim();
  const lower = text.toLowerCase();
  const { suggestedDate, suggestedTime } = extractDateTimeHints(lower);

  // Extract optional duration (e.g., "30 minutes", "2 hours", "90 min", "1.5 hr")
  let targetMinutes = 0;
  const hrMatch = lower.match(/(\d+(?:\.\d+)?)\s*(?:hour|hours|hr|hrs)\b/);
  const minMatch = lower.match(/(\d+)\s*(?:minute|minutes|min|mins)\b/);
  const wordHr = lower.includes('two hour') || lower.includes('two-hour') ? 2 : lower.includes('one hour') ? 1 : 0;
  if (hrMatch) targetMinutes += Math.round(parseFloat(hrMatch[1]) * 60);
  else if (wordHr) targetMinutes += wordHr * 60;
  if (minMatch) targetMinutes += parseInt(minMatch[1], 10);
  if (!Number.isFinite(targetMinutes) || targetMinutes < 0) targetMinutes = 0;
  if (targetMinutes > 720) targetMinutes = 720;

  // Extract distance (e.g., "5 km", "10k")
  let targetDistanceKm = 0;
  const kmMatch = lower.match(/(\d+(?:\.\d+)?)\s*(?:km|k\b|kilometers|kilometres)/);
  if (kmMatch) {
    const parsedKm = parseFloat(kmMatch[1]);
    targetDistanceKm = Number.isFinite(parsedKm) && parsedKm > 0 ? Math.min(200, parsedKm) : 0;
  }

  const base = { suggestedDate, suggestedTime, offlineFallback: true };

  // Exclude idiomatic / non-exercise uses of "run" and transit uses of "train"
  const isNonExerciseRun =
    /\b(?:run\s+(?:an?\s+)?errands?|run\s+into|run\s+out|run\s+late|run\s+laundry|run\s+(?:a\s+)?script|run\s+(?:a\s+)?test|run\s+dry|dry\s+run|run\s+down|run\s+away)\b/.test(
      lower
    );
  const isTransitTrain =
    /\b(?:train\s+ticket|catch\s+(?:the\s+)?train|by\s+train|train\s+station|metro\s+train|local\s+train|train\s+journey|miss\s+(?:the\s+)?train|board\s+(?:the\s+)?train|bullet\s+train|train\s+ride|express\s+train)\b/.test(
      lower
    );
  const isPersonalBookWithoutExam =
    /\b(?:atomic\s*habits|novel|audiobook|kindle|fiction|non[\s-]?fiction|self[\s-]?help\s+book)\b/.test(lower) &&
    !/\b(?:gate|btech|b\.tech|exam|mock\s*test|pyq|syllabus|semester|assignment)\b/.test(lower);

  if (/sprint|interval|hiit\s*run|fartlek|speed\s*work|track\s*work/.test(lower)) {
    return {
      title: text,
      category: 'running_sprint',
      workspaceType: 'running',
      confidence: 0.92,
      reason: 'Classified as high-intensity sprint/interval training.',
      targetMinutes: targetMinutes || 30,
      targetDistanceKm,
      runType: lower.includes('interval') ? 'interval' : 'sprint',
      clarificationQuestion: '',
      ...base,
    };
  }
  if (
    !isNonExerciseRun &&
    /jog|endurance|tempo\s*run|easy\s*run|long\s*run|\brun\b|running|5k|10k|marathon|cardio\s*run/.test(lower)
  ) {
    return {
      title: text,
      category: 'running_jog',
      workspaceType: 'running',
      confidence: 0.9,
      reason: 'Classified as endurance running / jogging.',
      targetMinutes: targetMinutes || 35,
      targetDistanceKm,
      runType: lower.includes('tempo') ? 'tempo' : targetDistanceKm >= 5 ? 'endurance' : 'easy',
      clarificationQuestion: '',
      ...base,
    };
  }
  if (
    /gym|workout|push[\s-]?up|pull[\s-]?up|chin[\s-]?up|bicep|tricep|bench|squat|deadlift|strength|weights|calisthenic|chest\s*day|back\s*day|leg\s*day|push\s*day|pull\s*day|shoulder|forearm|\babs\b|\bcore\b|plank|dip|lunge|dumbbell|barbell|exercise|fitness/.test(
      lower
    ) ||
    (!isTransitTrain && /\btrain(?:ing)?\b/.test(lower))
  ) {
    return {
      title: text,
      category: 'gym',
      workspaceType: 'gym',
      confidence: 0.92,
      reason: 'Routed to Gym & Calisthenics workspace.',
      targetMinutes: targetMinutes || 60,
      targetDistanceKm: 0,
      runType: '',
      clarificationQuestion: '',
      ...base,
    };
  }
  if (isPersonalBookWithoutExam) {
    return {
      title: text,
      category: 'reading',
      workspaceType: 'reading',
      confidence: 0.91,
      reason: 'Classified as personal reading.',
      targetMinutes: targetMinutes || 30,
      targetDistanceKm: 0,
      runType: '',
      clarificationQuestion: '',
      ...base,
    };
  }
  if (/gate|mock\s*test|pyq|competitive\s*exam|test\s*series/.test(lower)) {
    return {
      title: text,
      category: 'gate_prep',
      workspaceType: 'gate',
      confidence: 0.93,
      reason: 'Tracked separately under GATE exam preparation.',
      targetMinutes: targetMinutes || 90,
      targetDistanceKm: 0,
      runType: '',
      clarificationQuestion: '',
      ...base,
    };
  }
  if (
    /study|studying|engineering|math|maths|mathematics|physics|chemistry|algorithm|lecture|\blec\b|assignment|syllabus|btech|b\.tech|exam|calculus|circuit|dsa|dbms|\bos\b|\bcn\b|\btoc\b|coa|compiler|signal|thermo|mechanics|lab\b|tutorial|\btut\b|quiz|viva|revis|notes|homework|semester|coding|leetcode|code\b|programming|project|college|class\b/.test(
      lower
    )
  ) {
    return {
      title: text,
      category: 'btech_study',
      workspaceType: 'study',
      confidence: 0.9,
      reason: 'Classified as BTech / academic study.',
      targetMinutes: targetMinutes || 60,
      targetDistanceKm: 0,
      runType: '',
      clarificationQuestion: '',
      ...base,
    };
  }
  if (/\b(?:read|reading|book|books|chapter|chapters|novel|atomic\s*habits|pages|kindle|audiobook|article|essay)\b/.test(lower)) {
    return {
      title: text,
      category: 'reading',
      workspaceType: 'reading',
      confidence: 0.91,
      reason: 'Classified as personal reading.',
      targetMinutes: targetMinutes || 30,
      targetDistanceKm: 0,
      runType: '',
      clarificationQuestion: '',
      ...base,
    };
  }
  if (/meditat|breath|mindful|calm|pranayama|yoga|relax|journal|diary|reflect/.test(lower)) {
    return {
      title: text,
      category: 'meditation',
      workspaceType: 'meditation',
      confidence: 0.9,
      reason: 'Routed to Meditation & Breathing workspace.',
      targetMinutes: targetMinutes || 15,
      targetDistanceKm: 0,
      runType: '',
      clarificationQuestion: '',
      ...base,
    };
  }
  if (/water|hydrat|drink|sleep|nap|hygiene|stretch|shower|bath|brush|skincare|vitamin|walk\b|medicine|protein|meal|breakfast|lunch|dinner/.test(lower)) {
    return {
      title: text,
      category: 'health_habit',
      workspaceType: 'health',
      confidence: 0.87,
      reason: 'Tracked under Sleep, Hydration & Health Habits.',
      targetMinutes: targetMinutes || 10,
      targetDistanceKm: 0,
      runType: '',
      clarificationQuestion: '',
      ...base,
    };
  }
  if (/mother|mom|mummy|amma|father|dad|papa|sister|didi|brother|bhai|parent|family|grandma|grandpa|home\s*call/.test(lower)) {
    return {
      title: text,
      category: 'family',
      workspaceType: 'social',
      confidence: 0.92,
      reason: 'Tracked under Family Connection.',
      targetMinutes: targetMinutes || 20,
      targetDistanceKm: 0,
      runType: '',
      clarificationQuestion: '',
      ...base,
    };
  }
  if (/girlfriend|boyfriend|partner|date\s*night|\bgf\b|\bbf\b|anniversary/.test(lower)) {
    return {
      title: text,
      category: 'relationship',
      workspaceType: 'social',
      confidence: 0.92,
      reason: 'Tracked privately under Relationship Quality Time.',
      targetMinutes: targetMinutes || 60,
      targetDistanceKm: 0,
      runType: '',
      clarificationQuestion: '',
      ...base,
    };
  }
  if (/friend|dost|hangout|party|coffee\s*with|meet\s*my|call\s*a\s*friend|catch\s*up/.test(lower)) {
    return {
      title: text,
      category: 'social',
      workspaceType: 'social',
      confidence: 0.88,
      reason: 'Tracked under Friends & Social activity.',
      targetMinutes: targetMinutes || 60,
      targetDistanceKm: 0,
      runType: '',
      clarificationQuestion: '',
      ...base,
    };
  }

  return {
    title: text,
    category: 'general',
    workspaceType: 'general',
    confidence: 0.6,
    reason: 'Tracked under General Tasks, Hobbies & Journaling.',
    targetMinutes: targetMinutes || 30,
    targetDistanceKm: 0,
    runType: '',
    clarificationQuestion: '',
    ...base,
  };
}
