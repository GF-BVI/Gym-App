import { describe, expect, it } from 'vitest';
import { ANIMATIONS, type Anim } from '../src/data/animations';
import { canDo, EXERCISES, exerciseById } from '../src/data/exercises';
import { RUN_PLANS, totalSecs } from '../src/data/running';
import { WORKOUTS } from '../src/data/rides';
import { ftpFrom20, levelFor, zones } from '../src/logic/power';
import { emptyState, parseState } from '../src/logic/store';
import { bestSet, estimate1Rm, maxHistory } from '../src/logic/strength';
import { buildProgram, nextDay, nextTarget } from '../src/logic/trainer';
import type { Profile, SetLog, State } from '../src/logic/types';

const profile: Profile = { id: 'p', name: 'Test', goal: 'muscle', level: 2, days: 3 };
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
        for (const goal of ['strength', 'muscle', 'fitness'] as const)
          for (const level of [1, 2, 3] as const) {
            const p = buildProgram({ ...profile, days, goal, level }, owned);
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
