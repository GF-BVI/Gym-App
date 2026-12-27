import { blocks102030, NOTE_102030, type Step } from './running';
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
  /** On a slope. */
  hill?: boolean;
  /** For the person to choose. The trainer never suggests it. */
  own?: boolean;
  steps: Step[];
}

const M = 60;
const warm: Step = { label: 'Easy warm-up jog', secs: 10 * M, kind: 'easy' };
export const cool: Step = { label: 'Easy cool-down', secs: 5 * M, kind: 'easy' };
export const reps = (n: number, label: string, secs: number, rest: string, restSecs: number): Step[] =>
  Array.from({ length: n }, (_, i): Step[] => [
    { label: `${label}, ${i + 1} of ${n}`, secs, kind: 'work' },
    ...(i < n - 1 ? [{ label: rest, secs: restSecs, kind: 'rest' as const }] : []),
  ]).flat();

/** Sprint distances in metres: seconds the timer allows, rest in seconds and repeats. Our own suggestion. */
export const SPRINTS: Record<number, { secs: number; rest: number; reps: number }> = {
  30: { secs: 8, rest: 90, reps: 8 }, 60: { secs: 14, rest: 120, reps: 6 }, 100: { secs: 24, rest: 180, reps: 6 }, 200: { secs: 50, rest: 240, reps: 4 }, 400: { secs: 120, rest: 300, reps: 3 },
};
export const buildUp: Step[] = [warm, ...reps(3, 'Build up over 20 seconds', 20, 'Walk', 60).map((x): Step => ({ ...x, kind: 'easy' })), { label: 'Walk and get ready', secs: 90, kind: 'rest' }];
const SPRINT_FOR: Record<number, string> = { 30: 'Pure acceleration.', 60: 'Acceleration into top speed.', 100: 'Top speed, held.', 200: 'Speed that lasts.', 400: 'One lap, fast. The hardest of the sprints.' };
const sprint = (m: number): FitSession => ({
  id: `sprint-${m}`, type: 'sprint', own: m !== 100, name: `${m} m sprints`, place: m > 100 ? 'Running track or a measured loop' : 'Flat grass, track or quiet road', purpose: SPRINT_FOR[m],
  note: `The timer allows ${SPRINTS[m].secs} seconds for each ${m} m. Finish the distance, then slow down gently and walk. Sprint at about nine tenths of your best, and stop if a muscle tightens.`,
  steps: [...buildUp, ...reps(SPRINTS[m].reps, `Sprint ${m} m`, SPRINTS[m].secs, 'Walk and rest', SPRINTS[m].rest), cool],
});

/** Sprints on a saved hill. Climbing takes longer, and the rest is a walk back down. */
export const hillSteps = (metres: number, n: number, slope: number): Step[] => {
  const near = SPRINTS[Object.keys(SPRINTS).map(Number).reduce((a, b) => (Math.abs(b - metres) < Math.abs(a - metres) ? b : a))];
  const at = Object.keys(SPRINTS).map(Number).find((m) => SPRINTS[m] === near)!;
  const secs = Math.round((near.secs * (metres / at) * (1 + 3 * slope)) / 5) * 5;
  return [...buildUp, ...reps(n, `Sprint uphill, ${metres} m`, Math.max(10, secs), 'Walk back down', Math.max(60, Math.round(metres / 1.2 / 10) * 10)), cool];
};

/** An easy long run of any length. Its distance is in the id, so that a saved run still knows what it was. */
export const longRunSession = (km: number, pace: number): FitSession => ({
  id: `long-${Math.round(km * 10)}`, type: 'long', name: `Long run, ${km} km`, place: 'Anywhere you like', zone: 'z2', easy: true, purpose: 'The most important run of the week for your event.',
  note: 'Easy enough to talk. Go by distance: skip ahead if you finish sooner, or add minutes. Walk breaks are fine.',
  steps: [{ ...warm, label: 'Easy start', secs: 5 * M }, { label: `Long run, ${km} km in all`, secs: Math.max(5 * M, Math.round((km * pace) / 60) * 60 - 5 * M), kind: 'work' }, { ...cool, label: 'Walk to cool down' }],
});
export const longKm = (id?: string) => { const m = /^long-(\d+)$/.exec(id ?? ''); return m ? Number(m[1]) / 10 : null; };

