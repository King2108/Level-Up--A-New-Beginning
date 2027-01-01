import type { BodyMeasurementEntry } from '../types/levelup';

const KG_TO_LB = 2.20462;
const MAX_MEASUREMENTS = 500;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function parseBoundedNumber(raw: unknown, min: number, max: number): number | undefined {
  if (raw === null || raw === undefined || raw === '') return undefined;
  const num = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(num) || num < min || num > max) return undefined;
  return round1(num);
}

export function kgToDisplayWeight(kg: number, unit: 'kg' | 'lb'): number {
  return unit === 'lb' ? round1(kg * KG_TO_LB) : round1(kg);
}

export function displayWeightToKg(displayWeight: number, unit: 'kg' | 'lb'): number {
  return unit === 'lb' ? displayWeight / KG_TO_LB : displayWeight;
}

export function formatBodyWeight(kg: number | undefined, unit: 'kg' | 'lb'): string {
  if (kg === undefined || !Number.isFinite(kg)) return '—';
  return `${kgToDisplayWeight(kg, unit).toFixed(1)} ${unit}`;
}

export function sanitizeMeasurementNote(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const cleaned = raw.replace(/[\u0000-\u001F\u007F]/g, ' ').trim().slice(0, 160);
  return cleaned || undefined;
}

export function hasAnyMeasurementValue(entry: {
  weightKg?: number;
  bodyFatPct?: number;
  waistCm?: number;
  chestCm?: number;
  hipsCm?: number;
  armsCm?: number;
  thighsCm?: number;
}): boolean {
  return (
    entry.weightKg !== undefined ||
    entry.bodyFatPct !== undefined ||
    entry.waistCm !== undefined ||
    entry.chestCm !== undefined ||
    entry.hipsCm !== undefined ||
    entry.armsCm !== undefined ||
    entry.thighsCm !== undefined
  );
}

export function sortBodyMeasurementsDesc(entries: BodyMeasurementEntry[]): BodyMeasurementEntry[] {
  return [...entries].sort((a, b) => {
    const dateCmp = b.date.localeCompare(a.date);
    if (dateCmp !== 0) return dateCmp;
    return (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || '');
  });
}

export function normalizeBodyMeasurements(raw: unknown): BodyMeasurementEntry[] {
  if (!Array.isArray(raw)) return [];
  const map = new Map<string, BodyMeasurementEntry>();
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<BodyMeasurementEntry>;
    if (typeof obj.id !== 'string' || !obj.id.trim()) continue;
    if (typeof obj.date !== 'string' || !DATE_RE.test(obj.date)) continue;

    const normalized: BodyMeasurementEntry = {
      id: obj.id.trim(),
      date: obj.date,
      weightKg: parseBoundedNumber(obj.weightKg, 20, 350),
      bodyFatPct: parseBoundedNumber(obj.bodyFatPct, 2, 65),
      waistCm: parseBoundedNumber(obj.waistCm, 30, 250),
      chestCm: parseBoundedNumber(obj.chestCm, 35, 250),
      hipsCm: parseBoundedNumber(obj.hipsCm, 35, 250),
      armsCm: parseBoundedNumber(obj.armsCm, 12, 100),
      thighsCm: parseBoundedNumber(obj.thighsCm, 20, 150),
      note: sanitizeMeasurementNote(obj.note),
      createdAt: typeof obj.createdAt === 'string' && obj.createdAt ? obj.createdAt : new Date().toISOString(),
      updatedAt: typeof obj.updatedAt === 'string' && obj.updatedAt ? obj.updatedAt : new Date().toISOString(),
    };
    if (!hasAnyMeasurementValue(normalized)) continue;

    const existing = map.get(normalized.id);
    if (!existing || normalized.updatedAt >= existing.updatedAt) {
      map.set(normalized.id, normalized);
    }
  }
  return sortBodyMeasurementsDesc(Array.from(map.values())).slice(0, MAX_MEASUREMENTS);
}

export interface BodyMeasurementFormInput {
  id?: string;
  date: string;
  weight?: string;
  bodyFatPct?: string;
  waistCm?: string;
  chestCm?: string;
  hipsCm?: string;
  armsCm?: string;
  thighsCm?: string;
  note?: string;
}

