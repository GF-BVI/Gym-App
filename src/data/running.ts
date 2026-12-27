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
  /** Running only: timed at this person's long run pace, see planSteps. `secs` is the slowest they need. */
  km?: number;
  /** Running only: run at the pace the coach calls fast or steady, once it is known. */
  aim?: 'fast' | 'steady';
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
  /** The distance someone can run at the end. */
  reach?: number;
  /** Who it is for, in km run within the past 30 days. */
  needs?: number;
  /** For someone new to running or to the distance. */
  gentle?: boolean;
  /** A newer version of this plan. */
  next?: string;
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

/** This plan and the ten-week one below stay as they were, because saved runs name their sessions. */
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

/** First steps to 5 km, with nine weeks so that no run is a big jump from the one before. The last run is 30 minutes plus time to finish the distance. */
const FIVE_K_9: [number, number, number][] = [...FIVE_K.slice(0, 21), [1, 1440, 0], [1, 1560, 0], [1, 1680, 0], [1, 1800, 0], [1, 1200, 0], [1, 1800, 0]];
const fiveK9: RunSession[] = FIVE_K_9.map(([reps, run, walk], i) => {
  const week = Math.floor(i / 3) + 1;
  const day = (i % 3) + 1;
  const last = i === FIVE_K_9.length - 1;
  return {
    id: `5k9-${week}-${day}`, week, day,
    title: last ? 'Run 5 km' : reps > 1 ? `${reps} runs of ${mins(run)}` : week === 9 && day === 2 ? `Easy ${mins(run)}` : `${mins(run)} non-stop`,
    note: last ? 'Run for 30 minutes, then run or walk until you reach 5 km. Finish early when you get there, or add minutes if you need them.'
      : week === 8 ? 'A few more minutes each time. Keep the pace easy enough to talk.' : week === 9 ? 'The last week. Keep both runs easy and rest the day before your 5 km.' : FIVE_K_NOTES[week - 1],
    steps: last ? [warm, { label: 'Run', secs: 1800, kind: 'work' }, { label: 'Run or walk to 5 km', secs: 600, kind: 'work' }, cool] : [warm, ...intervals(reps, run, walk), cool],
  };
});

const SLOWEST = 8 * MIN;
const far = (km: number, label: string): Step[] => [warm, { label, secs: km * SLOWEST, km, kind: 'work' }, cool];
const easyRun = (min: number): Step[] => [warm, { label: 'Easy run', secs: min * MIN, kind: 'work' }, cool];
const JOG: Step[] = [warm, { label: 'Easy jog', secs: 6 * MIN, kind: 'easy' }];
const repeats = (n: number, label: string, secs: number, rest: number, aim?: Step['aim']): Step[] => [...JOG, ...Array.from({ length: n }, (_, i): Step[] => [
  { label: `${label} ${i + 1} of ${n}`, secs, kind: 'work', ...(aim ? { aim } : {}) }, ...(i < n - 1 ? [{ label: 'Easy jog', secs: rest, kind: 'rest' as const }] : []),
]).flat(), cool];

/** Blocks of five rounds: 30 seconds slow, 20 moderate and 10 fast, with two minutes between the blocks. */
export const blocks102030 = (n: number): Step[] => Array.from({ length: n }, (_, b): Step[] => [
  ...Array.from({ length: 5 }, (): Step[] => [{ label: 'Slow', secs: 30, kind: 'rest' }, { label: 'Moderate', secs: 20, kind: 'easy' }, { label: 'Fast', secs: 10, kind: 'work' }]).flat(),
  ...(b < n - 1 ? [{ label: 'Walk or stand', secs: 2 * MIN, kind: 'rest' as const }] : []),
]).flat();
export const NOTE_102030 = 'Each minute is 30 seconds slow, 20 moderate and 10 fast. Run the fast part at about 8 tenths of your best.';

/** [long run km, easy minutes, faster repeats, seconds each], for twelve weeks. */
const TEN_K_12: [number, number, number, number][] = [
  [5, 25, 5, 60], [5.5, 25, 6, 60], [6, 28, 5, 90], [4.5, 25, 4, 60], [6.5, 30, 5, 120], [7, 30, 6, 120],
  [7.5, 32, 4, 180], [5.5, 28, 4, 120], [8, 32, 5, 180], [8.5, 32, 5, 180], [9.1, 32, 4, 180], [10, 20, 4, 60],
];
const tenK12: RunSession[] = TEN_K_12.flatMap(([km, easy, n, secs], w): RunSession[] => {
  const week = w + 1;
  const last = week === TEN_K_12.length;
  return [
    { id: `10k12-${week}-1`, week, day: 1, title: `Easy ${easy} min`, note: 'Comfortable pace. You should be able to chat.', steps: easyRun(easy) },
    { id: `10k12-${week}-2`, week, day: 2, title: `${n} faster runs of ${mins(secs)}`, note: 'Run the faster parts strongly but under control, not as a sprint.', type: 'lap', hard: true, steps: repeats(n, 'Faster', secs, 90) },
    { id: `10k12-${week}-3`, week, day: 3, title: last ? 'Run 10 km' : `Long run ${km} km`, note: last ? 'Your full 10 km. Start slower than you want to, and walk whenever you need to.' : 'Slow and easy. Go by distance, and walk whenever you like.', steps: far(km, last ? 'Run 10 km' : 'Long run') },
  ];
});

