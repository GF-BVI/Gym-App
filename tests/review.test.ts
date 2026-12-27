import { beforeEach, describe, expect, it, vi } from 'vitest';
import { exerciseById } from '../src/data/exercises';
import { fitSessions } from '../src/data/fitness';
import { totalSecs } from '../src/data/running';
import { FTP_TEST, WORKOUTS } from '../src/data/rides';
import { nextFit, nextRide, suggest } from '../src/logic/coach';
import { forecast, phases, planFit, taperDays } from '../src/logic/events';
import { dayPlan } from '../src/logic/planner';
import { goalRest, restFor } from '../src/logic/rest';
import { loadCheck, longJump, weekReview } from '../src/logic/review';
import { backupDue, emptyState, parseState, readState } from '../src/logic/store';
import { shorten } from '../src/logic/taper';
import type { MatchDay, Profile, Run, Session, State } from '../src/logic/types';

const me: Profile = { id: 'p', name: 'Test', focus: ['running'], level: 2, days: 3, fitDays: 3 };
const now = new Date(2026, 0, 14, 9); // a Wednesday
const day = (d: number, h = 8) => new Date(2026, 0, 14 + d, h).toISOString();
const key = (d: number) => new Date(2026, 0, 14 + d, 12).toLocaleDateString('sv');
const base = (more: Partial<State> = {}): State => ({ ...emptyState(), profiles: [me], activeId: 'p', ...more });
const run = (d: number, mins = 40, effort: number | undefined = 5, km?: number): Run => ({ id: `r${d}`, profileId: 'p', at: day(d), secs: mins * 60, effort, km });
const race = (d: number, more: Partial<MatchDay> = {}): MatchDay => ({ id: `m${d}`, profileId: 'p', date: key(d), sport: 'running', big: true, km: 10, ...more });
const lift = (d: number, kg: number, reps = 5): Session => ({ id: `s${d}`, profileId: 'p', at: day(d), name: 'A', mins: 50, effort: 6, items: [{ exerciseId: 'bench-press', sets: 1, min: 4, max: 6, log: [{ kg, reps, done: true }] }] });

describe('damaged data', () => {
  it('leaves out bad records and keeps the good ones', () => {
    const good = run(0);
    const text = JSON.stringify({ ...base(), runs: [null, good, { id: 'x' }], sessions: [null, lift(0, 50)], profiles: [me, null], drafts: { p: { ...lift(0, 50), items: [{ ...lift(0, 50).items[0], exerciseId: 'gone' }] } } });
    const r = readState(text)!;
    expect(r.dropped).toBe(5);
    expect(r.state.runs).toEqual([JSON.parse(JSON.stringify(good))]);
    expect(r.state.sessions).toHaveLength(1);
    expect(r.state.profiles.map((p) => p.id)).toEqual(['p']);
    expect(r.state.drafts).toEqual({});
  });
  it('drops nothing from healthy data, events included', () => {
    const s = base({ runs: [run(0)], sessions: [lift(0, 50)], matches: [race(20), race(3, { sport: 'tennis', km: undefined })], levels: [{ level: 1, rpm: 80, watts: 90 }] });
    expect(readState(JSON.stringify(s))).toEqual({ state: JSON.parse(JSON.stringify(s)), dropped: 0 });
  });
  it('does not keep photos from a full backup in the training data', () =>
    expect(parseState(JSON.stringify({ ...base(), photos: [{ id: 'a' }] }))).not.toHaveProperty('photos'));
  it('asks for a backup once there is something to lose', () => {
    const s = base({ runs: [run(0), run(-1), run(-2)] });
    expect(backupDue(base(), null, now)).toBeNull();
    expect(backupDue(s, null, now)).toEqual({ days: null });
    expect(backupDue(s, day(-10), now)).toBeNull();
    expect(backupDue(s, day(-31), now)).toEqual({ days: 31 });
  });
});

