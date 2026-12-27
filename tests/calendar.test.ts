import { describe, expect, it } from 'vitest';
import { dropDay, endBefore, eventsBetween, momentOf, resultsFor, unplanned, waiting } from '../src/logic/calendar';
import { summary, suggest } from '../src/logic/coach';
import { dateKey } from '../src/logic/dates';
import { coming, dayPlan } from '../src/logic/planner';
import { raceWeek } from '../src/logic/season';
import { emptyState, parseState, readState } from '../src/logic/store';
import type { MatchDay, State } from '../src/logic/types';

const now = new Date(2026, 0, 14, 9); // a Wednesday
const at = (day: number, h = 18) => new Date(2026, 0, day, h).toISOString();
const m = (date: string, more: Partial<MatchDay> = {}): MatchDay => ({ id: `${date}${more.sport ?? ''}`, profileId: 'p', date, sport: 'padel', big: false, ...more });
const state = (matches: MatchDay[], more: Partial<State> = {}): State => ({ ...emptyState(), activeId: 'p', profiles: [{ id: 'p', name: 'Sam', focus: ['padel', 'running'], level: 2, days: 2, fitDays: 3 }], matches, ...more });
const dates = (s: State, from = '2026-01-01', to = '2026-01-31') => eventsBetween(s, 'p', from, to).map((e) => e.date);
const weekly = m('2026-01-08', { repeat: {} });

describe('sporting calendar', () => {
  it('repeats weekly from the first date, also across a clock change', () => {
    expect(dates(state([weekly]))).toEqual(['2026-01-08', '2026-01-15', '2026-01-22', '2026-01-29']);
    expect(dates(state([weekly]), '2026-03-25', '2026-04-10')).toEqual(['2026-03-26', '2026-04-02', '2026-04-09']);
    expect(dates(state([{ ...weekly, repeat: { until: '2026-01-22', skip: ['2026-01-15'] } }]))).toEqual(['2026-01-08', '2026-01-22']);
  });
  it('lets a single game of the same sport or a main event replace the weekly one', () => {
    expect(eventsBetween(state([weekly, m('2026-01-15', { name: 'Final' })]), 'p', '2026-01-15', '2026-01-15').map((e) => e.name)).toEqual(['Final']);
    expect(dates(state([weekly, m('2026-01-15', { sport: 'golf' })]), '2026-01-15', '2026-01-15')).toHaveLength(2);
    expect(dates(state([weekly, m('2026-01-15', { sport: 'running', big: true })]), '2026-01-15', '2026-01-15')).toHaveLength(1);
  });
  it('skips one week, stops from a week on, and keeps other events', () => {
    const s = state([weekly, m('2026-01-20')]);
    const e = eventsBetween(s, 'p', '2026-01-22', '2026-01-22')[0];
    expect(dates({ ...s, ...dropDay(s, e) })).toEqual(['2026-01-08', '2026-01-15', '2026-01-20', '2026-01-29']);
    expect(dates({ ...s, ...endBefore(s, e) })).toEqual(['2026-01-08', '2026-01-15', '2026-01-20']);
    expect({ ...s, ...endBefore(s, eventsBetween(s, 'p', '2026-01-08', '2026-01-08')[0]) }.matches).toHaveLength(1);
  });
  it('finds the result in what was logged that day', () => {
    const s = state([weekly, m('2026-01-10', { sport: 'running', km: 10, target: 3300 })], {
      courts: [{ id: 'c', profileId: 'p', at: at(8), sport: 'padel', mins: 90, result: 'won' }, { id: 'other', profileId: 'p', at: at(9), sport: 'tennis', mins: 60 }, { id: 'wife', profileId: 'q', at: at(9), sport: 'tennis', mins: 60 }],
      runs: [{ id: 'warm', profileId: 'p', at: at(10, 7), secs: 600, km: 1.5 }, { id: 'race', profileId: 'p', at: at(10, 8), secs: 3250, km: 10.1 }],
    });
    const list = eventsBetween(s, 'p', '2026-01-01', '2026-01-14');
    const r = resultsFor(s, list);
    expect([...r.values()].map((x) => x.log.id)).toEqual(['c', 'race']);
    expect(unplanned(s, 'p', '2026-01-01', '2026-01-14', r).map((c) => c.id)).toEqual(['other']);
    expect(waiting(s, 'p', now)).toEqual([]);
    expect(waiting({ ...s, courts: [] }, 'p', now).map((e) => e.date)).toEqual(['2026-01-08']);
  });
  it('asks about today only after the game, and logs at the right moment', () => {
    const s = state([m('2026-01-14', { time: '18:00' })]);
    expect(waiting(s, 'p', now)).toEqual([]);
    expect(waiting(s, 'p', new Date(2026, 0, 14, 19, 30))).toHaveLength(1);
    expect(momentOf({ date: '2026-01-10', time: '07:30' }, now)).toBe(new Date(2026, 0, 10, 7, 30).toISOString());
    expect(momentOf({ date: '2026-01-14', time: '18:00' }, now)).toBe(now.toISOString());
  });
  it('gives weekly games the same rest around them as single ones', () => {
    expect(coming(state([weekly]), 'p', now)[0]).toMatchObject({ in: 1, sport: 'padel' });
    expect(dayPlan(state([{ ...weekly, date: '2026-01-07' }]), 'p', now)).toMatchObject({ matchIn: 0, lift: false });
    expect(suggest(state([{ ...weekly, date: '2026-01-07' }]), 'p', now)?.title).toBe('Padel today');
    expect(summary(state([weekly]), 'p', now)).toContain('Every week: padel on Thursday');
  });
  it('builds up to a race and makes its last days easier', () => {
    const far = state([m('2026-03-14', { sport: 'running', km: 10, big: true, target: 3300 })]);
    expect(raceWeek(far, 'p', now)?.long).toBeGreaterThan(0);
    expect(dayPlan(far, 'p', now).taper).toBeUndefined();
    const near = state([m('2026-01-18', { sport: 'running', km: 10, big: true })]);
    expect(dayPlan(near, 'p', now).taper).toEqual({ in: 4, sport: 'running' });
  });
});

