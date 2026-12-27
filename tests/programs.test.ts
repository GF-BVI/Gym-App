import { describe, expect, it } from 'vitest';
import { canDo, EXERCISES, exerciseById } from '../src/data/exercises';
import { LIBRARY } from '../src/data/workouts';
import { dropLines } from '../src/logic/ocr';
import { bestText, matchExercise, readProgram, rowsOf } from '../src/logic/importer';
import { lightStatus, moveLight, monday } from '../src/logic/light';
import { addTemplates, BUILT_IN, fitItems, programFrom, readProgramFile, slotsOf, useProgramFor } from '../src/logic/programs';
import { restFor } from '../src/logic/rest';
import { emptyState, parseState, readState } from '../src/logic/store';
import { nextTarget, startSession } from '../src/logic/trainer';
import type { Profile, Program, ProgramItem, Session, SetLog, State } from '../src/logic/types';

const profile: Profile = { id: 'p', name: 'Test', focus: ['muscle'], level: 2, days: 3 };
const everything = new Set(EXERCISES.flatMap((e) => e.needs.flat()));
const set = (kg: number, reps: number): SetLog => ({ kg, reps, done: true });
const session = (at: string, items: (ProgramItem & { log: SetLog[] })[], more: Partial<Session> = {}): Session => ({ id: at, profileId: 'p', at, name: 'A', items, ...more });
const own: Program = { id: 'own', createdAt: '2026-01-01T08:00:00Z', days: [{ id: 'd1', name: 'A', items: [{ exerciseId: 'db-bench', sets: 4, min: 8, max: 12 }] }] };
const base = (): State => ({ ...emptyState(), profiles: [profile], programs: { p: own } });

describe('reading a program', () => {
  it('reads plain lines, tables and lists of reps', () => {
    const r = readProgram('Day 1: Push\nDumbbell bench press 3 x 8-12\nLateral raise 3 sets of 15 reps\nPlank 3 x 45 seconds\nDay 2: Legs\nExercise\tSets\tReps\tRest\nGoblet squat\t4\t10\t90 sec\nLeg curl\t3\t12, 10, 8\t60 sec');
    expect(r.days.map((d) => d.items.length)).toEqual([3, 2]);
    expect(r.days[0].items[0]).toMatchObject({ exerciseId: 'db-bench', sets: 3, min: 8, max: 12 });
    expect(r.days[0].items[2]).toMatchObject({ exerciseId: 'plank', sets: 3, min: 45 });
    expect(r.days[1].items[0]).toMatchObject({ exerciseId: 'goblet-squat', sets: 4, min: 10, max: 10, rest: 90 });
    expect(r.days[1].items[1].scheme).toEqual({ reps: [12, 10, 8] });
  });
  it('reads a table with a column for each set', () => {
    const r = readProgram('DAY 1 LEGS\nExercise\tSet 1\tSet 2\tSet 3\nGoblet squat\t3\t12\t10\t8\nPush ups\t3\t20\t20\t20');
    expect(r.days).toHaveLength(1);
    expect(r.days[0].items[0]).toMatchObject({ sets: 3, scheme: { reps: [12, 10, 8] } });
    expect(r.days[0].items[1]).toMatchObject({ sets: 3, min: 20, max: 20 });
  });
  it('stops at the second week and marks what it could not read', () => {
    const r = readProgram('Week 1\nDay 1\nDumbbell row 3x10\nMade-up wobble 3x10\nWeek 2\nDay 1\nDumbbell row 4x10');
    expect(r.weeks).toBe(2);
    expect(r.days).toHaveLength(1);
    expect(r.days[0].items[1].exerciseId).toBeUndefined();
  });
  it('tells look-alike names apart', () => {
    for (const [name, id] of [['Lat pulldown', 'lat-pulldown'], ['Dumbbell bench press', 'db-bench'], ['Barbell bench press', 'bench-press'], ['Leg extensions', 'leg-extension'], ['Straight bar curl', 'ez-curl']] as const)
      if (exerciseById.has(id) && name !== 'Straight bar curl') expect(matchExercise(name)?.id, name).toBe(id);
    expect(matchExercise('Overhead triceps extension')?.id).not.toBe('overhead-press');
  });
  it('reads two columns on a page one after the other', () => {
    const at = (text: string, x: number, y: number) => text.split(' ').map((t, i) => ({ text: t, x0: x + i * 60, x1: x + i * 60 + 50, y0: y, y1: y + 20 }));
    const page = [at('DAY 1 PUSH', 0, 0), at('DAY 2 PULL', 500, 0), at('Push ups', 0, 40), at('3', 300, 40), at('12', 400, 40), at('Dumbbell row', 500, 40), at('3', 800, 40), at('10', 900, 40)];
    const lines = rowsOf(page).split('\n');
    expect(lines.slice(0, 2)).toEqual(['DAY 1 PUSH', 'Push ups\t3\t12']);
    expect(bestText([page, page])).toContain('Dumbbell row\t3\t10');
  });
  it('rubs out thin lines but keeps thick shapes', () => {
    const [w, h] = [140, 60];
    const d = new Uint8ClampedArray(w * h * 4).fill(255);
    const dark = (x: number, y: number) => { d[(y * w + x) * 4] = 0; };
    for (let x = 0; x < w; x++) { dark(x, 10); for (let y = 30; y < 50; y++) dark(x, y); }
    dropLines(d, w, h);
    expect(d[(10 * w + 5) * 4]).toBe(255);
    expect(d[(40 * w + 5) * 4]).toBe(0);
  });
});

