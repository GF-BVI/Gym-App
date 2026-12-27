import { describe, expect, it } from 'vitest';
import { coneSteps, COURTS, DRILLS, eightPath, eightSteps, lengthOf, lineSteps, lineTotal, linesOn } from '../src/data/field';
import { fitSessions, hillSteps } from '../src/data/fitness';
import { planById, RUN_PLANS, totalSecs } from '../src/data/running';
import { calcHistory, caliperFat, fatSource, weeklyPace } from '../src/logic/body';
import { nextRun } from '../src/logic/coach';
import { cutEnd, fillIn, forWatch, heightOf, LOOP_GAP, metresOf, packPlan, pixelOf } from '../src/logic/planroute';
import { coachId, coachPlan, feedback, longPace, nextLevelAt, paceHint, paceRange, paces, predict, runLevel, startLong, vo2From12 } from '../src/logic/runcoach';
import { mergeShots, readShot, shotDate, type Word } from '../src/logic/shot';
import { choosePlan, doneSessions, longestLately, longPaceFor, pacesFor, planSteps, repeatWeek } from '../src/logic/runplan';
import { typeOf } from '../src/logic/runtype';
import { emptyState, parseState } from '../src/logic/store';
import { addFix, climbOf, metresBetween, newTrack, packRoute, readGpx, recentPace, splitsOf, unpackRoute, writeGpx, type Fix, type Track } from '../src/logic/track';
import type { Profile, Run, State } from '../src/logic/types';

const me: Profile = { id: 'p', name: 'Test', focus: ['running'], level: 2, days: 3, heightCm: 180, gender: 'male', bornYear: 1986 };
const DEG = 111195.08; // metres in a degree of latitude on the sphere used
const north = (m: number, t: number, ele: number | null = 0): Fix => ({ lat: -26 + m / DEG, lon: 28, ele, t: t * 1000, acc: 5 });
const state = (more: Partial<State> = {}): State => ({ ...emptyState(), profiles: [me], activeId: 'p', ...more });

describe('gps track', () => {
  const go = (fixes: Fix[]) => fixes.reduce(addFix, newTrack('x') as Track);
  it('measures distance and drops jumps, rough fixes and jitter', () => {
    const clean = Array.from({ length: 101 }, (_, i) => north(i * 10, i * 4));
    expect(go(clean).metres).toBeCloseTo(1000, 0);
    const dirty = [...clean.slice(0, 50), north(5000, 197), { ...north(491, 198), acc: 80 }, ...clean.slice(50)];
    expect(go(dirty).metres).toBeCloseTo(1000, 0);
    expect(go(Array.from({ length: 50 }, (_, i) => north(i % 2 ? 2 : 0, i))).metres).toBe(0);
  });
  it('does not count the way walked during a pause', () => {
    const t = { ...go([north(0, 0), north(100, 40)]), cut: true };
    expect([north(300, 300), north(400, 340)].reduce(addFix, t).metres).toBeCloseTo(200, 0);
  });
  it('gives splits, pace and climb', () => {
    const run = Array.from({ length: 301 }, (_, i) => north(i * 10, i * 3.6, i < 150 ? i * 0.2 : 30));
    expect(splitsOf([run])).toEqual([360, 360, 360].slice(0, splitsOf([run]).length));
    expect(splitsOf([run]).length).toBeGreaterThanOrEqual(2);
    expect(climbOf([run])!).toBeGreaterThan(24);
    expect(climbOf([run])!).toBeLessThan(33);
    expect(recentPace(go(run), run.at(-1)!.t)!).toBeCloseTo(360, -1);
  });
  it('packs and unpacks a route', () => {
    const run = Array.from({ length: 2000 }, (_, i): Fix => ({ lat: -26 + Math.sin(i / 90) / 100, lon: 28 + i / 20000, ele: 1500 + i / 10, t: i }));
    const text = packRoute([run])!;
    const back = unpackRoute(text)[0];
    expect(text.length).toBeLessThan(5000);
    expect(back.length).toBeLessThanOrEqual(420);
    expect(back[0].lat).toBeCloseTo(run[0].lat, 4);
    expect(back.at(-1)!.ele).toBeCloseTo(run.at(-1)!.ele!, 0);
    expect(back.at(-1)!.km).toBeCloseTo(metresOf(run) / 1000, 0);
  });
});

