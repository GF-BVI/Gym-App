import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ANIMATIONS, type Anim } from '../src/data/animations';
import { canDo, EXERCISES, exerciseById } from '../src/data/exercises';
import { bmi, bmiClass, compare, navyBodyFat, waistClass } from '../src/data/benchmarks';
import { EQUIPMENT } from '../src/data/equipment';
import { knownGym, recognise } from '../src/logic/equipment';
import { currentFor, goalsFor, progress } from '../src/logic/goals';
import { planById, planFor, RUN_PLANS, totalSecs } from '../src/data/running';
import { courtDetails, sportParts, WARMUPS } from '../src/data/sports';
import { fitSessions } from '../src/data/fitness';
import { activities, nextFit, nextRide, suggest, summary, weekDone, weeklyLoad, zoneMinutes } from '../src/logic/coach';
import { heartRange, maxHeart } from '../src/logic/heart';
import { coming, dayPlan, testDueIn } from '../src/logic/planner';
import { WORKOUTS } from '../src/data/rides';
import { ftpFrom20, levelFor, zones } from '../src/logic/power';
import { emptyState, parseState } from '../src/logic/store';
import { bestSet, estimate1Rm, maxHistory, sessionVolume } from '../src/logic/strength';
import { buildProgram, nextDay, nextTarget, ownedSet, sportSlots, startSession, styleOf } from '../src/logic/trainer';
import { barLoads, ownLoads } from '../src/logic/weights';
import type { PersonGoal, Profile, SetLog, State } from '../src/logic/types';

// The fixtures are from January 2026. Without this they would count as a long break from training.
beforeAll(() => { vi.useFakeTimers({ now: new Date(2026, 0, 5, 12), toFake: ['Date'] }); });
afterAll(() => { vi.useRealTimers(); });

const profile: Profile = { id: 'p', name: 'Test', focus: ['muscle'], level: 2, days: 3 };
const item = { exerciseId: 'db-bench', sets: 3, min: 8, max: 12 };
const set = (kg: number, reps: number, effort?: number): SetLog => ({ kg, reps, effort, done: true });
const withSets = (log: SetLog[], it = item): State => ({
  ...emptyState(), profiles: [profile],
  sessions: [{ id: 's', profileId: 'p', at: '2026-01-01T10:00:00Z', name: 'A', items: [{ ...it, log }] }],
});

describe('library', () => {
  it('has unique ids and usable content', () => {
    expect(exerciseById.size).toBe(EXERCISES.length);
    for (const e of EXERCISES) expect(e.cues.length).toBe(3);
    for (const id of [0, 1, 2, 3].flatMap((d) => sportParts(['golf', 'tennis', 'padel'], d, 3, { run: true, ride: true })).flatMap((p) => p.pick)) expect(exerciseById.has(id), id).toBe(true);
  });
  it('keeps every limb reachable in both poses', () => {
    for (const [id, anim] of Object.entries(ANIMATIONS) as [string, Anim][])
      for (const p of [anim.a, anim.b]) {
        const d = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1]);
        const s = anim.front ? [p.sh[0] + 9, p.sh[1] + 2] : p.sh;
        const h = anim.front ? [p.hip[0] + 5, p.hip[1]] : p.hip;
        for (const hand of [p.hand, p.hand2]) if (hand) expect(d(s, hand), `${id} arm`).toBeLessThan(37);
        for (const foot of [p.foot, p.foot2]) if (foot) expect(d(h, foot), `${id} leg`).toBeLessThan(55);
        expect(Math.abs(d(p.hip, p.sh) - 32), `${id} torso`).toBeLessThan(3.5);
      }
  });
});

describe('program builder', () => {
  it('only uses owned equipment', () => {
    for (const owned of [new Set<string>(), new Set(['dumbbells']), new Set(['barbell', 'rack', 'flatbench', 'latpulldown', 'legext'])])
      for (const days of [2, 3, 4] as const)
        for (const focus of ['stronger', 'muscle', 'fitter', 'running', 'tennis', 'padel', 'golf', 'cycling'] as const)
          for (const level of [1, 2, 3] as const) {
            const p = buildProgram({ ...profile, days, focus: [focus], level }, owned);
            expect(p.days).toHaveLength(days);
            for (const d of p.days) {
              expect(d.items.length).toBeGreaterThanOrEqual(3);
              expect(new Set(d.items.map((i) => i.exerciseId)).size).toBe(d.items.length);
              for (const i of d.items) expect(canDo(exerciseById.get(i.exerciseId)!, owned)).toBe(true);
            }
          }
  });
  it('rotates through the days', () => {
    const program = buildProgram(profile, new Set());
    const s: State = { ...emptyState(), programs: { p: program } };
    expect(nextDay(s, 'p')).toBe(program.days[0]);
    s.sessions = [{ id: 'x', profileId: 'p', at: '2026-01-01', dayId: program.days[2].id, name: '', items: [] }];
    expect(nextDay(s, 'p')).toBe(program.days[0]);
  });
});

