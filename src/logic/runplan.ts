import { countsAs, planById, type RunPlan, type Step } from '../data/running';
import { isFresh, longPace, LONG_SLOWEST, paces, recentFive, type PaceId } from './runcoach';
import type { Run, State } from './types';

/** Sessions this person has done, by id. Runs from a week that is being repeated don't count. */
export function doneSessions(state: State, profileId: string): Set<string> {
  return new Set(state.runs.flatMap((r) => (r.profileId === profileId && r.planSession && !r.redo ? countsAs(r.planSession) : [])));
}

const planOf = (id: string) => id.split('-')[0];
const lastTest = (state: State, profileId: string) => state.tests.filter((t) => t.profileId === profileId && t.kind === 'run12').sort((a, b) => b.at.localeCompare(a.at))[0];

/** Paces from a recent 12-minute test or 5 km, or else from the newest older one. Null when neither is known. */
export function pacesFor(state: State, profileId: string, now = new Date()): { of: Record<PaceId, [number, number]>; from: 'test' | 'five' } | null {
  const test = lastTest(state, profileId);
  const recent = recentFive(state, profileId, now);
  if (test && (isFresh(test.at, now) || !recent || (recent.old && test.at > recent.at))) return { of: paces(test.value), from: 'test' };
  const five = recent?.secs;
  if (!five) return null;
  // The test distance that Riegel's rule would give for this 5 km time.
  return { of: paces(5000 * (720 / five) ** (1 / 1.07)), from: 'five' };
}

/** Long run pace. With no test and no 5 km time, only the slowest pace is known. */
export function longPaceFor(state: State, profileId: string, now = new Date()): { pace: [number, number]; from: 'test' | 'five' | null } {
  const p = pacesFor(state, profileId, now);
  return p ? { pace: longPace(p.of.easy), from: p.from } : { pace: [0, LONG_SLOWEST], from: null };
}

/** Fits the steps of a session to the person: distances get the time they need, and faster parts get a pace. */
export function planSteps(steps: Step[], state: State, profileId: string): Step[] {
  const p = pacesFor(state, profileId);
  const long = longPaceFor(state, profileId).pace;
  return steps.map((x) => {
    const pace = x.aim && !x.pace ? p?.of[x.aim] : undefined;
    // The slow end of the range, so that the clock rarely stops before the distance is done.
    return x.km || pace ? { ...x, ...(x.km ? { secs: Math.round((x.km * long[1]) / 30) * 30 } : {}), ...(pace ? { pace } : {}) } : x;
  });
}

/** Longest run of the past 30 days, in km. */
export function longestLately(state: State, profileId: string, now = new Date()): number {
  const from = new Date(now.getTime() - 30 * 86400000).toISOString();
  return Math.max(0, ...state.runs.filter((r) => r.profileId === profileId && r.at >= from).map((r) => r.km ?? 0));
}

/** The week of the latest run from this plan, which the person can do again. */
export function lastWeek(state: State, profileId: string, plan: RunPlan): number | null {
  const ids = new Map(plan.sessions.map((x) => [x.id, x.week]));
  const mine = state.runs.filter((r) => r.profileId === profileId && r.planSession && !r.redo).sort((a, b) => b.at.localeCompare(a.at));
  for (const r of mine) for (const id of countsAs(r.planSession!)) if (ids.has(id)) return ids.get(id)!;
  return null;
}

const again = (runs: Run[], profileId: string, hit: (id: string) => boolean): Run[] =>
  runs.map((r) => (r.profileId === profileId && r.planSession && !r.redo && countsAs(r.planSession).some(hit) ? { ...r, redo: true } : r));
/** Opens a week again. The runs stay in the history. */
export function repeatWeek(state: State, profileId: string, plan: RunPlan, week: number): Partial<State> {
  const ids = new Set(plan.sessions.filter((x) => x.week === week).map((x) => x.id));
  return { runs: again(state.runs, profileId, (id) => ids.has(id)) };
}

/** Puts a plan in use. One that was finished before starts again from the first week. */
export function choosePlan(state: State, profileId: string, id: string): Partial<State> {
  const plan = planById(id);
  const done = doneSessions(state, profileId);
  const finished = !!plan && plan.sessions.every((x) => done.has(x.id));
  return { runPlans: { ...state.runPlans, [profileId]: id }, ...(finished ? { runs: again(state.runs, profileId, (x) => planOf(x) === id) } : {}) };
}
