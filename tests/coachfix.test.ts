import { afterEach, describe, expect, it } from 'vitest';
import { exerciseById, setOwn } from '../src/data/exercises';
import { nextFit, nextRide, suggest } from '../src/logic/coach';
import { forecast } from '../src/logic/events';
import { fitTo, matchExercise, readProgram } from '../src/logic/importer';
import { pacesFor } from '../src/logic/runplan';
import { comingBack } from '../src/logic/season';
import { emptyState } from '../src/logic/store';
import { buildProgram, nextDay, ownedSet } from '../src/logic/trainer';
import { outlook } from '../src/logic/trends';
import type { Focus, Profile, Run, State } from '../src/logic/types';

const now = new Date(2026, 2, 2, 9); // a Monday
const on = (n: number) => { const d = new Date(now); d.setDate(d.getDate() + n); return d; };
const at = (n: number) => on(n).toISOString();
const me: Profile = { id: 'p', name: 'T', focus: ['running'], level: 2, days: 3, fitDays: 3 };
const base = (more: Partial<State> = {}): State => ({ ...emptyState(), profiles: [me], activeId: 'p', ...more });
const run = (n: number, more: Partial<Run> = {}): Run => ({ id: `r${n}`, profileId: 'p', at: at(n), km: 5, secs: 1500, effort: 9, ...more });
const easy = Array.from({ length: 12 }, (_, i) => run(-3 - i * 7, { km: 6, secs: 6 * 390, effort: 3, workoutId: 'z2-run' }));
const ten = (s: State) => forecast(s, 'p', 10, now);

describe('form and easy runs', () => {
  const race = run(-100);
  it('keeps the older result when only easy runs followed', () => {
    expect(ten(base({ runs: [race, ...easy] }))).toMatchObject({ secs: ten(base({ runs: [race] }))!.secs, old: true, easy: false });
    expect(pacesFor(base({ runs: [race, ...easy] }), 'p', now)).toEqual(pacesFor(base({ runs: [race] }), 'p', now));
  });
  it('does the same for an older 12-minute test, unrated runs and hard repeats', () => {
    const tests = [{ id: 't', profileId: 'p', at: at(-100), kind: 'run12' as const, value: 2600 }];
    expect(ten(base({ tests, runs: easy }))).toMatchObject({ from: 'test', old: true });
    expect(ten(base({ runs: [race, run(-4, { secs: 1950, effort: undefined })] }))).toMatchObject({ old: true });
    expect(ten(base({ runs: [race, run(-4, { secs: 1950, effort: 9, workoutId: 'laps-400' })] }))).toMatchObject({ old: true });
  });
  it('accepts a slower all-out run or event', () => {
    expect(ten(base({ runs: [race, run(-4, { secs: 1700 })] }))).toMatchObject({ old: false, secs: 1700 * 2 ** 1.07 });
    const matches = [{ id: 'm', profileId: 'p', date: '2026-02-26', sport: 'running' as const, big: false, km: 5 }];
    expect(ten(base({ matches, runs: [race, run(-4, { secs: 1700, effort: undefined })] }))).toMatchObject({ old: false });
  });
  it('lets a faster easy run count, and says when it knows easy runs only', () => {
    expect(ten(base({ runs: [race, run(-4, { secs: 1400, effort: 4 })] }))).toMatchObject({ old: false, secs: 1400 * 2 ** 1.07 });
    expect(ten(base({ runs: easy }))).toMatchObject({ easy: true });
    expect(ten(base({ runs: [run(-500, { secs: 1200 }), ...easy] }))).toMatchObject({ easy: true });
    expect(ten(base())).toBeNull();
  });
  it('gives no verdict on a time goal from easy runs', () => {
    expect(outlook(base({ runs: easy }), 'p', { id: 'g', profileId: 'p', at: at(-90), kind: 'five', target: 1440 }, now).is).toBe('few');
  });
});

describe('back from a break', () => {
  const before = (gap: number) => ['z2-run', 'laps-400', 'z2-run'].map((workoutId, i) => run(-gap - (2 - i) * 3, { workoutId, effort: 4 }));
  const rides = (gap: number) => ['endurance', 'vo2', 'endurance'].map((workoutId, i) => ({ id: `q${i}`, profileId: 'p', at: at(-gap - (2 - i) * 3), secs: 2400, workoutId }));
  it('starts with easy runs and rides', () => {
    for (const gap of [21, 45, 120]) {
      const s = base({ runs: before(gap), rides: rides(gap) });
      expect(nextFit(s, 'p', now).id).toBe('z2-run');
      expect(nextRide(s, 'p', now).id).toBe('endurance');
    }
    expect(nextFit(base({ runs: before(10) }), 'p', now).easy).toBeFalsy();
  });
  it('brings hard ones back after three or six easy sessions', () => {
    const back = (gap: number, n: number) => comingBack(base({ runs: [...before(gap + n * 2), ...Array.from({ length: n }, (_, i) => run(-1 - i * 2, { workoutId: 'z2-run' }))] }), 'p', now);
    expect([back(30, 0)?.left, back(30, 1)?.left, back(30, 2)?.left, back(30, 3)]).toEqual([3, 2, 1, null]);
    expect([back(60, 5)?.left, back(60, 6)]).toEqual([1, null]);
    expect(comingBack(base(), 'p', now)).toBeNull();
  });
  it('knows that tennis keeps someone fit, and golf does not', () => {
    const court = (sport: 'tennis' | 'golf') => base({ runs: before(40), courts: [-30, -20, -10, -2].map((n) => ({ id: `c${n}`, profileId: 'p', at: at(n), sport, mins: 60, effort: 5 })) });
    expect(comingBack(court('tennis'), 'p', now)).toBeNull();
    expect(comingBack(court('golf'), 'p', now)).not.toBeNull();
  });
});

