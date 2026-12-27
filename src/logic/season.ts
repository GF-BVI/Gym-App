import { WORKOUTS, workoutById, type Workout } from '../data/rides';
import { longRunSession, type FitSession } from '../data/fitness';
import { planById } from '../data/running';
import { activities, fitFor, weekStart } from './coach';
import { ownRidePlan } from './rideplan';
import { doneSessions, longPaceFor } from './runplan';
import { isRace, phases, taperDays, type PhaseId } from './events';
import { daysAgo, daysTo } from './planner';
import type { MatchDay, State } from './types';


const plus = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x; };
const inWeek = (at: string, monday: Date) => new Date(at) >= monday && new Date(at) < plus(monday, 7);

/** A plan the person chose for this sport and hasn't finished. */
function planLeads(state: State, profileId: string, sport: MatchDay['sport']): boolean {
  if (sport === 'cycling') return !!ownRidePlan(state, profileId)?.next;
  const plan = planById(state.runPlans[profileId]);
  const done = doneSessions(state, profileId);
  return !!plan?.sessions.some((x) => !done.has(x.id));
}

/** The next main run or ride event, however far away. Null when a chosen plan leads the way there. */
export function nextRace(state: State, profileId: string, now = new Date()): MatchDay | null {
  const race = state.matches.filter((m) => m.profileId === profileId && m.big && isRace(m.sport) && daysTo(m.date, now) >= 0).sort((a, b) => a.date.localeCompare(b.date))[0];
  return race && !planLeads(state, profileId, race.sport) ? race : null;
}

/** A week with at least about two thirds of the sessions the person planned. */
function fullWeek(state: State, profileId: string, monday: Date): boolean {
  const p = state.profiles.find((x) => x.id === profileId);
  if (!p) return false;
  const n = activities(state, profileId).filter((a) => inWeek(a.at, monday)).length;
  return n >= Math.max(2, Math.ceil(0.7 * (p.days + (p.fitDays ?? 0))));
}

/** Whole weeks from a Monday until the taper starts. */
const weeksToTaper = (race: MatchDay, monday: Date) => Math.floor((daysTo(race.date, monday) - taperDays(race)) / 7);

/**
 * Every fourth week before an event has lighter runs and rides, counted back from the taper. It never
 * follows weeks of little training. Our own rule. Strength has its own lighter weeks, see light.ts.
 */
export function lighterWeek(state: State, profileId: string, now = new Date()): boolean {
  const monday = weekStart(now);
  const race = nextRace(state, profileId, now);
  if (!race || daysTo(race.date, now) <= taperDays(race)) return false;
  const w = weeksToTaper(race, monday);
  return w > 0 && w % 4 === 0 && [1, 2].every((back) => fullWeek(state, profileId, plus(monday, -7 * back)));
}

/** Longest training run worth doing for an event, in km. Our own figures, below the race distance for long events. */
const peakRun = (km: number) => (km <= 5 ? 8 : km <= 10 ? 14 : km <= 21.2 ? 19 : 32);
const HOURS = 3;
/** Longest ride in minutes: most of the event at 25 km an hour, and never more than three hours. */
const peakRide = (km: number) => Math.min(HOURS * 60, Math.max(60, Math.round((km / 25) * 60 * 0.8)));

export interface LongWeek { monday: Date; light: boolean; /** Kilometres for a run, minutes for a ride. */ size: number }

