import type { RunType, TaskCategory, WorkspaceType } from '../types/levelup';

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
  offlineFallback?: boolean;
}

// Local offline classifier used transparently when internet or server AI is unavailable
export function classifyLocally(rawText: string): ClassificationResult {
  const text = rawText.trim();
  const lower = text.toLowerCase();

  // Extract optional duration (e.g., "30 minutes", "2 hours", "90 min")
  let targetMinutes = 0;
  const hrMatch = lower.match(/(\d+(?:\.\d+)?)\s*(?:hour|hours|hr|hrs)/);
  const minMatch = lower.match(/(\d+)\s*(?:minute|minutes|min|mins)/);
  const wordHr = lower.includes('two hour') || lower.includes('two-hour') ? 2 : lower.includes('one hour') ? 1 : 0;
  if (hrMatch) targetMinutes += Math.round(parseFloat(hrMatch[1]) * 60);
  else if (wordHr) targetMinutes += wordHr * 60;
  if (minMatch) targetMinutes += parseInt(minMatch[1], 10);

  // Extract distance (e.g., "5 km", "10k")
  let targetDistanceKm = 0;
  const kmMatch = lower.match(/(\d+(?:\.\d+)?)\s*(?:km|k\b|kilometers|kilometres)/);
  if (kmMatch) targetDistanceKm = parseFloat(kmMatch[1]);

  if (/sprint|interval|hiit\s*run|fartlek|speed\s*work/.test(lower)) {
    return {
      title: text,
      category: 'running_sprint',
      workspaceType: 'running',
      confidence: 0.9,
      reason: 'Classified as high-intensity sprint/interval training (separate from easy jogging).',
      targetMinutes: targetMinutes || 30,
      targetDistanceKm,
      runType: lower.includes('interval') ? 'interval' : 'sprint',
      clarificationQuestion: '',
      offlineFallback: true,
    };
  }
  if (/jog|endurance|tempo\s*run|\brun\b|5k|10k/.test(lower)) {
    return {
      title: text,
      category: 'running_jog',
      workspaceType: 'running',
      confidence: 0.88,
      reason: 'Classified as endurance running / jogging.',
      targetMinutes: targetMinutes || 35,
      targetDistanceKm,
      runType: lower.includes('tempo') ? 'tempo' : targetDistanceKm >= 5 ? 'endurance' : 'easy',
      clarificationQuestion: '',
      offlineFallback: true,
    };
  }
  if (/gym|push[\s-]?up|pull[\s-]?up|bicep|bench|squat|deadlift|workout|strength|weights/.test(lower)) {
    return {
      title: text,
      category: 'gym',
      workspaceType: 'gym',
      confidence: 0.9,
      reason: 'Opened under the Gym & Calisthenics workspace for sets, reps, and volume tracking.',
      targetMinutes: targetMinutes || 60,
      targetDistanceKm: 0,
      runType: '',
      clarificationQuestion: '',
      offlineFallback: true,
    };
  }
  if (/gate|mock\s*test|pyq|competitive\s*exam/.test(lower)) {
    return {
      title: text,
      category: 'gate_prep',
      workspaceType: 'gate',
      confidence: 0.92,
      reason: 'Tracked separately under GATE competitive exam preparation.',
      targetMinutes: targetMinutes || 90,
      targetDistanceKm: 0,
      runType: '',
      clarificationQuestion: '',
      offlineFallback: true,
    };
  }
  if (
    /study|engineering|mathematics|physics|chemistry|algorithm|lecture|assignment|syllabus|btech|b\.tech|exam|calculus|circuit|dsa/.test(
      lower
    )
  ) {
    return {
      title: text,
      category: 'btech_study',
      workspaceType: 'study',
      confidence: 0.88,
      reason: 'Classified as BTech academic study (kept separate from personal reading).',
      targetMinutes: targetMinutes || 60,
      targetDistanceKm: 0,
      runType: '',
      clarificationQuestion: '',
      offlineFallback: true,
    };
  }
  if (/read|book|chapter|novel|atomic\s*habits|pages/.test(lower)) {
    return {
      title: text,
      category: 'reading',
      workspaceType: 'reading',
      confidence: 0.89,
      reason: 'Classified as personal reading (kept distinct from academic studying).',
      targetMinutes: targetMinutes || 30,
      targetDistanceKm: 0,
      runType: '',
      clarificationQuestion: '',
      offlineFallback: true,
    };
  }
  if (/meditat|breath|mindful|calm|pranayama/.test(lower)) {
    return {
      title: text,
      category: 'meditation',
      workspaceType: 'meditation',
      confidence: 0.9,
      reason: 'Routed to the Meditation & Breathing workspace.',
      targetMinutes: targetMinutes || 15,
      targetDistanceKm: 0,
      runType: '',
      clarificationQuestion: '',
      offlineFallback: true,
    };
  }
  if (/water|hydrat|sleep|nap|hygiene|stretch|shower|vitamins|walk\s*break/.test(lower)) {
    return {
      title: text,
      category: 'health_habit',
      workspaceType: 'health',
      confidence: 0.85,
      reason: 'Tracked under Sleep, Hydration & Health Habits.',
      targetMinutes: targetMinutes || 10,
      targetDistanceKm: 0,
      runType: '',
      clarificationQuestion: '',
      offlineFallback: true,
    };
  }
  if (/mother|mom|father|dad|sister|brother|parent|family|grandma|grandpa/.test(lower)) {
    return {
      title: text,
      category: 'family',
      workspaceType: 'social',
      confidence: 0.9,
      reason: 'Tracked respectfully as Family Connection (kept distinct from partner and friends).',
      targetMinutes: targetMinutes || 20,
      targetDistanceKm: 0,
      runType: '',
      clarificationQuestion: '',
      offlineFallback: true,
    };
  }
  if (/girlfriend|boyfriend|partner|date\s*night|gf|bf|anniversary/.test(lower)) {
    return {
      title: text,
      category: 'relationship',
      workspaceType: 'social',
      confidence: 0.92,
      reason: 'Tracked privately as Relationship Quality Time.',
      targetMinutes: targetMinutes || 60,
      targetDistanceKm: 0,
      runType: '',
      clarificationQuestion: '',
      offlineFallback: true,
    };
  }
  if (/friend|hangout|party|coffee\s*with|meet\s*my|call\s*a\s*friend/.test(lower)) {
    return {
      title: text,
      category: 'social',
      workspaceType: 'social',
      confidence: 0.86,
      reason: 'Tracked under Friends & Social activity.',
      targetMinutes: targetMinutes || 60,
      targetDistanceKm: 0,
      runType: '',
      clarificationQuestion: '',
      offlineFallback: true,
    };
  }

  return {
    title: text,
    category: 'general',
    workspaceType: 'general',
    confidence: 0.65,
    reason: 'Tracked under General Tasks, Hobbies & Journaling.',
    targetMinutes: targetMinutes || 30,
    targetDistanceKm: 0,
    runType: '',
    clarificationQuestion: 'Should this stay a general task, or belong to a specialized workspace?',
    offlineFallback: true,
  };
}
