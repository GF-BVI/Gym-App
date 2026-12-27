import { TEST_EVERY_DAYS } from '../data/tests';
import { isRace, taperDays } from './events';
import { lighterWeek } from './season';
import type { Check, Court, EventSport, MatchDay, Profile, Sport, State } from './types';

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

export interface Coming { in: number; sport: EventSport; big: boolean; km?: number }

/** Planned matches and usual playing days, soonest first. */
export function coming(state: State, profileId: string, now = new Date(), days = 7): Coming[] {
  const p = state.profiles.find((x) => x.id === profileId);
  const planned = state.matches.filter((m) => m.profileId === profileId).map((m: MatchDay) => ({ in: daysTo(m.date, now), sport: m.sport, big: m.big, ...(m.km ? { km: m.km } : {}) }))
    .filter((m) => m.in >= 0 && m.in <= days);
  const sport = p && sportsOf(p)[0];
  const usual: Coming[] = sport && p.playDays?.length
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
  sport?: EventSport;
  /** Yesterday's hard match, or a race in the last days. */
  after?: { sport: EventSport; days: number };
  /** The run or ride event that sessions are shortened for. */
  taper?: { in: number; sport: EventSport };
  /** Only easy runs and rides today. */
  gentle: boolean;
  /** Tired, in pain, or the day before something. */
  low: boolean;
  /** Every fourth week, to recover. */
  light: boolean;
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
  const match = state.courts.filter((c) => c.profileId === profileId && daysAgo(c.at, now) === 1).find(hardMatch);
  // A main race needs three easy days, any other one day.
  const race = state.matches.filter((m) => m.profileId === profileId && isRace(m.sport)).map((m) => ({ ...m, ago: -daysTo(m.date, now) })).filter((m) => m.ago >= 1 && m.ago <= (m.big ? 3 : 1)).sort((a, b) => a.ago - b.ago)[0];
  const after = match ? { sport: match.sport, days: 1 } : race && { sport: race.sport, days: race.ago };
  const busy = (d: number) => next.some((m) => m.in === d);
  const free = [0, 1, 2, 3, 4, 5, 6].filter((d) => !busy(d) && !busy(d + 1)).length;
  const eve = matchIn === 1;
  const squeeze = eve && !next.some((m) => m.in === 1 && m.big) && free < (profile?.days ?? 0);
  const big = next.find((m) => m.big && m.in <= taperDays(m));
  const tired = check?.pain ? `You reported pain (${check.pain.toLowerCase()}). Skip anything that hurts.`
    : poorCheck(check) ? 'Your morning check was low.'
    : after ? (isRace(after.sport) ? `You raced ${after.days === 1 ? 'yesterday' : `${after.days} days ago`}.` : 'You had a hard match yesterday.')
    : squeeze ? 'You play tomorrow.' : undefined;
  // Two easier weeks after a half marathon or longer, our own choice.
  const recover = !big && state.matches.some((m) => m.profileId === profileId && m.sport === 'running' && (m.km ?? 0) >= 21 && daysTo(m.date, now) < 0 && daysTo(m.date, now) >= -14);
  const light = !big && !recover && lighterWeek(state, profileId, now);
  const ease = tired ?? (big ? `Your main event is ${big.in === 0 ? 'today' : big.in === 1 ? 'tomorrow' : `in ${big.in} days`}.` : recover ? 'You ran a long race in the last two weeks, so everything stays easy.' : light ? 'This is a lighter week, to recover from the ones before.' : undefined);
  const taper = big && isRace(big.sport) ? { in: big.in, sport: big.sport } : undefined;
  // Before a race the sessions get shorter but keep some speed, until the last two days.
  const low = !!tired || eve || (taper ? taper.in < 3 : false);
  const gentle = low || light || recover || (!taper && !!big);
  return { matchIn, sport: first?.sport, after, ease, taper, low, light, gentle, lift: matchIn !== 0 && (!eve || squeeze) && !(taper && taper.in < 3) };
}

/** Why there is no strength work today. */
export const playWords = (p: DayPlan) => (p.sport && isRace(p.sport) ? 'Your event is ' : 'You play ') + (p.matchIn === 0 ? 'today' : p.matchIn === 1 ? 'tomorrow' : `in ${p.matchIn} days`);

/** Days until the next test day. Null when nothing has been tested yet. */
export function testDueIn(state: State, profileId: string, now = new Date()): number | null {
  const last = state.tests.filter((t) => t.profileId === profileId && t.kind !== 'run12').map((t) => t.at).sort().at(-1);
  return last ? Math.max(0, TEST_EVERY_DAYS - daysAgo(last, now)) : null;
}
