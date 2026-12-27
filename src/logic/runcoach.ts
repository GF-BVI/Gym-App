import type { RunPlan, RunSession, Step } from '../data/running';
import type { Run, RunType, State } from './types';

/** Oxygen uptake estimated from the metres covered in 12 minutes (Cooper). */
export const vo2From12 = (metres: number) => (metres - 504.9) / 44.73;

/** Riegel's rule for the time over another distance, with the 1.07 used by Vickers and Vertosick for recreational runners. */
export const predict = (metres: number, km: number) => 720 * ((km * 1000) / metres) ** 1.07;

/** Our own scale. Each level starts at this many metres in 12 minutes. */
const LEVELS = [1300, 1500, 1700, 1900, 2100, 2300, 2500, 2700, 3000];
export const runLevel = (metres: number) => 1 + LEVELS.filter((m) => metres >= m).length;
export const nextLevelAt = (metres: number) => LEVELS.find((m) => metres < m) ?? null;

export type PaceId = 'easy' | 'steady' | 'fast';
/** Target paces in seconds per km. Fast is the test pace and steady the predicted 10 km pace. The easy range is our own rule. */
export function paces(metres: number): Record<PaceId, [number, number]> {
  const five = predict(metres, 5) / 5;
  const ten = predict(metres, 10) / 10;
  const test = 720000 / metres;
  return { easy: [five * 1.2, five * 1.4], steady: [ten * 0.98, ten * 1.05], fast: [test * 0.97, test * 1.04] };
}

/** The person's own rule: long runs are easy, and 8:00 per km is the slowest target. */
export const LONG_SLOWEST = 480;
/** Long run pace. Someone whose easy pace is slower than the rule keeps their easy pace, because a long run has to be easy. */
export function longPace(easy: [number, number]): [number, number] {
  return easy[0] > LONG_SLOWEST - 20 ? easy : [easy[0], Math.min(easy[1], LONG_SLOWEST)];
}

export const COACH_GOALS: [number, string][] = [[5, '5 km'], [10, '10 km'], [21, 'Half marathon']];
export const COACH_WEEKS = 4;

/** Everything a block is built from is in its id, so that a saved plan always looks the same. Lengths are in 100 m. */
export const coachId = (goalKm: number, metres: number, longKm: number, runs: number, stamp: string) => `coach_${goalKm}_${Math.round(metres)}_${Math.round(longKm * 10)}_${runs}_${stamp}`;
export function readCoachId(id: string) {
  const m = /^coach_(\d+)_(\d+)_(\d+)_([234])_\w+$/.exec(id);
  return m && { goal: Number(m[1]), metres: Number(m[2]), long: Number(m[3]) / 10, runs: Number(m[4]) };
}

/** Longest run of the last 30 days, which the first long run must not outgrow by more than a tenth. */
export function startLong(state: State, profileId: string, metres: number, now = new Date()): number {
  const from = new Date(now.getTime() - 30 * 86400000).toISOString();
  const longest = Math.max(0, ...state.runs.filter((r) => r.profileId === profileId && r.at >= from).map((r) => r.km ?? 0));
  // Without a recent run, the test itself shows what the person can cover.
  return Math.max(2, Math.floor(Math.max(longest, metres / 1000) * 10) / 10);
}

