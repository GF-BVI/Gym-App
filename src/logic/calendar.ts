import { dateKey, daysTo, dayStart, plusDays } from './dates';
import { isRace } from './events';
import { FOCUS } from './goals';
import { tidy } from './strength';
import type { Court, MatchDay, Ride, Run, State } from './types';

/** What to call an event when it has no name. */
export const eventName = (m: Pick<MatchDay, 'name' | 'sport' | 'km'>) =>
  m.name || (isRace(m.sport) ? (m.km ? `${tidy(m.km)} km ${m.sport === 'running' ? 'race' : 'ride'}` : m.sport === 'running' ? 'Running race' : 'Cycling event') : FOCUS[m.sport].name);

/** One day of a planned match, race or ride. A weekly one gives an event for each week. */
export interface CalendarEvent extends MatchDay { /** Differs for every week of a weekly event. */ key: string; weekly: boolean }

/**
 * Everything planned between two dates, both included, in order of time. A single event of the same
 * sport takes the place of a weekly one on that day, and a main event takes the place of all weekly ones.
 */
export function eventsBetween(state: State, profileId: string, from: string, to: string): CalendarEvent[] {
  const mine = state.matches.filter((m) => m.profileId === profileId);
  const once = mine.filter((m) => !m.repeat && m.date >= from && m.date <= to);
  const weekly = mine.flatMap((m) => {
    if (!m.repeat) return [];
    const out: MatchDay[] = [];
    const end = m.repeat.until && m.repeat.until < to ? m.repeat.until : to;
    const ahead = Math.max(0, Math.ceil(daysTo(from, dayStart(m.date)) / 7));
    for (let d = plusDays(m.date, ahead * 7); d <= end; d = plusDays(d, 7))
      if (!m.repeat.skip?.includes(d) && !once.some((o) => o.date === d && (o.big || o.sport === m.sport))) out.push({ ...m, date: d });
    return out;
  });
  return [...once, ...weekly].map((m) => ({ ...m, key: `${m.id} ${m.date}`, weekly: !!m.repeat }))
    .sort((a, b) => a.date.localeCompare(b.date) || Number(b.big) - Number(a.big) || (a.time ?? '99').localeCompare(b.time ?? '99'));
}

export type Result = { kind: 'court'; log: Court } | { kind: 'run'; log: Run } | { kind: 'ride'; log: Ride };

/**
 * What was logged for each event, by its key. The logs themselves stay the only record, so a match logged
 * anywhere in the app shows up here. A race takes the run of that day that is closest to its distance.
 */
export function resultsFor(state: State, events: CalendarEvent[]): Map<string, Result> {
  const out = new Map<string, Result>();
  const used = new Set<string>();
  for (const e of events) {
    const free = <T extends { id: string; profileId: string; at: string }>(l: T[]) =>
      l.filter((r) => r.profileId === e.profileId && !used.has(r.id) && dateKey(new Date(r.at)) === e.date).sort((a, b) => a.at.localeCompare(b.at));
    const hit: Result | undefined = e.sport === 'running'
      ? free(state.runs).sort((a, b) => (e.km ? Math.abs((a.km ?? 0) - e.km) - Math.abs((b.km ?? 0) - e.km) : (b.km ?? 0) - (a.km ?? 0))).map((log) => ({ kind: 'run' as const, log }))[0]
      : e.sport === 'cycling' ? free(state.rides).sort((a, b) => b.secs - a.secs).map((log) => ({ kind: 'ride' as const, log }))[0]
      : free(state.courts.filter((c) => c.sport === e.sport)).map((log) => ({ kind: 'court' as const, log }))[0];
    if (hit) { used.add(hit.log.id); out.set(e.key, hit); }
  }
  return out;
}

/** Games of the period that were logged without being planned. */
export function unplanned(state: State, profileId: string, from: string, to: string, results: Map<string, Result>): Court[] {
  const known = new Set([...results.values()].map((r) => r.log.id));
  return state.courts.filter((c) => { const d = dateKey(new Date(c.at)); return c.profileId === profileId && d >= from && d <= to && !known.has(c.id); });
}

/** Past events of the last days without a result, newest first. Today counts an hour after the start. */
export function waiting(state: State, profileId: string, now = new Date(), days = 7): CalendarEvent[] {
  const today = dateKey(now);
  const list = eventsBetween(state, profileId, plusDays(today, -days), today);
  const done = resultsFor(state, list);
  const over = (e: CalendarEvent) => {
    if (e.date < today) return true;
    if (!e.time) return false;
    const [h, m] = e.time.split(':').map(Number);
    return now.getHours() * 60 + now.getMinutes() >= h * 60 + m + 60;
  };
  return list.filter((e) => over(e) && !done.has(e.key)).reverse();
}

/** The moment to log for an event: its start time or midday, and never later than now. */
export function momentOf(e: Pick<MatchDay, 'date' | 'time'>, now = new Date()): string {
  const at = dayStart(e.date);
  const [h, m] = (e.time ?? '12:00').split(':').map(Number);
  at.setHours(h, m);
  return (at > now ? now : at).toISOString();
}

const change = (state: State, id: string, f: (m: MatchDay) => MatchDay[]): Partial<State> => ({ matches: state.matches.flatMap((m) => (m.id === id ? f(m) : [m])) });
/** Takes one day out: the event itself, or one week of a weekly one. */
export const dropDay = (state: State, e: CalendarEvent) =>
  change(state, e.id, (m) => (m.repeat ? [{ ...m, repeat: { ...m.repeat, skip: [...(m.repeat.skip ?? []), e.date] } }] : []));
/** Ends a weekly event before this day. The weeks before it stay in the calendar. */
export const endBefore = (state: State, e: CalendarEvent) =>
  change(state, e.id, (m) => (e.date <= m.date ? [] : [{ ...m, repeat: { ...m.repeat, until: plusDays(e.date, -1) } }]));