describe('gpx', () => {
  it('reads times and heart rate, and refuses other files', () => {
    const pt = (i: number) => `<trkpt lat="${-26 + (i * 100) / DEG}" lon="28"><ele>${i}</ele><time>2026-12-26T06:0${i}:00Z</time><extensions><x:hr>${140 + i}</x:hr></extensions></trkpt>`;
    const r = readGpx(`<gpx><trk><trkseg>${[0, 1, 2, 3].map(pt).join('')}</trkseg></trk></gpx>`)!;
    expect(r).toMatchObject({ km: 0.3, secs: 180, hr: 142, peakHr: 143, at: '2026-12-26T06:00:00.000Z' });
    expect(readGpx('{"a":1}')).toBeNull();
  });
  it('writes a file it can read back, with a safe name', () => {
    const text = writeGpx('Up & <down>', [[{ lat: -26, lon: 28, ele: 1500 }, { lat: -26.01, lon: 28, ele: null }]]);
    expect(text).toContain('&#38;');
    expect(text).not.toContain('<down>');
    expect(text.match(/<ele>/g)).toHaveLength(1);
    expect(readGpx(text)).toMatchObject({ km: 1.11 });
    expect(readGpx(text)!.secs).toBeUndefined();
  });
});

describe('planned routes', () => {
  const loop = [[0, 0], [0, 0.01], [0.01, 0.01], [0.01, 0], [0, 0]].map(([a, b]) => ({ lat: -26 + a, lon: 28 + b }));
  it('fills in points without changing the length', () => {
    expect(metresOf(fillIn(loop))).toBeCloseTo(metresOf(loop), 0);
    expect(fillIn(loop).length).toBeGreaterThan(100);
    expect(metresOf(cutEnd(loop, 100))).toBeCloseTo(metresOf(loop) - 100, 0);
  });
  it('leaves a gap at the end of a loop for the watch', () => {
    const { route, km } = packPlan(fillIn(loop), null);
    expect(km).toBeCloseTo(4.22, 1);
    const w = forWatch(unpackRoute(route));
    expect(w.cut).toBe(true);
    expect(metresBetween(w.parts[0][0], w.parts[0].at(-1)!)).toBeGreaterThanOrEqual(LOOP_GAP - 1);
    expect(forWatch(unpackRoute(packRoute([[north(0, 0), north(900, 1), north(2000, 2)]])!)).cut).toBe(false);
  });
  it('finds the place on a height map', () => {
    expect(pixelOf({ lat: 0, lon: 0 }, 0)).toEqual({ x: 128, y: 128 });
    expect(pixelOf({ lat: 85.0511, lon: -180 }, 0).y).toBeCloseTo(0, 1);
    expect(heightOf(134, 0, 128)).toBe(1536.5);
  });
});

