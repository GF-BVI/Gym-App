import type { Video } from './videos';
import type { Step } from './running';
import type { ZoneId } from './zones';

export interface Workout {
  id: string;
  name: string;
  purpose: string;
  steps: Step[];
  /** Training zone of the main part. */
  zone?: ZoneId;
  /** Ridden along with a video instead of our timer. */
  video?: Video;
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
  purpose: 'Finds your FTP, the watts you could hold for about an hour. Your watt targets and your cycling plan are built from it. Repeat it every six to eight weeks.',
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

/** Shorter versions for the start of a plan. */
export const STARTERS: Workout[] = [
  { id: 'endurance-30', name: 'Short zone 2 ride', zone: 'z2', purpose: 'Half an hour, steady and easy.', steps: [warm[0], { label: 'Zone 2, steady', secs: 20 * M, kind: 'work', ftp: 0.65 }, cool] },
  { id: 'tempo-2', name: 'Zone 3 blocks, short', zone: 'z3', purpose: 'Two strong, controlled blocks.', steps: [...warm, ...reps(2, 'Zone 3', 8 * M, 0.8, 3 * M), cool] },
];

export const RIDE_LEVELS = { 1: 'Easy', 2: 'Medium', 3: 'Hard' } as const;
const g = (yt: string, mins: number, secs: number, level: 1 | 2 | 3, name: string, purpose: string, title: string): Workout & { video: Video; level: 1 | 2 | 3 } => ({
  id: `gcn-${yt}`, name, purpose, level, ...(yt === 'wjAYieMdQbQ' ? { zone: 'z2' as const } : {}),
  steps: [{ label: name, secs: mins * M + secs, kind: 'work' }], video: { yt, by: 'gcn', title, secs: mins * M + secs },
});
/** GCN rides. Titles and lengths are from YouTube. Names, descriptions and difficulty are our own reading of them. */
export const GCN: (Workout & { video: Video; level: 1 | 2 | 3 })[] = [
  g('wjAYieMdQbQ', 20, 11, 1, 'Easy ride with GCN', 'A short, gentle spin for tired legs or a first ride.', 'Easy riding | 20 Minute Indoor Cycling Workout'),
  g('paPUOE14KLk', 30, 1, 2, 'Fast legs', 'Pedalling quickly against a light resistance.', "Fast Fitness Workout – Get Fit With GCN's 30 Minute High Cadence Bike Workout"),
  g('QB69Pwl6GI8', 60, 11, 2, 'Endurance hour', 'A long ride with changes of effort.', 'Indoor Cycling Workout | 60 Minute Endurance Intervals: Fitness Training'),
  g('lFbjsRvjF-A', 60, 14, 2, 'One-hour class', 'A full class with a warm-up and a cool-down.', "Cycling Workout - Get Fit With GCN's 60 Minute Turbo Trainer Class"),
  g('br5q9MrVVeU', 30, 3, 2, 'Building to threshold', 'Efforts that climb step by step towards your threshold.', 'Gradual Threshold Effort Builds | 30 Minute Indoor Cycling Workout'),
  g('ybLM983BOCk', 33, 5, 2, 'Slow and strong', 'Heavy resistance at a slow pedalling rate, for leg strength.', 'HIIT Indoor Cycling Workout | 35 Minute Torque Power Intervals'),
  g('lQxo1lZ8H1Q', 30, 32, 2, 'Hill climb', 'Rides like a climb, with more and more resistance.', '30 Minute Workout - Indoor Cycling Hill Climb Training'),
  g('8w-FuRMilH4', 31, 0, 3, 'The Escalator', 'A ramp that keeps getting harder.', "Indoor Cycling Workout | Sufferfest 30 Minute Ramp Session 'The Escalator'"),
  g('IfR1l3a3uNA', 56, 4, 3, 'Threshold intervals', 'Long blocks around the watts you could hold for an hour.', 'HIIT Indoor Cycling Workout | 55 Minute FTP Threshold Intervals'),
  g('Nm2birGdJqk', 50, 4, 3, 'Threshold pyramid', 'Threshold efforts that get longer, then shorter.', '50 Minute Threshold Pyramid | Increase Your Power!'),
  g('3ap81sm30P8', 30, 4, 3, 'VO2 max in half an hour', 'Short and very hard, to raise your ceiling.', 'Intense 30 Minute HIIT Session | Build Your VO2 Max'),
  g('J9fAk04oTtA', 45, 7, 3, 'VO2 max intervals', 'Longer hard intervals with recovery in between.', 'HIIT Indoor Cycling Workout | 45 Minute VO2 Max Intervals'),
  g('Tcw22Yph2u0', 40, 6, 3, 'Climbing power', 'Hard intervals aimed at riding uphill.', '40 Minute HIIT Workout | Boost Your Climbing Power'),
  g('ew1oXzVC-7M', 40, 7, 3, 'Steady with sprints', 'Steady riding broken up by all-out sprints.', '40 Minute Aerobic Efforts With Max Sprints'),
  g('XAPUZHksyaw', 40, 17, 3, 'Long sprints', 'Very hard efforts for your peak watts.', 'High Power Anaerobic Sprints | 40 Minute HITT Indoor Cycling Workout'),
  g('mv0H9iCz8Ms', 45, 50, 3, 'Sprint training', 'A longer session built around sprints.', '45 Minute Cycle Training Workout - Sprint Training'),
  g('TO1h5fbOLAA', 20, 8, 3, 'Quick sprints', 'Twenty minutes with short bursts up to 10 out of 10.', 'Quick HIIT Sprint Workout | 20 Minute Indoor Cycling Workout'),
  g('0eq8rMnBKJ4', 15, 5, 3, 'Fifteen-minute blast', 'The shortest one, for a busy day.', 'Intense Interval Blast | 15 Minute Indoor Cycling Workout'),
];

/** A steady ride of any length, for the way to an event. Its minutes are in the id. */
const longRide = (mins: number): Workout => ({
  id: `long-${mins}`, name: `Long ride, ${mins} min`, zone: 'z2', purpose: 'Time in the saddle, the most important ride of the week for your event.',
  steps: [warm[0], { label: 'Zone 2, steady', secs: Math.max(10, mins - 10) * M, kind: 'work', ftp: 0.68 }, cool],
});
export const workoutById = (id: string): Workout | undefined => {
  const long = /^long-(\d+)$/.exec(id);
  return long ? longRide(Number(long[1])) : [FTP_TEST, ...WORKOUTS, ...STARTERS, ...GCN].find((w) => w.id === id);
};
