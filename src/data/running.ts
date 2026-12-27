import type { RunType } from '../logic/types';
import { coachPlan } from '../logic/runcoach';

export type StepKind = 'easy' | 'work' | 'rest';
export interface Step {
  label: string;
  secs: number;
  kind: StepKind;
  /** Cycling only: target as a share of FTP. */
  ftp?: number;
  /** Running only: target range in seconds per km, quickest first. */
  pace?: [number, number];
  /** Counts towards the 20-minute power test. */
  test?: boolean;
}

export interface RunSession {
  id: string;
  week: number;
  day: number;
  title: string;
  note: string;
  steps: Step[];
  /** Too hard for the day before a match or after another hard session. */
  hard?: boolean;
  /** Long run when left out. */
  type?: RunType;
  /** The 12-minute running test. */
  test?: boolean;
}

export interface RunPlan {
  id: string;
  name: string;
  intro: string;
  weeks: number;
  sessions: RunSession[];
}

const MIN = 60;
const warm: Step = { label: 'Warm-up walk', secs: 5 * MIN, kind: 'easy' };
const cool: Step = { label: 'Cool-down walk', secs: 5 * MIN, kind: 'easy' };

const mins = (s: number) => (s % 60 ? `${Math.floor(s / 60) ? `${Math.floor(s / 60)} min ` : ''}${s % 60} s` : `${s / 60} min`);

function intervals(reps: number, run: number, walk: number): Step[] {
  const steps: Step[] = [];
  for (let i = 0; i < reps; i++) {
    steps.push({ label: reps > 1 ? `Run ${i + 1} of ${reps}` : 'Run', secs: run, kind: 'work' });
    if (i < reps - 1) steps.push({ label: 'Walk', secs: walk, kind: 'rest' });
  }
  return steps;
}

/** [repeats, run seconds, walk seconds], three sessions a week for eight weeks. */
const FIVE_K: [number, number, number][] = [
  [8, 60, 90], [8, 60, 90], [9, 60, 90],
  [7, 90, 120], [7, 90, 120], [8, 90, 120],
  [6, 120, 90], [6, 120, 90], [5, 150, 90],
  [5, 180, 120], [5, 180, 90], [4, 240, 120],
  [4, 300, 150], [4, 300, 120], [3, 420, 150],
  [3, 480, 150], [2, 600, 120], [2, 720, 120],
  [2, 780, 60], [1, 1200, 0], [1, 1320, 0],
  [1, 1500, 0], [1, 1500, 0], [1, 2100, 0],
];

const FIVE_K_NOTES = [
  'Run slowly enough to talk in full sentences. The walks are part of the plan.',
  'Slightly longer runs. Keep the same easy pace.',
  'Two minutes at a time. Relax your shoulders and take short steps.',
  'Runs now take longer than walks. Slow down before you stop.',
  'Five minutes and up. Start each run gently.',
  'Only a few walk breaks left. Patience matters more than speed.',
  'Your first continuous 20 minutes. Hold back at the start.',
  'Final week. Rest well before the 5 km run.',
];

const fiveK: RunSession[] = FIVE_K.map(([reps, run, walk], i) => {
  const week = Math.floor(i / 3) + 1;
  const last = i === FIVE_K.length - 1;
  return {
    id: `5k-${week}-${(i % 3) + 1}`,
    week,
    day: (i % 3) + 1,
    title: last ? 'Run 5 km' : reps > 1 ? `${reps} runs of ${mins(run)}` : `${mins(run)} non-stop`,
    note: last ? 'Run your full 5 km. The timer allows 35 minutes. Skip ahead if you finish sooner, or add minutes if you need them.' : FIVE_K_NOTES[week - 1],
    steps: [warm, ...intervals(reps, run, walk), cool],
  };
});

/** Easy minutes, [faster repeats, seconds], long-run minutes, for ten weeks. */
const TEN_K: [number, [number, number], number][] = [
  [25, [5, 60], 32], [25, [6, 60], 36], [28, [5, 90], 40], [25, [4, 90], 34], [30, [5, 120], 45],
  [30, [6, 120], 50], [32, [4, 180], 55], [28, [4, 120], 42], [32, [5, 180], 62], [25, [4, 60], 75],
];