describe('running coach', () => {
  it('uses the published formulas', () => {
    expect(vo2From12(2400)).toBeCloseTo(42.4, 1);
    expect(predict(2400, 2.4)).toBeCloseTo(720, 5);
    expect(predict(2400, 10) / predict(2400, 5)).toBeCloseTo(2 ** 1.07, 5);
  });
  it('has ten levels and paces in order', () => {
    expect([1000, 1300, 2400, 3500].map(runLevel)).toEqual([1, 2, 7, 10]);
    expect(nextLevelAt(2400)).toBe(2500);
    expect(nextLevelAt(3000)).toBeNull();
    for (let m = 1300; m <= 3600; m += 100) {
      const p = paces(m);
      expect(p.fast[0]).toBeLessThan(p.steady[0]);
      expect(p.steady[1]).toBeLessThan(p.easy[1]);
      expect(p.steady[0]).toBeLessThan(p.easy[0]);
    }
  });
  it('builds sound plans for every choice', () => {
    for (const goal of [5, 10, 21]) for (const runs of [2, 3, 4]) for (const long of [2, 2.4, 7.5, 18]) {
      const id = coachId(goal, 2100, long, runs, 'k1');
      const plan = planById(id)!;
      expect(plan.sessions).toHaveLength(runs * 4);
      expect(new Set(plan.sessions.map((x) => x.id)).size).toBe(runs * 4);
      expect(plan.sessions.at(-1)!.test).toBe(true);
      const longs = plan.sessions.filter((x) => x.title.startsWith('Long')).map((x) => Number(/([\d.]+) km/.exec(x.title)![1]));
      longs.forEach((km, i) => expect(km).toBeLessThanOrEqual((i ? longs[i - 1] : long) * 1.1 + 1e-9));
      for (const x of plan.sessions) { expect(planById(x.id.split('-')[0])!.sessions.some((y) => y.id === x.id)).toBe(true); expect(totalSecs(x.steps)).toBeGreaterThan(600); }
    }
    expect(coachPlan('coach_bad')).toBeUndefined();
  });
  it('starts from the longest recent run', () => {
    const now = new Date('2026-12-27T10:00:00Z');
    const run = (at: string, km: number): Run => ({ id: at, profileId: 'p', at, secs: 1800, km });
    expect(startLong(state(), 'p', 1500, now)).toBe(2);
    expect(startLong(state({ runs: [run('2026-12-20T10:00:00Z', 6.4), run('2026-10-01T10:00:00Z', 12)] }), 'p', 2400, now)).toBe(6.4);
  });
  it('moves a hard run away from the day before a match', () => {
    const id = coachId(5, 2100, 4, 3, 'k');
    const plan = planById(id)!;
    const now = new Date(2026, 11, 27, 10);
    const first: Run = { id: 'r', profileId: 'p', at: new Date(2026, 11, 24).toISOString(), secs: 1200, planSession: plan.sessions[0].id };
    const s = state({ runPlans: { p: id }, runs: [first] });
    expect(nextRun(s, 'p', now)!.hard).toBe(true);
    expect(nextRun({ ...s, matches: [{ id: 'm', profileId: 'p', date: '2026-12-28', sport: 'tennis', big: false }] }, 'p', now)!.hard).toBeFalsy();
  });
  it('gives hints and feedback', () => {
    expect(paceHint([360, 400], 340)).toMatch(/fast/);
    expect(paceHint([360, 400], 380)).toMatch(/Right/);
    expect(paceHint([360, 400], null)).toBeNull();
    expect(feedback({ effort: 8, secs: 1 }, coachPlan(coachId(5, 2100, 4, 3, 'k'))!.sessions[0])).toMatch(/meant to be easy/);
  });
});

describe('kinds of run', () => {
  it('sorts runs logged before the kinds existed, and lets the person decide', () => {
    expect(typeOf({ planSession: '5k-1-1' })).toBe('long');
    expect(typeOf({ planSession: '10k-3-2' })).toBe('lap');
    expect(typeOf({ workoutId: 'hills-short' })).toBe('sprint');
    expect(typeOf({ workoutId: 'laps-400' })).toBe('lap');
    expect(typeOf({ workoutId: 'run12' })).toBe('lap');
    expect(typeOf({})).toBe('long');
    expect(typeOf({ workoutId: 'hills-short', type: 'long' })).toBe('long');
    expect(new Set(planById(coachId(10, 2100, 4, 3, 'k'))!.sessions.map((x) => typeOf({ planSession: x.id })))).toEqual(new Set(['long', 'sprint', 'lap']));
  });
});