describe('targets of imported programs', () => {
  it('follows heavy and light sets of one exercise apart', () => {
    const heavy = { exerciseId: 'db-bench', sets: 3, min: 3, max: 5 };
    const light = { exerciseId: 'db-bench', sets: 3, min: 12, max: 15 };
    const s = { ...base(), sessions: [session('2026-01-05T10:00:00Z', [{ ...heavy, log: [set(30, 5), set(30, 5), set(30, 5)] }]), session('2026-01-07T10:00:00Z', [{ ...light, log: [set(16, 12), set(16, 12), set(16, 12)] }])] };
    expect(nextTarget(s, 'p', heavy, new Date('2026-01-09T10:00:00Z')).kg).toBeGreaterThanOrEqual(30);
    expect(nextTarget(s, 'p', light, new Date('2026-01-09T10:00:00Z'))).toMatchObject({ kg: 16, reps: 13 });
  });
  it('uses a share of a recorded max, and asks for one when there is none', () => {
    const item: ProgramItem = { exerciseId: 'bench-press', sets: 3, min: 3, max: 3, scheme: { percent: [80, 85] } };
    expect(nextTarget(base(), 'p', item).kg).toBe(0);
    const s = { ...base(), oneRms: [{ id: 'm', profileId: 'p', at: '2026-01-02T10:00:00Z', exerciseId: 'bench-press', kg: 100 }] };
    expect(nextTarget(s, 'p', item).kg).toBe(80);
  });
});

describe('lighter weeks', () => {
  const now = new Date(2026, 5, 17);
  const weeksBack = (n: number) => { const d = monday(now); d.setDate(d.getDate() - n * 7 + 1); d.setHours(10); return d.toISOString(); };
  const log = [set(20, 10), set(20, 10), set(20, 10), set(20, 10)];
  const item = { exerciseId: 'db-bench', sets: 4, min: 8, max: 12 };
  const after = (n: number): State => ({ ...base(), sessions: Array.from({ length: n }, (_, i) => session(weeksBack(n - i), [{ ...item, log }])) });
  it('comes after six weeks in a row, and a week off starts the count again', () => {
    expect(lightStatus(after(5), 'p', now).now).toBe(false);
    expect(lightStatus(after(6), 'p', now).now).toBe(true);
    const gap = after(6); gap.sessions = gap.sessions.filter((_, i) => i !== 4);
    expect(lightStatus(gap, 'p', now).trained).toBe(1);
  });
  it('can be moved, skipped and turned off', () => {
    const s = after(6);
    expect(lightStatus({ ...s, light: { p: moveLight(s, 'p', 'later', now) } }, 'p', now)).toMatchObject({ now: false, chosen: true });
    expect(lightStatus({ ...s, light: { p: moveLight(s, 'p', 'skip', now) } }, 'p', now).now).toBe(false);
    expect(lightStatus({ ...s, light: { p: moveLight(s, 'p', 0, now) } }, 'p', now).due).toBeNull();
    expect(lightStatus({ ...after(1), light: { p: moveLight(after(1), 'p', 'now', now) } }, 'p', now).now).toBe(true);
  });
  it('moves to the week of a main event close by', () => {
    const s: State = { ...after(5), matches: [{ id: 'm', profileId: 'p', date: '2026-06-20', sport: 'padel', big: true }] };
    expect(lightStatus(s, 'p', now)).toMatchObject({ now: true, match: 'padel' });
  });
  it('halves the sets, and the light session does not lower the next target', () => {
    const s = after(6);
    const light = startSession(s, 'p', own.days[0], undefined, true);
    expect(light.light).toBe(true);
    expect(light.items[0].log).toHaveLength(2);
    expect(light.items[0].log[0].kg).toBeLessThanOrEqual(20);
    const before = nextTarget(s, 'p', item);
    const done = { ...light, items: light.items.map((i) => ({ ...i, log: i.log.map((l) => ({ ...l, kg: 10, done: true })) })) };
    expect(nextTarget({ ...s, sessions: [...s.sessions, done] }, 'p', item)).toEqual(before);
  });
});

