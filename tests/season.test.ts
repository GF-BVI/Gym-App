import { afterEach, describe, expect, it } from 'vitest';
import { exerciseById, setOwn, allExercises } from '../src/data/exercises';
import { workoutById } from '../src/data/rides';
import { totalSecs } from '../src/data/running';
import { fitById, nextFit, nextRide, suggest } from '../src/logic/coach';
import { forecast } from '../src/logic/events';
import { dayPlan } from '../src/logic/planner';
import { recentFive } from '../src/logic/runcoach';
import { daysOff, lighterWeek, longWeeks, raceWeek } from '../src/logic/season';
import { emptyState, parseState, readState } from '../src/logic/store';
import { nextTarget } from '../src/logic/trainer';
import { economy, goalHistory, months, outlook } from '../src/logic/trends';
import { plannedVolume } from '../src/logic/volume';
import { needsWarmUp, warmUpSets } from '../src/logic/warmup';
import type { ExerciseLog, PersonGoal, Profile, Run, Session, State } from '../src/logic/types';

const me: Profile = { id: 'p', name: 'T', focus: ['running'], level: 2, days: 2, fitDays: 4 };
const now = new Date(2026, 5, 3, 18); // a Wednesday
const day = (n: number, h = 8) => new Date(2026, 5, 3 + n, h).toISOString();
const key = (n: number) => { const d = new Date(2026, 5, 3 + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const base = (more: Partial<State> = {}): State => ({ ...emptyState(), profiles: [me], activeId: 'p', ...more });
const run = (n: number, km: number, more: Partial<Run> = {}): Run => ({ id: `r${n}-${km}`, profileId: 'p', at: day(n), km, secs: km * 360, effort: 4, ...more });
const race = (n: number, km: number, sport: 'running' | 'cycling' = 'running') => ({ id: 'm', profileId: 'p', date: key(n), sport, big: true, km });
const press = { exerciseId: 'chest-press-machine', sets: 3, min: 8, max: 12 };
const lift = (n: number, id: string, kg: number, reps: number): Session => ({ id: `s${n}${id}`, profileId: 'p', at: day(n), name: 'A', items: [{ ...press, exerciseId: id, log: [1, 2, 3].map(() => ({ kg, reps, done: true })) }] });

describe('after a break', () => {
  it('starts lighter, and lighter still after longer', () => {
    const at = (n: number) => nextTarget(base({ sessions: [lift(n, 'chest-press-machine', 50, 12)] }), 'p', press, now);
    expect(at(-7).kg).toBe(55);
    expect(at(-20).kg).toBe(55);
    expect(at(-21)).toMatchObject({ kg: 45, reps: 8 });
    expect(at(-60).kg).toBe(40);
    expect(at(-300).kg).toBe(35);
  });
  it('only counts time without any strength work', () => {
    const s = base({ sessions: [lift(-40, 'chest-press-machine', 50, 12), lift(-28, 'leg-curl', 30, 12), lift(-14, 'leg-curl', 30, 12), lift(-3, 'leg-curl', 30, 12)] });
    expect(daysOff(s, 'p', day(-40), now)).toBe(14);
    expect(nextTarget(s, 'p', press, now).kg).toBe(55);
    // The second workout after a break still remembers it.
    const back = base({ sessions: [lift(-60, 'chest-press-machine', 50, 12), lift(-1, 'leg-curl', 30, 12)] });
    expect(nextTarget(back, 'p', press, now).kg).toBe(40);
  });
  it('goes on normally from the first session back', () => {
    const s = base({ sessions: [lift(-60, 'chest-press-machine', 50, 12), lift(-3, 'chest-press-machine', 40, 12)] });
    expect(nextTarget(s, 'p', press, now).kg).toBe(45);
  });
  it('lowers published programs too, and keeps their reps', () => {
    const s = base({ sessions: [lift(-60, 'chest-press-machine', 50, 12)] });
    const item = { ...press, scheme: { reps: [10, 8, 6] } };
    const fresh = nextTarget({ ...s, sessions: [lift(-3, 'chest-press-machine', 50, 12)] }, 'p', item, now);
    const back = nextTarget(s, 'p', item, now);
    expect(back.each!.map((x) => x.reps)).toEqual([10, 8, 6]);
    back.each!.forEach((x, i) => expect(x.kg).toBeLessThan(fresh.each![i].kg));
  });
  it('asks for fewer reps without weights, and never more weight than before', () => {
    expect(nextTarget(base({ sessions: [lift(-60, 'pushup', 0, 20)] }), 'p', { ...press, exerciseId: 'pushup', max: 20 }, now).reps).toBe(16);
    expect(nextTarget(base({ sessions: [lift(-60, 'chest-press-machine', 3, 12)] }), 'p', press, now).kg).toBeLessThanOrEqual(3);
  });
});

describe('current form', () => {
  const fast = run(-1500, 5, { secs: 1200 });
  it('uses the last three months, not the best ever', () => {
    const s = base({ runs: [fast, run(-10, 5, { secs: 1800 }), run(-5, 5, { secs: 1900 })] });
    expect(recentFive(s, 'p', now)).toMatchObject({ secs: 1800, old: false });
    expect(Math.round(forecast(s, 'p', 10, now)!.secs)).toBe(Math.round(1800 * 2 ** 1.07));
  });
  it('says so when there is only an old result', () => expect(forecast(base({ runs: [fast] }), 'p', 10, now)).toMatchObject({ old: true }));
  it('prefers a fresh 5 km to an old test', () => {
    const s = base({ runs: [run(-5, 5, { secs: 1800 })], tests: [{ id: 't', profileId: 'p', at: day(-400), kind: 'run12', value: 3200 }] });
    expect(forecast(s, 'p', 10, now)).toMatchObject({ from: 'five', old: false });
  });
});

describe('the way to an event', () => {
  /** Follows every suggestion from today until the day before the event. */
  const live = (s: State, days: number, easyKm = 6) => {
    const log: { d: number; id: string; size: number }[] = [];
    for (let d = 0; d < days; d++) {
      const t = new Date(2026, 5, 3 + d, 9);
      const g = suggest(s, 'p', t);
      if (g?.kind === 'run') {
        const f = nextFit(s, 'p', t);
        const km = f.id.startsWith('long-') ? Number(f.id.slice(5)) / 10 : easyKm;
        s = { ...s, runs: [...s.runs, { id: `x${d}`, profileId: 'p', at: t.toISOString(), secs: km * 360, km, effort: f.easy ? 3 : 7, workoutId: f.id }] };
        log.push({ d, id: f.id, size: km });
      } else if (g?.kind === 'strength') s = { ...s, sessions: [...s.sessions, { ...lift(d, 'leg-curl', 30, 12), at: t.toISOString(), mins: 40, effort: 5 }] };
      else if (g?.kind === 'ride') {
        const w = nextRide(s, 'p', t);
        s = { ...s, rides: [...s.rides, { id: `y${d}`, profileId: 'p', at: t.toISOString(), secs: totalSecs(w.steps), workoutId: w.id, effort: 4 }] };
        log.push({ d, id: w.id, size: totalSecs(w.steps) / 60 });
      }
    }
    return log;
  };
  const start = [-3, -5, -10, -12, -17, -19, -24].map((n) => run(n, 8));

  it('builds the long run week by week for a half marathon', () => {
    const log = live(base({ equipment: [], runs: start, matches: [race(98, 21.1)] }), 97);
    const longs = log.filter((x) => x.id.startsWith('long-'));
    expect(longs.length).toBeGreaterThan(9);
    let top = 8;
    for (const l of longs) { expect(l.size, `day ${l.d}`).toBeLessThanOrEqual(top * 1.1 + 1e-6); top = Math.max(top, l.size); }
    expect(top).toBeGreaterThanOrEqual(17);
    // At most one long run and one hard session a week, and never on days in a row.
    const hard = log.filter((x) => !['z2-run', 'endurance'].includes(x.id)).map((x) => x.d);
    hard.forEach((d, i) => i && expect(d - hard[i - 1]).toBeGreaterThan(1));
    const weekOf = (d: number) => Math.floor((d + 2) / 7);
    for (let w = 0; w < 14; w++) expect(hard.filter((d) => weekOf(d) === w).length).toBeLessThanOrEqual(2);
    // Nothing hard in the last two days.
    expect(hard.every((d) => d < 96)).toBe(true);
  });
  it('gives different weeks far from the event and close to it', () => {
    const ids = (left: number) => live(base({ equipment: [], runs: start, matches: [race(left, 21.1)] }), 14).map((x) => x.id).join();
    expect(live(base({ runs: start, matches: [race(98, 21.1)] }), 97).filter((x) => x.size !== 6 && !x.id.startsWith('long-')).every((x) => x.id === 'endurance')).toBe(true);
    expect(new Set([ids(112), ids(56), ids(21)]).size).toBe(3);
  });
  it('makes long rides grow for a ride event', () => {
    const s = base({ profiles: [{ ...me, focus: ['cycling'] }], matches: [race(84, 100, 'cycling')] });
    const longs = live(s, 80).filter((x) => x.id.startsWith('long-'));
    expect(longs.length).toBeGreaterThan(6);
    expect(Math.max(...longs.map((x) => x.size))).toBeGreaterThan(90);
    expect(Math.max(...longs.map((x) => x.size))).toBeLessThanOrEqual(180);
    expect(totalSecs(workoutById('long-90')!.steps)).toBe(5400);
  });
  it('lets a chosen running plan lead', () => {
    const s = base({ equipment: [], runPlans: { p: '10k' }, matches: [race(70, 10)] });
    const g = suggest({ ...s, sessions: [lift(0, 'leg-curl', 30, 12)].map((x) => ({ ...x, at: day(-1) })) }, 'p', now);
    expect(g).toMatchObject({ kind: 'run', href: '#run' });
  });
  it('keeps hard running from beginners who cannot run 5 km', () => {
    const s = base({ equipment: [], profiles: [{ ...me, level: 1 }], runs: [run(-6, 3)], matches: [race(60, 5)] });
    expect(live(s, 21, 3).every((x) => x.id === 'z2-run' || x.id.startsWith('long-'))).toBe(true);
  });
  it('never plans a run over three hours, or anything negative', () => {
    for (const km of [5, 10, 21.1, 42.2, 100]) for (const left of [1, 8, 15, 40, 120, 400]) {
      const s = base({ runs: start, matches: [race(left, km)] });
      for (const w of longWeeks(s, 'p', race(left, km), now)) { expect(w.size).toBeGreaterThan(0); expect(w.size * 480).toBeLessThanOrEqual(3 * 3600 + 1); }
      expect(raceWeek(s, 'p', now)!.hard).toBeLessThanOrEqual(1);
    }
  });
  it('halves the long run in the taper and drops it in race week', () => {
    const at = (left: number) => raceWeek(base({ runs: [run(-7, 20)], matches: [race(left, 42.2)] }), 'p', now)!.long;
    expect([at(16), at(10), at(7)]).toEqual([22, 11, null]);
  });
  it('keeps two easy weeks after a long race', () => {
    const at = (n: number) => dayPlan(base({ matches: [race(-n, 21.1)] }), 'p', now).gentle;
    expect([at(4), at(14), at(15)]).toEqual([true, true, false]);
  });
  it('opens a long run from its id', () => expect(fitById(base(), 'p', 'long-125')).toMatchObject({ name: 'Long run, 12.5 km' }));
});

describe('lighter weeks', () => {
  const weeks = (n: number) => Array.from({ length: n }, (_, w) => [0, 1, 2, 3, 4].map((k) => run(-3 - 7 * w - k, 6 + k / 10))).flat();
  it('comes every fourth week before an event', () => {
    const at = (left: number) => lighterWeek(base({ runs: weeks(4), matches: [race(left, 21.1)] }), 'p', now);
    expect([40, 47, 54, 61, 68].map(at)).toEqual([true, false, false, false, true]);
    expect(lighterWeek(base({ runs: weeks(4) }), 'p', now)).toBe(false);
  });
  it('keeps runs easy and leaves strength to its own setting', () => {
    const p = dayPlan(base({ runs: weeks(4), matches: [race(40, 21.1)] }), 'p', now);
    expect(p).toMatchObject({ light: true, gentle: true, low: false, lift: true });
    expect(p.ease).toBeUndefined();
  });
  it('steps back for a plan the person chose', () => {
    const s = base({ runs: weeks(4), matches: [race(40, 21.1)] });
    expect(raceWeek(s, 'p', now)).not.toBeNull();
    expect(raceWeek({ ...s, runPlans: { p: '10k12' } }, 'p', now)).toBeNull();
    const ride = { ...s, matches: [race(40, 80, 'cycling')] };
    expect(raceWeek(ride, 'p', now)).not.toBeNull();
    expect(raceWeek({ ...ride, ridePlans: { p: { id: 'feel', at: day(-1), rides: 2, round: 1 } } }, 'p', now)).toBeNull();
  });
  it('is never suggested to someone who hardly trained', () => expect(lighterWeek(base({ matches: [race(40, 21.1)] }), 'p', now)).toBe(false));
});

describe('trends', () => {
  const goal = (more: Partial<PersonGoal>): PersonGoal => ({ id: 'g', profileId: 'p', at: day(-100), kind: 'five', target: 1500, ...more });
  const better = [-70, -56, -42, -28, -14, 0].map((n, i) => run(n, 5, { effort: 8, secs: 1800 - i * 20 }));
  it('carries progress forward', () => {
    const o = outlook(base({ runs: better }), 'p', goal({}), now);
    expect(o.is).toBe('moving');
    if (o.is === 'moving') { expect(o.days).toBeGreaterThan(120); expect(o.days).toBeLessThan(160); }
  });
  it('compares with the chosen date', () => {
    expect(outlook(base({ runs: better }), 'p', goal({ by: key(30) }), now)).toMatchObject({ onTime: false });
    expect(outlook(base({ runs: better }), 'p', goal({ by: key(200) }), now)).toMatchObject({ onTime: true });
  });
  it('does not invent a trend', () => {
    expect(outlook(base({ runs: better.slice(-2) }), 'p', goal({}), now).is).toBe('few');
    expect(outlook(base({ runs: [...better].map((r, i) => ({ ...r, secs: 1700 + i * 20 })) }), 'p', goal({}), now).is).toBe('flat');
  });
  it('reads history for every kind of goal', () => {
    for (const kind of ['distance', 'five', 'ten', 'court', 'firstserve', 'unforced', 'greens', 'serve', 'carry', 'longjump', 'handicap', 'ftp', 'pullup', 'pushup', 'plank', 'bench', 'squat', 'deadlift'] as const)
      expect(Array.isArray(goalHistory(base({ runs: better, sessions: [lift(-3, 'bench-press', 50, 5)] }), 'p', kind))).toBe(true);
  });
  it('sees more metres for each heartbeat', () => {
    const hr = (n: number, secs: number) => run(n, 6, { secs, hr: 145 });
    const e = economy(base({ runs: [hr(-60, 2400), hr(-50, 2400), hr(-10, 2200), hr(-5, 2200), run(-4, 6, { hr: 170, type: 'sprint' })] }), 'p', 'run', now);
    expect(e.points.length).toBe(4);
    expect(e.change).toBeCloseTo(2400 / 2200 - 1, 5);
  });
  it('compares the month with the same days of the last one', () => {
    const m = months(base({ runs: [run(0, 5), run(-32, 7), run(-20, 9)] }), 'p', now);
    expect([m.now.km, m.before.km, m.past[0].km]).toEqual([5, 7, 16]);
    // The last day of March against a shorter February.
    const end = months(base({ runs: [{ ...run(0, 5), at: new Date(2026, 1, 28, 9).toISOString() }] }), 'p', new Date(2026, 2, 31, 12));
    expect(end.before.km).toBe(5);
  });
});

describe('warm-up sets', () => {
  const log = (id: string, kg: number): ExerciseLog => ({ exerciseId: id, sets: 1, min: 8, max: 12, log: [{ kg, reps: 8, done: false }] });
  it('climb and stay below the working weight', () => {
    expect(warmUpSets(base(), exerciseById.get('chest-press-machine')!, 50, 8)).toEqual([{ kg: 25, reps: 8 }, { kg: 35, reps: 5 }]);
    expect(warmUpSets(base(), exerciseById.get('back-squat')!, 100, 4).length).toBe(3);
    expect(warmUpSets(base(), exerciseById.get('chest-press-machine')!, 10, 8)).toEqual([]);
  });
  it('come before the first leg lift and the first upper body lift only', () =>
    expect([...needsWarmUp([log('pushup', 0), log('back-squat', 80), log('bench-press', 60), log('barbell-rdl', 60), log('db-row', 20)])]).toEqual(['back-squat', 'bench-press']));
});

describe('own exercises', () => {
  const mine = { id: 'own-1', name: 'Sled push', main: 'Quads', helpers: ['Glutes'], load: 'machine' as const };
  afterEach(() => setOwn([]));
  it('count towards the right muscles', () => {
    setOwn([mine]);
    expect(plannedVolume([{ items: [{ exerciseId: 'own-1', sets: 4, min: 8, max: 12 }] }])).toMatchObject({ quads: 4, glutes: 2 });
  });
  it('leave the lists but keep their name when removed', () => {
    setOwn([{ ...mine, gone: true }]);
    expect(allExercises().some((e) => e.id === 'own-1')).toBe(false);
    expect(exerciseById.get('own-1')?.name).toBe('Sled push');
  });
  it('survive a save, with a workout in progress', () => {
    const draft = { ...lift(0, 'own-1', 20, 10) };
    const s = base({ ownExercises: [mine], drafts: { p: draft } });
    const r = readState(JSON.stringify(s))!;
    expect(r.dropped).toBe(0);
    expect(r.state.drafts.p.items[0].exerciseId).toBe('own-1');
    expect(readState(JSON.stringify({ ...s, ownExercises: [] }))!.dropped).toBe(1);
  });
  it('are optional in older data', () => { const { ownExercises: _, ...old } = base(); expect(parseState(JSON.stringify(old))!.ownExercises).toEqual([]); });
});
