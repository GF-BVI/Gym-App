import { lightStatus } from './light';
import { planById, type RunSession } from '../data/running';
import { FTP_TEST, workoutById, WORKOUTS, type Workout } from '../data/rides';
import { exerciseById } from '../data/exercises';
import { fitSessions, longKm, longRunSession, type FitSession } from '../data/fitness';
import { courtDetails } from '../data/sports';
import { TESTS } from '../data/tests';
import { ZONES, type ZoneId } from '../data/zones';
import { bodyNow, currentFor, FOCUS, GOAL_KINDS, MEASURES, showGoal } from './goals';
import { isRace } from './events';
import { dayStart } from './dates';
import { dateKey, daysAgo, dayPlan, daysTo, localDay, sportsOf } from './planner';
import { currentFtp } from './power';
import { comingBack, raceKind, raceRide, raceRun, raceWeek, type RaceWeek } from './season';
import { ownRidePlan } from './rideplan';
import { doneSessions, longPaceFor } from './runplan';
import { recentFive } from './runcoach';
import { loadCheck } from './review';
import { bestSet, loadWords, tidy, workingMax } from './strength';
import { nextDay, ownedSet } from './trainer';
import type { Focus, MeasureId, Profile, ProgramDay, State } from './types';

export { daysAgo, localDay };
export type Kind = 'strength' | 'run' | 'ride' | 'court';
export interface Activity { id: string; at: string; kind: Kind; mins?: number; effort?: number }

const DAY = 86400000;

/** Monday of the week, in local time. */
export function weekStart(at: string | Date) {
  const d = localDay(at);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}

export function activities(state: State, profileId: string): Activity[] {
  const mine = <T extends { profileId: string; id: string; at: string; effort?: number }>(l: T[], kind: Kind, mins: (r: T) => number | undefined) =>
    l.filter((r) => r.profileId === profileId).map((r) => ({ id: r.id, at: r.at, kind, mins: mins(r), effort: r.effort }));
  return [
    ...mine(state.sessions, 'strength', (r) => r.mins), ...mine(state.runs, 'run', (r) => r.secs / 60),
    ...mine(state.rides, 'ride', (r) => r.secs / 60), ...mine(state.courts, 'court', (r) => r.mins),
  ].sort((a, b) => b.at.localeCompare(a.at));
}

/** Session effort method: minutes times a 0 to 10 rating. Null when either is missing. */
export const loadOf = (a: Activity) => (a.mins === undefined || a.effort === undefined ? null : Math.round(a.mins * a.effort));

export interface WeekLoad { at: string; load: number; unrated: number }

/** Training load for each of the last weeks, oldest first, starting with the first week that has a session. */
export function weeklyLoad(state: State, profileId: string, now = new Date(), weeks = 8): WeekLoad[] {
  const all = activities(state, profileId);
  const rows = Array.from({ length: weeks }, (_, i) => {
    const from = weekStart(now);
    from.setDate(from.getDate() - 7 * (weeks - 1 - i));
    const to = new Date(from);
    to.setDate(to.getDate() + 7);
    const week = all.filter((a) => new Date(a.at) >= from && new Date(a.at) < to);
    return { at: from.toISOString(), load: week.reduce((n, a) => n + (loadOf(a) ?? 0), 0), unrated: week.filter((a) => loadOf(a) === null).length };
  });
  const first = rows.findIndex((r) => r.load > 0 || r.unrated > 0);
  return first < 0 ? [] : rows.slice(first);
}

