import type { Exercise } from '../data/exercises';
import type { State, Weights } from './types';

export const PLATE_SIZES = [0.5, 1, 1.25, 2, 2.5, 5, 10, 15, 20, 25];
export const KETTLEBELL_SIZES = [4, 6, 8, 10, 12, 14, 16, 18, 20, 22, 24, 28, 32];
export const emptyWeights = (): Weights => ({ plates: [], kettlebells: [] });

/** A load you can put on a bar, with the plates for one side, heaviest first. */
export interface BarLoad { kg: number; bar: number; side: number[] }

/** Every load a bar can hold with the same plates on both sides, lightest first. Uses the fewest plates for each. */
export function barLoads(bar: number, plates: Weights['plates']): BarLoad[] {
  let sides = new Map<number, number[]>([[0, []]]);
  for (const p of [...plates].sort((a, b) => b.kg - a.kg)) {
    const pairs = Math.min(20, Math.floor(p.count / 2));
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

/** Bar loads for an exercise. Null until the person has entered both a bar weight and plates. */
export function barLoadsFor(state: State, e: Exercise): BarLoad[] | null {
  const { plates, barKg, ezKg } = state.weights;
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

/** Closest weight at or under the wanted one, or the lightest there is. */
export const closest = (loads: number[], kg: number) => loads.filter((l) => l <= kg + 0.001).at(-1) ?? loads[0];