describe('progression', () => {
  it('adds weight after full sets at the top of the range', () =>
    expect(nextTarget(withSets([set(20, 12), set(20, 12), set(20, 12)]), 'p', item)).toMatchObject({ kg: 22, reps: 8 }));
  it('holds when the top was all-out', () =>
    expect(nextTarget(withSets([set(20, 12, 10), set(20, 12, 10), set(20, 12, 10)]), 'p', item).kg).toBe(20));
  it('does not add weight when sets were skipped', () =>
    expect(nextTarget(withSets([set(20, 12)]), 'p', item).kg).toBe(20));
  it('adds a rep inside the range', () =>
    expect(nextTarget(withSets([set(20, 10), set(20, 9), set(20, 9)]), 'p', item)).toMatchObject({ kg: 20, reps: 10 }));
  it('backs off under the range', () =>
    expect(nextTarget(withSets([set(20, 6), set(20, 5)]), 'p', item)).toMatchObject({ kg: 18, reps: 8 }));
  it('never goes below one step', () =>
    expect(nextTarget(withSets([set(2, 5)]), 'p', item).kg).toBe(2));
  it('starts from a recorded max', () => {
    const s = { ...emptyState(), oneRms: [{ id: 'r', profileId: 'p', at: '2026-01-01', exerciseId: 'back-squat', kg: 100 }] };
    expect(nextTarget(s, 'p', { exerciseId: 'back-squat', sets: 3, min: 5, max: 8 }).kg).toBe(80);
  });
  it('keeps profiles apart', () =>
    expect(nextTarget(withSets([set(20, 12)]), 'other', item).kg).toBe(0));
});

