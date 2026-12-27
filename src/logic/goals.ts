import type { BenchmarkId, Person } from '../data/benchmarks';
import type { TestKind } from './types';
import { currentFtp } from './power';
import { doneSets, maxHistory } from './strength';
import type { Focus, GoalKind, MeasureId, Measurement, PersonGoal, StatId, State } from './types';

export interface GoalDef {
  name: string;
  /** The question the trainer asks. */
  ask: string;
  now: string;
  unit: 'km' | 'min' | 'reps' | 's' | 'kg' | 'W' | 'a week' | 'handicap' | '%' | 'a match' | 'of 18' | 'km/h' | 'm' | 'cm';
  max: number;
  benchmark: BenchmarkId;
  lowerIsBetter?: boolean;
  exerciseId?: string;
  /** Follows a fitness test. */
  test?: TestKind;
  /** Follows the average of the last three matches that recorded it. */
  stat?: StatId;
}

/** Times are stored in seconds and typed in minutes. */
export const GOAL_KINDS: Record<GoalKind, GoalDef> = {
  distance: { name: 'Run a distance', ask: 'How many km would you like to run?', now: 'Longest you can run now', unit: 'km', max: 42.2, benchmark: 'distance' },
  five: { name: '5 km time', ask: 'What 5 km time would you like?', now: 'Your 5 km time now', unit: 'min', max: 120, benchmark: 'five', lowerIsBetter: true },
  ten: { name: '10 km time', ask: 'What 10 km time would you like?', now: 'Your 10 km time now', unit: 'min', max: 240, benchmark: 'ten', lowerIsBetter: true },
  court: { name: 'Play each week', ask: 'How many times a week would you like to play?', now: 'Times you play now', unit: 'a week', max: 14, benchmark: 'court' },
  firstserve: { name: 'First serves in', ask: 'What share of first serves would you like to land?', now: 'Your share now', unit: '%', max: 100, benchmark: 'own', stat: 'firstServe' },
  serve: { name: 'Serve speed', ask: 'What serve speed would you like?', now: 'Your serve speed now', unit: 'km/h', max: 280, benchmark: 'own', test: 'serve' },
  unforced: { name: 'Fewer unforced errors', ask: 'How many unforced errors a match would you like to get down to?', now: 'Unforced errors a match now', unit: 'a match', max: 199, benchmark: 'own', stat: 'unforced', lowerIsBetter: true },
  greens: { name: 'Greens in regulation', ask: 'How many greens would you like to hit in 18 holes?', now: 'Greens you hit now', unit: 'of 18', max: 18, benchmark: 'own', stat: 'greens' },
  carry: { name: 'Driver carry', ask: 'How far would you like to carry your driver?', now: 'Your carry now', unit: 'm', max: 400, benchmark: 'own', test: 'carry' },
  longjump: { name: 'Standing long jump', ask: 'How far would you like to jump?', now: 'Your jump now', unit: 'cm', max: 400, benchmark: 'own', test: 'longjump' },
  handicap: { name: 'Golf handicap', ask: 'What handicap would you like to reach?', now: 'Your handicap now', unit: 'handicap', max: 54, benchmark: 'handicap', lowerIsBetter: true },
  ftp: { name: 'Cycling power', ask: 'What FTP in watts would you like to reach?', now: 'Your FTP now', unit: 'W', max: 600, benchmark: 'ftp' },
  pullup: { name: 'Pull-ups', ask: 'How many pull-ups in a row would you like to do?', now: 'Pull-ups you can do now', unit: 'reps', max: 100, benchmark: 'pullup', exerciseId: 'pullup' },
  pushup: { name: 'Push-ups', ask: 'How many push-ups in a row would you like to do?', now: 'Push-ups you can do now', unit: 'reps', max: 300, benchmark: 'pushup', exerciseId: 'pushup' },
  plank: { name: 'Plank', ask: 'How many seconds would you like to hold a plank?', now: 'Seconds you can hold now', unit: 's', max: 1800, benchmark: 'plank', exerciseId: 'plank' },
  bench: { name: 'Bench press max', ask: 'What bench press max would you like?', now: 'Your max now', unit: 'kg', max: 400, benchmark: 'bench', exerciseId: 'bench-press' },
  squat: { name: 'Squat max', ask: 'What squat max would you like?', now: 'Your max now', unit: 'kg', max: 500, benchmark: 'squat', exerciseId: 'back-squat' },
  deadlift: { name: 'Deadlift max', ask: 'What deadlift max would you like?', now: 'Your max now', unit: 'kg', max: 500, benchmark: 'deadlift', exerciseId: 'deadlift' },
};