describe('screenshots', () => {
  const at = (text: string, x: number, y: number, h = 30): Word[] => { let left = x; return text.split(' ').map((w) => { const word = { text: w, x0: left, x1: left + w.length * h * 0.55, y0: y, y1: y + h }; left = word.x1 + h * 0.3; return word; }); };
  const now = new Date(2026, 11, 27, 12);
  it('reads two columns with the value under or over its label', () => {
    const labels = [['Workout time', 60, 500], ['Total time', 560, 500], ['Avg. heart rate', 60, 700], ['Max. heart rate', 560, 700], ['Distance', 60, 900], ['Steps', 560, 900]] as const;
    const values = ['00:31:24', '00:33:10', '148 bpm', '171 bpm', '5.02 km', '5,678'];
    for (const shift of [45, -45]) {
      const lines = [at('Running', 60, 100, 50), at('Sat, 26 December 17:03', 60, 180), ...labels.flatMap(([t, x, y], i) => [at(t, x, y), at(values[i], x, y + shift)])];
      expect(readShot(lines, now), String(shift)).toEqual({ kind: 'run', at: new Date(2026, 11, 26, 17, 3).toISOString(), secs: 1884, km: 5.02, hr: 148, peakHr: 171, steps: 5678 });
    }
  });
  it('reads one line per value, and unlabelled big numbers', () => {
    expect(readShot([at('Tennis', 60, 50), at('Duration 1:32:10', 60, 100), at('Average heart rate 131 bpm', 60, 200), at('Maximum heart rate 168 bpm', 60, 300)], now)).toEqual({ kind: 'tennis', secs: 5530, hr: 131, peakHr: 168 });
    expect(readShot([at('8,41 km', 60, 50, 80), at('00:52:03', 60, 200, 50)], now)).toEqual({ km: 8.41, secs: 3123 });
    expect(readShot([at('Hello there', 0, 0)], now)).toEqual({});
  });
  it('does not take pace for distance', () => {
    expect(readShot([at("Avg. pace 6'15\" /km", 60, 50), at('12.4 km/h', 60, 150)], now).km).toBeUndefined();
  });
  it('reads a match card with the time in the header, and merges two pictures', () => {
    const head = [at('20:15', 60, 40, 28), at('Tennis', 60, 480, 34), [...at('51:20', 60, 560, 60), ...at('Sat, 5 Dec 2026 09:12', 680, 590, 28)]];
    const cards = [[...at('Total duration', 190, 940), ...at('Workout calories', 650, 940)], [...at('51:24', 210, 1010, 50), ...at('480 kcal', 690, 1010, 50)], [...at('Total calories', 200, 1160), ...at('Avg. heart rate', 670, 1160)], [...at('480 kcal', 200, 1230, 50), ...at('139 bpm', 690, 1230, 50)], at('Max. heart rate', 180, 1370), at('165 bpm', 200, 1440, 50)];
    const first = readShot([...head, ...cards], now);
    expect(first).toEqual({ kind: 'tennis', at: new Date(2026, 11, 5, 9, 12).toISOString(), secs: 3084, hr: 139, peakHr: 165 });
    expect(readShot(head, now).secs).toBe(3080);
    const second = readShot([at('20:15', 60, 40, 28), at('00:00', 70, 800, 28), at('10:48', 270, 800, 28), at('5 Maximum', 70, 1130), at('150-168 bpm', 780, 1130)], now);
    expect(second).toEqual({});
    expect(mergeShots([first, second])).toEqual(first);
  });
  it('reads a run with misread units, laps and VO2 max', () => {
    const one = readShot([at('Running', 60, 480, 34), [...at('3,41 km', 60, 560, 60), ...at('Wed, 2 Dec 2026 06:45', 680, 590, 28)], at('Workout duration', 160, 940), at('Avg. pace', 700, 940), at('21:36', 210, 1010, 50), at("06'20\" /km", 650, 1010, 50),
      at('Avg. heart rate', 180, 1160), at('Workout calories', 650, 1160), at('151 vom', 200, 1230, 50), at('240 kcal', 690, 1230, 50), at('Avg. cadence', 190, 1380), at('Elevation gain', 670, 1380), at('162 som', 200, 1450, 50), at('28 =', 720, 1450, 50)], now);
    expect(one).toEqual({ kind: 'run', at: new Date(2026, 11, 2, 6, 45).toISOString(), km: 3.41, secs: 1296, hr: 151, climb: 28, cadence: 162 });
    const row = (n: string, t: string, km: string, hr: string, p: string, y: number) => [at(n, 115, y), at(t, 230, y), at(km, 450, y + 2), at(hr, 665, y), at(p, 850, y)];
    const table = [at('Laps', 70, 100, 34), at('Time', 240, 200), at('Distance', 430, 200), at('HR', 670, 200), at('Pace', 870, 200), ...row('1', '06:12', '1,00', '143', "06'12\"", 300), ...row('2', '06:20', '1,00', '152', "06'20\"", 400)];
    const two = readShot(table, now);
    expect(two).toEqual({ laps: [{ n: 1, secs: 372, km: 1, hr: 143 }, { n: 2, secs: 380, km: 1, hr: 152 }] });
    const three = readShot([at('VO. max', 70, 1600, 34), at('Good', 70, 1700, 48), at('44,3', 70, 1800), ...row('2', '06:20', '1,00', '152', "06'20\"", 400), at('Laps', 70, 200)], now);
    expect(three.vo2).toBe(44.3);
    expect(mergeShots([one, two, three])).toMatchObject({ km: 3.41, vo2: 44.3, laps: [{ n: 1 }, { n: 2 }] });
    expect(mergeShots([three]).laps).toBeUndefined();
  });
  it('reads dates', () => {
    expect(shotDate('Dec 26, 5:03 PM', now)).toBe(new Date(2026, 11, 26, 17, 3).toISOString());
    expect(shotDate('30 December', now)).toBe(new Date(2025, 11, 30, 12).toISOString());
    expect(shotDate('5.02 km', now)).toBeUndefined();
  });
});