/** Track repeats are timed from the person's 5 km time when it is known. */
export function fitSessions(fiveSecs?: number | null, level: 1 | 2 | 3 = 2): FitSession[] {
  const lap = Math.round(fiveSecs ? fiveSecs / 12.5 : 150);
  const pace = fiveSecs ? 'The timer uses your best 5 km pace.' : 'The timer allows 2:30 a lap until you log a 5 km run.';
  const skip = 'Tap Skip part when you finish a repeat early.';
  return [
    { id: 'z2-run', type: 'long', name: 'Zone 2 run', place: 'Anywhere flat', zone: 'z2', easy: true, purpose: 'Steady, easy running that builds your base.',
      note: 'Walk for a minute whenever your heart rate climbs out of the range.', steps: [{ ...warm, secs: 5 * M }, { label: 'Zone 2, steady', secs: 40 * M, kind: 'work' }, cool] },
    { id: 'laps-400', type: 'lap', name: '400 m laps at 5 km pace', place: 'Running track or a measured loop', purpose: 'Classic track repeats for speed that lasts.', note: `One lap of a standard track is 400 m. ${pace} ${skip}`,
      steps: [warm, ...reps(6, 'Run 400 m', lap, 'Walk or jog slowly', 90), cool] },
    { id: 'lap-102030', type: 'lap', name: `10-20-30, ${level} block${level === 1 ? '' : 's'}`, place: 'Anywhere flat', purpose: 'Short bursts of speed in blocks of five minutes, with no measuring.', note: `${NOTE_102030}${level < 3 ? ' Add a block when this feels comfortable. The studies used three to four.' : ''}`,
      steps: [warm, ...blocks102030(level), cool] },
    { id: 'hills-short', type: 'sprint', hill: true, name: 'Short hill sprints', place: 'A steady hill', purpose: 'Leg power and running strength.', note: 'Run up fast and tall, then walk back down. Stop if your form goes.',
      steps: [warm, ...reps(8, 'Sprint uphill', 20, 'Walk back down', 100), cool] },
    { id: 'z3-run', type: 'lap', name: 'Zone 3 blocks', place: 'Anywhere flat', zone: 'z3', purpose: 'Strong, controlled running in blocks.',
      steps: [warm, ...reps(3, 'Zone 3', 8 * M, 'Easy jog', 2 * M), cool] },
    { id: 'court', type: 'sprint', name: 'Court sprints', place: 'Court, garden or car park', court: true, purpose: 'Short bursts as long as a padel or tennis point.', note: 'Change direction every few metres and stay low.',
      steps: [warm, ...reps(10, 'Fast, side to side', 12, 'Walk', 25), { label: 'Easy walk', secs: 2 * M, kind: 'rest' }, ...reps(10, 'Fast, forward and back', 12, 'Walk', 25), cool] },
    { id: 'vo2-run', type: 'lap', name: '4 x 4 minutes', place: 'Flat, slightly uphill or treadmill', zone: 'vo2', purpose: 'The VO2 max session from the study on the zones page.', note: 'The first minute of each block will feel too easy. Hold back so that all four blocks match.',
      steps: [warm, ...reps(4, 'Hard but even', 4 * M, 'Easy jog', 3 * M), cool] },
    { id: 'hills-long', type: 'sprint', hill: true, name: 'Long hill repeats', place: 'A gentle, longer hill', purpose: 'Sustained climbing for strength and stamina.', note: 'Aim for the same finishing point every time.',
      steps: [warm, ...reps(6, 'Run uphill', 90, 'Jog back down', 2 * M), cool] },
    { id: 'laps-800', type: 'lap', name: '800 m repeats', place: 'Running track or a measured loop', purpose: 'Two laps at a time, to hold your pace when tired.', note: `Two laps each. ${pace} ${skip}`,
      steps: [warm, ...reps(4, 'Run 800 m', lap * 2, 'Walk or jog slowly', 2 * M), cool] },
    ...[30, 60, 100, 200, 400].map(sprint),
  ];
}