const tenK: RunSession[] = TEN_K.flatMap(([easy, [reps, fast], long], w): RunSession[] => {
  const week = w + 1;
  const quick: Step[] = [{ label: 'Easy run', secs: 8 * MIN, kind: 'easy' }];
  for (let i = 0; i < reps; i++) {
    quick.push({ label: `Faster ${i + 1} of ${reps}`, secs: fast, kind: 'work' });
    quick.push({ label: 'Easy jog', secs: 90, kind: 'rest' });
  }
  quick.push({ label: 'Easy run', secs: 5 * MIN, kind: 'easy' });
  const last = week === 10;
  return [
    { id: `10k-${week}-1`, week, day: 1, title: `Easy ${easy} min`, note: 'Comfortable pace. You should be able to chat.', steps: [warm, { label: 'Easy run', secs: easy * MIN, kind: 'work' }, cool] },
    { id: `10k-${week}-2`, week, day: 2, title: `${reps} faster runs of ${mins(fast)}`, note: 'Run the faster parts strongly but under control, not as a sprint.', type: 'lap', steps: [warm, ...quick, cool] },
    {
      id: `10k-${week}-3`, week, day: 3, title: last ? 'Run 10 km' : `Long run ${long} min`,
      note: last ? 'Run your full 10 km. The timer allows 75 minutes. Skip ahead if you finish sooner, or add minutes if you need them.' : 'Slower than your easy pace is fine. Time on your feet is the goal.',
      steps: [warm, { label: last ? 'Run 10 km' : 'Long run', secs: long * MIN, kind: 'work' }, cool],
    },
  ];
});

export const RUN_PLANS: RunPlan[] = [
  { id: '5k', name: 'First steps to 5 km', weeks: 8, intro: 'For new runners. Three run and walk sessions a week until you can run 5 km.', sessions: fiveK },
  { id: '10k', name: 'Your first 10 km', weeks: 10, intro: 'For when you can run for 25 to 30 minutes. One easy, one faster and one long run a week.', sessions: tenK },
];

const LONG_PACE = 7 * MIN;

/** A plan beyond 10 km: each long run is at most 10% longer than the longest so far, with an easier week every fourth. */
export function longPlan(goalKm: number): RunPlan {
  const goal = Math.round(goalKm);
  const longs: number[] = [];
  for (let km = 10; km < goal && longs.length < 40;) {
    if (longs.length % 4 === 3) longs.push(Math.round(km * 0.75));
    else { longs.push(km); km = Math.floor(km * 1.1 + 1e-9); }
  }
  longs.push(Math.round(goal * 0.5), goal); // ease off before the big one
  const id = `long${goal}`;
  const easy = (km: number, label: string): Step[] => [warm, { label, secs: Math.round(km * LONG_PACE), kind: 'work' }, cool];
  const sessions = longs.flatMap((km, w): RunSession[] => {
    const week = w + 1;
    const last = week === longs.length;
    const mid = last ? 4 : Math.min(12, Math.max(5, Math.round(km * 0.5)));
    return [
      { id: `${id}-${week}-1`, week, day: 1, title: `Easy ${mid} km`, note: 'Comfortable pace. You should be able to chat.', steps: easy(mid, `Easy ${mid} km`) },
      { id: `${id}-${week}-2`, week, day: 2, title: last ? 'Easy 3 km' : `Steady ${Math.max(4, mid - 1)} km`, note: last ? 'Just loosen your legs.' : 'A little quicker than easy, still under control.', steps: easy(last ? 3 : Math.max(4, mid - 1), last ? 'Easy 3 km' : 'Steady run') },
      { id: `${id}-${week}-3`, week, day: 3, title: last ? `Run ${goal} km` : `Long run ${km} km`, note: `The timer allows 7 minutes per km. Go by distance: skip ahead if you finish sooner, or add minutes.`, steps: easy(km, last ? `Run ${goal} km` : 'Long run') },
    ];
  });
  return { id, name: `Build up to ${goal} km`, weeks: longs.length, intro: 'For when you can already run 10 km. Two shorter runs and one long run a week.', sessions };
}

export function planById(id?: string): RunPlan | undefined {
  if (id?.startsWith('coach_')) return coachPlan(id);
  const long = /^long(\d+)$/.exec(id ?? '');
  return long ? longPlan(Number(long[1])) : RUN_PLANS.find((p) => p.id === id);
}

/** The plan that leads towards a distance from what the person can run now. */
export const planFor = (goalKm: number, nowKm: number) => (nowKm < 5 ? '5k' : goalKm <= 5 ? '5k' : nowKm < 10 || goalKm <= 10 ? '10k' : `long${Math.round(goalKm)}`);

export const totalSecs = (steps: Step[]) => steps.reduce((n, s) => n + s.secs, 0);
