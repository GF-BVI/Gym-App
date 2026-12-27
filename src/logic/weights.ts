import type { Exercise } from '../data/exercises';
import type { Band, State, Weights } from './types';

export const PLATE_SIZES = [0.5, 1, 1.25, 2, 2.5, 5, 10, 15, 20, 25];
export const KETTLEBELL_SIZES = [4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 28, 32];
export const emptyWeights = (): Weights => ({ plates: [], kettlebells: [], bands: [] });

/** A load you can put on a bar, with the plates for one side, heaviest first. */
export interface BarLoad { kg: number; bar: number; side: number[] }

/** Every load a bar can hold with the same plates on both sides, lightest first. Uses the fewest plates for each. Plates are shared when two dumbbells are loaded alike. */
export function barLoads(bar: number, plates: Weights['plates'], bars = 1): BarLoad[] {
  let sides = new Map<number, number[]>([[0, []]]);
  for (const p of [...plates].sort((a, b) => b.kg - a.kg)) {
    const pairs = Math.min(20, Math.floor(p.count / (2 * bars)));
    const next = new Map(sides);
    for (const [grams, side] of sides)
      for (let n = 1; n <= pairs; n++) {
        const g = grams + n * Math.round(p.kg * 1000);
        const old = next.get(g);
        if (!old || old.length > side.length + n) next.set(g, [...side, ...Array<number>(n).fill(p.kg)]);
      }
    sides = next;
  }
  return [...sides].map(([g, side]) => ({ kg: (bar * 1000 + g * 2) / 1000, bar, side })).sort((a, b) => a.kg - b.kg);
}

const has = (state: State, id: string) => state.equipment.some((q) => q.unlocks.some((u) => u === id));

/** Dumbbell exercises that use one dumbbell at a time. */
const ONE_DUMBBELL = new Set(['db-lateral-lunge', 'db-wrist-extension', 'goblet-squat', 'sumo-squat', 'db-row', 'db-pullover', 'db-triceps', 'db-wrist-curl', 'db-hip-thrust']);

/** Loads for one dumbbell, or for each of two. Null when the plates don't stretch to any. */
export function dumbbellLoads(w: Weights, two: boolean): BarLoad[] | null {
  const loads = w.dumbKg ? barLoads(w.dumbKg, w.plates, two ? 2 : 1) : [];
  return loads.length > 1 ? loads : null;
}

/** Bar or dumbbell loads for an exercise. Null until the person has entered both an empty weight and plates. */
export function barLoadsFor(state: State, e: Exercise): BarLoad[] | null {
  const { plates, barKg, ezKg } = state.weights;
  if (e.load === 'dumbbell' && has(state, 'dumbbells')) return dumbbellLoads(state.weights, !ONE_DUMBBELL.has(e.id));
  if (e.load !== 'barbell' || !plates.some((p) => p.count >= 2)) return null;
  const ez = e.needs[0].includes('ezbar') && has(state, 'ezbar');
  const bar = ez ? ezKg : barKg;
  return bar ? barLoads(bar, plates) : null;
}

/** The weights the person can really use for an exercise, lightest first. Null when they are not listed. */
export function ownLoads(state: State, e: Exercise): number[] | null {
  const bar = barLoadsFor(state, e);
  if (bar) return bar.map((l) => l.kg);
  const bells = e.load === 'kettlebell' || (e.load === 'dumbbell' && e.needs[0].includes('kettlebell') && !has(state, 'dumbbells'));
  return bells && state.weights.kettlebells.length ? [...state.weights.kettlebells].sort((a, b) => a - b) : null;
}

export const usesBand = (e: Exercise) => e.needs.some((group) => group.every((id) => id === 'bands'));
/** On an assisted pull-up a stronger band makes it easier. */
export const helps = (exerciseId: string) => exerciseId === 'band-pulldown';
export const bandKey = (b: Band) => `${b.color}|${b.kg}`;
export const bandName = (b: Band) => `${b.color} band (${Math.round(b.kg * 100) / 100} kg)`;

/** The person's bands for an exercise, easiest first. */
export const bandsFor = (state: State, e: Exercise): Band[] =>
  usesBand(e) ? [...state.weights.bands].sort((a, b) => (helps(e.id) ? b.kg - a.kg : a.kg - b.kg)) : [];

/** Closest weight at or under the wanted one, or the lightest there is. */
export const closest = (loads: number[], kg: number) => loads.filter((l) => l <= kg + 0.001).at(-1) ?? loads[0];