/** Planned minutes in each zone this week, from guided runs and rides. */
export function zoneMinutes(state: State, profileId: string, now = new Date()): Record<ZoneId, number> {
  const out: Record<ZoneId, number> = { z2: 0, z3: 0, vo2: 0 };
  const from = weekStart(now);
  const fits = fitSessions();
  for (const r of [...state.runs, ...state.rides]) {
    if (r.profileId !== profileId || new Date(r.at) < from || !r.workoutId) continue;
    const km = 'km' in r || state.runs.some((x) => x.id === r.id) ? longKm(r.workoutId) : null;
    // A long run is all easy running, whatever the timer allowed.
    if (km) { out.z2 += r.secs / 60; continue; }
    const w = fits.find((f) => f.id === r.workoutId) ?? workoutById(r.workoutId);
    if (!w?.zone) continue;
    const planned = w.steps.reduce((n, x) => n + x.secs, 0);
    const main = w.steps.filter((x) => x.kind === 'work').reduce((n, x) => n + x.secs, 0);
    // A session cut short counts for its share.
    out[w.zone] += (main * Math.min(1, r.secs / planned)) / 60;
  }
  return out;
}

export function nextRun(state: State, profileId: string, now = new Date()): RunSession | null {
  const plan = planById(state.runPlans[profileId]);
  const done = doneSessions(state, profileId);
  const left = plan?.sessions.filter((s) => !done.has(s.id)) ?? [];
  const first = left[0];
  if (!first?.hard) return first ?? null;
  // The coach moves a hard run back when an easy one from the same week fits the day better.
  const day = dayPlan(state, profileId, now);
  if (!day.gentle && !lastWasHard(state, profileId) && !easyOnly(state, profileId, now)) return first;
  return left.find((s) => s.week === first.week && !s.hard) ?? first;
}

/** After a jump in training, only easy runs and rides until the load is back to normal. */
const jumped = (state: State, profileId: string, now: Date) => loadCheck(state, profileId, now)?.level === 'high';

/** Only easy runs and rides: after a jump in training, or back from a break. */
const easyOnly = (state: State, profileId: string, now: Date) => jumped(state, profileId, now) || !!comingBack(state, profileId, now);

/** An FTP older than eight weeks is due a new test. */
export const FTP_DAYS = 56;

/** Takes turns between one easy session and the next hard one, so two hard ones never follow each other. */
function alternate<T extends { id: string }>(list: T[], easy: (t: T) => boolean, past: (string | undefined)[], onlyEasy: boolean): T {
  const last = past.find((id) => list.some((t) => t.id === id));
  const soft = list.find(easy)!;
  if (onlyEasy || !last || !easy(list.find((t) => t.id === last)!)) return soft;
  const hard = list.filter((t) => !easy(t));
  const at = hard.findIndex((t) => t.id === past.find((id) => hard.some((h) => h.id === id)));
  return hard[(at + 1) % hard.length];
}

/** True when the latest run or ride from the session lists was a hard one. */
function lastWasHard(state: State, profileId: string): boolean {
  const latest = [...state.runs, ...state.rides].filter((x) => x.profileId === profileId && (x.workoutId || ('planSession' in x && x.planSession))).sort((a, b) => b.at.localeCompare(a.at))[0];
  if (!latest) return false;
  const running = latest.planSession ? planById(latest.planSession.split('-')[0]) : undefined;
  if (running) return !!running.sessions.find((x) => x.id === latest.planSession)?.hard;
  // A long session needs an easy one after it too.
  if (latest.workoutId?.startsWith('long-')) return true;
  const fit = fitSessions().find((f) => f.id === latest.workoutId);
  return fit ? !fit.easy : workoutById(latest.workoutId!)?.zone !== 'z2';
}

/** Rides by effort before the app first offers the power test. */
export const TEST_AFTER = 4;
/** True when a power test makes sense: some rides done, and no hard day behind or match ahead. */
export function testFits(state: State, profileId: string, now = new Date()): boolean {
  const plan = dayPlan(state, profileId, now);
  return !plan.gentle && !plan.taper && !lastWasHard(state, profileId) && !easyOnly(state, profileId, now)
    && state.rides.filter((r) => r.profileId === profileId).length >= TEST_AFTER;
}

