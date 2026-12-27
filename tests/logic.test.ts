import { describe, expect, it } from 'vitest';
import { ANIMATIONS, type Anim } from '../src/data/animations';
import { canDo, EXERCISES, exerciseById } from '../src/data/exercises';
import { bmi, bmiClass, compare, navyBodyFat, waistClass } from '../src/data/benchmarks';
import { EQUIPMENT } from '../src/data/equipment';
import { knownGym, recognise } from '../src/logic/equipment';
import { currentFor, goalsFor, progress } from '../src/logic/goals';
import { planById, planFor, RUN_PLANS, totalSecs } from '../src/data/running';
import { WORKOUTS } from '../src/data/rides';
import { ftpFrom20, levelFor, zones } from '../src/logic/power';
import { emptyState, parseState } from '../src/logic/store';
import { bestSet, estimate1Rm, maxHistory } from '../src/logic/strength';
import { buildProgram, nextDay, nextTarget, ownedSet, sportSlots, styleOf } from '../src/logic/trainer';
import type { PersonGoal, Profile, SetLog, State } from '../src/logic/types';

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
    expect(sportSlots(['running', 'golf'], 3).slice(0, 2)).toEqual(['calves', 'core']);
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
    expect(planFor(21, 0)).toBe('5k');
    expect(planFor(21, 6)).toBe('10k');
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
    const old = { version: 1, activeId: 'p', profiles: [{ id: 'p', name: 'A', goal: 'strength', level: 1, days: 3, weightKg: 82.5 }], owned: ['spinbike', 'dumbbells'], custom: [{ id: 'c', name: 'Vest' }], sessions: [{ id: 's', profileId: 'p', at: 'x', name: 'A', items: [] }] };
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