export const FOCUS: Record<Focus, { name: string; goals: GoalKind[] }> = {
  running: { name: 'Running', goals: ['distance', 'five', 'ten', 'plank'] },
  tennis: { name: 'Tennis', goals: ['firstserve', 'serve', 'longjump', 'distance', 'pushup'] },
  padel: { name: 'Padel', goals: ['unforced', 'longjump', 'distance', 'pushup', 'plank'] },
  golf: { name: 'Golf', goals: ['handicap', 'carry', 'greens', 'longjump', 'deadlift'] },
  cycling: { name: 'Cycling', goals: ['ftp', 'plank', 'squat'] },
  fitter: { name: 'Get fitter', goals: ['pushup', 'distance', 'plank'] },
  stronger: { name: 'Get stronger', goals: ['pullup', 'pushup', 'bench', 'squat', 'deadlift', 'plank'] },
  muscle: { name: 'Build muscle', goals: ['bench', 'squat', 'deadlift', 'pullup'] },
};

/** Goal types for everything chosen, the first choice of each focus leading. */
export function goalsFor(focus: Focus[]): GoalKind[] {
  const lists = focus.map((f) => FOCUS[f].goals);
  const longest = Math.max(0, ...lists.map((l) => l.length));
  return [...new Set(Array.from({ length: longest }, (_, i) => lists.flatMap((l) => l.slice(i, i + 1))).flat())];
}

export const focusNames = (focus: Focus[]) => new Intl.ListFormat('en').format(focus.map((f) => FOCUS[f].name.toLowerCase()));