export function nextRide(state: State, profileId: string, now = new Date()): Workout {
  const ftp = currentFtp(state, profileId);
  const plan = dayPlan(state, profileId, now);
  const gentle = plan.gentle || lastWasHard(state, profileId) || easyOnly(state, profileId, now);
  const own = ownRidePlan(state, profileId);
  if (own?.next) {
    // A hard ride moves back when an easy one from the same week fits the day better.
    const pick = !own.next.hard || !(gentle || (plan.taper && own.next.workoutId === FTP_TEST.id)) ? own.next : own.left.find((x) => x.week === own.next!.week && !x.hard);
    return workoutById(pick?.workoutId ?? 'endurance')!;
  }
  const way = raceWay(state, profileId, now);
  if (way?.w.race.sport === 'cycling') return raceRide(state, profileId, way.w, way.kind);
  // On the way to a run, the hard work is running.
  if (way) return WORKOUTS.find((w) => w.id === 'endurance')!;
  // Without a test the rides go by effort, so the first one never has to be a test.
  // Only cyclists are asked to renew it, and not right after a try without a result.
  const cyclist = state.profiles.find((x) => x.id === profileId)!.focus.includes('cycling');
  const tried = state.rides.some((r) => r.profileId === profileId && r.workoutId === FTP_TEST.id && daysAgo(r.at, now) < 14);
  if (cyclist && !tried && !gentle && !plan.taper && ftp && daysAgo(ftp.at, now) > FTP_DAYS) return FTP_TEST;
  const past = state.rides.filter((r) => r.profileId === profileId).sort((a, b) => b.at.localeCompare(a.at)).map((r) => r.workoutId);
  return alternate(WORKOUTS, (w) => w.zone === 'z2', past, gentle);
}

export const fitFor = (state: State, profileId: string, now = new Date()): FitSession[] => fitSessions(recentFive(state, profileId, now)?.secs, state.profiles.find((p) => p.id === profileId)?.level);
/** A session by its id, long runs included. */
export const fitById = (state: State, profileId: string, id: string): FitSession | undefined => {
  const km = longKm(id);
  return km ? longRunSession(km, longPaceFor(state, profileId).pace[1]) : fitFor(state, profileId).find((f) => f.id === id);
};

/** Able to run hard sessions. */
const readyToRun = (state: State, p: Profile) => p.level > 1 || (currentFor(state, p.id, 'distance') ?? 0) >= 5;

/** This week on the way to a main run or ride event, and the kind of session that suits today. */
export function raceWay(state: State, profileId: string, now = new Date()): { w: RaceWeek; kind: 'long' | 'hard' | 'easy' } | null {
  const w = raceWeek(state, profileId, now);
  if (!w) return null;
  const p = state.profiles.find((x) => x.id === profileId)!;
  const plan = dayPlan(state, profileId, now);
  const left = Math.max(1, (p.fitDays || 3) - weekDone(state, profileId, now).fitness);
  const latest = [...state.runs, ...state.rides].filter((x) => x.profileId === profileId && new Date(x.at) <= now).sort((a, b) => b.at.localeCompare(a.at))[0];
  const hardAgo = latest && lastWasHard(state, profileId) ? daysAgo(latest.at, now) : 99;
  return { w, kind: raceKind(w, left, { low: plan.low || easyOnly(state, profileId, now), easy: plan.gentle, ready: w.race.sport === 'cycling' || readyToRun(state, p), hardAgo }, now) };
}

export function nextFit(state: State, profileId: string, now = new Date()): FitSession {
  const p = state.profiles.find((x) => x.id === profileId)!;
  const plan = dayPlan(state, profileId, now);
  const way = raceWay(state, profileId, now);
  if (way) return raceRun(state, profileId, way.w, way.w.race.sport === 'running' ? way.kind : 'easy', now);
  const court = sportsOf(p).some((x) => x !== 'golf');
  const ready = readyToRun(state, p);
  const past = state.runs.filter((r) => r.profileId === profileId).sort((a, b) => b.at.localeCompare(a.at)).map((r) => r.workoutId);
  return alternate(fitFor(state, profileId, now).filter((f) => !f.own && (!f.court || court)), (f) => !!f.easy, past, !ready || plan.gentle || lastWasHard(state, profileId) || easyOnly(state, profileId, now));
}