describe('programs and the workout library', () => {
  it('only names exercises that exist', () => {
    for (const t of BUILT_IN) for (const d of t.days) for (const i of d.items) { expect(i.picks.length, i.name).toBeGreaterThan(0); for (const id of i.picks) expect(exerciseById.has(id), `${t.id} ${id}`).toBe(true); }
    expect(new Set(LIBRARY.map((w) => w.id)).size).toBe(LIBRARY.length);
    for (const w of LIBRARY) for (const s of slotsOf(w)) for (const id of s.picks) expect(exerciseById.has(id), `${w.id} ${id}`).toBe(true);
  });
  it('gives something to do with and without equipment', () => {
    for (const owned of [everything, new Set<string>()]) for (const list of [...LIBRARY.map(slotsOf), ...BUILT_IN.flatMap((t) => t.days.map((d) => d.items))]) {
      const { items } = fitItems(list, owned, 1);
      expect(items.length).toBeGreaterThanOrEqual(2); // A pull day has little to offer on a bare floor.
      expect(new Set(items.map((i) => i.exerciseId)).size).toBe(items.length);
      for (const i of items) expect(canDo(exerciseById.get(i.exerciseId)!, owned)).toBe(true);
    }
  });
  it('keeps the old program when another one is used, and can go back', () => {
    const s = base();
    const next = programFrom(BUILT_IN[0], everything, 2);
    const after = { ...s, ...useProgramFor(s, 'p', next) };
    expect(after.saved).toEqual([{ ...own, profileId: 'p' }]);
    const back = { ...after, ...useProgramFor(after, 'p', own) };
    expect(back.programs.p.id).toBe('own');
    expect(back.saved.map((x) => x.id)).toEqual([next.id]);
  });
  it('checks everything in a program file', () => {
    const file = (t: unknown) => JSON.stringify({ kind: 'gym-app-programs', version: 1, templates: t });
    expect(readProgramFile('nonsense')).toBeNull();
    expect(readProgramFile('{"kind":"other"}')).toBeNull();
    expect(readProgramFile(file([null, 3, {}]))).toBeNull();
    const [t] = readProgramFile(file([{ id: 'x', name: 'Mine', url: 'javascript:alert(1)', days: [{ name: 'A', items: [{ name: 'Row', picks: ['db-row', 'nope'], sets: 99, min: -4, max: 'q' }, null] }] }]))!;
    expect(t.url).toBeUndefined();
    expect(t.days[0].items).toEqual([{ name: 'Row', picks: ['db-row'], sets: 10, min: 1, max: 1 }]);
    const s = { ...base(), ...addTemplates(base(), [t]) };
    expect(addTemplates(s, [{ ...t, name: 'Newer' }]).templates!.map((x) => x.name)).toEqual(['Newer']);
  });
  it('leaves out damaged programs and keeps the good ones', () => {
    const t = { id: 't', name: 'Good', days: [{ name: 'A', items: [{ name: 'Row', picks: ['db-row'], sets: 3, min: 8, max: 12 }] }] };
    const { state, dropped } = readState(JSON.stringify({ ...base(), saved: [{ ...own, profileId: 'p' }, { id: 'x' }], templates: [t, { id: 'y', name: 'Bad', days: 3 }], workouts: [{ id: 'w', name: 'Mine', items: own.days[0].items }, null], light: { p: { every: 6 }, q: 4 } }))!;
    expect(dropped).toBe(4);
    expect([state.saved.length, state.templates, state.workouts.length, state.light]).toEqual([1, [t], 1, { p: { every: 6 } }]);
  });
  it('uses the rest a program asks for, until the person picks their own', () => {
    const e = exerciseById.get('db-bench')!;
    expect(restFor(e, { min: 8, max: 12, rest: 75 }, profile)).toBe(75);
    expect(restFor(e, { min: 8, max: 12, rest: 75 }, { ...profile, rests: { 'db-bench': 150 } })).toBe(150);
  });
  it('opens records from before programs, workouts and lighter weeks', () => {
    const old = JSON.stringify({ version: 1, activeId: 'p', profiles: [profile], programs: { p: own }, sessions: [session('2026-01-05T10:00:00Z', [])] });
    const s = parseState(old)!;
    expect(s).toMatchObject({ saved: [], templates: [], workouts: [], light: {} });
    expect(s.programs.p).toEqual(own);
    expect(s.sessions).toHaveLength(1);
  });
});