describe('body', () => {
  const m = (at: string, values: object) => ({ id: at, profileId: 'p', at: `${at}T08:00:00Z`, values });
  it('works out fat from calipers', () => {
    // Density for a sum of 60 mm at age 40, then the Siri equation.
    const d = 1.10938 - 0.0008267 * 60 + 0.0000016 * 3600 - 0.0002574 * 40;
    expect(caliperFat('male', { pinchChest: 15, pinchAbdomen: 25, pinchThigh: 20 }, 40)).toBeCloseTo(495 / d - 450, 6);
    expect(caliperFat('male', { pinchChest: 15, pinchAbdomen: 25 }, 40)).toBeNull();
    expect(caliperFat('female', { pinchTriceps: 15, pinchHip: 25, pinchThigh: 20 }, undefined)).toBeNull();
  });
  it('follows lean mass over time from the latest values', () => {
    const s = state({ measurements: [m('2026-10-01', { weight: 90, fat: 20 }), m('2026-11-01', { weight: 88 }), m('2026-12-01', { fat: 18 })] });
    expect(fatSource(s, me)).toBe('fat');
    expect(calcHistory(s, me, 'lean', 'fat').map((x) => Math.round(x.value * 10) / 10)).toEqual([72, 70.4, 72.2]);
    expect(weeklyPace([{ at: '2026-12-01', value: 80 }, { at: '2026-12-15', value: 79 }])).toBeCloseTo(-0.5);
  });
});

it('keeps everything saved by the version before this one', () => {
  const { routes: _, settings: __, ...before } = state({
    measurements: [{ id: 'a', profileId: 'p', at: '2026-12-01T08:00:00Z', values: { weight: 82, arm: 35, thigh: 58, calf: 38, waist: 90 } }],
    runs: [{ id: 'r', profileId: 'p', at: '2026-12-01T08:00:00Z', secs: 1800, km: 5, planSession: '5k-1-1', hr: 150 }], runPlans: { p: '5k' },
  });
  const now = parseState(JSON.stringify(before))!;
  expect(now.routes).toEqual([]);
  expect(now.settings).toEqual({ gps: true, restSound: true, map: false, paths: false, heights: false, field: { length: 100, width: 70 } });
  expect(now.measurements).toEqual(before.measurements);
  expect(now.runs).toEqual(before.runs);
  expect(now.profiles).toEqual(before.profiles);
});