const wantsFit = (p: Profile) => p.focus.some((f: Focus) => f === 'running' || f === 'fitter' || f === 'tennis' || f === 'padel' || f === 'golf');

export interface Suggestion { kind: Kind | 'plain'; title: string; why: string; href: string }

/** A short, easy session that leaves room for something else the same day. */
export const isLight = (a: Activity) => a.mins !== undefined && (a.mins < 30 || (a.mins <= 60 && a.effort !== undefined && a.effort <= 3));

/** Distinct days this week with strength work, and with a run or ride, next to what the person chose. */
export function weekDone(state: State, profileId: string, now = new Date()) {
  const week = activities(state, profileId).filter((a) => new Date(a.at) >= weekStart(now));
  const days = (kinds: Kind[]) => new Set(week.filter((a) => kinds.includes(a.kind)).map((a) => dateKey(new Date(a.at))));
  const strength = days(['strength']);
  const fitness = days(['run', 'ride']);
  return { strength: strength.size, fitness: fitness.size, both: [...strength].filter((d) => fitness.has(d)).length };
}

/** Days a week that need two sessions, so that one rest day stays free. */
export const doubleDays = (p: Pick<Profile, 'days' | 'fitDays'>) => Math.max(0, p.days + (p.fitDays ?? 0) - 6);

/** Main muscles that the next strength day shares with yesterday's workout. */
function sameAsYesterday(state: State, profileId: string, day: ProgramDay, now: Date): number {
  const mains = (ids: string[]) => new Set(ids.flatMap((id) => { const e = exerciseById.get(id); return e && e.pattern !== 'core' && e.pattern !== 'cardio' ? [e.muscles[0]] : []; }));
  const before = mains(state.sessions.filter((s) => s.profileId === profileId && daysAgo(s.at, now) === 1).flatMap((s) => s.items.map((i) => i.exerciseId)));
  return [...mains(day.items.map((i) => i.exerciseId))].filter((m) => before.has(m)).length;
}
/** From this many shared main muscles, two strength days in a row are one too many. Our own rule. */
const SHARED = 2;