describe('own weights', () => {
  const plates = [{ kg: 10, count: 4 }, { kg: 5, count: 2 }, { kg: 1.25, count: 3 }];
  const withBar = (s: State): State => ({ ...s, equipment: [{ id: 'b', name: 'Barbell', unlocks: ['barbell'] }, { id: 'k', name: 'Kettlebell', unlocks: ['kettlebell'] }], weights: { plates, barKg: 20, kettlebells: [8, 16, 12], bands: [] } });
  const press = { exerciseId: 'bench-press', sets: 3, min: 6, max: 8 };
  const swing = { exerciseId: 'kb-swing', sets: 3, min: 10, max: 12 };
  it('lists what fits on a bar with equal sides', () => {
    const loads = barLoads(20, plates);
    expect(loads.map((l) => l.kg)).toEqual([20, 22.5, 30, 32.5, 40, 42.5, 50, 52.5, 60, 62.5, 70, 72.5]);
    expect(loads.at(-1)!.side).toEqual([10, 10, 5, 1.25]);
  });
  it('goes up, down and starts only at loads that exist', () => {
    const full = (kg: number, reps: number) => withBar(withSets([set(kg, reps), set(kg, reps), set(kg, reps)], press));
    expect(nextTarget(full(50, 8), 'p', press).kg).toBe(52.5);
    expect(nextTarget(full(50, 4), 'p', press).kg).toBe(42.5);
    expect(nextTarget(full(72.5, 8), 'p', press)).toMatchObject({ kg: 72.5 });
    expect(nextTarget(full(55, 7), 'p', press).kg).toBe(52.5);
    const max = { ...withBar(emptyState()), oneRms: [{ id: 'r', profileId: 'p', at: '2026-01-01', exerciseId: 'bench-press', kg: 60 }] };
    expect(nextTarget(max, 'p', press).kg).toBe(42.5);
  });
  it('builds reps before a big step between kettlebells', () => {
    const at = (reps: number) => withBar(withSets([set(12, reps), set(12, reps), set(12, reps)], swing));
    expect(nextTarget(at(12), 'p', swing)).toMatchObject({ kg: 12, reps: 13 });
    expect(nextTarget(at(20), 'p', swing)).toMatchObject({ kg: 16, reps: 10 });
  });
  describe('bands', () => {
    const red = { color: 'Red', kg: 10 }, blue = { color: 'Blue', kg: 20 }, black = { color: 'Black', kg: 30 };
    const row = { exerciseId: 'band-row', sets: 2, min: 8, max: 12 };
    const using = (id: string, reps: number, band?: typeof red, kg = 0): State => ({ ...withSets([1, 2].map(() => ({ ...set(kg, reps), band })), { ...row, exerciseId: id }), weights: { plates: [], kettlebells: [], bands: [blue, black, red] } });
    const next = (s: State, id = 'band-row') => nextTarget(s, 'p', { ...row, exerciseId: id });
    it('starts easy and moves through the colours by resistance', () => {
      expect(next({ ...using('band-row', 0), sessions: [] })).toMatchObject({ band: red, reps: 8, kg: 0 });
      expect(next(using('band-row', 10, red))).toMatchObject({ band: red, reps: 11 });
      expect(next(using('band-row', 12, red))).toMatchObject({ band: blue, reps: 8 });
      expect(next(using('band-row', 6, blue)).band).toEqual(red);
      expect(next(using('band-row', 12, black)).band).toEqual(black);
    });
    it('moves to a lighter band on assisted pull-ups', () => {
      expect(next({ ...using('band-pulldown', 0), sessions: [] }, 'band-pulldown').band).toEqual(black);
      expect(next(using('band-pulldown', 12, black), 'band-pulldown').band).toEqual(blue);
    });
    it('finds the closest band after one was removed or typed as a weight', () => {
      expect(next(using('band-row', 10, { color: 'Green', kg: 22 })).band).toEqual(blue);
      expect(next(using('band-row', 10, undefined, 28)).band).toEqual(black);
    });
    it('ranks a stronger band above more reps, and leaves lifted weight alone', () => {
      const s = using('band-row', 12, red);
      s.sessions[0].items[0].log.push({ ...set(0, 8), band: blue });
      expect(bestSet(s, 'p', 'band-row')).toMatchObject({ band: blue, reps: 8 });
      expect(sessionVolume(s.sessions[0])).toBe(0);
    });
    it('keeps weights saved before bands existed', () => {
      const s = { ...emptyState(), weights: { plates, barKg: 20, kettlebells: [8] } };
      expect(parseState(JSON.stringify(s))!.weights).toEqual({ plates, barKg: 20, kettlebells: [8], bands: [] });
    });
  });
  it('counts the empty dumbbell and shares plates between two', () => {
    const load = (id: string, kg: number, dumbKg?: number): State => {
      const it = { exerciseId: id, sets: 3, min: 8, max: 12 };
      return { ...withSets([set(kg, 12), set(kg, 12), set(kg, 12)], it), equipment: [{ id: 'd', name: 'Dumbbells', unlocks: ['dumbbells'] }], weights: { plates: [{ kg: 1.25, count: 4 }, { kg: 2.5, count: 4 }, { kg: 5, count: 2 }], dumbKg, kettlebells: [], bands: [] } };
    };
    const kg = (s: State, id: string) => ownLoads(s, exerciseById.get(id)!);
    expect(kg(load('db-curl', 7, 2), 'db-curl')).toEqual([2, 4.5, 7, 9.5]);
    expect(kg(load('db-row', 7, 2), 'db-row')!.at(-1)).toBe(27);
    expect(nextTarget(load('db-curl', 9.5, 2), 'p', { exerciseId: 'db-curl', sets: 3, min: 8, max: 12 }).kg).toBe(9.5);
    expect(nextTarget(load('db-row', 9.5, 2), 'p', { exerciseId: 'db-row', sets: 3, min: 8, max: 12 })).toMatchObject({ kg: 9.5, reps: 13 });
    // Without an empty weight, dumbbells keep their own steps.
    expect(kg(load('db-curl', 7), 'db-curl')).toBeNull();
    expect(nextTarget(load('db-curl', 7), 'p', { exerciseId: 'db-curl', sets: 3, min: 8, max: 12 }).kg).toBe(9);
  });
  it('keeps the old steps when nothing is listed', () => {
    const s = withSets([set(50, 8), set(50, 8), set(50, 8)], press);
    expect(nextTarget(s, 'p', press).kg).toBe(52.5);
  });
  it('reads data saved before weights existed, with nothing lost', () => {
    const { weights: _, ...old } = { ...withSets([set(20, 10)]), activeId: 'p', courts: [{ id: 'c', profileId: 'p', at: '2026-01-01T10:00:00Z', sport: 'golf' as const, mins: 200, hr: 110 }],
      programs: { p: { id: 'q', createdAt: 'x', days: [{ id: 'd', name: 'Golf session', sport: 'golf' as const, items: [press] }] } } };
    expect(parseState(JSON.stringify(old))).toEqual({ ...old, weights: { plates: [], kettlebells: [], bands: [] } });
  });
});

describe('one-rep max', () => {
  it('estimates from up to ten reps', () => {
    expect(estimate1Rm(100, 1)).toBe(100);
    expect(estimate1Rm(90, 10)).toBe(120);
    expect(estimate1Rm(50, 15)).toBeNull();
  });
  it('merges tested and estimated values', () => {
    const s = withSets([set(30, 10), set(32, 5)]);
    s.oneRms = [{ id: 'r', profileId: 'p', at: '2026-02-01', exerciseId: 'db-bench', kg: 42 }];
    expect(maxHistory(s, 'p', 'db-bench').map((m) => [m.kg, m.tested])).toEqual([[40, false], [42, true]]);
    expect(bestSet(s, 'p', 'db-bench')).toMatchObject({ kg: 32, reps: 5 });
  });
});