export function showGoal(kind: GoalKind, value: number) {
  const u = GOAL_KINDS[kind].unit;
  if (u === 'min') {
    const s = Math.round(value);
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(s % 60).padStart(2, '0')}`;
  }
  const n = Math.round(value * 10) / 10;
  return u === 'handicap' ? String(n) : u === '%' ? `${n}%` : `${n} ${u}`;
}

const monday = (now: Date) => new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7));

/** Best result on record, or the starting level given with the goal. */
export function currentFor(state: State, profileId: string, kind: GoalKind, goal?: PersonGoal, now = new Date()): number | null {
  const def = GOAL_KINDS[kind];
  const found: number[] = goal?.start !== undefined ? [goal.start] : [];
  const runs = state.runs.filter((r) => r.profileId === profileId && r.km);
  if (kind === 'court') {
    const n = state.courts.filter((c) => c.profileId === profileId && new Date(c.at) >= monday(now)).length;
    return n;
  }
  if (kind === 'handicap') {
    const logged = state.courts.filter((c) => c.profileId === profileId && c.handicap !== undefined).sort((a, b) => b.at.localeCompare(a.at))[0];
    return logged?.handicap ?? goal?.start ?? null;
  }
  if (def.stat) {
    const last = state.courts.filter((c) => c.profileId === profileId && c.stats?.[def.stat!] !== undefined).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 3);
    return last.length ? last.reduce((n, c) => n + c.stats![def.stat!]!, 0) / last.length : goal?.start ?? null;
  }
  const tested = state.tests.filter((t) => t.profileId === profileId && t.kind === (def.test ?? kind)).map((t) => t.value);
  if (def.test) return tested.length ? Math.max(...tested) : goal?.start ?? null;
  if (kind === 'pushup' || kind === 'plank') found.push(...tested);
  if (kind === 'ftp') return currentFtp(state, profileId)?.watts ?? goal?.start ?? null;
  if (kind === 'distance') found.push(...runs.map((r) => r.km!));
  else if (kind === 'five' || kind === 'ten') {
    const km = kind === 'five' ? 5 : 10;
    // Logged time covers the whole run, so a longer run counts at its average pace.
    found.push(...runs.filter((r) => r.km! >= km).map((r) => (r.secs / r.km!) * km));
  } else if (def.unit === 'kg') found.push(...maxHistory(state, profileId, def.exerciseId!).map((m) => m.kg));
  else
    found.push(...state.sessions.filter((s) => s.profileId === profileId)
      .flatMap((s) => s.items.filter((i) => i.exerciseId === def.exerciseId).flatMap((i) => doneSets(i.log).map((l) => l.reps))));
  if (!found.length) return null;
  return def.lowerIsBetter ? Math.min(...found) : Math.max(...found);
}

export function reached(kind: GoalKind, now: number | null, target: number) {
  return now !== null && (GOAL_KINDS[kind].lowerIsBetter ? now <= target : now >= target);
}

/** Share of the way from the starting level to the target, 0 to 1. */
export function progress(goal: PersonGoal, now: number | null) {
  if (now === null) return 0;
  if (reached(goal.kind, now, goal.target)) return 1;
  const from = goal.start ?? (GOAL_KINDS[goal.kind].lowerIsBetter ? now : 0);
  const share = (now - from) / (goal.target - from);
  return Number.isFinite(share) ? Math.min(1, Math.max(0, share)) : 0;
}

interface Measure { name: string; unit: string; max: number; how?: string }
const pair = (name: string, max: number, how: string, id: string) => ({ [`${id}R`]: { name: `Right ${name}`, unit: 'cm', max, how }, [`${id}L`]: { name: `Left ${name}`, unit: 'cm', max, how } });
const pinch = (name: string, how: string): Measure => ({ name: `Caliper, ${name}`, unit: 'mm', max: 100, how });
export const MEASURES = {
  weight: { name: 'Weight', unit: 'kg', max: 400 },
  waist: { name: 'Waist', unit: 'cm', max: 300, how: 'Midway between your lowest rib and the top of your hip bone, after breathing out.' },
  belly: { name: 'Belly', unit: 'cm', max: 300, how: 'Level with your navel, standing relaxed.' },
  hips: { name: 'Hips', unit: 'cm', max: 300, how: 'Around the widest part.' },
  chest: { name: 'Chest', unit: 'cm', max: 300, how: 'Around the fullest part, arms relaxed.' },
  shoulders: { name: 'Shoulders', unit: 'cm', max: 300, how: 'Around the widest part, arms by your sides. Ask someone to help.' },
  neck: { name: 'Neck', unit: 'cm', max: 100, how: 'Just below the Adam\'s apple.' },
  ...pair('upper arm', 100, 'Halfway between shoulder and elbow.', 'arm'),
  ...pair('forearm', 80, 'Around the widest part, just below the elbow.', 'forearm'),
  ...pair('thigh', 150, 'Halfway between hip and knee.', 'thigh'),
  ...pair('calf', 100, 'Around the widest part.', 'calf'),
  fat: { name: 'Body fat', unit: '%', max: 75, how: 'Only if your scale or a coach measures it.' },
  pinchChest: pinch('chest', 'A diagonal fold between the front of the armpit and the nipple.'),
  pinchAbdomen: pinch('abdomen', 'An upright fold about 2 cm beside your navel.'),
  pinchThigh: pinch('thigh', 'An upright fold on the front of the thigh, midway between the groin crease and the kneecap.'),
  pinchTriceps: pinch('triceps', 'An upright fold on the back of the upper arm, halfway between shoulder and elbow.'),
  pinchHip: pinch('above the hip', 'A diagonal fold just above the hip bone, at your side.'),
  arm: { name: 'Upper arm, side not set', unit: 'cm', max: 100 },
  thigh: { name: 'Thigh, side not set', unit: 'cm', max: 150 },
  calf: { name: 'Calf, side not set', unit: 'cm', max: 100 },
} as Record<MeasureId, Measure>;
export const OLD_SIDES: MeasureId[] = ['arm', 'thigh', 'calf'];
export const MEASURE_IDS = Object.keys(MEASURES) as MeasureId[];

export const measurementsOf = (state: State, profileId: string): Measurement[] =>
  state.measurements.filter((m) => m.profileId === profileId).sort((a, b) => a.at.localeCompare(b.at));

/** Latest value of each measurement. */
export function bodyNow(state: State, profileId: string): Partial<Record<MeasureId, number>> {
  return Object.assign({}, ...measurementsOf(state, profileId).map((m) => m.values));
}

export function personOf(state: State, profileId: string, now = new Date()): Person {
  const p = state.profiles.find((x) => x.id === profileId);
  return { age: p?.bornYear ? now.getFullYear() - p.bornYear : undefined, gender: p?.gender, weightKg: bodyNow(state, profileId).weight };
}
