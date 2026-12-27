import { TEST_EVERY_DAYS } from '../data/tests';
import type { Check, Court, MatchDay, Profile, Sport, State } from './types';

const DAY = 86400000;
export const localDay = (at: string | Date) => {
  const d = new Date(at);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
};
export const daysAgo = (at: string, now = new Date()) => Math.round((localDay(now).getTime() - localDay(at).getTime()) / DAY);
export const dateKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** Days until a YYYY-MM-DD date in local time. */
export function daysTo(date: string, now = new Date()) {
  const [y, m, d] = date.split('-').map(Number);
  return Math.round((new Date(y, m - 1, d).getTime() - localDay(now).getTime()) / DAY);
}

const isSport = (f: string): f is Sport => f === 'tennis' || f === 'padel' || f === 'golf';
export const sportsOf = (p: Profile) => p.focus.filter(isSport);

export interface Coming { in: number; sport: Sport; big: boolean }

/** Planned matches and usual playing days, soonest first. */
export function coming(state: State, profileId: string, now = new Date(), days = 7): Coming[] {
  const p = state.profiles.find((x) => x.id === profileId);
  const planned = state.matches.filter((m) => m.profileId === profileId).map((m: MatchDay) => ({ in: daysTo(m.date, now), sport: m.sport, big: m.big }))
    .filter((m) => m.in >= 0 && m.in <= days);
  const sport = p && sportsOf(p)[0];
  const usual = sport && p.playDays?.length
    ? Array.from({ length: days + 1 }, (_, i) => i).filter((i) => p.playDays!.includes((now.getDay() + i) % 7) && !planned.some((m) => m.in === i)).map((i) => ({ in: i, sport, big: false }))
    : [];
  return [...planned, ...usual].sort((a, b) => a.in - b.in || Number(b.big) - Number(a.big));
}

/** A match that calls for an easy day afterwards. Golf counts only when it felt hard. */
export const hardMatch = (c: Court) =>
  c.effort === undefined ? c.sport !== 'golf' && c.mins >= 90 : c.effort >= 7 || (c.mins >= 90 && c.effort >= 5);

export const todaysCheck = (state: State, profileId: string, now = new Date()): Check | undefined =>
  state.checks.filter((c) => c.profileId === profileId && daysAgo(c.at, now) === 0).at(-1);

export const poorCheck = (c?: Check) => !!c && (!!c.pain || [c.sleep, c.energy, c.legs].filter((v) => v === 1).length >= 2);

export interface DayPlan {
  matchIn: number | null;
  sport?: Sport;
  /** Yesterday's match, when it was a hard one. */
  after?: Court;
  /** Reason to take one set off each exercise today. */
  ease?: string;
  /** False when a game today or tomorrow should keep strength work away. */
  lift: boolean;
}

/**
 * Keeps the last hard session at least two days before a match. When someone
 * plays so often that no such days are left, strength moves to the day before
 * a normal game and gets lighter.
 */
export function dayPlan(state: State, profileId: string, now = new Date()): DayPlan {
  const profile = state.profiles.find((x) => x.id === profileId);
  const next = coming(state, profileId, now, 14);
  const first = next[0];
  const matchIn = first ? first.in : null;
  const check = todaysCheck(state, profileId, now);
  const after = state.courts.filter((c) => c.profileId === profileId && daysAgo(c.at, now) === 1).find(hardMatch);
  const busy = (d: number) => next.some((m) => m.in === d);
  const free = [0, 1, 2, 3, 4, 5, 6].filter((d) => !busy(d) && !busy(d + 1)).length;
  const eve = matchIn === 1;
  const squeeze = eve && !next.some((m) => m.in === 1 && m.big) && free < (profile?.days ?? 0);
  const big = next.find((m) => m.big && m.in <= 7);
  const ease = check?.pain ? `You reported pain (${check.pain.toLowerCase()}). Skip anything that hurts.`
    : poorCheck(check) ? 'Your morning check was low.'
    : after ? 'You had a hard match yesterday.'
    : squeeze ? 'You play tomorrow.'
    : big ? `Your main event is ${big.in === 0 ? 'today' : big.in === 1 ? 'tomorrow' : `in ${big.in} days`}.` : undefined;
  return { matchIn, sport: first?.sport, after, ease, lift: matchIn !== 0 && (!eve || squeeze) };
}

/** Days until the next test day. Null when nothing has been tested yet. */
export function testDueIn(state: State, profileId: string, now = new Date()): number | null {
  const last = state.tests.filter((t) => t.profileId === profileId && t.kind !== 'run12').map((t) => t.at).sort().at(-1);
  return last ? Math.max(0, TEST_EVERY_DAYS - daysAgo(last, now)) : null;
}
