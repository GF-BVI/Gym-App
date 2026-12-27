import { fitSessions } from '../data/fitness';
import { planById, type RunSession } from '../data/running';
import type { Run, RunType } from './types';

export const RUN_TYPES: [RunType, string, string][] = [
  ['long', 'Long runs', 'Easy running at 8:00 per km or faster, slow enough to talk. The walk and run sessions for beginners are here too.'],
  ['sprint', 'Sprints and hills', 'Sprints are repeats of 30 to 400 m with full rests. Hill runs are sprints on a slope.'],
  ['lap', 'Laps and field', 'Timed laps, and field runs on a rugby field or between cones.'],
];
export const typeName = (t: RunType) => RUN_TYPES.find(([k]) => k === t)![1];
export const sessionType = (s?: Pick<RunSession, 'type'>): RunType => s?.type ?? 'long';

/** The person's own choice first, then the kind of session it came from. */
export function typeOf(r: Pick<Run, 'type' | 'planSession' | 'workoutId' | 'hill'>): RunType {
  if (r.type) return r.type;
  if (r.hill) return 'sprint';
  if (r.planSession) return sessionType(planById(r.planSession.split('-')[0])?.sessions.find((x) => x.id === r.planSession));
  if (r.workoutId === 'run12' || r.workoutId?.startsWith('field-')) return 'lap';
  return fitSessions().find((f) => f.id === r.workoutId)?.type ?? 'long';
}
