import type { Step } from './running';
import type { RunType } from '../logic/types';
import type { ZoneId } from './zones';

/** A guided cardio session outside the running plans. */
export interface FitSession {
  id: string;
  name: string;
  place: string;
  purpose: string;
  type: RunType;
  note?: string;
  zone?: ZoneId;
  easy?: boolean;
  /** Only suggested for sports played on a court. */
  court?: boolean;
  steps: Step[];
}

const M = 60;
const warm: Step = { label: 'Easy warm-up jog', secs: 10 * M, kind: 'easy' };
const cool: Step = { label: 'Easy cool-down', secs: 5 * M, kind: 'easy' };
const reps = (n: number, label: string, secs: number, rest: string, restSecs: number): Step[] =>
  Array.from({ length: n }, (_, i): Step[] => [
    { label: `${label}, ${i + 1} of ${n}`, secs, kind: 'work' },
    ...(i < n - 1 ? [{ label: rest, secs: restSecs, kind: 'rest' as const }] : []),
  ]).flat();

/** Track repeats are timed from the person's 5 km time when it is known. */
export function fitSessions(fiveSecs?: number | null): FitSession[] {
  const lap = Math.round(fiveSecs ? fiveSecs / 12.5 : 150);
  const pace = fiveSecs ? 'The timer uses your best 5 km pace.' : 'The timer allows 2:30 a lap until you log a 5 km run.';
  const skip = 'Tap Skip part when you finish a repeat early.';
  return [
    { id: 'z2-run', type: 'long', name: 'Zone 2 run', place: 'Anywhere flat', zone: 'z2', easy: true, purpose: 'Steady, easy running that builds your base.',
      note: 'Walk for a minute whenever your heart rate climbs out of the range.', steps: [{ ...warm, secs: 5 * M }, { label: 'Zone 2, steady', secs: 40 * M, kind: 'work' }, cool] },
    { id: 'laps-400', type: 'lap', name: '400 m laps', place: 'Running track or a measured loop', purpose: 'Classic track repeats for speed that lasts.', note: `One lap of a standard track is 400 m. ${pace} ${skip}`,
      steps: [warm, ...reps(6, 'Run 400 m', lap, 'Walk or jog slowly', 90), cool] },
    { id: 'hills-short', type: 'sprint', name: 'Short hill sprints', place: 'A steady hill', purpose: 'Leg power and running strength.', note: 'Run up fast and tall, then walk back down. Stop if your form goes.',
      steps: [warm, ...reps(8, 'Sprint uphill', 20, 'Walk back down', 100), cool] },
    { id: 'z3-run', type: 'lap', name: 'Zone 3 blocks', place: 'Anywhere flat', zone: 'z3', purpose: 'Strong, controlled running in blocks.',
      steps: [warm, ...reps(3, 'Zone 3', 8 * M, 'Easy jog', 2 * M), cool] },
    { id: 'court', type: 'sprint', name: 'Court sprints', place: 'Court, garden or car park', court: true, purpose: 'Short bursts as long as a padel or tennis point.', note: 'Change direction every few metres and stay low.',
      steps: [warm, ...reps(10, 'Fast, side to side', 12, 'Walk', 25), { label: 'Easy walk', secs: 2 * M, kind: 'rest' }, ...reps(10, 'Fast, forward and back', 12, 'Walk', 25), cool] },
    { id: 'vo2-run', type: 'lap', name: '4 x 4 minutes', place: 'Flat, slightly uphill or treadmill', zone: 'vo2', purpose: 'The VO2 max session from the study on the zones page.', note: 'The first minute of each block will feel too easy. Hold back so that all four blocks match.',
      steps: [warm, ...reps(4, 'Hard but even', 4 * M, 'Easy jog', 3 * M), cool] },
    { id: 'hills-long', type: 'sprint', name: 'Long hill repeats', place: 'A gentle, longer hill', purpose: 'Sustained climbing for strength and stamina.', note: 'Aim for the same finishing point every time.',
      steps: [warm, ...reps(6, 'Run uphill', 90, 'Jog back down', 2 * M), cool] },
    { id: 'laps-800', type: 'lap', name: '800 m repeats', place: 'Running track or a measured loop', purpose: 'Two laps at a time, to hold your pace when tired.', note: `Two laps each. ${pace} ${skip}`,
      steps: [warm, ...reps(4, 'Run 800 m', lap * 2, 'Walk or jog slowly', 2 * M), cool] },
  ];
}