/** The long sessions from this week until the taper, each at most a tenth longer than the longest of the 30 days before. */
export function longWeeks(state: State, profileId: string, race: MatchDay, now = new Date()): LongWeek[] {
  const monday = weekStart(now);
  const run = race.sport === 'running';
  const p = state.profiles.find((x) => x.id === profileId)!;
  const from = plus(monday, -30);
  const recent = (at: string) => new Date(at) >= from && new Date(at) < monday;
  const pace = longPaceFor(state, profileId, now).pace[1];
  const peak = run ? Math.min(peakRun(race.km ?? 10), (HOURS * 3600) / pace) : peakRide(race.km ?? 60);
  const past = run ? state.runs.filter((r) => r.profileId === profileId && recent(r.at)).map((r) => r.km ?? 0)
    : state.rides.filter((r) => r.profileId === profileId && recent(r.at)).map((r) => r.secs / 60);
  let base = Math.max(run ? (p.level === 1 ? 3 : 5) : p.level === 1 ? 45 : 60, ...past);
  const grow = run ? 1.1 : 1.15;
  const total = Math.max(1, weeksToTaper(race, monday) + 1);
  // Fine steps for short runs, or rounding would eat most of the 10%.
  const round = (n: number) => { const parts = run ? (n < 15 ? 10 : 2) : 0.2; return Math.max(run ? 3 : 30, Math.floor(n * parts + 1e-6) / parts); };
  return Array.from({ length: Math.min(40, total) }, (_, i) => {
    const w = total - 1 - i;
    const light = i === 0 ? lighterWeek(state, profileId, now) : w > 0 && w % 4 === 0;
    // Counted back from the peak, so that someone with plenty of time doesn't get there too early.
    const needed = peak / grow ** Math.max(0, w - Math.floor(w / 4) - 1);
    const full = Math.min(peak, base * grow, Math.max(base, needed));
    const size = round(light ? full * 0.7 : full);
    if (!light) base = Math.max(base, size);
    return { monday: plus(monday, 7 * i), light, size };
  });
}

export interface RaceWeek {
  race: MatchDay; left: number; phase: PhaseId; light: boolean;
  /** This week's long session: kilometres for a run, minutes for a ride. Null in the last week. */
  long: number | null; longDone: boolean;
  /** Harder sessions planned and done this week. */
  hard: number; hardDone: number;
}

const HARD_RUNS = { base: ['hills-short'], build: ['z3-run', 'hills-long', 'vo2-run'], short: ['laps-400', 'laps-800', 'vo2-run'], far: ['z3-run', 'vo2-run', 'laps-800'] };
const HARD_RIDES = { base: ['tempo'], build: ['tempo', 'sweetspot', 'threshold'], peak: ['threshold', 'vo2-long', 'sweetspot'] };
const isLong = (id?: string) => !!id?.startsWith('long-');

/** What this week should hold on the way to the next main run or ride event. */
export function raceWeek(state: State, profileId: string, now = new Date()): RaceWeek | null {
  const race = nextRace(state, profileId, now);
  if (!race) return null;
  const p = state.profiles.find((x) => x.id === profileId)!;
  const left = daysTo(race.date, now);
  const phase = phases(race, left)[0].id;
  const monday = weekStart(now);
  const light = lighterWeek(state, profileId, now);
  const size = longWeeks(state, profileId, race, now)[0].size;
  const run = race.sport === 'running';
  // The first taper week keeps a long session of half the length, the last week none.
  const half = run ? Math.max(3, Math.round(size * 5) / 10) : Math.max(30, Math.round(size / 10) * 5);
  const long = left <= 7 ? null : left <= taperDays(race) ? half : size;
  const mine = (run ? state.runs : state.rides).filter((r) => r.profileId === profileId && inWeek(r.at, monday));
  const longDone = mine.some((r) => isLong(r.workoutId) || (long !== null && ('km' in r ? (r.km ?? 0) : run ? 0 : r.secs / 60) >= long * 0.95));
  const easy = run ? new Set(['z2-run']) : new Set(['endurance']);
  const known = run ? new Set(Object.values(HARD_RUNS).flat()) : new Set(WORKOUTS.map((w) => w.id));
  const hardDone = mine.filter((r) => r.workoutId && known.has(r.workoutId) && !easy.has(r.workoutId)).length;
  const hard = light || (phase === 'base' && (p.fitDays ?? 3) < 4) ? 0 : 1;
  return { race, left, phase, light, long, longDone, hard, hardDone };
}

export interface DayState {
  /** Tired, in pain, or on the eve of something. */
  low: boolean;
  /** Only easy sessions today, for whatever reason. */
  easy: boolean;
  /** Not yet fit enough for hard running. */
  ready: boolean;
  /** Days since the last hard or long session. */
  hardAgo: number;
}

