import { exerciseById, isOwn } from '../data/exercises';
import { TESTS } from '../data/tests';
import { GOAL_KINDS } from './goals';
import { dateKey, firstOn } from './dates';
import type { MatchDay, State } from './types';

type Rec = Record<string, unknown>;
const obj = (v: unknown): v is Rec => !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v: unknown): v is string => typeof v === 'string' && v.length > 0;
const num = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
const date = (v: unknown) => text(v) && !Number.isNaN(Date.parse(v));
/** A record that belongs to a person and has a time. */
const mine = (r: Rec) => text(r.id) && text(r.profileId) && date(r.at);
const sport = (v: unknown) => v === 'tennis' || v === 'padel' || v === 'golf';
const mark = (v: unknown) => v === 1 || v === 2 || v === 3;
const planned = (i: unknown): i is Rec => obj(i) && text(i.exerciseId) && num(i.sets) && num(i.min) && num(i.max);
const logged = (i: unknown): i is Rec => planned(i) && Array.isArray(i.log) && i.log.every((l) => obj(l) && num(l.kg) && num(l.reps));

const LOADS = new Set(['barbell', 'dumbbell', 'kettlebell', 'machine', 'body', 'time']);
const program = (p: unknown): p is Rec => obj(p) && Array.isArray(p.days) && p.days.every((d) => obj(d) && text(d.id) && Array.isArray(d.items) && d.items.every(planned));
const template = (i: unknown): i is Rec => obj(i) && text(i.name) && Array.isArray(i.picks) && num(i.sets) && num(i.min) && num(i.max);
const DATE = /^\d{4}-\d\d-\d\d$/;
const weekly = (v: unknown) => obj(v) && (v.until === undefined || DATE.test(String(v.until))) && (v.skip === undefined || (Array.isArray(v.skip) && v.skip.every(text)));
/** What each kind of record needs so that no screen trips over it. */
const CHECKS: Record<string, (r: Rec) => boolean> = {
  profiles: (r) => text(r.id) && text(r.name),
  equipment: (r) => text(r.id) && text(r.name) && Array.isArray(r.unlocks),
  ownExercises: (r) => text(r.id) && isOwn(String(r.id)) && text(r.name) && text(r.main) && Array.isArray(r.helpers) && r.helpers.every(text) && LOADS.has(String(r.load)),
  measurements: (r) => mine(r) && obj(r.values),
  goals: (r) => mine(r) && text(r.kind) && r.kind in GOAL_KINDS && num(r.target),
  courts: (r) => mine(r) && sport(r.sport) && num(r.mins),
  checks: (r) => mine(r) && mark(r.sleep) && mark(r.energy) && mark(r.legs),
  tests: (r) => mine(r) && text(r.kind) && r.kind in TESTS && num(r.value),
  matches: (r) => text(r.id) && text(r.profileId) && DATE.test(String(r.date)) && (sport(r.sport) || r.sport === 'running' || r.sport === 'cycling')
    && (r.time === undefined || /^\d\d:\d\d$/.test(String(r.time))) && (r.km === undefined || num(r.km)) && (r.target === undefined || num(r.target)) && (r.repeat === undefined || weekly(r.repeat)),
  saved: (r) => text(r.id) && text(r.profileId) && program(r),
  templates: (r) => text(r.id) && text(r.name) && Array.isArray(r.days) && r.days.every((d) => obj(d) && Array.isArray(d.items) && d.items.every(template)),
  workouts: (r) => text(r.id) && text(r.name) && Array.isArray(r.items) && r.items.every(planned),
  sessions: (r) => mine(r) && Array.isArray(r.items) && r.items.every(logged),
  oneRms: (r) => mine(r) && text(r.exerciseId) && num(r.kg),
  runs: (r) => mine(r) && num(r.secs),
  routes: (r) => mine(r) && text(r.route) && num(r.km),
  hills: (r) => text(r.id) && text(r.name) && num(r.metres) && num(r.climb),
  rides: (r) => mine(r) && num(r.secs) && text(r.workoutId),
  ftps: (r) => mine(r) && num(r.watts),
  levels: (r) => num(r.level) && num(r.rpm) && num(r.watts),
};

/** Leaves out damaged records, so that one bad entry can't stop the app. Returns how many were left out. */
export function repair(s: State, now = new Date()): { state: State; dropped: number } {
  let dropped = 0;
  const out = { ...s } as State & Rec;
  for (const [k, ok] of Object.entries(CHECKS)) {
    const all = (s as unknown as Record<string, unknown[]>)[k];
    const good = all.filter((r) => obj(r) && ok(r));
    if (good.length === all.length) continue;
    dropped += all.length - good.length;
    (out as Rec)[k] = good;
  }
  out.profiles = out.profiles.map((p) => ({ ...p, level: p.level ?? 1, days: p.days ?? 3 }));
  const keep = <T,>(m: Record<string, T>, ok: (v: unknown) => boolean): Record<string, T> => {
    const good = Object.entries(m).filter(([, v]) => ok(v));
    dropped += Object.keys(m).length - good.length;
    return Object.fromEntries(good);
  };
  out.programs = keep(s.programs, program);
  out.light = keep(s.light, (l) => obj(l) && num(l.every));
  const own = new Set(out.ownExercises.map((e) => e.id));
  out.drafts = keep(s.drafts, (d) => obj(d) && mine(d) && Array.isArray(d.items) && d.items.every((i) => logged(i) && (isOwn(String(i.exerciseId)) ? own.has(String(i.exerciseId)) : exerciseById.has(String(i.exerciseId)))));
  const w = s.weights;
  if (w && [w.plates, w.kettlebells, w.bands].every(Array.isArray)) {
    const fine = { ...w, plates: w.plates.filter((x) => obj(x) && num(x.kg) && num(x.count)), kettlebells: w.kettlebells.filter(num), bands: w.bands.filter((x) => obj(x) && text(x.color) && num(x.kg)) };
    dropped += w.plates.length + w.kettlebells.length + w.bands.length - fine.plates.length - fine.kettlebells.length - fine.bands.length;
    out.weights = fine;
  }
  out.runPlans = keep(s.runPlans, text);
  out.ridePlans = keep(s.ridePlans, (p) => obj(p) && (p.id === 'feel' || p.id === 'power') && date(p.at) && (p.rides === 2 || p.rides === 3) && num(p.round));
  // Usual playing days became weekly events in the calendar, starting with the next one.
  const usual = out.profiles.flatMap((p): MatchDay[] => {
    const first = p.focus?.find(sport) as MatchDay['sport'] | undefined;
    return first && Array.isArray(p.playDays) ? p.playDays.filter((d) => Number.isInteger(d) && d >= 0 && d < 7)
      .map((d) => ({ id: `usual-${p.id}-${d}`, profileId: p.id, date: firstOn(dateKey(now), d), sport: first, big: false, repeat: {} })) : [];
  });
  if (usual.length) {
    const known = new Set(out.matches.map((m) => m.id));
    out.matches = [...out.matches, ...usual.filter((m) => !known.has(m.id))];
    out.profiles = out.profiles.map((p) => { if (!p.focus?.some(sport)) return p; const { playDays: _, ...rest } = p; return rest; });
  }
  return { state: out, dropped };
}