describe('running and cycling', () => {
  it('has three sessions for every week', () => {
    for (const p of RUN_PLANS) {
      expect(p.sessions).toHaveLength(p.weeks * 3);
      expect(new Set(p.sessions.map((s) => s.id)).size).toBe(p.sessions.length);
    }
  });
  it('keeps rides under an hour', () => {
    for (const w of WORKOUTS) expect(totalSecs(w.steps)).toBeLessThanOrEqual(3600);
  });
  it('computes FTP, zones and level', () => {
    expect(ftpFrom20(200)).toBe(190);
    expect(zones(200)[3]).toEqual({ name: 'Threshold', from: 182, to: 211 });
    const readings = [{ level: 10, rpm: 80, watts: 100 }, { level: 20, rpm: 80, watts: 200 }];
    expect(levelFor(readings, 150, 80)).toBe(15);
    expect(levelFor(readings, 300, 80)).toBeNull();
    expect(levelFor(readings, 150, 110)).toBeNull();
  });
});

describe('backup', () => {
  it('round trips and rejects other files', () => {
    const s = { ...emptyState(), profiles: [profile], activeId: 'p' };
    expect(parseState(JSON.stringify(s))).toEqual(s);
    for (const bad of ['', '[]', '{"version":1,"sessions":{}}', '{"hello":1}']) expect(parseState(bad)).toBeNull();
  });
});

describe('equipment list', () => {
  it('recognises typed items', () => {
    expect(recognise('Dumbbells 2-20 kg')).toEqual(['dumbbells']);
    expect(recognise('leg extension and curl')).toEqual(['legext', 'legcurl']);
    expect(recognise('Leg press')).toEqual(['legpress']);
    expect(recognise('adjustable bench')).toEqual(['adjbench']);
    expect(recognise('rowing machine')).toEqual([]);
    expect(recognise('yoga mat')).toEqual([]);
    expect(knownGym('HS Fitness Club Gym')?.stackKg).toBe(60);
    expect(knownGym('Dumbbells')).toBeUndefined();
    for (const e of EQUIPMENT) expect(recognise(e.name), e.name).toContain(e.id);
  });
  it('stops at the top of the weight stack', () => {
    const it = { exerciseId: 'lat-pulldown', sets: 1, min: 8, max: 12 };
    expect(nextTarget(withSets([set(60, 12)], it), 'p', it).kg).toBe(60);
    expect(nextTarget(withSets([set(50, 12)], it), 'p', it).kg).toBe(55);
  });
});

