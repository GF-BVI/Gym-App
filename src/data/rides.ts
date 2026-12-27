import type { Step } from './running';
import type { ZoneId } from './zones';

export interface Workout {
  id: string;
  name: string;
  purpose: string;
  steps: Step[];
  /** Training zone of the main part. */
  zone?: ZoneId;
}

const M = 60;
const warm: Step[] = [
  { label: 'Warm-up', secs: 5 * M, kind: 'easy', ftp: 0.5 },
  { label: 'Build', secs: 3 * M, kind: 'easy', ftp: 0.7 },
];
const cool: Step = { label: 'Cool-down', secs: 5 * M, kind: 'easy', ftp: 0.45 };
const reps = (n: number, label: string, secs: number, ftp: number, rest: number): Step[] =>
  Array.from({ length: n }, (_, i): Step[] => [
    { label: `${label} ${i + 1} of ${n}`, secs, kind: 'work', ftp },
    ...(i < n - 1 ? [{ label: 'Easy spin', secs: rest, kind: 'rest' as const, ftp: 0.5 }] : []),
  ]).flat();

export const FTP_TEST: Workout = {
  id: 'ftp-test',
  name: '20-minute power test',
  purpose: 'Finds your FTP, the watts you could hold for about an hour. Every target in this section is based on it. Repeat it every six to eight weeks.',
  steps: [
    ...warm,
    { label: 'Hard opener', secs: 2 * M, kind: 'work', ftp: 1.0 },
    { label: 'Easy spin', secs: 5 * M, kind: 'rest', ftp: 0.5 },
    { label: 'Best steady 20 minutes', secs: 20 * M, kind: 'work', test: true },
    cool,
  ],
};

/** The trainer alternates the zone 2 ride with the next harder one. Zones here are shares of FTP. */
export const WORKOUTS: Workout[] = [
  { id: 'endurance', name: 'Zone 2 ride', zone: 'z2', purpose: 'Steady and easy. Builds the base that lets you hold watts for longer.', steps: [warm[0], { label: 'Zone 2, steady', secs: 40 * M, kind: 'work', ftp: 0.68 }, cool] },
  { id: 'tempo', name: 'Zone 3 blocks', zone: 'z3', purpose: 'Strong, controlled blocks, also called tempo.', steps: [...warm, ...reps(3, 'Zone 3', 10 * M, 0.83, 3 * M), cool] },
  { id: 'vo2', name: 'VO2 max, 6 x 2 minutes', zone: 'vo2', purpose: 'Raises your ceiling, so that lower watts feel easier.', steps: [...warm, ...reps(6, 'Hard', 2 * M, 1.13, 2 * M), cool] },
  { id: 'sweetspot', name: 'Sweet spot', zone: 'z3', purpose: 'Long blocks just under your FTP, at the top of zone 3.', steps: [...warm, ...reps(3, 'Sweet spot', 8 * M, 0.9, 3 * M), cool] },
  { id: 'threshold', name: 'Threshold blocks', purpose: 'Pushes up the watts you can hold.', steps: [...warm, ...reps(4, 'Threshold', 5 * M, 1.0, 2 * M + 30), cool] },
  { id: 'vo2-long', name: 'VO2 max, 4 x 4 minutes', zone: 'vo2', purpose: 'Longer intervals to keep your heart rate high.', steps: [...warm, ...reps(4, 'Hard but even', 4 * M, 1.07, 3 * M), cool] },
  { id: 'sprints', name: 'Sprint power', purpose: 'Trains your peak watts with full recovery.', steps: [...warm, ...reps(8, 'Sprint', 20, 1.6, 100), cool] },
];

/** A steady ride of any length, for the way to an event. Its minutes are in the id. */
const longRide = (mins: number): Workout => ({
  id: `long-${mins}`, name: `Long ride, ${mins} min`, zone: 'z2', purpose: 'Time in the saddle, the most important ride of the week for your event.',
  steps: [warm[0], { label: 'Zone 2, steady', secs: Math.max(10, mins - 10) * M, kind: 'work', ftp: 0.68 }, cool],
});
export const workoutById = (id: string) => {
  const long = /^long-(\d+)$/.exec(id);
  return long ? longRide(Number(long[1])) : [FTP_TEST, ...WORKOUTS].find((w) => w.id === id);
};