describe('sprints, hills and long run pace', () => {
  it('sprints 30 to 400 m', () => {
    const own = fitSessions().filter((f) => /^sprint-/.test(f.id));
    expect(own.map((f) => f.id)).toEqual(['sprint-30', 'sprint-60', 'sprint-100', 'sprint-200', 'sprint-400']);
    expect(own.every((f) => f.type === 'sprint' && f.steps.some((x) => x.kind === 'work'))).toBe(true);
  });
  it('gives a steeper hill more time and a longer one more rest', () => {
    const work = (m: number, slope: number) => hillSteps(m, 4, slope).filter((x) => x.kind === 'work');
    expect(work(100, 0.1)).toHaveLength(4);
    expect(work(100, 0.1)[0].secs).toBeGreaterThan(work(100, 0.03)[0].secs);
    const rest = (m: number) => hillSteps(m, 4, 0.05).find((x) => x.label === 'Walk back down')!.secs;
    expect(rest(200)).toBeGreaterThan(rest(100));
  });
  it('never targets a long run slower than 8:00, unless that would stop it being easy', () => {
    expect(longPace([400, 520])).toEqual([400, 480]);
    expect(longPace([330, 385])).toEqual([330, 385]);
    expect(longPace([500, 580])).toEqual([500, 580]);
    expect(paceRange([0, 480])).toBe('8:00 per km or faster');
    expect(longPaceFor(emptyState(), 'p')).toEqual({ pace: [0, 480], from: null });
  });
  it('reads backups from before hills, and keeps hills', () => {
    const { hills: _, ...old } = emptyState();
    expect(parseState(JSON.stringify(old))!.hills).toEqual([]);
    const h = { id: 'h', name: 'Test hill', metres: 200, climb: 12 };
    expect(parseState(JSON.stringify({ ...old, hills: [h] }))!.hills).toEqual([h]);
    expect(typeOf({ hill: { name: 'Test hill', metres: 100, reps: 6, slope: 0.06 } })).toBe('sprint');
  });
});

describe('field runs', () => {
  it('sprints to every line of the field from one goal line', () => {
    expect(linesOn(100).map(([, m]) => m)).toEqual([22, 40, 50, 60, 78, 100]);
    expect(lineTotal(100)).toBe(350);
    expect(linesOn(50).map(([, m]) => m)).toEqual([11, 20, 25, 30, 39, 50]);
    const steps = lineSteps(2, 100);
    expect(steps.filter((x) => x.kind === 'work')).toHaveLength(12);
    expect(steps.filter((x) => x.label.startsWith('Walk back'))).toHaveLength(11);
  });
  it('measures a figure eight', () => {
    expect(lengthOf(eightPath(100, 70))).toBeCloseTo(2 * Math.hypot(100, 70) + 140, 5);
    expect(eightSteps(4, 100, 70, 1500).filter((x) => x.kind === 'work').map((x) => x.secs)).toEqual([115, 115, 115, 115]);
  });
  it('keeps every cone on the court, and rests three times the work', () => {
    for (const d of DRILLS) for (const id of d.courts) {
      const c = COURTS[id];
      for (const [x, y] of [...d.cones(c), ...(d.path?.(c) ?? []), d.start(c)]) { expect(x >= 0 && x <= c.w).toBe(true); expect(y >= 0 && y <= c.d).toBe(true); }
    }
    const work = coneSteps(DRILLS.slice(0, 2), 4, 20).filter((x) => /Spider|shuttle/.test(x.label));
    expect(work.map((x) => x.secs)).toEqual([20, 60, 20, 60, 20, 60, 20]);
    expect(typeOf({ workoutId: 'field-cones' })).toBe('lap');
  });
  it('gives older records a field size', () => {
    const { field: _, ...settings } = emptyState().settings;
    expect(parseState(JSON.stringify({ ...emptyState(), settings: { ...settings, map: true } }))!.settings).toMatchObject({ map: true, field: { length: 100, width: 70 } });
  });
});