describe('goals', () => {
  const goal = (g: Partial<PersonGoal> & Pick<PersonGoal, 'kind' | 'target'>): PersonGoal => ({ id: 'g', profileId: 'p', at: '2026-01-01', ...g });
  it('puts goal exercises in the program with the target as the top of the range', () => {
    const g = goal({ kind: 'pullup', target: 15, start: 5 });
    const s = { ...emptyState(), profiles: [profile], goals: [g] };
    const p = buildProgram(profile, new Set(['pullupbar']), s);
    const items = p.days.map((d) => d.items.find((i) => i.exerciseId === 'pullup'));
    expect(items.map((i) => i?.max)).toEqual([15, undefined, 15]);
    expect(items[0]!.min).toBe(3);
    for (const d of p.days) expect(new Set(d.items.map((i) => i.exerciseId)).size).toBe(d.items.length);
  });
  it('gives sports different programs', () => {
    const owned = ownedSet(emptyState());
    const ids = (focus: Profile['focus'][number]) => buildProgram({ ...profile, focus: [focus] }, owned).days.flatMap((d) => d.items.map((i) => i.exerciseId)).join();
    expect(new Set((['running', 'padel', 'cycling', 'muscle'] as const).map(ids)).size).toBe(4);
  });
  it('combines several choices without making workouts too long', () => {
    const owned = ownedSet(emptyState());
    const all = ['running', 'tennis', 'padel', 'golf', 'cycling', 'fitter', 'stronger', 'muscle'] as const;
    for (const days of [2, 3, 4] as const) {
      const p = buildProgram({ ...profile, days, focus: [...all] }, owned);
      for (const d of p.days) expect(d.items.length).toBeLessThanOrEqual(8);
    }
    expect(styleOf(['running', 'stronger'])).toBe('strength');
    expect(styleOf(['padel', 'fitter'])).toBe('fitness');
    expect(sportSlots(['running', 'golf'], 3).slice(0, 2)).toEqual(['calves', 'lunge']);
    expect(goalsFor(['running', 'stronger']).slice(0, 2)).toEqual(['distance', 'pullup']);
  });
  it('keeps a single choice saved by the last version', () => {
    const s = parseState(JSON.stringify({ ...emptyState(), profiles: [{ ...profile, focus: 'padel' }], activeId: 'p' }))!;
    expect(s.profiles[0].focus).toEqual(['padel']);
  });
  it('measures times, distances and progress', () => {
    const s: State = { ...emptyState(), runs: [{ id: 'r', profileId: 'p', at: '2026-01-01', secs: 1800, km: 6 }] };
    expect(currentFor(s, 'p', 'five')).toBe(1500);
    expect(currentFor(s, 'p', 'distance')).toBe(6);
    expect(progress(goal({ kind: 'five', target: 1200, start: 1800 }), 1500)).toBe(0.5);
    expect(progress(goal({ kind: 'distance', target: 12 }), 6)).toBe(0.5);
  });
  it('follows the latest handicap, where lower is better', () => {
    const g = goal({ kind: 'handicap', target: 10, start: 20 });
    const s: State = { ...emptyState(), courts: [{ id: 'c', profileId: 'p', at: '2026-02-01', sport: 'golf', mins: 240, handicap: 15 }] };
    expect(currentFor(s, 'p', 'handicap', g)).toBe(15);
    expect(progress(g, 15)).toBe(0.5);
    expect(progress(g, 9)).toBe(1);
  });
  it('picks and builds running plans', () => {
    expect(planFor(21, 0)).toBe('5k9');
    expect(planFor(21, 6)).toBe('10k12');
    expect(planFor(21, 10)).toBe('long21');
    for (const km of [11, 21, 42]) {
      const p = planById(`long${km}`)!;
      expect(p.sessions).toHaveLength(p.weeks * 3);
      expect(p.sessions.at(-1)!.title).toBe(`Run ${km} km`);
      expect(new Set(p.sessions.map((x) => x.id)).size).toBe(p.sessions.length);
    }
  });
  it('compares with the published figure for age and gender', () => {
    expect(compare('pushup', { age: 38, gender: 'male' }).rows[0].value).toBe(21);
    expect(compare('bench', { age: 44, gender: 'female', weightKg: 70 }).rows.map((r) => r.value)).toEqual([35, 38, 43]);
    expect(compare('five', { age: 34, gender: 'other' }).rows.map((r) => r.value)).toEqual([2076, 2413]);
    expect(compare('pushup', {}).rows).toEqual([]);
    expect(compare('pushup', { age: 15, gender: 'male' }).rows).toEqual([]);
  });
  it('classifies BMI at the edges', () => {
    expect(bmi(80, 200)).toBe(20);
    expect([18.4, 18.5, 24.94, 25, 30, 40].map(bmiClass)).toEqual(['Underweight', 'Healthy weight', 'Healthy weight', 'Overweight', 'Obesity, class 1', 'Obesity, class 3']);
  });
});

describe('older saved data', () => {
  it('moves to the new shape without losing anything', () => {
    const old = { version: 1, activeId: 'p', profiles: [{ id: 'p', name: 'A', goal: 'strength', level: 1, days: 3, weightKg: 82.5 }], owned: ['spinbike', 'dumbbells'], custom: [{ id: 'c', name: 'Vest' }], sessions: [{ id: 's', profileId: 'p', at: '2026-01-01T10:00:00Z', name: 'A', items: [] }] };
    const s = parseState(JSON.stringify(old))!;
    expect(s.profiles[0].focus).toEqual(['stronger']);
    expect(s.equipment.map((e) => e.unlocks)).toEqual([['spinbike'], ['dumbbells'], []]);
    expect(s.measurements[0].values.weight).toBe(82.5);
    expect(s.sessions).toHaveLength(1);
    expect(parseState(JSON.stringify(s))).toEqual(s);
  });
});

describe('waist to height', () => {
  it('gives a class only for a BMI under 35', () => {
    expect(waistClass(0.55, 34.9)).toBe('Increased health risk');
    expect(waistClass(0.55, null)).toBe('Increased health risk');
    expect(waistClass(0.55, 35)).toBeNull();
  });
});

describe('long run plans', () => {
  it('never adds more than 10% to the longest run of the past four weeks', () => {
    for (let goal = 11; goal <= 60; goal++) {
      const longs = planById(`long${goal}`)!.sessions.filter((s) => s.day === 3).map((s) => Number(/(\d+) km/.exec(s.title)![1]));
      expect(longs[longs.length - 1]).toBe(goal);
      longs.forEach((km, i) => i && expect(km).toBeLessThanOrEqual(Math.max(...longs.slice(Math.max(0, i - 4), i)) * 1.1 + 1e-9));
    }
  });
});