describe('records already on the phone', () => {
  const old = { version: 1, activeId: 'p', profiles: [{ id: 'p', name: 'Sam', focus: ['tennis'], level: 2, days: 2, playDays: [1, 6] }, { id: 'q', name: 'Kim', focus: ['fitter'], level: 1, days: 2, playDays: [2] }],
    matches: [{ id: 'a', profileId: 'p', date: '2026-01-20', sport: 'padel', big: true }, { id: 'b', profileId: 'p', date: '2026-02-20', sport: 'running', big: true, name: 'Town run', km: 10 }] };
  it('keeps planned events and turns usual playing days into weekly games', () => {
    const got = readState(JSON.stringify(old))!;
    expect(got.dropped).toBe(0);
    expect(got.state.matches.slice(0, 2)).toEqual(old.matches);
    expect(got.state.matches.slice(2).map((x) => [x.sport, new Date(`${x.date}T12:00`).getDay(), !!x.repeat, x.date >= dateKey(new Date())])).toEqual([['tennis', 1, true, true], ['tennis', 6, true, true]]);
    expect(got.state.profiles.map((p) => p.playDays)).toEqual([undefined, [2]]);
    expect(parseState(JSON.stringify(got.state))!.matches).toEqual(got.state.matches);
  });
  it('leaves out only a damaged event', () => {
    const got = readState(JSON.stringify({ ...old, profiles: [{ ...old.profiles[0], playDays: undefined }], matches: [...old.matches, { ...old.matches[0], id: 'x', repeat: { skip: 'no' } }] }))!;
    expect(got.dropped).toBe(1);
    expect(got.state.matches.map((x) => x.id)).toEqual(['a', 'b']);
  });
});
