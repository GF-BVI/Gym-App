import { exerciseById, type Exercise, type Pattern } from '../data/exercises';
import { roundTo } from './strength';
import { BIG } from './trainer';
import { closest, ownLoads } from './weights';
import type { ExerciseLog, State } from './types';

const LEGS = new Set<Pattern>(['squat', 'hinge', 'lunge']);
/** Lighter sets before the first heavy lift. The shares are our own, from common coaching practice. */
export function warmUpSets(state: State, e: Exercise, kg: number, min: number): { kg: number; reps: number }[] {
  if (!BIG.has(e.pattern) || e.load === 'body' || e.load === 'time' || kg < 15) return [];
  const loads = ownLoads(state, e);
  const jump = state.jumps[e.load];
  const out: { kg: number; reps: number }[] = [];
  for (const [share, reps] of [[0.5, 8], [0.7, 5], ...(min <= 6 ? [[0.85, 2]] : [])]) {
    const want = loads ? closest(loads, kg * share) : Math.max(jump, roundTo(kg * share, jump));
    if (want < kg * 0.95 && want > (out.at(-1)?.kg ?? 0)) out.push({ kg: want, reps });
  }
  return out;
}
/** The first big lift for the legs and the first for the upper body. Later ones start warm. */
export function needsWarmUp(items: ExerciseLog[]): Set<string> {
  const seen = new Set<boolean>();
  const out = new Set<string>();
  for (const i of items) {
    const e = exerciseById.get(i.exerciseId);
    if (!e || !BIG.has(e.pattern) || e.load === 'body' || e.load === 'time' || seen.has(LEGS.has(e.pattern))) continue;
    seen.add(LEGS.has(e.pattern));
    out.add(e.id);
  }
  return out;
}