describe('body fat estimate', () => {
  it('matches the metric Navy equations within half a point', () => {
    const man = 495 / (1.0324 - 0.19077 * Math.log10(92 - 40) + 0.15456 * Math.log10(180)) - 450;
    const woman = 495 / (1.29579 - 0.35004 * Math.log10(71 + 99 - 32) + 0.221 * Math.log10(165)) - 450;
    expect(Math.abs(navyBodyFat('male', { waist: 92, neck: 40 }, 180)! - man)).toBeLessThan(0.5);
    expect(Math.abs(navyBodyFat('female', { waist: 71, neck: 32, hips: 99 }, 165)! - woman)).toBeLessThan(0.5);
  });
  it('gives nothing for missing or impossible measurements', () => {
    expect(navyBodyFat('male', { waist: 92 }, 180)).toBeNull();
    expect(navyBodyFat('female', { waist: 71, neck: 32 }, 165)).toBeNull();
    expect(navyBodyFat('male', { waist: 38, neck: 40 }, 180)).toBeNull();
  });
});

describe('sport sessions', () => {
  const owned = ownedSet(emptyState());
  const names = (p: ReturnType<typeof buildProgram>) => p.days.map((d) => d.name);
  it('builds one program with exactly the chosen days', () => {
    for (const days of [2, 3, 4] as const) for (const level of [1, 2, 3] as const) {
      const p = buildProgram({ ...profile, focus: ['tennis', 'padel', 'golf', 'stronger'], days, level }, owned);
      expect(names(p)).toEqual(['Full body A', 'Full body B', 'Full body C', 'Full body D'].slice(0, days));
      const all = p.days.map((d) => d.items.map((i) => exerciseById.get(i.exerciseId)!));
      for (const d of all) {
        expect(d.length).toBeLessThanOrEqual(8);
        expect(d[0].pattern === 'power' || d[0].id === 'step-up').toBe(true);
        for (const want of [['hpush'], ['hpull', 'vpull'], ['rotation'], ['squat', 'hinge', 'lunge', 'lateral']]) expect(d.some((e) => want.includes(e.pattern)), want.join()).toBe(true);
      }
      // Every sport's own part shows up during the week.
      const ids = all.flat().map((e) => e.id);
      for (const id of ['pulley-external-rotation', 'pulley-wrist-extension', 'side-plank']) expect(ids, `${days} days`).toContain(id);
    }
  });
  it('lets getting stronger set the reps of the big lifts', () => {
    const press = buildProgram({ ...profile, focus: ['golf', 'stronger'] }, owned).days[0].items.find((i) => i.exerciseId === 'chest-press-machine');
    expect(press).toMatchObject({ sets: 4, min: 4, max: 6 });
  });
  it('describes a walked round', () => {
    expect(courtDetails({ id: 'c', profileId: 'p', at: 'x', sport: 'golf', mins: 240, mode: 'walk', steps: 14200, peakHr: 150 })).toEqual(['walked', 'max 150 bpm', '14,200 steps']);
  });
  it('gives the home gym loaded legs on general days', () => {
    const p = buildProgram(profile, owned);
    const legs = p.days.flatMap((d) => d.items).map((i) => exerciseById.get(i.exerciseId)!).filter((e) => ['squat', 'hinge', 'lunge'].includes(e.pattern));
    expect(legs.length).toBeGreaterThan(0);
    for (const e of legs) expect(e.load, e.id).toBe('machine');
  });
  it('swaps a goal exercise in for the part it matches', () => {
    const goals: PersonGoal[] = [{ id: 'g', profileId: 'p', at: 'x', kind: 'pullup', target: 10, start: 3 }];
    const p = { ...profile, focus: ['golf' as const], days: 2 as const };
    const day = buildProgram(p, new Set([...owned, 'pullupbar']), { ...emptyState(), profiles: [p], goals }).days[0];
    expect(day.items.map((i) => i.exerciseId)).toContain('pullup');
    expect(day.items.map((i) => i.exerciseId)).not.toContain('cable-row');
  });
  it('keeps warm-ups between five and ten minutes', () => {
    for (const w of Object.values(WARMUPS)) { expect(totalSecs(w)).toBeGreaterThanOrEqual(300); expect(totalSecs(w)).toBeLessThanOrEqual(600); }
  });
  it('never adds volume to power work', () => {
    const it = { exerciseId: 'squat-jump', sets: 3, min: 3, max: 5 };
    expect(nextTarget(withSets([set(0, 5), set(0, 5), set(0, 5)], it), 'p', it).reps).toBe(3);
  });
});