describe('days between strength workouts', () => {
  const mains = (ids: string[]) => new Set(ids.map((id) => exerciseById.get(id)!).filter((e) => e.pattern !== 'core' && e.pattern !== 'cardio').map((e) => e.muscles[0]));
  /** Follows every suggestion for twelve weeks. */
  const live = (focus: Focus[], days: 2 | 3 | 4, fitDays: number, big: boolean) => {
    const p: Profile = { ...me, focus, days, fitDays: fitDays as Profile['fitDays'] };
    let s = base({ profiles: [p], matches: big ? [{ id: 'm', profileId: 'p', date: '2026-06-20', sport: 'running', big: true, km: 21.1 }] : [] });
    s = { ...s, programs: { p: buildProgram(p, ownedSet(s), s) } };
    let streak = 0, longest = 0, shared = 0, lifts = 0, longs = 0, cardio = 0;
    let last = new Set<string>();
    for (let d = 0; d < 84; d++) {
      const g = suggest(s, 'p', on(d));
      if (g?.kind === 'strength') {
        const day = nextDay(s, 'p')!;
        const m = mains(day.items.map((i) => i.exerciseId));
        if (streak) shared = Math.max(shared, [...m].filter((x) => last.has(x)).length);
        last = m; lifts++; longest = Math.max(longest, ++streak);
        s = { ...s, sessions: [...s.sessions, { id: `s${d}`, profileId: 'p', at: at(d), name: '', dayId: day.id, mins: 50, effort: 6, items: day.items.map((i) => ({ ...i, log: [] })) }] };
        continue;
      }
      streak = 0;
      if (g?.kind === 'run') {
        const f = nextFit(s, 'p', on(d));
        const km = f.id.startsWith('long-') ? Number(f.id.slice(5)) / 10 : 6;
        if (f.id.startsWith('long-')) longs++;
        cardio++;
        s = { ...s, runs: [...s.runs, run(d, { km, secs: km * 380, workoutId: f.id, effort: 4 })] };
      } else if (g?.kind === 'ride') { cardio++; s = { ...s, rides: [...s.rides, { id: `y${d}`, profileId: 'p', at: at(d), secs: 2400, workoutId: nextRide(s, 'p', on(d)).id, effort: 4 }] }; }
    }
    return { longest, shared, lifts, longs, cardio };
  };
  it('never bunches up, and still fits nearly everything in', () => {
    for (const big of [false, true]) for (const focus of [['running'], ['muscle'], ['tennis', 'muscle'], ['fitter']] as Focus[][]) for (const days of [2, 3, 4] as const) for (const fit of [2, 3]) {
      const r = live(focus, days, fit, big);
      const label = JSON.stringify({ big, focus, days, fit, r });
      expect(r.longest, label).toBeLessThanOrEqual(2);
      expect(r.shared, label).toBeLessThan(2);
      // Four full-body days with a day off after each fit three and a half times a week at most.
      const most = days === 4 && focus.includes('tennis') ? 3.5 : days;
      expect(r.lifts, label).toBeGreaterThanOrEqual(12 * most * 0.85);
      expect(r.cardio, label).toBeGreaterThanOrEqual(12 * fit * 0.85);
      if (big) expect(r.longs, label).toBeGreaterThanOrEqual(10);
    }
  }, 30000);
});

describe('own exercises in an imported program', () => {
  afterEach(() => setOwn([]));
  it('are found by name', () => {
    expect(matchExercise('Zercher sled march')).toBeNull();
    setOwn([{ id: 'own-1', name: 'Zercher sled march', main: 'Quads', helpers: [], load: 'machine' }]);
    expect(matchExercise('zercher sled march')).toEqual({ id: 'own-1', close: false });
    expect(readProgram('Day 1\nZercher sled march 3 x 10\nGoblet squat 3 x 10').days[0].items.map((i) => i.exerciseId)).toContain('own-1');
    expect(fitTo('own-1', new Set(), 1)).toBe('own-1');
  });
});