export function buildBodyMeasurementEntry(
  input: BodyMeasurementFormInput,
  weightUnit: 'kg' | 'lb',
  makeId: (prefix: string) => string,
  nowIso = new Date().toISOString()
): { entry?: BodyMeasurementEntry; error?: string } {
  if (!DATE_RE.test(input.date)) {
    return { error: 'Please pick a valid date.' };
  }

  let weightKg: number | undefined;
  if (input.weight !== undefined && input.weight.trim() !== '') {
    const rawWeight = Number(input.weight.trim());
    const minW = weightUnit === 'lb' ? 44 : 20;
    const maxW = weightUnit === 'lb' ? 772 : 350;
    if (!Number.isFinite(rawWeight) || rawWeight < minW || rawWeight > maxW) {
      return { error: `Weight must be between ${minW} and ${maxW} ${weightUnit}.` };
    }
    weightKg = round1(displayWeightToKg(rawWeight, weightUnit));
  }

  const checkCmOrPct = (
    raw: string | undefined,
    min: number,
    max: number,
    label: string,
    unit: string
  ): { value?: number; error?: string } => {
    if (raw === undefined || raw.trim() === '') return {};
    const num = Number(raw.trim());
    if (!Number.isFinite(num) || num < min || num > max) {
      return { error: `${label} must be between ${min} and ${max} ${unit}.` };
    }
    return { value: round1(num) };
  };

  const bodyFat = checkCmOrPct(input.bodyFatPct, 2, 65, 'Body fat', '%');
  if (bodyFat.error) return { error: bodyFat.error };
  const waist = checkCmOrPct(input.waistCm, 30, 250, 'Waist', 'cm');
  if (waist.error) return { error: waist.error };
  const chest = checkCmOrPct(input.chestCm, 35, 250, 'Chest', 'cm');
  if (chest.error) return { error: chest.error };
  const hips = checkCmOrPct(input.hipsCm, 35, 250, 'Hips', 'cm');
  if (hips.error) return { error: hips.error };
  const arms = checkCmOrPct(input.armsCm, 12, 100, 'Arms', 'cm');
  if (arms.error) return { error: arms.error };
  const thighs = checkCmOrPct(input.thighsCm, 20, 150, 'Thighs', 'cm');
  if (thighs.error) return { error: thighs.error };

  const entry: BodyMeasurementEntry = {
    id: input.id || makeId('bm'),
    date: input.date,
    weightKg,
    bodyFatPct: bodyFat.value,
    waistCm: waist.value,
    chestCm: chest.value,
    hipsCm: hips.value,
    armsCm: arms.value,
    thighsCm: thighs.value,
    note: sanitizeMeasurementNote(input.note),
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  if (!hasAnyMeasurementValue(entry)) {
    return { error: 'Enter weight or at least one measurement to log.' };
  }
  return { entry };
}

export interface BodyMeasurementSummary {
  totalEntries: number;
  latestWeightKg?: number;
  latestWeightDate?: string;
  weightDeltaKg?: number;
  latestWaistCm?: number;
  latestWaistDate?: string;
  waistDeltaCm?: number;
  weightSeriesAsc: { date: string; weightKg: number }[];
}

export function computeBodyMeasurementSummary(
  entries: BodyMeasurementEntry[]
): BodyMeasurementSummary {
  const sortedDesc = sortBodyMeasurementsDesc(entries);
  const weightEntriesDesc = sortedDesc.filter((e) => e.weightKg !== undefined);
  const waistEntriesDesc = sortedDesc.filter((e) => e.waistCm !== undefined);

  const latestWeight = weightEntriesDesc[0];
  const prevWeight = weightEntriesDesc[1];
  const latestWaist = waistEntriesDesc[0];
  const prevWaist = waistEntriesDesc[1];

  const weightSeriesAsc = weightEntriesDesc
    .slice(0, 16)
    .reverse()
    .map((e) => ({ date: e.date, weightKg: e.weightKg as number }));

  return {
    totalEntries: sortedDesc.length,
    latestWeightKg: latestWeight?.weightKg,
    latestWeightDate: latestWeight?.date,
    weightDeltaKg:
      latestWeight?.weightKg !== undefined && prevWeight?.weightKg !== undefined
        ? round1(latestWeight.weightKg - prevWeight.weightKg)
        : undefined,
    latestWaistCm: latestWaist?.waistCm,
    latestWaistDate: latestWaist?.date,
    waistDeltaCm:
      latestWaist?.waistCm !== undefined && prevWaist?.waistCm !== undefined
        ? round1(latestWaist.waistCm - prevWaist.waistCm)
        : undefined,
    weightSeriesAsc,
  };
}