describe('match planning', () => {
  const now = new Date(2026, 0, 14, 9); // a Wednesday
  const day = (d: number, h = 18) => new Date(2026, 0, 14 + d, h).toISOString();
  const person = { ...profile, focus: ['tennis' as const], days: 2 as const };
  const base = (): State => ({ ...emptyState(), profiles: [person], activeId: 'p', programs: { p: buildProgram(person, new Set()) } });
  const match = (date: string, big = false) => ({ id: date, profileId: 'p', date, sport: 'tennis' as const, big });
  it('keeps strength away from the day of a match and the day before', () => {
    expect(dayPlan({ ...base(), matches: [match('2026-01-14')] }, 'p', now)).toMatchObject({ matchIn: 0, lift: false });
    expect(dayPlan({ ...base(), matches: [match('2026-01-15')] }, 'p', now)).toMatchObject({ matchIn: 1, lift: false });
    expect(dayPlan({ ...base(), matches: [match('2026-01-16')] }, 'p', now)).toMatchObject({ matchIn: 2, lift: true });
    expect(suggest({ ...base(), matches: [match('2026-01-15')] }, 'p', now)?.kind).not.toBe('strength');
    expect(suggest({ ...base(), matches: [match('2026-01-14')] }, 'p', now)?.title).toBe('Tennis today');
  });
  it('knows the usual playing days', () =>
    expect(coming({ ...base(), matches: [{ ...match('2026-01-02'), repeat: {} }] }, 'p', now).map((m) => m.in)).toEqual([2]));
  it('still fits strength in, lighter, for someone who plays most days', () => {
    const s = { ...base(), matches: ['2026-01-12', '2026-01-13', '2026-01-15', '2026-01-17'].map((d) => ({ ...match(d), repeat: {} })) };
    expect(dayPlan(s, 'p', now)).toMatchObject({ matchIn: 1, lift: true, ease: 'You play tomorrow.' });
  });
  it('eases the last week before a main event', () => {
    const plan = dayPlan({ ...base(), matches: [match('2026-01-20', true)] }, 'p', now);
    expect(plan.ease).toBe('Your main event is in 6 days.');
    const s = base();
    expect(startSession(s, 'p', s.programs.p.days[0], plan.ease).items[0].log).toHaveLength(2);
  });
  it('suggests recovery after a hard match, but not after an easy round of golf', () => {
    const court = { id: 'c', profileId: 'p', at: day(-1), sport: 'tennis' as const, mins: 180 };
    expect(suggest({ ...base(), courts: [court] }, 'p', now)?.title).toBe('Recover today');
    expect(suggest({ ...base(), courts: [{ ...court, sport: 'golf', mins: 240, effort: 3 }] }, 'p', now)?.title).not.toBe('Recover today');
  });
  it('is not done for the day after a short game', () => {
    const court = { id: 'c', profileId: 'p', at: day(0, 8), sport: 'tennis' as const, mins: 20 };
    expect(suggest({ ...base(), courts: [court] }, 'p', now)).not.toBeNull();
    expect(suggest({ ...base(), courts: [{ ...court, mins: 90 }] }, 'p', now)).toBeNull();
  });
  it('reaches both weekly numbers when someone follows every suggestion', () => {
    for (const bike of [true, false]) for (const focus of ['tennis', 'muscle', 'running', 'cycling'] as const)
      for (const days of [2, 3, 4] as const) for (const fitDays of [0, 1, 2, 3, 4, 5] as const) {
        const p = { ...person, days, fitDays, focus: [focus] };
        const s: State = { ...base(), profiles: [p], programs: { p: buildProgram(p, new Set()) }, equipment: bike ? [{ id: 'b', name: 'Bike', unlocks: ['spinbike'] }] : [] };
        const tag = `${focus} ${days}+${fitDays} bike ${bike}`;
        let rest = 0;
        for (let d = 12; d <= 18; d++) for (let n = 0; n < 3; n++) {
          const at = new Date(2026, 0, d, 9 + n);
          const next = suggest(s, 'p', at);
          if (next?.kind === 'plain') { if (!n) rest++; break; }
          if (!next) break;
          const log = { id: `${d}-${n}`, profileId: 'p', at: at.toISOString() };
          if (next.kind === 'strength') s.sessions.push({ ...log, name: 'x', mins: 50, items: [] });
          if (next.kind === 'run') s.runs.push({ ...log, secs: 3000, workoutId: next.href.replace('#timer-fit-', '') });
          if (next.kind === 'ride') s.rides.push({ ...log, secs: 3000, workoutId: nextRide(s, 'p', at).id } as State['rides'][number]);
        }
        expect(weekDone(s, 'p', new Date(2026, 0, 18, 20)), tag).toMatchObject({ strength: days, fitness: fitDays });
        expect(rest, tag).toBeGreaterThan(0);
      }
  });
  it('says rest, not fitness, on the day before a match when the fitness days are done', () => {
    const p = { ...person, fitDays: 0 as const };
    expect(suggest({ ...base(), profiles: [p], matches: [match('2026-01-15')] }, 'p', now)?.title).toBe('Rest day');
  });
  it('listens to the morning check', () => {
    const check = { id: 'k', profileId: 'p', at: day(0, 7), sleep: 1 as const, energy: 1 as const, legs: 3 as const };
    expect(dayPlan({ ...base(), checks: [check] }, 'p', now).ease).toBe('Your morning check was low.');
    expect(suggest({ ...base(), checks: [{ ...check, pain: 'Elbow' }] }, 'p', now)?.title).toBe('Rest or keep it gentle');
  });
  it('asks for tests again after six weeks', () => {
    const tested = (at: string): State => ({ ...base(), tests: [{ id: 't', profileId: 'p', at, kind: 'plank', value: 60 }] });
    expect(testDueIn(base(), 'p', now)).toBeNull();
    expect(testDueIn(tested(day(-42)), 'p', now)).toBe(0);
    expect(testDueIn(tested(day(-10)), 'p', now)).toBe(32);
  });
});