type Hard = [title: string, note: string, steps: Step[]];
const tts = (n: number): Hard => [`10-20-30, ${n} blocks`, NOTE_102030, [...JOG, ...blocks102030(n), cool]];
const fast = (n: number, min: number, rest: number): Hard => [`${n} fast runs of ${min} min`, 'Fast but even. The last one should look like the first.', repeats(n, 'Fast', min * MIN, rest, 'fast')];
const steady = (n: number, min: number, rest: number): Hard => [`${n} steady runs of ${min} min`, 'Strong and even. You could say a few words, but not chat.', repeats(n, 'Steady', min * MIN, rest, 'steady')];
/** One hard run, one easy run and one long run a week. */
const quicker = (id: string, goal: number, rows: [Hard, number, number][]): RunSession[] => rows.flatMap(([[title, note, steps], easy, km], w): RunSession[] => {
  const week = w + 1;
  const last = week === rows.length;
  return [
    { id: `${id}-${week}-1`, week, day: 1, title, note, steps, type: 'lap', hard: true },
    { id: `${id}-${week}-2`, week, day: 2, title: `Easy ${easy} min`, note: 'You should be able to chat the whole way.', steps: easyRun(easy) },
    { id: `${id}-${week}-3`, week, day: 3, title: last ? `Run ${goal} km for time` : `Long run ${km} km`, ...(last ? { hard: true } : {}),
      note: last ? 'Warm up well, start a little slower than you want to, and pick it up in the second half.' : 'Easy all the way. Go by distance.', steps: far(km, last ? `Run ${goal} km` : 'Long run') },
  ];
});
const fast5 = quicker('fast5', 5, [
  [tts(2), 25, 5], [fast(5, 2, 120), 25, 5.5], [tts(3), 30, 6], [tts(2), 25, 4.5],
  [fast(4, 3, 120), 30, 6.5], [tts(4), 30, 7], [fast(5, 3, 120), 30, 7.5], [fast(4, 1, 90), 20, 5],
]);
const fast10 = quicker('fast10', 10, [
  [steady(3, 6, 120), 30, 8], [tts(3), 30, 8.5], [steady(3, 8, 120), 35, 9], [tts(2), 30, 7], [fast(5, 3, 120), 35, 9.5],
  [steady(2, 12, 180), 35, 10], [tts(4), 40, 11], [steady(3, 6, 120), 30, 8], [steady(3, 10, 120), 40, 12], [fast(4, 1, 90), 20, 10],
]);

/** Plans that are no longer offered. People who are on one can finish it or move to the new version. */
const OLD_PLANS: RunPlan[] = [
  { id: '5k', name: 'First steps to 5 km', weeks: 8, reach: 5, gentle: true, next: '5k9', intro: 'For new runners. Three run and walk sessions a week until you can run 5 km.', sessions: fiveK },
  { id: '10k', name: 'Your first 10 km', weeks: 10, reach: 10, gentle: true, next: '10k12', intro: 'For when you can run for 25 to 30 minutes. One easy, one faster and one long run a week.', sessions: tenK },
];
export const RUN_PLANS: RunPlan[] = [
  { id: '5k9', name: 'First steps to 5 km', weeks: 9, reach: 5, gentle: true, intro: 'For new runners. Three run and walk sessions a week until you can run 5 km. Leave a rest day between runs.', sessions: fiveK9 },
  { id: '10k12', name: 'Your first 10 km', weeks: 12, reach: 10, needs: 5, gentle: true, intro: 'For when you have run 5 km. One easy, one faster and one long run a week.', sessions: tenK12 },
  { id: 'fast5', name: 'Faster 5 km', weeks: 8, reach: 5, needs: 5, intro: 'For when you can run 5 km and want a better time. One hard, one easy and one long run a week.', sessions: fast5 },
  { id: 'fast10', name: 'Faster 10 km', weeks: 10, reach: 10, needs: 8, intro: 'For when you run 8 km or more and want a better 10 km time. One hard, one easy and one long run a week.', sessions: fast10 },
];

/**
 * Session ids that count as done after a run from the older version of a plan. The weeks are the same up to
 * the last one, and the big day at the end stays the big day.
 */
export function countsAs(id: string): string[] {
  const m = /^(5k|10k)-(\d+)-(\d)$/.exec(id);
  if (!m) return [id];
  const [, plan, week, day] = m;
  const end = plan === '5k' ? '8-3' : '10-3';
  return [id, `${plan === '5k' ? '5k9' : '10k12'}-${`${week}-${day}` === end ? (plan === '5k' ? '9-3' : '12-3') : `${week}-${day}`}`];
}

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
  return { id, reach: goal, name: `Build up to ${goal} km`, weeks: longs.length, intro: 'For when you can already run 10 km. Two shorter runs and one long run a week.', sessions };
}

export function planById(id?: string): RunPlan | undefined {
  if (id?.startsWith('coach_')) return coachPlan(id);
  const long = /^long(\d+)$/.exec(id ?? '');
  return long ? longPlan(Number(long[1])) : [...RUN_PLANS, ...OLD_PLANS].find((p) => p.id === id);
}

/** The plan that leads towards a distance from what the person can run now. */
export const planFor = (goalKm: number, nowKm: number) => (nowKm < 5 ? '5k9' : goalKm <= 5 ? 'fast5' : nowKm < 10 || goalKm <= 10 ? '10k12' : `long${Math.round(goalKm)}`);

export const totalSecs = (steps: Step[]) => steps.reduce((n, s) => n + s.secs, 0);
