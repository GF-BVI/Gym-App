import { exerciseById, type Exercise } from '../data/exercises';
import { doneSets } from './strength';
import type { Profile, ProgramDay, ProgramItem, Session } from './types';

export const GROUP_NAMES = {
  chest: 'Chest', back: 'Back', shoulders: 'Shoulders', biceps: 'Biceps', triceps: 'Triceps',
  quads: 'Quads', hams: 'Hamstrings', glutes: 'Glutes', calves: 'Calves', core: 'Core',
} as const;
export type Muscle = keyof typeof GROUP_NAMES;
export const MUSCLES = Object.keys(GROUP_NAMES) as Muscle[];
export type Volume = Record<Muscle, number>;

/** Names used in the library. Small helpers such as forearms and inner thighs have no target. */
const GROUP_OF: Record<string, Muscle> = {
  Chest: 'chest', 'Upper chest': 'chest', 'Upper back': 'back', Lats: 'back', Back: 'back',
  Shoulders: 'shoulders', 'Front shoulders': 'shoulders', 'Side shoulders': 'shoulders', 'Rear shoulders': 'shoulders', Biceps: 'biceps', Triceps: 'triceps',
  Quads: 'quads', Hamstrings: 'hams', Glutes: 'glutes', 'Outer hips': 'glutes', Calves: 'calves', Core: 'core', Abs: 'core', Obliques: 'core',
};
/** Jumps, shoulder care and warm-up style work stop far from fatigue, so they don't count towards growth. */
const NO_GROWTH = new Set(['power', 'cuff', 'cardio']);

/** What one set adds: 1 for the main muscle, a half for each muscle that helps. A counting rule, not a measurement. */
export function credits(e: Exercise): Partial<Volume> {
  const out: Partial<Volume> = {};
  if (NO_GROWTH.has(e.pattern)) return out;
  e.muscles.forEach((name, i) => { const g = GROUP_OF[name]; if (g) out[g] = Math.max(out[g] ?? 0, i ? 0.5 : 1); });
  return out;
}

function add(rows: { exerciseId: string; sets: number }[]): Volume {
  const out = Object.fromEntries(MUSCLES.map((m) => [m, 0])) as Volume;
  for (const r of rows) {
    const e = exerciseById.get(r.exerciseId);
    if (e) for (const [m, n] of Object.entries(credits(e))) out[m as Muscle] += n * r.sets;
  }
  return out;
}
export const plannedVolume = (days: Pick<ProgramDay, 'items'>[]) => add(days.flatMap((d) => d.items));
export const doneVolume = (sessions: Session[]) => add(sessions.flatMap((s) => s.items.map((i) => ({ exerciseId: i.exerciseId, sets: doneSets(i.log).length }))));

/** Weekly sets to aim for when building muscle: around 10 (ACSM 2026). Fewer for beginners, calves and core is our own choice. */
export const setTarget = (m: Muscle, level: Profile['level']) => (m === 'calves' || m === 'core' ? 6 : level === 1 ? 8 : 10);
export const growing = (p: Pick<Profile, 'focus'>) => p.focus.includes('muscle');
export const belowTarget = (v: Volume, level: Profile['level']) => MUSCLES.filter((m) => v[m] < setTarget(m, level));
export const setsIn = (items: Pick<ProgramItem, 'sets'>[]) => items.reduce((n, i) => n + i.sets, 0);
