import type { Step } from './running';
import { buildUp, cool, reps, SPRINTS } from './fitness';

/** Metres, across and up from the bottom left corner. */
export type Spot = [number, number];
export type CourtId = 'tennis' | 'padel';
/** Half a court, from the back line to the net. Sizes from the ITF and FIP rules. */
export const COURTS: Record<CourtId, { name: string; back: string; w: number; d: number; /** Service line, from the back line. */ s: number }> = {
  tennis: { name: 'Tennis', back: 'baseline', w: 8.23, d: 11.89, s: 5.49 },
  padel: { name: 'Padel', back: 'back line', w: 10, d: 10, s: 3.05 },
};

export interface Drill {
  /** One digit, part of the address of a session. */
  id: string;
  name: string;
  courts: CourtId[];
  how: string;
  /** Cones in the order they are numbered. */
  cones: (c: (typeof COURTS)[CourtId]) => Spot[];
  /** One full turn. Left out when a partner decides. */
  path?: (c: (typeof COURTS)[CourtId]) => Spot[];
  start: (c: (typeof COURTS)[CourtId]) => Spot;
}

type C = (typeof COURTS)[CourtId];
const outAndBack = (from: Spot, to: Spot[]): Spot[] => [from, ...to.flatMap((t): Spot[] => [t, from])];
const six = (c: C): Spot[] => [[0, 0], [0, c.d / 2], [0, c.d], [c.w, c.d], [c.w, c.d / 2], [c.w, 0]];
const web = (c: C): Spot[] => [[c.w, 0], [c.w, c.s], [c.w / 2, c.s], [0, c.s], [0, 0]];
const box = (c: C): Spot[] => [[0, c.s], [0, c.d], [c.w, c.d], [c.w, c.s]];
const centre = (c: C): Spot => [c.w / 2, c.d / 2];
const middle = (c: C): Spot => [c.w / 2, 0];

export const DRILLS: Drill[] = [
  { id: '1', name: 'Spider', courts: ['tennis'], start: middle, cones: web, path: (c) => outAndBack(middle(c), web(c)),
    how: 'Start in the middle of the baseline. Sprint to each cone and back to the start before you go to the next one.' },
  { id: '2', name: 'Baseline shuttle', courts: ['tennis'], start: () => [0, 0], cones: (c) => [[0, 0], [c.w, 0]], path: (c) => [[0, 0], [c.w, 0], [0, 0]],
    how: 'Shuffle sideways from sideline to sideline. Face the net, stay low and keep your feet apart.' },
  { id: '3', name: 'Short ball and recover', courts: ['tennis'], start: middle, cones: (c) => [[c.w / 2, 0], [c.w / 2, c.s]], path: (c) => outAndBack(middle(c), [[c.w / 2, c.s]]),
    how: 'Sprint from the baseline to the service line, as if for a short ball. Then turn and run back, or backpedal if you feel steady.' },
  { id: '4', name: 'Net and back', courts: ['padel'], start: (c) => [c.w / 2, c.d], cones: (c) => [[c.w / 2, c.d], [c.w / 2, 0]], path: (c) => outAndBack([c.w / 2, c.d], [middle(c)]),
    how: 'Start at the net. Turn and run to the back line as if you chase a lob, then get back to the net.' },
  { id: '5', name: 'V-move', courts: ['padel'], start: middle, cones: (c) => [[0, c.d], [c.w, c.d], [c.w / 2, 0]], path: (c) => outAndBack(middle(c), [[0, c.d], [c.w, c.d]]),
    how: 'From the middle of the back line, move diagonally to the left net cone, back to the middle, then to the right net cone and back.' },
  { id: '6', name: 'Box', courts: ['tennis', 'padel'], start: (c) => [0, c.s], cones: box, path: (c) => [...box(c), [0, c.s]],
    how: 'Sprint forward, shuffle across, backpedal and shuffle back to the start. Change direction every round.' },
  { id: '7', name: 'Star', courts: ['tennis', 'padel'], start: centre, cones: six, path: (c) => outAndBack(centre(c), six(c)),
    how: 'Start in the centre. Run to each of the six cones and back to the centre every time.' },
  { id: '8', name: 'Partner call', courts: ['tennis', 'padel'], start: centre, cones: six,
    how: 'Your partner calls a number. Sprint to that cone and back to the centre, then wait for the next call. Swap in the rest.' },
];
export const lengthOf = (path: Spot[]) => path.slice(1).reduce((n, p, i) => n + Math.hypot(p[0] - path[i][0], p[1] - path[i][1]), 0);

/** Rugby lines from one goal line, on a full field of 100 m. On a shorter field they move closer together. */
const LINES: [string, number][] = [['near 22', 22], ['near 10 m line', 40], ['halfway line', 50], ['far 10 m line', 60], ['far 22', 78], ['far goal line', 100]];
export const linesOn = (length: number) => LINES.map(([name, m]): [string, number] => [name, Math.round((m * length) / 100)]);
export const lineTotal = (length: number) => linesOn(length).reduce((n, [, m]) => n + m, 0);
export const eightPath = (l: number, w: number): Spot[] => [[0, 0], [w, l], [0, l], [w, 0], [0, 0]];

/** Seconds allowed for a sprint, read between the sprint distances. */
function sprintSecs(m: number) {
  const known = Object.entries(SPRINTS).map(([k, v]): [number, number] => [Number(k), v.secs]);
  const i = known.findIndex(([k]) => m <= k);
  if (i < 1) return known[0][1];
  const [[a, s], [b, t]] = [known[i - 1], known[i]];
  return Math.ceil(s + ((t - s) * (m - a)) / (b - a));
}

/** Sprints to every line with a walk back. Between sets there are three extra minutes. */
export function lineSteps(sets: number, length: number): Step[] {
  const lines = linesOn(length);
  return [...buildUp, ...Array.from({ length: sets }, (_, k) => lines.flatMap(([name, m], i): Step[] => [
    { label: `Sprint ${m} m to the ${name}`, secs: sprintSecs(m), kind: 'work' },
    ...(k === sets - 1 && i === lines.length - 1 ? [] : [{ label: 'Walk back to the goal line', secs: Math.ceil(m / 1.3 / 5) * 5, kind: 'rest' as const }]),
    ...(k < sets - 1 && i === lines.length - 1 ? [{ label: `Set ${k + 1} of ${sets} done. Rest`, secs: 180, kind: 'rest' as const }] : []),
  ])).flat(), cool];
}
/** Without a 5 km time the timer allows 7:00 per km. */
export const eightSteps = (n: number, length: number, width: number, fiveSecs?: number | null): Step[] =>
  [...buildUp, ...reps(n, 'Figure eight', Math.round(((lengthOf(eightPath(length, width)) / 1000) * (fiveSecs ? fiveSecs / 5 : 420)) / 5) * 5, 'Walk', 90), cool];

/** Drills take turns. Rest is three times the work. */
export function coneSteps(drills: Drill[], rounds: number, work: number): Step[] {
  const at = (i: number) => drills[i % drills.length].name;
  return [...buildUp, ...Array.from({ length: rounds }, (_, i): Step[] => [
    { label: at(i), secs: work, kind: 'work' }, ...(i < rounds - 1 ? [{ label: `Rest. Next is ${at(i + 1)}`, secs: work * 3, kind: 'rest' as const }] : []),
  ]).flat(), cool];
}
/** The drill a part is about, now or next. */
export const drillIn = (label: string) => DRILLS.find((d) => label.endsWith(d.name));
