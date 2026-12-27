import { bmi, navyBodyFat } from '../data/benchmarks';
import { measurementsOf } from './goals';
import type { MeasureId, Profile, State } from './types';

export type Values = Partial<Record<MeasureId, number>>;
export type Sex = 'male' | 'female';
export interface Dated { at: string; value: number }

export const FOLDS: Record<Sex, MeasureId[]> = { male: ['pinchChest', 'pinchAbdomen', 'pinchThigh'], female: ['pinchTriceps', 'pinchHip', 'pinchThigh'] };

/** Three-fold Jackson and Pollock body density, turned into percent fat with the Siri equation. Folds are in mm. */
export function caliperFat(sex: Sex, v: Values, age?: number): number | null {
  const folds = FOLDS[sex].map((id) => v[id]);
  if (age === undefined || age < 18 || folds.some((f) => !f)) return null;
  const s = folds.reduce<number>((n, f) => n + f!, 0);
  const density = sex === 'male' ? 1.10938 - 0.0008267 * s + 0.0000016 * s * s - 0.0002574 * age : 1.0994921 - 0.0009929 * s + 0.0000023 * s * s - 0.0001392 * age;
  const fat = 495 / density - 450;
  return fat >= 2 && fat <= 70 ? fat : null;
}

export type CalcId = 'bmi' | 'lean' | 'fatmass' | 'tapefat' | 'pinchfat' | 'height' | 'hip';
export type FatFrom = 'fat' | 'pinch' | 'tape';

interface Who { heightCm?: number; bornYear?: number; sex?: Sex }
const ageAt = (who: Who, at: string) => (who.bornYear ? new Date(at).getFullYear() - who.bornYear : undefined);

function fatBy(from: FatFrom, v: Values, who: Who, at: string): number | null {
  if (from === 'fat') return v.fat ?? null;
  if (!who.sex) return null;
  return from === 'pinch' ? caliperFat(who.sex, v, ageAt(who, at)) : navyBodyFat(who.sex, v, who.heightCm);
}

function calc(id: CalcId, v: Values, who: Who, at: string, from: FatFrom): number | null {
  const fat = fatBy(from, v, who, at);
  switch (id) {
    case 'bmi': return bmi(v.weight, who.heightCm);
    case 'lean': return v.weight && fat !== null ? v.weight * (1 - fat / 100) : null;
    case 'fatmass': return v.weight && fat !== null ? (v.weight * fat) / 100 : null;
    case 'tapefat': return fatBy('tape', v, who, at);
    case 'pinchfat': return fatBy('pinch', v, who, at);
    case 'height': return v.waist && who.heightCm ? v.waist / who.heightCm : null;
    case 'hip': return v.waist && v.hips ? v.waist / v.hips : null;
  }
}

const INPUTS: Record<CalcId, MeasureId[]> = {
  bmi: ['weight'], lean: ['weight', 'fat', 'waist', 'neck', 'hips', ...FOLDS.male, ...FOLDS.female], fatmass: ['weight', 'fat', 'waist', 'neck', 'hips', ...FOLDS.male, ...FOLDS.female],
  tapefat: ['waist', 'neck', 'hips'], pinchfat: [...FOLDS.male, ...FOLDS.female], height: ['waist'], hip: ['waist', 'hips'],
};

/** Each calculated value over time, always from the latest measurements known on that day. */
export function calcHistory(state: State, p: Profile, id: CalcId, from: FatFrom, sex?: Sex): Dated[] {
  const who: Who = { heightCm: p.heightCm, bornYear: p.bornYear, sex: sex ?? (p.gender === 'male' || p.gender === 'female' ? p.gender : undefined) };
  const known: Values = {};
  return measurementsOf(state, p.id).flatMap((m) => {
    Object.assign(known, m.values);
    if (!INPUTS[id].some((k) => m.values[k])) return [];
    const value = calc(id, known, who, m.at, from);
    return value === null || !Number.isFinite(value) ? [] : [{ at: m.at, value }];
  });
}

/** The body fat figure used for lean mass: a measured one first, then calipers, then the tape. */
export function fatSource(state: State, p: Profile): FatFrom | null {
  if (measurementsOf(state, p.id).some((m) => m.values.fat)) return 'fat';
  if (calcHistory(state, p, 'pinchfat', 'pinch').length) return 'pinch';
  return calcHistory(state, p, 'tapefat', 'tape').length ? 'tape' : null;
}

export const valuesOf = (state: State, profileId: string, id: MeasureId): Dated[] =>
  measurementsOf(state, profileId).flatMap((m) => (m.values[id] ? [{ at: m.at, value: m.values[id]! }] : []));

/** Change per week, once the entries span at least a week. */
export function weeklyPace(points: Dated[]): number | null {
  if (points.length < 2) return null;
  const weeks = (Date.parse(points.at(-1)!.at) - Date.parse(points[0].at)) / 604800000;
  return weeks >= 1 ? (points.at(-1)!.value - points[0].value) / weeks : null;
}
