import { fitSessions } from '../data/fitness';
import { planById, type RunSession } from '../data/running';
import type { Run, RunType } from './types';

export const RUN_TYPES: [RunType, string, string][] = [
  ['long', 'Long runs', 'Easy and steady running, zone 2 and the walk and run sessions for beginners.'],
  ['sprint', 'Sprints and hills', 'Short, fast efforts and climbs with full rests.'],
  ['lap', 'Laps and field', 'Timed repeats on a track, field or measured loop, and the 12-minute test.'],
];
export const typeName = (t: RunType) => RUN_TYPES.find(([k]) => k === t)![1];
export const sessionType = (s?: Pick<RunSession, 'type'>): RunType => s?.type ?? 'long';

/** The person's own choice first, then the kind of session it came from. */
export function typeOf(r: Pick<Run, 'type' | 'planSession' | 'workoutId'>): RunType {
  if (r.type) return r.type;
  if (r.planSession) return sessionType(planById(r.planSession.split('-')[0])?.sessions.find((x) => x.id === r.planSession));
  if (r.workoutId === 'run12') return 'lap';
  return fitSessions().find((f) => f.id === r.workoutId)?.type ?? 'long';
}