describe('timers', () => {
  const box = new Map<string, string>();
  const fake = new Proxy({ getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => { box.set(k, v); }, removeItem: (k: string) => { box.delete(k); } } as unknown as Storage, {
    ownKeys: () => [...box.keys()], getOwnPropertyDescriptor: () => ({ enumerable: true, configurable: true }),
  });
  beforeEach(() => { box.clear(); vi.stubGlobal('localStorage', fake); vi.stubGlobal('location', { hash: '#timer-free' }); });
  it('keeps two timers apart, and a finished one until it is settled', async () => {
    const t = await import('../src/logic/timers');
    const blank = { skipped: 0, extra: {} };
    t.storeClock({ id: 'p-free', before: 60, since: null, ...blank });
    t.storeClock({ id: 'p-ride-x', before: 5, since: Date.now(), ...blank });
    expect(t.restoreClock('p-free').before).toBe(60);
    expect(t.openTimers('p')).toHaveLength(2);
    expect(t.openTimers('q')).toHaveLength(0);
    t.storeClock({ id: 'p-free', before: 60, since: null, ...blank, ended: 60 });
    expect(t.endOf('p-free')?.secs).toBe(60);
    t.settle('p-free');
    expect(t.endOf('p-free')).toBeNull();
    expect(t.stale({ id: 'a', before: 1, since: null, at: 0, ...blank })).toBe(true);
    expect(t.stale({ id: 'a', before: 1, since: null, at: 0, ended: 1, ...blank })).toBe(false);
  });
  it('moves a timer from the version before', async () => {
    const t = await import('../src/logic/timers');
    box.set('gym-app-timer', JSON.stringify({ id: 'p-free', before: 9, since: Date.now(), skipped: 0, extra: {} }));
    t.moveOldTimer();
    expect(t.restoreClock('p-free').before).toBe(9);
    expect(box.has('gym-app-timer')).toBe(false);
  });
});

describe('rest between sets', () => {
  const rest = (id: string, focus: Profile['focus'], level: 1 | 2 | 3, min: number, max: number) => goalRest(exerciseById.get(id)!, { min, max }, { focus, level });
  it('follows the goal and experience', () => {
    expect(rest('bench-press', ['stronger'], 3, 4, 6)).toBe(180);
    expect(rest('bench-press', ['stronger'], 1, 6, 8)).toBe(120);
    expect(rest('bench-press', ['muscle'], 2, 8, 12)).toBe(120);
    expect(rest('bench-press', ['fitter'], 2, 12, 15)).toBe(60);
    // A heavy goal lift keeps its long rest, whatever the general focus.
    expect(rest('bench-press', ['fitter'], 2, 4, 6)).toBe(180);
  });
  it('lets the person choose for one exercise', () =>
    expect(restFor(exerciseById.get('bench-press')!, { min: 4, max: 6 }, { ...me, rests: { 'bench-press': 240 } })).toBe(240));
});

describe('races and the taper', () => {
  it('counts phases back from the day', () => {
    expect(taperDays({ sport: 'running', km: 10 })).toBe(7);
    expect(taperDays({ sport: 'running', km: 21.1 })).toBe(14);
    expect(phases(race(100), 100).map((p) => p.id)).toEqual(['base', 'build', 'peak', 'taper']);
    expect(phases(race(5), 5).map((p) => p.id)).toEqual(['taper']);
    const all = phases(race(100), 100);
    all.slice(1).forEach((p, i) => expect(p.from).toBe(all[i].to));
  });
  it('halves the work and keeps the speed', () => {
    for (const x of [...fitSessions(1500), ...WORKOUTS]) {
      const cut = shorten(x.steps);
      const work = (l: typeof cut) => l.filter((s) => s.kind === 'work');
      expect(totalSecs(work(cut)) / totalSecs(work(x.steps)), x.id).toBeLessThanOrEqual(0.67);
      expect(cut[0]).toEqual(x.steps[0]);
      expect(cut.at(-1)).toEqual(x.steps.at(-1));
      expect(work(cut)[0].ftp).toBe(work(x.steps)[0].ftp);
      for (const s of work(cut)) { const m = /(\d+) of (\d+)$/.exec(s.label); if (m) expect(Number(m[1])).toBeLessThanOrEqual(Number(m[2])); }
    }
    expect(shorten(FTP_TEST.steps)).toBe(FTP_TEST.steps);
  });
  it('keeps some hard work early in the taper, and none in the last two days', () => {
    const easy: Run = { ...run(-1), workoutId: 'z2-run' };
    const s = (d: number) => base({ matches: [race(d)], runs: [easy] });
    expect(dayPlan(s(6), 'p', now)).toMatchObject({ taper: { in: 6 }, gentle: false, lift: true });
    expect(nextFit(s(6), 'p', now).easy).toBeFalsy();
    expect(dayPlan(s(2), 'p', now)).toMatchObject({ gentle: true, lift: false });
    expect(nextFit(s(2), 'p', now).easy).toBe(true);
    expect(dayPlan(s(20), 'p', now).taper).toBeUndefined();
    expect(nextRide(s(6), 'p', now).id).not.toBe(FTP_TEST.id);
  });
  it('knows race day, and gives easy days after it', () => {
    expect(suggest(base({ matches: [race(0)] }), 'p', now)?.title).toBe('Race day');
    expect(suggest(base({ matches: [race(-2)] }), 'p', now)?.title).toBe('Recover today');
    expect(suggest(base({ matches: [race(-2, { big: false })] }), 'p', now)?.title).not.toBe('Recover today');
  });
  it('forecasts a time and says whether the plan fits', () => {
    const s = base({ runs: [run(-3, 25, 8, 5)], runPlans: { p: '10k' } });
    expect(forecast(s, 'p', 5)!.secs).toBeCloseTo(1500);
    expect(forecast(s, 'p', 10)!.secs).toBeGreaterThan(3000);
    expect(forecast(s, 'p', 42)).toBeNull();
    expect(planFit(s, 'p', 70)).toMatchObject({ left: 30, aWeek: 3 });
  });
});

