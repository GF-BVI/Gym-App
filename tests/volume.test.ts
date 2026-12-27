import { describe, expect, it } from 'vitest';
import { exerciseById, EXERCISES } from '../src/data/exercises';
import { emptyState } from '../src/logic/store';
import { buildProgram, DAY_SETS, ownedSet, topUp } from '../src/logic/trainer';
import type { Profile, Session } from '../src/logic/types';
import { belowTarget, credits, doneVolume, MUSCLES, plannedVolume, setsIn, setTarget } from '../src/logic/volume';

const me: Profile = { id: 'p', name: 'T', focus: ['muscle'], level: 2, days: 4 };
const owned = ownedSet(emptyState());
const c = (id: string) => credits(exerciseById.get(id)!);

describe('sets per muscle', () => {
  it('gives 1 to the main muscle and a half to the helpers', () => {
    expect(c('bench-press')).toEqual({ chest: 1, triceps: 0.5, shoulders: 0.5 });
    // Two names for one group never add up to more than one set.
    expect(c('bent-row')).toEqual({ back: 1, biceps: 0.5 });
    expect(c('squat-jump')).toEqual({});
  });
  it('covers every muscle with some exercise', () => {
    for (const m of MUSCLES) expect(EXERCISES.some((e) => credits(e)[m] === 1), m).toBe(true);
  });
  it('counts only sets that were done', () => {
    const log = [true, true, false].map((done) => ({ kg: 50, reps: 8, done }));
    const s = { id: 's', profileId: 'p', at: '2026-01-05T10:00:00Z', name: 'A', items: [{ exerciseId: 'bench-press', sets: 3, min: 8, max: 12, log }] } as unknown as Session;
    expect(doneVolume([s]).chest).toBe(2);
  });
  it('reaches every target with four days and the home gym', () => {
    for (const level of [2, 3] as const) expect(belowTarget(plannedVolume(buildProgram({ ...me, level }, owned).days), level)).toEqual([]);
  });
  it('keeps sessions within the limit and without repeats', () => {
    for (const focus of [['muscle'], ['muscle', 'stronger'], ['muscle', 'tennis', 'golf'], ['muscle', 'running']] as Profile['focus'][])
      for (const level of [1, 2, 3] as const) for (const days of [2, 3, 4] as const) for (const o of [owned, new Set<string>(), new Set(['barbell', 'rack', 'dumbbells', 'flatbench'])])
        for (const d of buildProgram({ ...me, focus, level, days }, o).days) {
          expect(setsIn(d.items)).toBeLessThanOrEqual(DAY_SETS[level]);
          expect(new Set(d.items.map((i) => i.exerciseId)).size).toBe(d.items.length);
        }
  });
  it('fills gaps in an edited program without removing anything, then settles', () => {
    const p = buildProgram({ ...me, focus: ['stronger'] }, owned);
    const once = topUp(p, me, owned);
    p.days.forEach((d, n) => d.items.forEach((i, k) => { expect(once.days[n].items[k].exerciseId).toBe(i.exerciseId); expect(once.days[n].items[k].sets).toBeGreaterThanOrEqual(i.sets); }));
    const [a, b] = [plannedVolume(p.days), plannedVolume(once.days)];
    expect(MUSCLES.filter((m) => b[m] < setTarget(m, 2)).length).toBeLessThan(MUSCLES.filter((m) => a[m] < setTarget(m, 2)).length);
    expect(topUp(once, me, owned)).toEqual(once);
  });
  it('leaves other focuses alone', () => {
    const p = buildProgram({ ...me, focus: ['stronger'] }, owned);
    expect(p.days.flatMap((d) => d.items).every((i) => i.sets <= 4)).toBe(true);
  });
});