describe('5 km and 10 km plans', () => {
  const run = (planSession: string, day: number, more: Partial<Run> = {}): Run => ({ id: planSession, profileId: 'p', at: new Date(2026, 9, day, 8).toISOString(), secs: 1800, planSession, ...more });
  it('never lets a long run grow by more than a tenth', () => {
    for (const id of ['10k12', 'fast5', 'fast10']) {
      const plan = planById(id)!;
      const longs = plan.sessions.filter((x) => x.day === 3).map((x) => x.steps.find((y) => y.km)!.km!);
      expect(longs).toHaveLength(plan.weeks);
      longs.slice(1).forEach((km, i) => expect(km, `${id} week ${i + 2}`).toBeLessThanOrEqual(Math.max(...longs.slice(0, i + 1)) * 1.1 + 1e-9));
      expect(longs[0]).toBe(plan.needs);
      for (const w of longs.keys()) expect(plan.sessions.filter((x) => x.week === w + 1 && x.hard && !/time$/.test(x.title))).toHaveLength(1);
    }
  });
  it('keeps the beginner plan gentle to the end', () => {
    const work = planById('5k9')!.sessions.map((x) => x.steps.filter((y) => y.kind === 'work').reduce((n, y) => n + y.secs, 0) / 60);
    expect(work.slice(-6)).toEqual([24, 26, 28, 30, 20, 40]);
  });
  it('still knows the runs from the old plans', () => {
    expect(planById('5k')!.sessions.find((x) => x.id === '5k-8-3')!.title).toBe('Run 5 km');
    expect(planById('10k')!.sessions).toHaveLength(30);
    expect(RUN_PLANS.map((p) => p.id)).toEqual(['5k9', '10k12', 'fast5', 'fast10']);
  });
  it('places someone from the old plan in the longer one, without changing their runs', () => {
    const runs = [1, 2, 3].flatMap((w) => [1, 2, 3].map((d) => run(`10k-${w}-${d}`, w * 7 + d)));
    const s = state({ runs, runPlans: { p: '10k' } });
    const moved = { ...s, ...choosePlan(s, 'p', '10k12') };
    expect(moved.runs).toEqual(runs);
    expect(nextRun(moved, 'p', new Date(2026, 11, 1))!.id).toBe('10k12-4-1');
    expect(doneSessions(state({ runs: [run('5k-8-3', 1), run('5k-8-2', 2)] }), 'p')).toEqual(new Set(['5k-8-3', '5k9-9-3', '5k-8-2', '5k9-8-2']));
  });
  it('opens a week again and keeps its runs in the history', () => {
    const s = state({ runs: [run('5k9-1-1', 1), run('5k9-1-2', 3), run('5k9-1-3', 5), run('5k9-2-1', 8)], runPlans: { p: '5k9' } });
    const back = { ...s, ...repeatWeek(s, 'p', planById('5k9')!, 1) };
    expect(back.runs).toHaveLength(4);
    expect(nextRun(back, 'p', new Date(2026, 11, 1))!.id).toBe('5k9-1-1');
    expect([...doneSessions(back, 'p')]).toEqual(['5k9-2-1']);
    expect(typeOf(back.runs[0])).toBe('long');
  });
  it('starts a finished plan again', () => {
    const s = state({ runs: planById('fast5')!.sessions.map((x, i) => run(x.id, i + 1)), runPlans: {} });
    expect(doneSessions({ ...s, ...choosePlan(s, 'p', 'fast5') }, 'p').size).toBe(0);
  });
  it('fits distances and paces to the person', () => {
    const steps = planById('fast5')!.sessions.find((x) => x.id === 'fast5-2-1')!.steps;
    expect(planSteps(steps, state(), 'p')).toEqual(steps);
    const s = state({ runs: [run('x', 1, { km: 5, secs: 1500 })] });
    const p = pacesFor(s, 'p')!;
    expect(p.from).toBe('five');
    expect(p.of.easy[0]).toBeCloseTo(360, 5);
    expect(planSteps(steps, s, 'p').find((x) => x.aim)!.pace).toEqual(p.of.fast);
    const long = planById('fast5')!.sessions.find((x) => x.id === 'fast5-1-3')!.steps;
    expect(planSteps(long, state(), 'p').find((x) => x.km)!.secs).toBe(2400);
    expect(planSteps(long, s, 'p').find((x) => x.km)!.secs).toBeCloseTo(5 * longPaceFor(s, 'p').pace[1], -2);
    expect(longestLately(s, 'p', new Date(2026, 9, 20))).toBe(5);
  });
});