/** Results older than this no longer say what someone can do now. Our own rule. */
export const FRESH_DAYS = 90;
export const isFresh = (at: string, now = new Date()) => now.getTime() - Date.parse(at) <= FRESH_DAYS * 86400000;
/** Slower than an older result by more than this, a run that wasn't all-out says nothing about lost form. */
const CLOSE = 0.97;
const YEAR = 365;
const dayOf = (at: string) => { const d = new Date(at); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const raced = (state: State, r: Run) => state.matches.some((m) => m.profileId === r.profileId && !m.repeat && m.sport === 'running' && m.date === dayOf(r.at));
/** A run whose time shows what the person can do: an event, or a run of their own that felt very hard. Repeats have rests in them. */
const allOut = (state: State, r: Run) => raced(state, r) || ((r.effort ?? 0) >= 7 && !r.workoutId && !r.planSession);
/** A run that was easy, or a session with rests, so its time says little about form. Unrated runs get the benefit of the doubt. */
export const trainingOnly = (state: State, r: Run) => !allOut(state, r) && (!!r.workoutId || (!!r.planSession && (r.effort ?? 0) < 7) || (r.effort !== undefined && r.effort <= 4));

export interface Form { from: 'test' | 'five'; /** Metres of the 12-minute test. */ metres?: number; /** Time for 5 km. */ secs: number; at: string; old: boolean; /** Only known from easy runs, so the person is probably faster. */ easy: boolean }
/**
 * What the person can run now. A 12-minute test of the last three months counts first, then the best run
 * of 5 km or longer in that time. Easy runs can improve it, but only an all-out run can make it slower:
 * until then a faster result of the past year stands, marked as old. Our own rule.
 */
export function formNow(state: State, profileId: string, now = new Date()): Form | null {
  const tests = state.tests.filter((t) => t.profileId === profileId && t.kind === 'run12' && t.value > 0 && new Date(t.at) <= now)
    .map((t) => ({ from: 'test' as const, metres: t.value, secs: predict(t.value, 5), at: t.at, sure: true, easy: false }));
  const runs = state.runs.filter((r) => r.profileId === profileId && r.km && r.km >= 5 && new Date(r.at) <= now)
    .map((r) => ({ from: 'five' as const, secs: (r.secs / r.km!) * 5, at: r.at, sure: allOut(state, r), easy: trainingOnly(state, r) }));
  type Result = (typeof tests)[number] | (typeof runs)[number];
  const all: Result[] = [...tests, ...runs].sort((a, b) => b.at.localeCompare(a.at));
  if (!all.length) return null;
  const best = (l: Result[]) => l.reduce((a, b) => (b.secs < a.secs ? b : a));
  const done = ({ sure: _, ...r }: Result): Form => ({ ...r, old: !isFresh(r.at, now) });
  // Without anything recent, look at the months around the last result.
  const ref = isFresh(all[0].at, now) ? now : new Date(all[0].at);
  const recent = all.filter((r) => isFresh(r.at, ref));
  const test = recent.find((r) => r.from === 'test');
  if (test) return done(test);
  const top = best(recent);
  if (recent.some((r) => r.sure)) return done(top);
  const sure = all.find((r) => r.sure);
  const from = Math.max(ref.getTime() - YEAR * 86400000, sure ? Date.parse(sure.at) - FRESH_DAYS * 86400000 : 0);
  const past = all.filter((r) => Date.parse(r.at) >= from);
  const before = best(past);
  return done(before.secs < top.secs * CLOSE ? before : top);
}
/** The same from runs alone, as a 5 km time. */
export const recentFive = (state: State, profileId: string, now = new Date()) => formNow({ ...state, tests: [] }, profileId, now);

const M = 60;
const half = (km: number) => Math.max(2, Math.round(km * 2) / 2);
const kmWords = (km: number) => `${Math.round(km * 10) / 10} km`;

/** The 12-minute test with a warm-up. */
export const TEST_STEPS: Step[] = [
  { label: 'Warm-up walk', secs: 3 * M, kind: 'easy' }, { label: 'Easy warm-up jog', secs: 5 * M, kind: 'easy' }, { label: 'Walk and get ready', secs: M, kind: 'rest' },
  { label: 'Run for 12 minutes', secs: 12 * M, kind: 'work', test: true }, { label: 'Cool-down walk', secs: 5 * M, kind: 'easy' },
];

/** A four-week block: one harder run, one long run, and easy running around them. The last run is the test again. */
export function coachPlan(id: string): RunPlan | undefined {
  const c = readCoachId(id);
  if (!c) return undefined;
  const level = runLevel(c.metres);
  const p = paces(c.metres);
  const warm: Step[] = [{ label: 'Warm-up walk', secs: 3 * M, kind: 'easy' }, { label: 'Easy jog', secs: 6 * M, kind: 'easy', pace: p.easy }];
  const cool: Step = { label: 'Cool-down walk', secs: 4 * M, kind: 'easy' };
  const far = longPace(p.easy);
  const mid = (far[0] + far[1]) / 2;
  const easy = (km: number, label: string): Step[] => [{ label: 'Warm-up walk', secs: 3 * M, kind: 'easy' }, { label, secs: Math.round((km * mid) / 30) * 30, kind: 'work', pace: far }, cool];
  const reps = (n: number, label: string, secs: number, rest: number, pace: [number, number]): Step[] => [...warm, ...Array.from({ length: n }, (_, i): Step[] => [
    { label: `${label}, ${i + 1} of ${n}`, secs, kind: 'work', pace }, ...(i < n - 1 ? [{ label: 'Easy jog or walk', secs: rest, kind: 'rest' as const }] : []),
  ]).flat(), cool];
  const cap = { 5: 8, 10: 13, 21: 21 }[c.goal] ?? c.goal;
  const [a, b, d] = level <= 3 ? [5, 3, 4] : level <= 6 ? [6, 3, 5] : [8, 4, 6];
  // Never more than a tenth beyond the longest run so far.
  const l1 = Math.min(c.long, cap);
  const l2 = Math.min(Math.floor(l1 * 11) / 10, cap);
  const l3 = Math.min(Math.floor(l2 * 11) / 10, cap);
  const longs = [l1, l2, l3];
  const quick: { type: RunType; title: string; note: string; steps: Step[] }[] = [
    { type: 'sprint', title: `${a} fast runs of 1 min`, note: 'Quick but relaxed. The last one should feel like the first.', steps: reps(a, 'Fast', M, 90, p.fast) },
    { type: 'lap', title: `${b} steady runs of ${level <= 3 ? 4 : 6} min`, note: 'Strong and even. You could say a few words, but not chat.', steps: reps(b, 'Steady', (level <= 3 ? 4 : 6) * M, 2 * M, p.steady) },
    { type: 'lap', title: `${d} fast runs of 2 min`, note: 'The hardest run of the block. Hold back on the first two.', steps: reps(d, 'Fast', 2 * M, 2 * M, p.fast) },
    { type: 'sprint', title: '4 short pick-ups', note: 'Just enough to feel sharp for the test.', steps: reps(4, 'Fast', 30, 90, p.fast) },
  ];
  const sessions = Array.from({ length: COACH_WEEKS }, (_, w): RunSession[] => {
    const week = w + 1;
    const last = week === COACH_WEEKS;
    const long = longs[Math.min(w, 2)];
    const short = half(long * (last ? 0.5 : 0.6));
    const run = (title: string, note: string, steps: Step[], more: Partial<RunSession> = {}): Omit<RunSession, 'id' | 'week' | 'day'> => ({ title, note, steps, ...more });
    const list = [
      ...(c.runs > 2 ? [run(`Easy ${kmWords(short)}`, 'You should be able to chat the whole way. Slower is fine.', easy(short, 'Easy run'))] : []),
      run(quick[w].title, quick[w].note, quick[w].steps, { hard: !last, type: quick[w].type }),
      ...(c.runs > 3 ? [run(`Easy ${kmWords(Math.max(2, short - 0.5))}`, 'Loosen your legs. Walk whenever you like.', easy(Math.max(2, short - 0.5), 'Easy run'))] : []),
      last ? run('Running test', 'Take the 12-minute test again. Your coach then builds the next four weeks.', TEST_STEPS, { hard: true, test: true, type: 'lap' })
        : run(`Long run ${kmWords(long)}`, 'Easy all the way. Time on your feet is the goal.', easy(long, 'Long run')),
    ];
    return list.map((x, i) => ({ ...x, week, day: i + 1, id: `${id}-${week}-${i + 1}` }));
  }).flat();
  return { id, name: `Coach plan for ${COACH_GOALS.find(([k]) => k === c.goal)?.[1].replace('Half', 'a half') ?? `${c.goal} km`}`, weeks: COACH_WEEKS, intro: '', sessions };
}

const pace = (s: number) => `${Math.floor(Math.round(s) / 60)}:${String(Math.round(s) % 60).padStart(2, '0')}`;
export const paceRange = ([a, b]: [number, number]) => (a ? `${pace(a)} to ${pace(b)} per km` : `${pace(b)} per km or faster`);

/** Live hint for a target pace. Ten seconds of slack either way, because GPS pace wobbles. */
export function paceHint(target: [number, number] | undefined, now: number | null): string | null {
  if (!target || now === null) return null;
  return now < target[0] - 10 ? 'A little fast. Ease off.' : now > target[1] + 10 ? 'A little slow. Pick it up if you feel good.' : 'Right on pace.';
}

/** What the coach says after a run from its plan. */
export function feedback(run: Pick<Run, 'effort' | 'km' | 'secs'>, session?: RunSession): string | null {
  if (!session || session.test || run.effort === undefined) return null;
  if (!session.hard) return run.effort >= 7 ? 'This run was meant to be easy, and it felt hard. Go 15 to 20 seconds per km slower next time, or add walks.' : run.effort >= 5 ? 'A touch hard for an easy run. Keep the next one slower.' : 'Good. Easy runs should feel this easy.';
  return run.effort >= 9 ? 'That was close to your limit. Take a rest day or an easy run next.' : run.effort <= 4 ? 'You had more to give. Try the quick end of the pace range next time.' : 'Well judged. Hard work, with something left.';
}