describe('training load and zones', () => {
  const now = new Date(2026, 0, 14, 9);
  const at = new Date(2026, 0, 13, 18).toISOString();
  const person = { ...profile, bornYear: 1986 };
  const base = (): State => ({ ...emptyState(), profiles: [person], activeId: 'p' });
  it('multiplies minutes by effort across activities', () => {
    const s: State = { ...base(), courts: [{ id: 'c', profileId: 'p', at, sport: 'tennis', mins: 90, effort: 6 }], sessions: [{ id: 's', profileId: 'p', at, name: 'A', mins: 45, effort: 5, items: [] }], runs: [{ id: 'r', profileId: 'p', at, secs: 1800 }] };
    expect(weeklyLoad(s, 'p', now)).toMatchObject([{ load: 765, unrated: 1 }]);
    expect(activities(s, 'p')).toHaveLength(3);
    expect(summary(s, 'p', now)).toContain('Matches and rounds: 1');
  });
  it('works out heart rate ranges from age or a measured maximum', () => {
    expect(maxHeart(person, now)).toEqual({ bpm: 180, measured: false });
    expect(heartRange(person, 'z2', now)).toEqual([108, 126]);
    expect(heartRange({ ...person, maxHr: 190 }, 'z3', now)).toEqual([133, 152]);
    expect(maxHeart(profile, now)).toBeNull();
  });
  it('keeps ride targets inside the zone they are named after', () => {
    const range = { z2: [0.56, 0.75], z3: [0.76, 0.9], vo2: [1.06, 1.2] };
    for (const w of WORKOUTS) if (w.zone) for (const x of w.steps) if (x.kind === 'work') { expect(x.ftp, w.id).toBeGreaterThanOrEqual(range[w.zone][0]); expect(x.ftp, w.id).toBeLessThanOrEqual(range[w.zone][1]); }
  });
  it('takes turns between easy and hard cardio', () => {
    const s = base();
    expect(nextFit(s, 'p', now).id).toBe('z2-run');
    s.runs = [{ id: 'a', profileId: 'p', at, secs: 3000, workoutId: 'z2-run' }];
    expect(nextFit(s, 'p', now).id).toBe('laps-400');
    s.runs.push({ id: 'b', profileId: 'p', at: new Date(2026, 0, 13, 20).toISOString(), secs: 2000, workoutId: 'laps-400' });
    expect(nextFit(s, 'p', now).id).toBe('z2-run');
    expect(nextFit({ ...s, profiles: [{ ...person, level: 1 }], runs: s.runs.slice(0, 1) }, 'p', now).id).toBe('z2-run');
  });
  it('follows a hard ride with an easy run', () => {
    const s: State = { ...base(), runs: [{ id: 'a', profileId: 'p', at, secs: 3000, workoutId: 'z2-run' }] };
    const later = new Date(2026, 0, 13, 20).toISOString();
    s.rides = [{ id: 'r', profileId: 'p', at: later, secs: 2400, workoutId: 'vo2' } as State['rides'][number]];
    expect(nextFit(s, 'p', now).id).toBe('z2-run');
  });
  it('counts the zone minutes that were done', () => {
    const s: State = { ...base(), runs: [{ id: 'a', profileId: 'p', at, secs: 3000, workoutId: 'z2-run' }] };
    expect(zoneMinutes(s, 'p', now)).toEqual({ z2: 40, z3: 0, vo2: 0 });
  });
  it('asks for a new power test after eight weeks', () => {
    const ftp = (d: number): State => ({ ...base(), profiles: [{ ...person, focus: ['cycling'] }], ftps: [{ id: 'f', profileId: 'p', at: new Date(2026, 0, 14 - d).toISOString(), watts: 200 }] });
    expect(nextRide(ftp(60), 'p', now).id).toBe('ftp-test');
    expect(nextRide(ftp(20), 'p', now).id).toBe('endurance');
  });
  it('times laps from the 5 km pace', () =>
    expect(fitSessions(1500).find((f) => f.id === 'laps-400')!.steps[1].secs).toBe(120));
  it('starts goal progress from the starting level', () =>
    expect(progress({ id: 'g', profileId: 'p', at: 'x', kind: 'pullup', target: 10, start: 8 }, 8)).toBe(0));
});
