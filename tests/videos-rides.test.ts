import { describe, expect, it } from 'vitest';
import { exerciseById, EXERCISES } from '../src/data/exercises';
import { FTP_TEST, GCN, workoutById } from '../src/data/rides';
import { VIDEO_WORKOUTS, VIDEOS } from '../src/data/videos';
import { nextRide, suggest, testFits } from '../src/logic/coach';
import { matchExercise } from '../src/logic/importer';
import { effortFor, effortWatts } from '../src/logic/power';
import { ownRidePlan, RIDE_PLANS, saveFtp, sessionFor, startPlan } from '../src/logic/rideplan';
import { emptyState, parseState } from '../src/logic/store';
import { swaps } from '../src/logic/trainer';
import type { State } from '../src/logic/types';

const now = new Date(2026, 0, 14, 9);
const at = (d: number, h = 9) => new Date(2026, 0, 14 + d, h).toISOString();
const base = (p: Partial<State> = {}): State => ({ ...emptyState(), profiles: [{ id: 'p', name: 'Sam', focus: ['cycling'], level: 1, days: 2, fitDays: 3 }], activeId: 'p', ...p });
const ride = (s: State, d: number, workoutId: string): State => ({ ...s, rides: [...s.rides, { id: `${d}${workoutId}`, profileId: 'p', at: at(d), secs: 1800, workoutId, planSession: sessionFor(s, 'p', workoutId) }] });

describe('videos', () => {
  it('belong to exercises that exist, with well-formed ids', () => {
    for (const [id, list] of Object.entries(VIDEOS)) { expect(exerciseById.has(id), id).toBe(true); expect(list.length).toBeLessThanOrEqual(2); }
    const all = [...Object.values(VIDEOS).flat(), ...VIDEO_WORKOUTS.map((w) => w.video), ...GCN.map((w) => w.video)];
    for (const v of all) expect(v.yt).toMatch(/^[\w-]{11}$/);
    expect(new Set(all.map((v) => v.yt)).size).toBe(all.length);
  });
  it('adds the new exercises to import and swaps, and leaves programs alone', () => {
    expect(matchExercise('Spider Curl')?.id).toBe('spider-curl');
    expect(matchExercise('Rope Hammer Curl')?.id).toBe('rope-hammer-curl');
    expect(matchExercise('Hammer Curl')?.id).toBe('hammer-curl');
    expect(matchExercise('Low Cable Fly')?.id).toBe('low-cable-fly');
    expect(matchExercise('Cable Crossover')?.id).toBe('cable-crossover');
    expect(swaps(exerciseById.get('db-curl')!, new Set(['dumbbells'])).map((e) => e.id)).toContain('concentration-curl');
    expect(EXERCISES).toHaveLength(117);
  });
  it('keeps a workout that was saved by time alone', () => {
    const s = base({ sessions: [{ id: 's', profileId: 'p', at: at(-1), name: 'Leg day', video: 'video-eUC7DXLhRII', mins: 20, items: [] }] });
    expect(parseState(JSON.stringify(s))?.sessions[0].video).toBe('video-eUC7DXLhRII');
  });
});

