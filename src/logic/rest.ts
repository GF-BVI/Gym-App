import type { Exercise, Pattern } from '../data/exercises';
import { BIG, NOT_HEAVY, styleOf } from './trainer';
import type { Profile, ProgramItem, Style } from './types';

/**
 * Rest between sets in seconds: [main lifts, smaller exercises]. The ranges come from published
 * reviews (see SOURCES.rest*), and the exact numbers within them are our own choice.
 */
const RESTS: Record<Style, [number, number]> = { strength: [180, 120], muscle: [120, 90], fitness: [60, 45] };
const NEW_TO_IT: [number, number] = [120, 90];
const POWER = 180;
const LIGHT = new Set<Pattern>(['cuff', 'forearm', 'core', 'cardio']);

export const REST_CHOICES = [30, 45, 60, 75, 90, 120, 150, 180, 240, 300];

/** The rest that fits the goal, before any choice of the person. */
export function goalRest(e: Exercise, item: Pick<ProgramItem, 'min' | 'max'>, p: Pick<Profile, 'focus' | 'level'>): number {
  if (e.pattern === 'power') return POWER;
  const loaded = e.load !== 'body' && e.load !== 'time';
  const main = BIG.has(e.pattern) && !NOT_HEAVY.has(e.id) && e.load !== 'time' && (loaded || e.level === 3);
  // Heavy sets need the long rest, also for someone who trains for more than strength.
  const heavy = main && loaded && item.min <= 6 && item.max <= 8;
  const style = heavy ? 'strength' : styleOf(p.focus);
  const [big, small] = style === 'strength' && p.level === 1 ? NEW_TO_IT : RESTS[style];
  return main ? big : LIGHT.has(e.pattern) ? Math.min(small, 60) : small;
}

/** The person's own choice comes first, then the rest a program asks for, then the one for their goal. */
export const restFor = (e: Exercise, item: Pick<ProgramItem, 'min' | 'max' | 'rest'>, p: Pick<Profile, 'focus' | 'level' | 'rests'>) => p.rests?.[e.id] ?? item.rest ?? goalRest(e, item, p);