/** One suggestion for today: hard work away from matches, lift on fresh days, run or ride in between. */
export function suggest(state: State, profileId: string, now = new Date()): Suggestion | null {
  const profile = state.profiles.find((p) => p.id === profileId)!;
  const all = activities(state, profileId);
  const today = all.filter((a) => daysAgo(a.at, now) === 0);
  const plan = dayPlan(state, profileId, now);
  const did = new Set(today.map((a) => a.kind));
  const done = weekDone(state, profileId, now);
  const fitLeft = profile.fitDays === undefined || done.fitness < profile.fitDays;
  const liftLeft = done.strength < profile.days;
  const cardioToday = did.has('run') || did.has('ride');
  const full = today.some((a) => !isLight(a));
  // A full week of strength and fitness only fits when some days hold both.
  const second = full && !did.has('court') && did.has('strength') !== cardioToday && done.both < doubleDays(profile)
    && !plan.ease && (plan.matchIn === null || plan.matchIn > 1);
  if (full && !second) return null;
  const bike = ownedSet(state).has('spinbike');
  const easy = bike ? '#timer-ride-endurance' : '#timer-fit-z2-run';

  const race = !!plan.sport && isRace(plan.sport);
  const eve = race ? 'You race tomorrow' : 'You play tomorrow';
  if (plan.matchIn === 0 && race && !cardioToday)
    return { kind: 'plain', title: plan.sport === 'running' ? 'Race day' : 'Ride day', why: 'Warm up gently, start slower than you want to, and enjoy it. Log it afterwards.', href: plan.sport === 'running' ? '#timer-free' : '#ride' };
  if (plan.matchIn === 0 && !race && !did.has('court'))
    return { kind: 'plain', title: `${FOCUS[plan.sport!].name} today`, why: 'Save your legs for the game. Tap for a warm-up, then log how it went.', href: `#timer-warm-${plan.sport}` };
  if (plan.ease?.startsWith('You reported pain'))
    return { kind: 'plain', title: 'Rest or keep it gentle', why: `${plan.ease} If it is severe, or doesn't settle within a week or two, see a physiotherapist or doctor.`, href: '#body' };
  if (plan.after)
    return { kind: 'plain', title: 'Recover today', why: `${isRace(plan.after.sport) ? plan.ease : `Yesterday's ${FOCUS[plan.after.sport].name.toLowerCase()} was hard work.`} ${fitLeft ? 'Rest, walk, or do an easy zone 2 session.' : 'Rest or go for a walk.'}`, href: fitLeft ? easy : '#progress' };

  const since = (k: Kind) => { const a = all.find((x) => x.kind === k); return a ? daysAgo(a.at, now) : 99; };
  const day = nextDay(state, profileId);
  const run = nextRun(state, profileId, now);
  const options: (Suggestion & { score: number })[] = [];
  const way = raceWay(state, profileId, now);
  const event = way?.w.race.sport;
  const words = way && (way.w.race.name || (way.w.race.km ? `your ${tidy(way.w.race.km)} km ${event === 'running' ? 'run' : 'ride'}` : 'your event'));
  const light = plan.light ? ' A lighter week on the way to your event.' : '';
  const lighter = lightStatus(state, profileId, now).now;
  const note = lighter ? ' A lighter week: about half the sets and less weight.' : plan.ease ? ` ${plan.ease} One set less on each exercise.` : '';
  // The same muscles need a day off between two workouts.
  const clash = !!day && since('strength') === 1 && sameAsYesterday(state, profileId, day, now) >= SHARED;
  // Two in a row is enough, whatever they work.
  const third = since('strength') === 1 && all.some((a) => a.kind === 'strength' && daysAgo(a.at, now) === 2);
  const back = comingBack(state, profileId, now);
  const slowly = back ? ` Easy for now, because you had ${Math.floor(back.days / 7)} weeks off.` : '';
  if (day && liftLeft && plan.lift && !clash && !third)
    options.push({ kind: 'strength', title: day.name, href: '#strength', score: Math.min(since('strength'), 7) + 1,
      why: (all.some((a) => a.kind === 'strength') ? `Strength day ${done.strength + 1} of ${profile.days} this week.` : 'Your first strength session. Start light and learn the movements.') + note });
  const daysLeft = 7 - ((now.getDay() + 6) % 7);
  // The last run or ride of the week is kept for the long one, until a day that suits it.
  const saved = !!way && way.w.long !== null && !way.w.longDone && way.kind !== 'long' && !plan.low && !easyOnly(state, profileId, now)
    && profile.fitDays !== undefined && profile.fitDays > 1 && profile.fitDays - done.fitness === 1 && daysLeft > 1;
  const cardio = fitLeft && !cardioToday && !saved;
  if (cardio && run && plan.matchIn !== 1) options.push({ kind: 'run', title: run.title, href: '#run', score: Math.min(since('run'), 7), why: `Week ${run.week}, run ${run.day} of your plan.` });
  if (cardio && !run && (wantsFit(profile) || event === 'running' || (profile.fitDays && !bike && event !== 'cycling'))) {
    const fit = second ? fitFor(state, profileId).find((f) => f.easy)! : nextFit(state, profileId, now);
    options.push({ kind: 'run', title: fit.name, href: `#timer-fit-${fit.id}`, score: Math.min(since('run'), 7) - 0.5 + (event === 'running' && way!.kind === 'long' ? 6 : 0), why: `${event === 'running' && way!.kind === 'long' && !second ? `Your long run on the way to ${words}.` : fit.purpose}${light}${slowly} ${plan.matchIn === 1 ? `Easy, because ${eve.replace('You', 'you')}.` : ''}`.trim() });
  }
  if (cardio && (bike || event === 'cycling')) {
    const ride = second ? WORKOUTS.find((w) => w.zone === 'z2')! : nextRide(state, profileId, now);
    options.push({ kind: 'ride', title: ride.name, href: second ? `#timer-ride-${ride.id}` : '#ride', score: Math.min(since('ride'), 7) - 1 + (event === 'cycling' && way!.kind === 'long' ? 6 : 0), why: (event === 'cycling' && way!.kind === 'long' && !second && ride.id.startsWith('long-')) ? `Your long ride on the way to ${words}.${light}` : ride.id === FTP_TEST.id && currentFtp(state, profileId) && daysAgo(currentFtp(state, profileId)!.at, now) > FTP_DAYS ? 'Your last power test is more than eight weeks old, so your watt targets need a refresh.' : ride.purpose + slowly });
  }
  if (plan.taper) options.forEach((o) => { if (o.kind !== 'strength') o.why += ' Shortened, because your event is close.'; });
  // The person's own sport comes first.
  options.forEach((o) => { if ((event === 'running' && o.kind === 'run') || (event === 'cycling' && o.kind === 'ride') || (!event && ((profile.focus.includes('running') && o.kind === 'run') || (profile.focus.includes('cycling') && o.kind === 'ride')))) o.score += 2; });
  // Strength goes first when waiting would leave too few days to rest between the strength days that are left.
  const due = since('strength') > 1 && 2 * (profile.days - done.strength) >= daysLeft;
  if (due) options.forEach((o) => { if (o.kind === 'strength') o.score += 5; });
  // Two strength days in a row are the last choice.
  if (since('strength') === 1) options.forEach((o) => { if (o.kind === 'strength') o.score = -5; });
  const best = options.filter((o) => !did.has(o.kind as Kind)).sort((a, b) => b.score - a.score)[0];
  if (second) return best ? { ...best, why: `A second session for today, because your week has more sessions than days. ${best.why}` } : null;
  if (!liftLeft && !fitLeft)
    return { kind: 'plain', title: 'Week complete', why: `You did your ${profile.days} strength days${profile.fitDays ? ` and ${profile.fitDays} fitness day${profile.fitDays === 1 ? '' : 's'}` : ''}. Rest until Monday, or walk if you feel like moving.`, href: '#progress' };
  // Rest between two strength days when the week still has room for it.
  const spare = best?.kind === 'strength' && since('strength') === 1 && 2 * (profile.days - done.strength) <= daysLeft;
  if (!best && today.length) return null;
  if (!best || spare)
    return { kind: 'plain', title: 'Rest day', why: plan.matchIn === 1 ? `${eve}, so keep your legs fresh.` : saved && !liftLeft ? 'Rest up for your long session later this week.' : liftLeft && plan.lift && third ? 'You trained strength two days in a row. Take today off.' : liftLeft && plan.lift && clash ? 'Your next strength day works muscles you trained yesterday. Give them today off.' : spare ? 'You trained strength yesterday, and the week still has room for the rest.' : 'Nothing is planned for today. A walk is fine.', href: '#progress' };
  return best;
}

/** Plain-text summary to paste into a chat with Claude for a deeper review. */
export function summary(state: State, profileId: string, now = new Date()): string {
  const p = state.profiles.find((x) => x.id === profileId)!;
  const from = new Date(localDay(now).getTime() - 28 * DAY).toISOString();
  const lines = [`Training summary, last 4 weeks. Focus: ${p.focus.join(', ')}. Strength days per week: ${p.days}.${p.fitDays === undefined ? '' : ` Fitness days per week: ${p.fitDays}.`}`];
  for (const g of state.goals.filter((x) => x.profileId === profileId)) {
    const now = currentFor(state, profileId, g.kind, g);
    lines.push(`Goal: ${GOAL_KINDS[g.kind].name}, target ${showGoal(g.kind, g.target)}${now ? `, now ${showGoal(g.kind, now)}` : ''}`);
  }
  for (const m of state.matches.filter((x) => x.profileId === profileId && !x.repeat && daysTo(x.date, now) >= 0).sort((a, b) => a.date.localeCompare(b.date)).slice(0, 6))
    lines.push(`Event: ${[m.sport, ...(m.km ? [`${tidy(m.km)} km`] : []), m.date, ...(m.target ? [`target ${Math.round(m.target / 60)} min`] : []), ...(m.big ? ['main event'] : [])].join(', ')}`);
  for (const m of state.matches.filter((x) => x.profileId === profileId && x.repeat && !(x.repeat.until && daysTo(x.repeat.until, now) < 0)))
    lines.push(`Every week: ${m.sport} on ${dayStart(m.date).toLocaleDateString('en', { weekday: 'long' })}`);
  const sessions = state.sessions.filter((s) => s.profileId === profileId && s.at >= from);
  lines.push(`Strength sessions: ${sessions.length}`);
  for (const id of new Set(sessions.flatMap((s) => s.items.map((i) => i.exerciseId)))) {
    const best = bestSet(state, profileId, id);
    const max = workingMax(state, profileId, id);
    if (best) lines.push(`- ${exerciseById.get(id)?.name ?? id}: best ${loadWords(best)}${best.reps}${max ? `, ${max.tested ? 'tested' : 'estimated'} 1RM ${tidy(Math.round(max.kg))} kg` : ''}`);
  }
  const runs = state.runs.filter((r) => r.profileId === profileId && r.at >= from);
  const km = runs.reduce((n, r) => n + (r.km ?? 0), 0);
  lines.push(`Runs: ${runs.length}, ${tidy(km)} km recorded`);
  for (const r of runs) if (r.km) lines.push(`- ${tidy(r.km)} km in ${Math.round(r.secs / 60)} min${r.climb ? `, ${r.climb} m climbed` : ''}${r.hr ? `, average ${r.hr} bpm` : ''}`);
  const rides = state.rides.filter((r) => r.profileId === profileId && r.at >= from);
  const ftp = currentFtp(state, profileId);
  lines.push(`Rides: ${rides.length}${ftp ? `, FTP ${ftp.watts} W` : ''}`);
  for (const r of rides) if (r.avgWatts) lines.push(`- ${r.workoutId}: ${r.avgWatts} W average`);
  const games = state.courts.filter((c) => c.profileId === profileId && c.at >= from);
  lines.push(`Matches and rounds: ${games.length}`);
  for (const c of games) {
    lines.push(`- ${[c.sport, `${c.mins} min`, ...courtDetails(c)].join(', ')}`);
  }
  const loads = weeklyLoad(state, profileId, now, 4);
  if (loads.length) lines.push(`Weekly training load (minutes x effort): ${loads.map((l) => l.load).join(', ')}${loads.some((l) => l.unrated) ? ` (${loads.reduce((n, l) => n + l.unrated, 0)} sessions not rated)` : ''}`);
  const zones = zoneMinutes(state, profileId, now);
  if (zones.z2 + zones.z3 + zones.vo2) lines.push(`Guided zone minutes this week: ${(Object.keys(zones) as ZoneId[]).map((z) => `${ZONES[z].name} ${Math.round(zones[z])}`).join(', ')}`);
  for (const t of state.tests.filter((x) => x.profileId === profileId && x.at >= from)) lines.push(`Test: ${TESTS[t.kind].name} ${tidy(t.value)} ${TESTS[t.kind].unit}`);
  const checks = state.checks.filter((c) => c.profileId === profileId && c.at >= from);
  if (checks.length) lines.push(`Morning checks: ${checks.length}, poor sleep ${checks.filter((c) => c.sleep === 1).length}, low energy ${checks.filter((c) => c.energy === 1).length}, sore legs ${checks.filter((c) => c.legs === 1).length}, pain ${checks.filter((c) => c.pain).length}`);
  const body = bodyNow(state, profileId);
  const known = (Object.keys(body) as MeasureId[]).filter((m) => body[m]);
  if (known.length) lines.push(`Body: ${known.map((m) => `${MEASURES[m].name.toLowerCase()} ${tidy(body[m]!)} ${MEASURES[m].unit}`).join(', ')}`);
  return lines.join('\n');
}
