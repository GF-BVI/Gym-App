import { activities, loadOf } from './coach';
import { GOAL_KINDS } from './goals';
import { typeOf } from './runtype';
import { trainingOnly } from './runcoach';
import { doneSets, maxHistory, sessionVolume } from './strength';
import type { GoalKind, PersonGoal, State } from './types';

const DAY = 86400000;
export interface Dot { at: string; value: number }

/** Every dated result that counts towards a goal, oldest first. */
export function goalHistory(state: State, profileId: string, kind: GoalKind): Dot[] {
  const def = GOAL_KINDS[kind];
  const mine = <T extends { profileId: string; at: string }>(l: T[]) => l.filter((r) => r.profileId === profileId);
  const runs = mine(state.runs).filter((r) => r.km);
  const tests = mine(state.tests).filter((t) => t.kind === (def.test ?? kind)).map((t) => ({ at: t.at, value: t.value }));
  let out: Dot[] = [];
  if (def.stat) out = mine(state.courts).flatMap((c) => (c.stats?.[def.stat!] !== undefined ? [{ at: c.at, value: c.stats[def.stat!]! }] : []));
  else if (def.test) out = tests;
  else if (kind === 'court') out = [];
  else if (kind === 'handicap') out = mine(state.courts).flatMap((c) => (c.handicap !== undefined ? [{ at: c.at, value: c.handicap }] : []));
  else if (kind === 'ftp') out = mine(state.ftps).map((f) => ({ at: f.at, value: f.watts }));
  else if (kind === 'distance') out = runs.map((r) => ({ at: r.at, value: r.km! }));
  else if (kind === 'five' || kind === 'ten') { const km = kind === 'five' ? 5 : 10; out = runs.filter((r) => r.km! >= km).map((r) => ({ at: r.at, value: (r.secs / r.km!) * km })); }
  else if (def.unit === 'kg') out = maxHistory(state, profileId, def.exerciseId!).map((m) => ({ at: m.at, value: m.kg }));
  else out = [...tests, ...mine(state.sessions).flatMap((s) => s.items.filter((i) => i.exerciseId === def.exerciseId && doneSets(i.log).length).map((i) => ({ at: s.at, value: Math.max(...doneSets(i.log).map((l) => l.reps)) })))];
  return out.sort((a, b) => a.at.localeCompare(b.at));
}

export const TREND_DAYS = 112;
export type Outlook =
  /** Too few results in the last months. */
  | { is: 'few' }
  /** No improvement in the trend. */
  | { is: 'flat'; atDate?: number }
  /** Improving. When the target would be reached, in days, and what the trend gives on the person's own date. */
  | { is: 'moving'; days: number; atDate?: number; onTime?: boolean };

/**
 * Carries the trend of the last 16 weeks forward in a straight line. It uses the best result of
 * each week, because easy days say little about what someone can do.
 */
export function outlook(state: State, profileId: string, goal: PersonGoal, now = new Date()): Outlook {
  const lower = GOAL_KINDS[goal.kind].lowerIsBetter;
  const weeks = new Map<number, Dot>();
  // An easy run is no result for a time goal.
  const timed = goal.kind === 'five' || goal.kind === 'ten';
  for (const d of goalHistory(timed ? { ...state, runs: state.runs.filter((r) => !trainingOnly(state, r)) } : state, profileId, goal.kind)) {
    const ago = (now.getTime() - Date.parse(d.at)) / DAY;
    if (ago < 0 || ago > TREND_DAYS) continue;
    const k = Math.floor(ago / 7);
    const old = weeks.get(k);
    if (!old || (lower ? d.value < old.value : d.value > old.value)) weeks.set(k, d);
  }
  const pts = [...weeks.values()].map((d) => ({ x: (Date.parse(d.at) - now.getTime()) / DAY, y: d.value }));
  const xs = pts.map((p) => p.x);
  if (pts.length < 3 || Math.max(...xs) - Math.min(...xs) < 21 || Math.max(...xs) < -42) return { is: 'few' };
  const mx = xs.reduce((a, b) => a + b, 0) / pts.length;
  const my = pts.reduce((n, p) => n + p.y, 0) / pts.length;
  const slope = pts.reduce((n, p) => n + (p.x - mx) * (p.y - my), 0) / pts.reduce((n, p) => n + (p.x - mx) ** 2, 0);
  const level = my - slope * mx;
  const until = goal.by ? Math.max(0, (new Date(`${goal.by}T12:00`).getTime() - now.getTime()) / DAY) : undefined;
  const atDate = until === undefined ? undefined : level + slope * until;
  const better = lower ? slope < 0 : slope > 0;
  // Less than one percent in the whole period is no trend.
  if (!better || Math.abs(slope * TREND_DAYS) < Math.abs(my) * 0.01) return { is: 'flat', ...(atDate !== undefined ? { atDate } : {}) };
  const days = Math.max(0, (goal.target - level) / slope);
  return { is: 'moving', days, ...(atDate !== undefined ? { atDate, onTime: lower ? atDate <= goal.target : atDate >= goal.target } : {}) };
}