describe('cycling before and after a power test', () => {
  it('reads data saved before there were cycling plans', () => {
    const { ridePlans: _, ...old } = base({ rides: [{ id: 'r', profileId: 'p', at: at(-3), secs: 1800, workoutId: 'tempo', avgWatts: 140 }] });
    const s = parseState(JSON.stringify(old))!;
    expect(s.ridePlans).toEqual({});
    expect(s.rides).toEqual(old.rides);
  });
  it('never opens with the test, and offers it after four rides on a day that suits it', () => {
    let s = base();
    expect(nextRide(s, 'p', now).id).toBe('endurance');
    expect(testFits(s, 'p', now)).toBe(false);
    for (const [d, w] of [[-9, 'endurance'], [-7, 'tempo'], [-5, 'endurance'], [-3, 'endurance']] as const) s = ride(s, d, w);
    expect(testFits(s, 'p', now)).toBe(true);
    expect(nextRide(s, 'p', now).id).not.toBe(FTP_TEST.id);
    expect(testFits({ ...s, matches: [{ id: 'm', profileId: 'p', date: '2026-01-15', sport: 'padel', big: false }] }, 'p', now)).toBe(false);
  });
  it('knows every ride in both plans, with one hard ride a week at most', () => {
    for (const p of Object.values(RIDE_PLANS)) {
      for (const x of p.sessions) expect(workoutById(x.workoutId), x.workoutId).toBeDefined();
      for (let w = 1; w <= p.weeks; w++) expect(p.sessions.filter((x) => x.week === w && x.hard).length).toBeLessThanOrEqual(1);
      expect(p.sessions.at(-1)!.workoutId).toBe(FTP_TEST.id);
    }
  });
  it('starts by effort, then turns into the plan with watts and keeps every ride', () => {
    let s = base();
    s = { ...s, ...startPlan(s, 'p', 2, new Date(at(-20))) };
    expect(ownRidePlan(s, 'p')!.plan.id).toBe('feel');
    let d = -19;
    for (let i = 0; i < 7; i++) { const w = ownRidePlan(s, 'p')!.next!.workoutId; s = ride(s, d, w); d += 2; }
    expect(ownRidePlan(s, 'p')!.next!.workoutId).toBe(FTP_TEST.id);
    const rides = s.rides;
    s = { ...s, ...saveFtp(s, 'p', { id: 'f', at: at(-1), watts: 180 }, 'feel-4-2') };
    expect(s.ftps[0]).toMatchObject({ profileId: 'p', watts: 180 });
    expect(ownRidePlan(s, 'p')).toMatchObject({ own: { id: 'power', rides: 2, round: 1 }, next: { workoutId: 'tempo' } });
    expect(s.rides).toBe(rides);
  });
  it('builds the plan when someone tests without one', () => {
    const s = { ...base(), ...saveFtp(base(), 'p', { id: 'f', at: at(-1), watts: 180 }) };
    expect(s.ridePlans.p.id).toBe('power');
  });
  it('keeps the place after an extra test, and starts a new round after the last one', () => {
    const s = base({ ridePlans: { p: { id: 'power', at: at(-20), rides: 3, round: 1 } } });
    expect(saveFtp(s, 'p', { id: 'f', at: at(0), watts: 190 }).ridePlans).toBeUndefined();
    expect(saveFtp(s, 'p', { id: 'f', at: at(0), watts: 190 }, 'power-8-2').ridePlans!.p).toMatchObject({ id: 'power', rides: 3, round: 2 });
  });
  it('moves the hard ride back before a match and after a hard ride', () => {
    const s = base({ ridePlans: { p: { id: 'power', at: at(-20), rides: 2, round: 1 } }, ftps: [{ id: 'f', profileId: 'p', at: at(-20), watts: 180 }] });
    expect(nextRide(s, 'p', now).id).toBe('tempo');
    expect(nextRide({ ...s, matches: [{ id: 'm', profileId: 'p', date: '2026-01-15', sport: 'padel', big: false }] }, 'p', now).id).toBe('endurance');
    const hard = { ...s, rides: [{ id: 'x', profileId: 'p', at: at(-1), secs: 1800, workoutId: 'vo2', planSession: 'power-1-9' }] };
    expect(nextRide(hard, 'p', now).id).toBe('endurance');
  });
  it('counts a ride once, only for the current week, and only for its own person', () => {
    let s = base({ ridePlans: { p: { id: 'power', at: at(-20), rides: 2, round: 1 } } });
    expect(sessionFor(s, 'p', 'vo2')).toBeUndefined();
    s = ride(s, -3, 'endurance');
    expect(s.rides[0].planSession).toBe('power-1-2');
    expect(sessionFor(s, 'p', 'endurance')).toBeUndefined();
    expect(sessionFor(s, 'q', 'endurance')).toBeUndefined();
  });
  it('links effort and watts without gaps', () => {
    expect(effortFor(0.68).effort).toEqual([4, 5]);
    expect(effortFor(1).effort).toEqual([8, 8]);
    expect(effortFor(1.6).effort).toEqual([10, 10]);
    expect(effortWatts(200).map((e) => e.watts)).toEqual(['up to 110', '111 to 150', '151 to 174', '175 to 188', '189 to 210', '211 to 240', '241 and up']);
  });
  it('still suggests something every day', () => {
    expect(suggest(base(), 'p', now)).not.toBeNull();
  });
});