describe('weekly review', () => {
  const steady = [-10, -12, -17, -19, -24, -26, -31, -33].map((d) => run(d));
  it('warns about a jump in load, and only with enough to compare', () => {
    expect(loadCheck(base({ runs: [...steady, run(-1), run(-3)] }), 'p', now)).toMatchObject({ level: 'steady', usual: 400 });
    expect(loadCheck(base({ runs: [...steady, run(-1, 90, 8)] }), 'p', now)?.level).toBe('high');
    expect(loadCheck(base({ runs: [run(-1, 90, 8), run(-10)] }), 'p', now)).toBeNull();
    expect(loadCheck(base({ runs: steady.map((r, i) => (i % 2 ? { ...r, effort: undefined } : r)) }), 'p', now)).toBeNull();
  });
  it('suggests only easy work after a jump', () => {
    const s = base({ runs: [...steady, { ...run(-1, 90, 8), workoutId: 'z2-run' }] });
    expect(nextRide(s, 'p', now).zone).toBe('z2');
    expect(nextFit(s, 'p', now).easy).toBe(true);
  });
  it('spots a long run that jumped', () => {
    const [from, to] = [new Date(2026, 0, 12), new Date(2026, 0, 19)];
    expect(longJump(base({ runs: [run(-9, 60, 4, 10), run(-1, 80, 5, 13)] }), 'p', from, to)).toEqual({ km: 13, before: 10 });
    expect(longJump(base({ runs: [run(-9, 60, 4, 10), run(-1, 66, 5, 11)] }), 'p', from, to)).toBeNull();
    expect(longJump(base({ runs: [run(-1, 66, 5, 11)] }), 'p', from, to)).toBeNull();
  });
  it('tells progress from a standstill', () => {
    const r = (l: Session[]) => weekReview(base({ sessions: l }), 'p', now, now);
    const up = r([lift(-8, 50), lift(-1, 55)]);
    expect(up.better[0]).toMatch(/best set is now 55 kg x 5, up from 50 kg x 5/);
    expect(up.stuck).toEqual([]);
    const flat = r([lift(-29, 55), lift(-22, 60), lift(-15, 60), lift(-8, 60), lift(-1, 60)]);
    expect(flat.better).toEqual([]);
    expect(flat.stuck).toHaveLength(1);
    expect(r([lift(-8, 60), lift(-1, 60)]).stuck).toEqual([]);
  });
  it('counts active minutes without strength work or golf carts', () => {
    const court = { profileId: 'p', at: day(-1), sport: 'golf' as const, mins: 200 };
    expect(weekReview(base({ runs: [run(-1)], sessions: [lift(-1, 50)], courts: [{ ...court, id: 'a', mode: 'cart' }] }), 'p', now, now).active).toBe(40);
  });
});