export interface Economy { points: Dot[]; /** Average of the last four weeks against the eight before, as a share. */ change: number | null; hr: number }
/** Output for each heartbeat in steady sessions: metres for runs, watts per 100 beats a minute for rides. */
export function economy(state: State, profileId: string, kind: 'run' | 'ride', now = new Date()): Economy {
  const rows = kind === 'run'
    ? state.runs.filter((r) => r.profileId === profileId && r.hr && r.km && r.km >= 3 && r.secs > 0 && typeOf(r) === 'long').map((r) => ({ at: r.at, hr: r.hr!, value: (r.km! * 1000) / (r.secs / 60) / r.hr! }))
    : state.rides.filter((r) => r.profileId === profileId && r.hr && r.avgWatts && (r.workoutId.startsWith('endurance') || r.workoutId.startsWith('long-'))).map((r) => ({ at: r.at, hr: r.hr!, value: (r.avgWatts! / r.hr!) * 100 }));
  rows.sort((a, b) => a.at.localeCompare(b.at));
  const ago = (at: string) => (now.getTime() - Date.parse(at)) / DAY;
  const mean = (l: typeof rows) => l.reduce((n, r) => n + r.value, 0) / l.length;
  const fresh = rows.filter((r) => ago(r.at) >= 0 && ago(r.at) < 28);
  const before = rows.filter((r) => ago(r.at) >= 28 && ago(r.at) < 84);
  const sorted = rows.map((r) => r.hr).sort((a, b) => a - b);
  return { points: rows.map(({ at, value }) => ({ at, value: kind === 'run' ? Math.round(value * 100) / 100 : Math.round(value) })), change: fresh.length > 1 && before.length > 1 ? mean(fresh) / mean(before) - 1 : null, hr: sorted[Math.floor(sorted.length / 2)] ?? 0 };
}

export interface Span { from: Date; to: Date; sessions: number; hours: number; strength: number; lifted: number; km: number; load: number }
export function span(state: State, profileId: string, from: Date, to: Date): Span {
  const within = (at: string) => new Date(at) >= from && new Date(at) < to;
  const all = activities(state, profileId).filter((a) => within(a.at));
  const lifts = state.sessions.filter((s) => s.profileId === profileId && within(s.at));
  return {
    from, to, sessions: all.length, hours: all.reduce((n, a) => n + (a.mins ?? 0), 0) / 60, strength: lifts.length, lifted: lifts.reduce((n, s) => n + sessionVolume(s), 0),
    km: state.runs.filter((r) => r.profileId === profileId && within(r.at)).reduce((n, r) => n + (r.km ?? 0), 0), load: all.reduce((n, a) => n + (loadOf(a) ?? 0), 0),
  };
}

/** This month so far against the same days of last month, and the last full months. */
export function months(state: State, profileId: string, now = new Date(), n = 6) {
  const first = (back: number) => new Date(now.getFullYear(), now.getMonth() - back, 1);
  const cut = new Date(Math.min(new Date(now.getFullYear(), now.getMonth() - 1, now.getDate() + 1).getTime(), first(0).getTime()));
  return {
    now: span(state, profileId, first(0), new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)),
    before: span(state, profileId, first(1), cut),
    past: Array.from({ length: n }, (_, i) => span(state, profileId, first(i + 1), first(i))),
  };
}