/** The kind of session that suits today on the way to the event. */
export function raceKind(w: RaceWeek, fitLeft: number, d: DayState, now = new Date()): 'long' | 'hard' | 'easy' {
  const weekend = now.getDay() === 0 || now.getDay() === 6;
  if (d.low || d.hardAgo <= 1) return 'easy';
  if (w.long !== null && !w.longDone && (weekend || fitLeft <= 1)) return 'long';
  if (w.hard > w.hardDone && !d.easy && d.ready && !(w.long !== null && !w.longDone && now.getDay() === 5)) return 'hard';
  return 'easy';
}

const turn = (list: string[], past: (string | undefined)[]) => { const last = past.find((id) => id && list.includes(id)); return list[(list.indexOf(last ?? '') + 1) % list.length]; };

export function raceRun(state: State, profileId: string, w: RaceWeek, kind: 'long' | 'hard' | 'easy', now = new Date()): FitSession {
  const all = fitFor(state, profileId, now);
  if (kind === 'long') return longRunSession(w.long!, longPaceFor(state, profileId, now).pace[1]);
  if (kind === 'easy') return all.find((f) => f.id === 'z2-run')!;
  const list = w.phase === 'base' ? HARD_RUNS.base : w.phase === 'build' ? HARD_RUNS.build : (w.race.km ?? 10) <= 10 ? HARD_RUNS.short : HARD_RUNS.far;
  const id = turn(list, state.runs.filter((r) => r.profileId === profileId).sort((a, b) => b.at.localeCompare(a.at)).map((r) => r.workoutId));
  return all.find((f) => f.id === id)!;
}

export function raceRide(state: State, profileId: string, w: RaceWeek, kind: 'long' | 'hard' | 'easy'): Workout {
  if (kind === 'long') return workoutById(`long-${w.long}`)!;
  if (kind === 'easy') return workoutById('endurance')!;
  const list = w.phase === 'base' ? HARD_RIDES.base : w.phase === 'build' ? HARD_RIDES.build : HARD_RIDES.peak;
  return workoutById(turn(list, state.rides.filter((r) => r.profileId === profileId).sort((a, b) => b.at.localeCompare(a.at)).map((r) => r.workoutId)))!;
}

/** Days off at which the trainer starts someone again with less, and how much of the old level to use. Our own rule. */
export const BREAK_DAYS = 21;
export const breakShare = (days: number) => (days < BREAK_DAYS ? 1 : days < 42 ? 0.9 : days < 84 ? 0.8 : 0.7);
/** Longest stretch without strength work since a session. Other workouts in between mean the person kept training. */
export function daysOff(state: State, profileId: string, since: string, now = new Date()): number {
  const all = [since, ...state.sessions.filter((s) => s.profileId === profileId && s.at > since && new Date(s.at) <= now).map((s) => s.at).sort()];
  return Math.max(0, ...all.map((at, i) => (all[i + 1] ? daysAgo(at, new Date(all[i + 1])) : daysAgo(at, now))));
}

/** Easy runs or rides before hard ones return: three after three weeks off, six after six weeks or more. Our own rule. */
const easyFirst = (days: number) => (days < BREAK_DAYS ? 0 : days < 42 ? 3 : 6);
/** Coming back to runs and rides after a break: its length in days, and the easy sessions still to do. Tennis and padel keep someone fit too. */
export function comingBack(state: State, profileId: string, now = new Date()): { days: number; left: number } | null {
  const all = activities(state, profileId).filter((a) => new Date(a.at) <= now);
  const moving = all.filter((a) => a.kind === 'run' || a.kind === 'ride' || (a.kind === 'court' && state.courts.find((c) => c.id === a.id)?.sport !== 'golf'));
  // Newest first, with today in front.
  const at = [now.toISOString(), ...moving.map((a) => a.at)];
  for (let i = 0; i < Math.min(6, at.length - 1); i++) {
    const days = daysAgo(at[i + 1], new Date(at[i]));
    if (easyFirst(days) > i) return { days, left: easyFirst(days) - i };
  }
  return null;
}
