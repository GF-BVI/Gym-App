import { bandName, helps } from './weights';
import type { Band, Session, SetLog, State } from './types';

/** Epley estimate. Sets above 10 reps are too far from a maximum to be useful. */
export function estimate1Rm(kg: number, reps: number): number | null {
  if (kg <= 0 || reps < 1 || reps > 10) return null;
  return reps === 1 ? kg : kg * (1 + reps / 30);
}

export const roundTo = (kg: number, step: number) => Math.round(kg / step) * step;
export const tidy = (n: number) => String(Math.round(n * 100) / 100);

export const doneSets = (log: SetLog[]) => log.filter((s) => s.done && s.reps > 0);

export function sessionsWith(state: State, profileId: string, exerciseId: string): Session[] {
  return state.sessions
    .filter((s) => s.profileId === profileId && s.items.some((i) => i.exerciseId === exerciseId && doneSets(i.log).length))
    .sort((a, b) => a.at.localeCompare(b.at));
}

export interface MaxPoint { at: string; kg: number; tested: boolean }

/** Tested maxes plus the best estimate from each session, oldest first. */
export function maxHistory(state: State, profileId: string, exerciseId: string): MaxPoint[] {
  const tested = state.oneRms
    .filter((r) => r.profileId === profileId && r.exerciseId === exerciseId)
    .map((r) => ({ at: r.at, kg: r.kg, tested: true }));
  const estimated = sessionsWith(state, profileId, exerciseId).flatMap((s) => {
    const values = s.items
      .filter((i) => i.exerciseId === exerciseId)
      .flatMap((i) => doneSets(i.log).map((l) => estimate1Rm(l.kg, l.reps)))
      .filter((v): v is number => v !== null);
    return values.length ? [{ at: s.at, kg: Math.max(...values), tested: false }] : [];
  });
  return [...tested, ...estimated].sort((a, b) => a.at.localeCompare(b.at));
}

/** The max to train from: a recent one counts for more than an old peak. */
export function workingMax(state: State, profileId: string, exerciseId: string): MaxPoint | null {
  const recent = maxHistory(state, profileId, exerciseId).slice(-4);
  return recent.length ? recent.reduce((a, b) => (b.kg > a.kg ? b : a)) : null;
}

export interface Best { kg: number; reps: number; at: string; band?: Band }

/** How demanding a set's weight or band is. A set with an unknown band counts lowest. */
const demand = (exerciseId: string, l: Pick<SetLog, 'kg' | 'band'>) =>
  l.band ? (helps(exerciseId) ? -l.band.kg : l.band.kg) : helps(exerciseId) ? -1000 : l.kg;
export const beats = (exerciseId: string, a: Pick<SetLog, 'kg' | 'band' | 'reps'>, b: Pick<SetLog, 'kg' | 'band' | 'reps'>) =>
  demand(exerciseId, a) > demand(exerciseId, b) || (demand(exerciseId, a) === demand(exerciseId, b) && a.reps > b.reps);

/** The weight or band in front of a rep count, in words. */
export const loadWords = (l: Pick<SetLog, 'kg' | 'band'>) => (l.band ? `${bandName(l.band)} x ` : l.kg ? `${tidy(l.kg)} kg x ` : '');

export function bestSet(state: State, profileId: string, exerciseId: string): Best | null {
  let best: Best | null = null;
  for (const s of sessionsWith(state, profileId, exerciseId))
    for (const i of s.items)
      if (i.exerciseId === exerciseId)
        for (const l of doneSets(i.log))
          if (!best || beats(exerciseId, l, best)) best = { kg: l.kg, reps: l.reps, at: s.at, ...(l.band ? { band: l.band } : {}) };
  return best;
}

export const sessionVolume = (s: Session) =>
  s.items.reduce((n, i) => n + doneSets(i.log).reduce((m, l) => m + l.kg * l.reps, 0), 0);
