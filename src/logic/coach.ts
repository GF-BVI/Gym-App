import { RUN_PLANS, type RunSession } from '../data/running';
import { FTP_TEST, WORKOUTS, type Workout } from '../data/rides';
import { exerciseById } from '../data/exercises';
import { currentFtp } from './power';
import { bestSet, tidy, workingMax } from './strength';
import { nextDay } from './trainer';
import type { State } from './types';

export type Kind = 'strength' | 'run' | 'ride';
export interface Activity { id: string; at: string; kind: Kind }

export const localDay = (at: string | Date) => {
  const d = new Date(at);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
};
const DAY = 86400000;
export const daysAgo = (at: string, now = new Date()) => Math.round((localDay(now).getTime() - localDay(at).getTime()) / DAY);

/** Monday of the week, in local time. */
export function weekStart(at: string | Date) {
  const d = localDay(at);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}

export function activities(state: State, profileId: string): Activity[] {
  const mine = <T extends { profileId: string; id: string; at: string }>(l: T[], kind: Kind) =>
    l.filter((r) => r.profileId === profileId).map((r) => ({ id: r.id, at: r.at, kind }));
  return [...mine(state.sessions, 'strength'), ...mine(state.runs, 'run'), ...mine(state.rides, 'ride')].sort((a, b) => b.at.localeCompare(a.at));
}

export function nextRun(state: State, profileId: string): RunSession | null {
  const plan = RUN_PLANS.find((p) => p.id === state.runPlans[profileId]);
  const done = new Set(state.runs.filter((r) => r.profileId === profileId).map((r) => r.planSession));
  return plan?.sessions.find((s) => !done.has(s.id)) ?? null;
}

export function nextRide(state: State, profileId: string): Workout {
  const ftp = currentFtp(state, profileId);
  if (!ftp) return FTP_TEST;
  const rides = state.rides.filter((r) => r.profileId === profileId).sort((a, b) => b.at.localeCompare(a.at));
  const last = rides.find((r) => WORKOUTS.some((w) => w.id === r.workoutId));
  return WORKOUTS[(WORKOUTS.findIndex((w) => w.id === last?.workoutId) + 1) % WORKOUTS.length];
}

export interface Suggestion { kind: Kind; title: string; why: string; href: string }

/** One suggestion for today: lift on fresh days, run or ride in between. */
export function suggest(state: State, profileId: string, now = new Date()): Suggestion | null {
  const profile = state.profiles.find((p) => p.id === profileId)!;
  const all = activities(state, profileId);
  const week = all.filter((a) => a.at >= weekStart(now).toISOString());
  const since = (k: Kind) => { const a = all.find((x) => x.kind === k); return a ? daysAgo(a.at, now) : 99; };
  const lifts = week.filter((a) => a.kind === 'strength').length;
  const day = nextDay(state, profileId);
  const run = nextRun(state, profileId);
  const bike = state.owned.includes('spinbike');

  if (since('strength') === 0 || since('run') === 0 || since('ride') === 0) return null;
  const options: (Suggestion & { score: number })[] = [];
  if (day && lifts < profile.days)
    options.push({ kind: 'strength', title: day.name, href: '#strength', score: Math.min(since('strength'), 7) + 1,
      why: all.some((a) => a.kind === 'strength') ? `Strength session ${lifts + 1} of ${profile.days} this week.` : 'Your first strength session. Start light and learn the movements.' });
  if (run) options.push({ kind: 'run', title: run.title, href: '#run', score: Math.min(since('run'), 7), why: `Week ${run.week}, run ${run.day} of your plan.` });
  if (bike) {
    const ride = nextRide(state, profileId);
    options.push({ kind: 'ride', title: ride.name, href: '#ride', score: Math.min(since('ride'), 7) - 1, why: ride.purpose });
  }
  // Two strength days in a row are the last choice.
  if (since('strength') === 1) options.forEach((o) => { if (o.kind === 'strength') o.score = -5; });
  options.sort((a, b) => b.score - a.score);
  return options[0] ?? null;
}

/** Plain-text summary to paste into a chat with Claude for a deeper review. */
export function summary(state: State, profileId: string, now = new Date()): string {
  const p = state.profiles.find((x) => x.id === profileId)!;
  const from = new Date(localDay(now).getTime() - 28 * DAY).toISOString();
  const lines = [`Training summary, last 4 weeks. Goal: ${p.goal}. Strength days per week: ${p.days}.`];
  const sessions = state.sessions.filter((s) => s.profileId === profileId && s.at >= from);
  lines.push(`Strength sessions: ${sessions.length}`);
  for (const id of new Set(sessions.flatMap((s) => s.items.map((i) => i.exerciseId)))) {
    const best = bestSet(state, profileId, id);
    const max = workingMax(state, profileId, id);
    if (best) lines.push(`- ${exerciseById.get(id)?.name ?? id}: best ${best.kg ? `${tidy(best.kg)} kg x ` : ''}${best.reps}${max ? `, ${max.tested ? 'tested' : 'estimated'} 1RM ${tidy(Math.round(max.kg))} kg` : ''}`);
  }
  const runs = state.runs.filter((r) => r.profileId === profileId && r.at >= from);
  const km = runs.reduce((n, r) => n + (r.km ?? 0), 0);
  lines.push(`Runs: ${runs.length}, ${tidy(km)} km recorded`);
  const rides = state.rides.filter((r) => r.profileId === profileId && r.at >= from);
  const ftp = currentFtp(state, profileId);
  lines.push(`Rides: ${rides.length}${ftp ? `, FTP ${ftp.watts} W` : ''}`);
  for (const r of rides) if (r.avgWatts) lines.push(`- ${r.workoutId}: ${r.avgWatts} W average`);
  return lines.join('\n');
}
