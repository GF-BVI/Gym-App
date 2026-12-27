import { allExercises, canDo, exerciseById, EXERCISES, EXTRA, type Exercise, type Pattern } from '../data/exercises';
import { sportParts, type Part } from '../data/sports';
import { sportsOf } from './planner';
import { doneSets, maxHistory, roundTo, sessionsWith, tidy, workingMax } from './strength';
import { bandName, bandsFor, closest, helps, ownLoads } from './weights';
import { currentFor, GOAL_KINDS } from './goals';
import { credits, growing, MUSCLES, plannedVolume, setsIn, setTarget } from './volume';
import { breakShare, daysOff } from './season';
import type { Band, ExerciseLog, Focus, PersonGoal, Profile, Program, ProgramDay, ProgramItem, Scheme, Session, SetLog, Sport, State, Style } from './types';

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export function ownedSet(state: State): Set<string> {
  return new Set(state.equipment.flatMap((e) => e.unlocks));
}

export const BIG = new Set<Pattern>(['squat', 'hinge', 'lunge', 'hpush', 'vpush', 'hpull', 'vpull']);

const TEMPLATES: Record<2 | 3 | 4, { name: string; slots: Pattern[] }[]> = {
  2: [
    { name: 'Full body A', slots: ['squat', 'hpush', 'hpull', 'hinge', 'sidedelt', 'core'] },
    { name: 'Full body B', slots: ['hinge', 'vpush', 'vpull', 'lunge', 'biceps', 'core'] },
  ],
  3: [
    { name: 'Full body A', slots: ['squat', 'hpush', 'hpull', 'sidedelt', 'core'] },
    { name: 'Full body B', slots: ['hinge', 'vpush', 'vpull', 'quads', 'triceps', 'core'] },
    { name: 'Full body C', slots: ['lunge', 'hpush', 'hpull', 'hams', 'biceps', 'calves'] },
  ],
  4: [
    { name: 'Upper body A', slots: ['hpush', 'hpull', 'vpush', 'biceps', 'triceps'] },
    { name: 'Lower body A', slots: ['squat', 'hinge', 'quads', 'calves', 'core'] },
    { name: 'Upper body B', slots: ['vpull', 'hpush', 'hpull', 'sidedelt', 'reardelt'] },
    { name: 'Lower body B', slots: ['hinge', 'lunge', 'hams', 'calves', 'core'] },
  ],
};

/** With several choices, the one that needs the heaviest work decides sets and reps. */
export const styleOf = (f: Focus[]): Style =>
  f.includes('stronger') ? 'strength' : f.includes('muscle') ? 'muscle' : f.includes('fitter') ? 'fitness' : 'muscle';

/** Extra patterns for the general days. Golf, tennis and padel use a merged program instead. */
const SPORT_EXTRAS: Partial<Record<Focus, Pattern[]>> = {
  running: ['calves', 'lunge', 'core', 'hams'],
  cycling: ['quads', 'hinge', 'core', 'hpull'],
};

export const PATTERN_WORDS: Partial<Record<Pattern, string>> = {
  calves: 'calves', lunge: 'single-leg strength', core: 'core', hams: 'hamstrings', reardelt: 'shoulders', hips: 'inner and outer hips',
  hinge: 'glutes and back of the legs', hpush: 'chest and arms', hpull: 'upper back', quads: 'quads',
};

/** Extras for all chosen sports, taken in turns, at most two a day so workouts stay a sensible length. */
export function sportSlots(focus: Focus[], days: number): Pattern[] {
  const lists = focus.flatMap((f) => (SPORT_EXTRAS[f] ? [SPORT_EXTRAS[f]] : []));
  const turns = Array.from({ length: Math.max(0, ...lists.map((l) => l.length)) }, (_, i) => lists.flatMap((l) => l.slice(i, i + 1))).flat();
  return [...new Set(turns)].slice(0, days * 2);
}

/** Tops up a day when little equipment is owned. */
const FILLERS: Pattern[] = ['cardio', 'core', 'squat', 'hpush', 'hinge', 'lunge'];

/** Used when nothing owned fits the first choice. */
export const FALLBACK: Partial<Record<Pattern, Pattern[]>> = {
  vpull: ['hpull'], quads: ['lunge', 'squat'], hams: ['hinge'], sidedelt: ['vpush', 'reardelt'],
  reardelt: ['hpull'], biceps: ['hpull', 'core'], triceps: ['hpush'], calves: ['core'], hips: ['lunge'], traps: ['reardelt', 'hpull'], forearm: ['biceps'], power: ['cardio'], rotation: ['core'], cuff: ['reardelt'], chest: ['hpush'],
};

/** Sit in a big movement pattern but suit moderate loads. */
export const NOT_HEAVY = new Set(['db-pullover', 'kb-swing', 'pull-through', 'cable-split-squat', 'cable-squat']);

function prescribe(e: Exercise, goal: Style, level: number): ProgramItem {
  const big = BIG.has(e.pattern) && !NOT_HEAVY.has(e.id);
  const sets = big && level > 1 ? 4 : 3;
  if (e.pattern === 'power') return { exerciseId: e.id, sets: 3, ...(e.load === 'time' ? { min: 10, max: 15 } : { min: 3, max: 5 }) };
  if (e.pattern === 'cuff' || e.pattern === 'forearm') return { exerciseId: e.id, sets: 2, min: 12, max: 15 };
  if (e.load === 'time') return { exerciseId: e.id, sets: 3, min: 20, max: 60 };
  if (e.load === 'body') return { exerciseId: e.id, sets: 3, min: e.level === 3 ? 3 : 8, max: e.level === 3 ? 10 : 20 };
  // Beginners get a few more reps, to practise with lighter loads.
  if (goal === 'strength' && big) return { exerciseId: e.id, sets, ...(level === 1 ? { min: 6, max: 8 } : { min: 4, max: 6 }) };
  if (goal === 'fitness') return { exerciseId: e.id, sets: 3, min: 12, max: 15 };
  return { exerciseId: e.id, sets, min: big ? 8 : 10, max: big ? 12 : 15 };
}

function pick(pattern: Pattern, profile: Profile, owned: Set<string>, week: Set<string>, day: Set<string>): Exercise | null {
  for (const p of [pattern, ...(FALLBACK[pattern] ?? [])]) {
    const options = EXERCISES.filter((e) => e.pattern === p && !EXTRA.has(e.id) && e.level <= profile.level && canDo(e, owned) && !day.has(e.id));
    const score = (e: Exercise) =>
      (week.has(e.id) ? -10 : 0) + // variety across the week
      (e.load !== 'body' && e.load !== 'time' ? 4 : 0) + // loads that can grow in small steps
      (e.level === profile.level ? 1 : 0) +
      (styleOf(profile.focus) === 'strength' && e.load === 'barbell' ? 2 : 0);
    options.sort((a, b) => score(b) - score(a));
    if (options[0]) return options[0];
  }
  return null;
}

const LOWER = new Set<Pattern>(['squat', 'hinge', 'lunge', 'quads', 'hams', 'calves']);

/** Sets for an exercise the person has a target in, starting from what they can do now. */
function towards(e: Exercise, goal: PersonGoal, now: number | null, level: number): ProgramItem {
  if (e.load !== 'body' && e.load !== 'time') return prescribe(e, 'strength', level);
  const floor = e.load === 'time' ? 10 : 1;
  const min = Math.max(floor, Math.round((now ?? (e.load === 'time' ? 20 : 4)) * 0.6));
  return { exerciseId: e.id, sets: 4, min, max: Math.max(min, goal.target) };
}

const GROUPS: Partial<Record<Pattern, string>> = { squat: 'legs', hinge: 'legs', lunge: 'legs', lateral: 'legs', hpush: 'push', vpush: 'push', hpull: 'pull', vpull: 'pull' };
const groupOf = (id: string) => { const p = exerciseById.get(id)!.pattern; return GROUPS[p] ?? p; };

/** One day of the merged program from the equipment owned. Goal exercises take the place of the part they match. */
function sportDay(name: string, sports: Sport[], parts: Part[], profile: Profile, owned: Set<string>, goals: ProgramItem[]): ProgramDay {
  const used = new Set(goals.map((g) => g.exerciseId));
  const taken = goals.map((g) => groupOf(g.exerciseId));
  const heavy = profile.focus.includes('stronger') || profile.focus.includes('muscle');
  const items = parts.flatMap((p): ProgramItem[] => {
    const e = p.pick.map((id) => exerciseById.get(id)!).find((x) => canDo(x, owned) && x.level <= profile.level && !used.has(x.id));
    if (!e) return [];
    const at = taken.indexOf(groupOf(e.id));
    if (at >= 0) { taken.splice(at, 1); return []; }
    used.add(e.id);
    // Getting stronger or building muscle sets the reps of the big lifts.
    // For muscle, every part starts small, and topUp then gives the sets to the muscles that need them.
    if (heavy && BIG.has(e.pattern)) { const i = prescribe(e, styleOf(profile.focus), profile.level); return [growing(profile) ? { ...i, sets: 3 } : i]; }
    // Bodyweight versions need more reps to be useful.
    const more = e.load === 'body' && e.pattern !== 'power' ? 5 : 0;
    return [{ exerciseId: e.id, sets: growing(profile) && (e.pattern === 'rotation' || e.pattern === 'core') ? 2 : p.sets, ...(e.load === 'time' && p.max < 15 ? { min: 20, max: 30 } : { min: p.min, max: p.max + more }) }];
  });
  const power = items.filter((i) => exerciseById.get(i.exerciseId)!.pattern === 'power');
  return { id: uid(), name, sports, items: [...power, ...goals, ...items.filter((i) => !power.includes(i))] };
}

/** The set and rep plan for each strength goal the person can train for with their equipment. */
function goalItems(profile: Profile, owned: Set<string>, state?: State): { e: Exercise; item: ProgramItem }[] {
  return (state?.goals.filter((x) => x.profileId === profile.id) ?? []).flatMap((g) => {
    let e = exerciseById.get(GOAL_KINDS[g.kind].exerciseId ?? '');
    const now = state ? currentFor(state, profile.id, g.kind, g) : null;
    // No full rep yet: use the assisted version if there is one.
    if (g.kind === 'pullup' && (now ?? 0) < 1) e = exerciseById.get('band-pulldown');
    if (!e || !canDo(e, owned)) return [];
    return [{ e, item: e.id === 'band-pulldown' ? prescribe(e, 'muscle', profile.level) : towards(e, g, now, profile.level) }];
  });
}

export function buildProgram(profile: Profile, owned: Set<string>, state?: State): Program {
  const week = new Set<string>();
  const n = profile.days;
  const wanted = goalItems(profile, owned, state);
  const sports = sportsOf(profile);
  if (sports.length) {
    const extra = { run: profile.focus.includes('running'), ride: profile.focus.includes('cycling') };
    const days = Array.from({ length: n }, (_, d) => {
      // Each goal gets two days a week, and goals take turns.
      const goals = wanted.filter(({ e }, i) => wanted.findIndex((w) => w.e.id === e.id) === i).filter((_, i) => n === 2 || i % n === d || (i + 2) % n === d).map((w) => ({ ...w.item }));
      return sportDay(`Full body ${'ABCD'[d]}`, sports, sportParts(sports, d, profile.level, extra), profile, owned, goals);
    });
    return grow({ id: uid(), createdAt: new Date().toISOString(), days }, profile, owned, state);
  }
  const plan = TEMPLATES[n].map((t) => ({ name: t.name, goals: [] as ProgramItem[], slots: [...t.slots] }));

  for (const { e, item } of wanted) {
    const on = n === 4 ? (LOWER.has(e.pattern) ? [1, 3] : [0, 2]) : n === 3 ? [0, 2] : [0, 1];
    for (const d of on)
      if (!plan[d].goals.some((i) => i.exerciseId === e.id))
        plan[d].goals.push(item);
  }
  sportSlots(profile.focus, n).forEach((slot, i) => {
    const d = plan[i % n];
    if (!d.slots.includes(slot)) d.slots.push(slot);
  });

  const days: ProgramDay[] = plan.map((t) => {
    const day = new Set(t.goals.map((i) => i.exerciseId));
    const items = [...t.goals];
    const covered = t.goals.map((i) => exerciseById.get(i.exerciseId)!.pattern);
    const slots = t.slots.filter((p) => { const i = covered.indexOf(p); if (i >= 0) covered.splice(i, 1); return i < 0; });
    const size = items.length + slots.length;
    for (const slot of [...slots, ...FILLERS]) {
      if (items.length >= Math.max(4, size)) break;
      const e = pick(slot, profile, owned, week, day);
      if (!e) continue;
      week.add(e.id);
      day.add(e.id);
      items.push(prescribe(e, styleOf(profile.focus), profile.level));
    }
    return { id: uid(), name: t.name, items };
  });
  return grow({ id: uid(), createdAt: new Date().toISOString(), days }, profile, owned, state);
}

const grow = (p: Program, profile: Profile, owned: Set<string>, state?: State) => (growing(profile) ? topUp(trim(p, profile, state), profile, owned, state) : p);

/** Most work in one session, so that it stays doable. Our own limits. */
export const DAY_SETS = { 1: 20, 2: 24, 3: 24 } as const;
const DAY_ITEMS = 9;
const EXTRA_PATTERNS: Pattern[] = ['hpush', 'chest', 'vpush', 'sidedelt', 'reardelt', 'hpull', 'vpull', 'biceps', 'triceps', 'squat', 'quads', 'hinge', 'hams', 'lunge', 'calves', 'core'];

/** Takes sets off a day that starts over the limit, from the exercise with the most sets and the last one first. */
function trim(program: Program, profile: Profile, state?: State): Program {
  const fixed = goalLifts(profile, state);
  return { ...program, days: program.days.map((d) => {
    const items = d.items.map((i) => ({ ...i }));
    while (setsIn(items) > DAY_SETS[profile.level]) {
      const top = items.filter((i) => !fixed.has(i.exerciseId) && i.sets > 2).reduce<ProgramItem | null>((a, b) => (a && a.sets > b.sets ? a : b), null);
      if (!top) break;
      top.sets--;
    }
    return { ...d, items };
  }) };
}
/** Lifts with a target of their own keep the sets that target needs. */
const goalLifts = (profile: Profile, state?: State) => new Set((state?.goals ?? []).filter((g) => g.profileId === profile.id).map((g) => GOAL_KINDS[g.kind].exerciseId));

/**
 * Adds sets, and exercises where needed, until each muscle gets its weekly sets or the days are full.
 * Nothing is removed or lowered, so it also works on a program the person has edited.
 */
export function topUp(program: Program, profile: Profile, owned: Set<string>, state?: State): Program {
  const days = program.days.map((d) => ({ ...d, items: d.items.map((i) => ({ ...i })) }));
  const most = profile.level === 1 ? 4 : 5;
  const fixed = goalLifts(profile, state);
  const patternsOf = (items: ProgramItem[]) => items.flatMap((i) => { const e = exerciseById.get(i.exerciseId); return e && e.pattern !== 'core' && e.pattern !== 'power' ? [e.pattern] : []; });
  // A lower body day stays a lower body day, and the same for upper.
  const kinds = days.map((d) => { const low = patternsOf(d.items).map((p) => LOWER.has(p)); return low.every(Boolean) ? 'lower' : low.some(Boolean) ? 'full' : 'upper'; });
  const fits = (p: Pattern, d: number) => p === 'core' || kinds[d] === 'full' || (kinds[d] === 'lower') === LOWER.has(p);

  for (let guard = 0; guard < 200; guard++) {
    const now = plannedVolume(days);
    /** Progress towards the targets for each set added. Muscles that are furthest behind count most. */
    const gain = (e: Exercise, sets: number) => {
      const c = credits(e);
      return MUSCLES.reduce((n, m) => {
        const goal = setTarget(m, profile.level);
        const short = Math.max(0, goal - now[m]);
        return n + (Math.min(short, (c[m] ?? 0) * sets) / goal) * (1 + short / goal);
      }, 0) / sets;
    };
    let best: { score: number; run: () => void } | null = null;
    const offer = (score: number, run: () => void) => { if (score > 1e-6 && score > (best?.score ?? 0)) best = { score, run }; };
    days.forEach((day, d) => {
      const room = DAY_SETS[profile.level] - setsIn(day.items);
      if (!day.items.length || room < 1) return;
      for (const i of day.items) {
        const e = exerciseById.get(i.exerciseId);
        // Emptier days first when it makes no other difference.
        if (e && !i.scheme && i.sets < most && !fixed.has(e.id)) offer(gain(e, 1) * (1 + room / 1000), () => { i.sets++; });
      }
      if (room < 3 || day.items.length >= DAY_ITEMS) return;
      const here = new Set(day.items.map((i) => i.exerciseId));
      for (const p of EXTRA_PATTERNS) {
        const e = fits(p, d) ? pick(p, profile, owned, new Set(), here) : null;
        // Repeating a loaded exercise later in the week beats a new one without weights. It takes longer than an extra set, so it has to add clearly more,
        // and more still without a weight that can grow.
        if (e && e.pattern === p) offer(gain(e, 3) * (e.load === 'body' || e.load === 'time' ? 0.55 : 0.75) * (1 + room / 1000), () => { day.items.push({ ...prescribe(e, styleOf(profile.focus), profile.level), sets: 3 }); });
      }
    });
    if (!best) break;
    (best as { run: () => void }).run();
  }
  return { ...program, days };
}

export const defaultItem = (e: Exercise, profile: Profile) => prescribe(e, styleOf(profile.focus), profile.level);

export function nextDay(state: State, profileId: string): ProgramDay | null {
  const days = state.programs[profileId]?.days ?? [];
  if (!days.length) return null;
  const last = state.sessions
    .filter((s) => s.profileId === profileId && days.some((d) => d.id === s.dayId))
    .sort((a, b) => b.at.localeCompare(a.at))[0];
  const i = last ? days.findIndex((d) => d.id === last.dayId) : -1;
  return days[(i + 1) % days.length];
}

/** Heaviest weight the owned machine for an exercise allows, if known. */
export function stackLimit(state: State, e: Exercise): number | null {
  if (e.load !== 'machine' || !e.needs.length) return null;
  const fits = state.equipment.filter((q) => q.unlocks.some((id) => e.needs[0].includes(id)));
  return fits.length && fits.every((q) => q.stackKg) ? Math.max(...fits.map((q) => q.stackKg!)) : null;
}

export interface Target { kg: number; reps: number; why: string; band?: Band; /** Weight and reps for each set, when they differ. */ each?: { kg: number; reps: number }[] }

/**
 * What to do next on an exercise. Add reps until every set reaches the top of
 * the range, then add weight. Back off after a session that missed the range
 * or was all-out.
 */
/** Where to start again after weeks without strength work. Null when there was no long break. */
function afterBreak(state: State, profileId: string, item: ProgramItem, e: Exercise, now: Date): Target | null {
  const past = pastWith(state, profileId, e.id).at(-1);
  if (!past || e.pattern === 'power') return null;
  const off = daysOff(state, profileId, past.at, now);
  const share = breakShare(off);
  if (share === 1) return null;
  const why = `You had ${Math.round(off / 7)} weeks without strength work, so start lighter and build up again.`;
  const weighted = e.load !== 'body' && e.load !== 'time';
  if (item.scheme && !item.scheme.most) {
    // A published program keeps its reps and gets less weight.
    const t = schemeTarget(state, profileId, item, item.scheme, e);
    if (!weighted || !t.kg) return t.why.startsWith(why) ? t : { ...t, why: `${why} ${t.why}` };
    const less = (kg: number) => Math.min(kg, loadable(state, e, kg * share));
    return { ...t, kg: less(t.kg), ...(t.each ? { each: t.each.map((x) => ({ ...x, kg: less(x.kg) })) } : {}), why: `${why} Begin with ${tidy(less(t.kg))} kg instead of ${tidy(t.kg)}.` };
  }
  const { same, other } = lastOf(state, profileId, item, e);
  const sets = doneSets((same ?? other)?.log ?? []);
  if (!sets.length) return null;
  const bands = bandsFor(state, e);
  if (bands.length) {
    const used = sets.at(-1)?.band;
    const at = used ? bands.findIndex((b) => b.color === used.color && b.kg === used.kg) : -1;
    if (at < 0) return null;
    const band = bands[Math.max(0, at - (share < 0.8 ? 2 : 1))];
    return { kg: 0, band, reps: item.min, why: `${why} Use your ${bandName(band)} for ${item.min} reps.` };
  }
  // Sets with a very different number of reps are worked out for this range first.
  const kg = (weighted && !same ? idealFor(state, profileId, e, item.min, other) : null) ?? Math.max(...sets.map((s) => s.kg));
  if (kg > 0 && e.load !== 'body' && e.load !== 'time') {
    const loads = ownLoads(state, e);
    const jump = state.jumps[e.load];
    const less = loads ? closest(loads, kg * share) : Math.max(Math.min(jump, kg), Math.floor((kg * share) / jump + 1e-6) * jump);
    return { kg: Math.min(kg, less), reps: item.min, why: `${why} ${tidy(Math.min(kg, less))} kg instead of ${tidy(kg)}.` };
  }
  const low = Math.min(...sets.map((s) => s.reps));
  const reps = Math.max(1, Math.round(Math.min(low, item.max) * share));
  return { kg: 0, reps, why: `${why} Aim for ${reps} ${e.load === 'time' ? 'seconds' : 'reps'}.` };
}
export function nextTarget(state: State, profileId: string, item: ProgramItem, now = new Date()): Target {
  const e = exerciseById.get(item.exerciseId)!;
  const back = afterBreak(state, profileId, item, e, now);
  if (back) return back;
  if (item.scheme && !item.scheme.most) return schemeTarget(state, profileId, item, item.scheme, e);
  const bands = bandsFor(state, e);
  if (bands.length) return bandTarget(state, profileId, item, e, bands);
  const t = freeTarget(state, profileId, item, e);
  const loads = ownLoads(state, e);
  if (loads && t.kg > 0 && !loads.includes(t.kg)) {
    const kg = closest(loads, t.kg);
    return { ...t, kg, why: `${tidy(kg)} kg is the closest you can use with the weights on your list. Aim for ${t.reps} reps.` };
  }
  const limit = stackLimit(state, e);
  if (limit === null || t.kg <= limit) return t;
  return { kg: limit, reps: item.max, why: `You're at the top of your ${tidy(limit)} kg stack. Lower for three seconds on each rep, or add reps.` };
}

/** Sessions that say something about the next one. Lighter weeks don't. */
const pastWith = (state: State, profileId: string, id: string) => sessionsWith(state, profileId, id).filter((x) => !x.light);

/** The last time this exercise was done in the same way, and the last time it was done at all. */
function lastOf(state: State, profileId: string, item: ProgramItem, e: Exercise): { same?: ExerciseLog; other?: ExerciseLog } {
  const logs = pastWith(state, profileId, e.id).flatMap((x) => x.items.filter((i) => i.exerciseId === e.id && doneSets(i.log).length)).reverse();
  const timed = (i: ProgramItem) => !!i.scheme?.minutes;
  const alike = logs.filter((i) => timed(i) === timed(item));
  const weighted = e.load !== 'body' && e.load !== 'time';
  // Heavy sets of 5 say little about light sets of 15, so each range follows its own line.
  const same = alike.find((i) => !weighted || (i.min <= item.max && item.min <= i.max));
  return { same, other: alike[0] ?? logs.find((i) => !timed(i)) };
}

/** A weight this person can really load, closest to the one asked for. */
function loadable(state: State, e: Exercise, kg: number): number {
  const loads = ownLoads(state, e);
  const jump = state.jumps[e.load as keyof State['jumps']] ?? 1;
  const limit = stackLimit(state, e);
  return Math.min(limit ?? Infinity, loads ? closest(loads, kg) : Math.max(jump, roundTo(kg, jump)));
}
function heavier(state: State, e: Exercise, kg: number): number {
  const loads = ownLoads(state, e);
  const up = loads ? loads.find((l) => l > kg) ?? kg : kg + (state.jumps[e.load as keyof State['jumps']] ?? 1);
  return Math.min(stackLimit(state, e) ?? Infinity, up);
}
function lighter(state: State, e: Exercise, kg: number): number {
  const loads = ownLoads(state, e);
  const jump = state.jumps[e.load as keyof State['jumps']] ?? 1;
  return loads ? [...loads].reverse().find((l) => l < kg) ?? kg : Math.max(jump, Math.min(kg - jump, roundTo(kg * 0.93, jump)));
}
/** Weight that leaves two reps in reserve at this number of reps, from a max or else from the last sets. */
function idealFor(state: State, profileId: string, e: Exercise, reps: number, last?: ExerciseLog): number | null {
  const max = workingMax(state, profileId, e.id)?.kg
    ?? (last ? Math.max(...doneSets(last.log).map((x) => x.kg * (1 + Math.min(20, x.reps) / 30))) : 0);
  return max ? loadable(state, e, max / (1 + (reps + 2) / 30)) : null;
}

/** Targets for the ways of counting that published programs use. */
function schemeTarget(state: State, profileId: string, item: ProgramItem, s: Scheme, e: Exercise): Target {
  const plain: ProgramItem = { ...item, scheme: undefined };
  const weighted = e.load !== 'body' && e.load !== 'time';
  const { same, other } = lastOf(state, profileId, item, e);
  const kind = same?.scheme && JSON.stringify(same.scheme) === JSON.stringify(s) ? same : undefined;
  const log = kind ? doneSets(kind.log) : [];
  const jump = weighted ? state.jumps[e.load as keyof State['jumps']] : 0;
  const start = (reps: number) => (weighted ? idealFor(state, profileId, e, reps, other) : null) ?? 0;
  const pickOne = (reps: number) => `First time. Pick a weight you could lift for ${reps + 3} reps.`;
  const kgWord = (kg: number) => `${tidy(kg)} kg`;

  if (s.percent) {
    const key = JSON.stringify(s.percent);
    const from = state.programs[profileId]?.startedAt ?? '';
    const done = pastWith(state, profileId, e.id).filter((x) => x.at >= from && x.items.some((i) => i.exerciseId === e.id && JSON.stringify(i.scheme?.percent) === key)).length;
    const share = s.percent[Math.min(done, s.percent.length - 1)];
    const max = maxHistory(state, profileId, e.id).filter((m) => m.tested).at(-1) ?? workingMax(state, profileId, e.id);
    if (!max) return { kg: 0, reps: item.min, why: `This day uses ${share}% of your max. Record your max on the exercise page, or pick a weight you could lift for ${item.min + 3} reps.` };
    const kg = loadable(state, e, (max.kg * share) / 100);
    const which = s.percent.length > 1 ? (done >= s.percent.length ? `You did all ${s.percent.length} steps. Test your max again before you go on. ` : `Step ${done + 1} of ${s.percent.length}. `) : '';
    return { kg, reps: item.min, why: `${which}${share}% of your ${kgWord(max.kg)} max is ${kgWord((max.kg * share) / 100)}${kg === (max.kg * share) / 100 ? '' : `, and ${kgWord(kg)} is the closest you can use`}.` };
  }
  if (s.minutes) {
    const unit = e.load === 'time' ? 'seconds' : 'reps';
    const go = `Start a clock for ${s.minutes} minutes and count all your ${unit}. Put the weight down when you need to, then carry on.`;
    const last = log[0];
    if (!last) return { kg: start(20), reps: item.min, why: `${go} Pick a weight you could lift about 20 times.` };
    if (weighted && last.kg && last.reps >= item.max) return { kg: heavier(state, e, last.kg), reps: Math.round(last.reps * 0.8), why: `${last.reps} ${unit} last time. Go a little heavier. ${go}` };
    return { kg: last.kg, reps: last.reps + (unit === 'seconds' ? 5 : 1), why: `${last.reps} ${unit} last time${last.kg ? ` with ${kgWord(last.kg)}` : ''}. Try to beat it. ${go}` };
  }
  if (bandsFor(state, e).length) {
    const t = nextTarget(state, profileId, plain);
    return { ...t, each: (s.reps ?? Array.from({ length: item.sets }, () => item.min)).map((reps) => ({ kg: 0, reps })) };
  }
  if (s.reps) {
    // The first set decides, and the others are worked out from it so that each feels about as hard.
    const made = log.length >= s.reps.length && s.reps.every((r, i) => log[i].reps >= r);
    const short = Math.max(0, ...log.slice(0, s.reps.length).map((l, i) => s.reps![i] - l.reps));
    const was = log[0]?.kg ?? 0;
    const kg = !log.length ? start(s.reps[0]) : !weighted || !was ? was : made ? heavier(state, e, was) : short > 2 ? lighter(state, e, was) : was;
    const each = s.reps.map((reps) => ({ reps, kg: weighted && kg ? (reps === s.reps![0] ? kg : loadable(state, e, (kg * (1 + (s.reps![0] + 2) / 30)) / (1 + (reps + 2) / 30))) : kg }));
    const list = s.reps.join(', ');
    const why = !log.length ? (kg ? `${list} reps. The weights are worked out from what you logged before.` : weighted ? `${list} reps. ${pickOne(s.reps[0])}` : `${list} reps with good form.`)
      : made ? (weighted && was ? (kg > was ? `You made every set. Start with ${kgWord(kg)}.` : `You made every set at ${kgWord(kg)}, the heaviest you have. Lower for three seconds on each rep.`) : 'You made every set. Slow each rep down, or swap in a harder exercise.')
      : short > 2 && kg < was ? `Last time you were ${short} reps short on a set. Start with ${kgWord(kg)} and build back up.` : `${list} reps. Same again until you make every set.`;
    return { kg: each[0].kg, reps: s.reps[0], why, each };
  }
  if (s.total) {
    const per = Math.ceil(s.total / item.sets);
    const sum = log.slice(0, kind?.sets ?? item.sets).reduce((n, l) => n + l.reps, 0);
    const was = log[0]?.kg ?? 0;
    const kg = !log.length ? start(per) : !weighted || !was ? was : sum >= s.total ? heavier(state, e, was) : sum < s.total * 0.75 ? lighter(state, e, was) : was;
    const each = Array.from({ length: item.sets }, () => ({ kg, reps: per }));
    if (s.less) each.push({ kg: weighted && kg ? Math.max(jump, loadable(state, e, kg * (1 - s.less / 100))) : kg, reps: per + 3 });
    const goal = `Get ${s.total} reps over ${item.sets} sets, split as you like.${s.less ? ` Then one set with ${s.less}% less weight, for as many good reps as you can.` : ''}`;
    return { kg, reps: per, each, why: !log.length ? `${goal}${kg ? '' : weighted ? ` ${pickOne(per)}` : ''}` : `${sum} reps last time. ${sum >= s.total && kg > was ? `Go up to ${kgWord(kg)}. ` : kg < was ? `Drop to ${kgWord(kg)}. ` : ''}${goal}` };
  }
  return nextTarget(state, profileId, plain);
}

/** Same rule as for weights: more reps first, then the next band. Bands come easiest first. */
function bandTarget(state: State, profileId: string, item: ProgramItem, e: Exercise, bands: Band[]): Target {
  const last = lastOf(state, profileId, item, e).same;
  const sets = last ? doneSets(last.log) : [];
  const used = sets.at(-1)?.band;
  // Before bands were listed, some people typed the resistance as a weight.
  const kg = used?.kg ?? sets.at(-1)?.kg;
  if (!last || !kg) return { kg: 0, band: bands[0], reps: item.min, why: `Start with your ${bandName(bands[0])}, the easiest you have for this. Aim for ${item.min} good reps.` };

  const at = Math.max(0, used ? bands.findIndex((b) => b.color === used.color && b.kg === used.kg) : -1);
  const known = !!used && bands[at].color === used.color && bands[at].kg === used.kg;
  const now = known ? at : bands.indexOf(bands.reduce((a, b) => (Math.abs(b.kg - kg) < Math.abs(a.kg - kg) ? b : a)));
  const band = bands[now];
  if (!known) return { kg: 0, band, reps: item.min, why: `Your ${bandName(band)} is the closest to what you used last time. Aim for ${item.min} reps.` };

  const same = sets.filter((s) => s.band?.color === band.color && s.band.kg === band.kg);
  const low = Math.min(...same.map((s) => s.reps));
  const rated = same.filter((s) => s.effort);
  const hard = rated.length > 0 && rated.reduce((n, s) => n + s.effort!, 0) / rated.length > 9;
  if (low < item.min) {
    const easier = bands[now - 1];
    return easier ? { kg: 0, band: easier, reps: item.min, why: `Last time you got ${low} reps with your ${bandName(band)}, under your range. Go back to your ${bandName(easier)}.` }
      : { kg: 0, band, reps: item.min, why: `This is your easiest band for this. Stay with it and aim for ${item.min} reps.` };
  }
  if (low >= item.max && same.length === sets.length && sets.length >= last.sets) {
    if (hard) return { kg: 0, band, reps: item.max, why: `You reached ${item.max} reps, but it was close to all-out. Repeat your ${bandName(band)} once more.` };
    const next = bands[now + 1];
    if (next) return { kg: 0, band: next, reps: item.min, why: `Every set reached ${item.max} reps. Move to your ${bandName(next)}${helps(e.id) ? ', which helps you less' : ''}.` };
    return { kg: 0, band, reps: item.max, why: helps(e.id) ? 'This is your lightest band. Try a pull-up without one.' : 'This is your strongest band. Lower for three seconds on each rep, or stand further from the anchor.' };
  }
  const reps = Math.min(low + 1, item.max);
  return { kg: 0, band, reps, why: `Same band, ${bandName(band)}. Aim for ${reps} reps on every set.` };
}

function freeTarget(state: State, profileId: string, item: ProgramItem, e: Exercise): Target {
  if (e.pattern === 'power') return { kg: 0, reps: item.min, why: `Do ${item.min} to ${item.max} fast, clean ${e.load === 'time' ? 'seconds' : 'reps'} while you're fresh. Stop when you slow down.` };
  const weighted = e.load !== 'body' && e.load !== 'time';
  const jump = weighted ? state.jumps[e.load as keyof State['jumps']] : 0;
  const loads = ownLoads(state, e);
  const unit = e.load === 'time' ? 'seconds' : 'reps';
  const { same: last, other } = lastOf(state, profileId, item, e);

  if (!last) {
    const max = weighted ? workingMax(state, profileId, e.id) : null;
    if (max) {
      // Two reps in reserve at the bottom of the range.
      const ideal = max.kg / (1 + (item.min + 2) / 30);
      const kg = loads ? closest(loads, ideal) : Math.max(jump, roundTo(ideal, jump));
      return { kg, reps: item.min, why: `${other ? '' : 'First time. '}${tidy(kg)} kg is based on your ${tidy(Math.round(max.kg * 2) / 2)} kg max.` };
    }
    const from = weighted && other ? idealFor(state, profileId, e, item.min, other) : null;
    if (from) return { kg: from, reps: item.min, why: `${tidy(from)} kg is worked out from your last sets, which had a different number of reps.` };
    if (weighted) return { kg: 0, reps: item.min, why: `First time. Pick a weight you could lift for ${item.min + 3} reps, and stop at ${item.min}.` };
    return { kg: 0, reps: item.min, why: `First time. Aim for ${item.min} ${unit} with good form.` };
  }

  const sets = doneSets(last.log);
  const kg = Math.max(...sets.map((s) => s.kg));
  const top = sets.filter((s) => s.kg === kg);
  const low = Math.min(...top.map((s) => s.reps));
  const rated = top.filter((s) => s.effort);
  const effort = rated.length ? rated.reduce((n, s) => n + s.effort!, 0) / rated.length : null;
  const full = sets.length >= last.sets;

  if (weighted && kg > 0) {
    if (low < item.min) {
      const lower = loads ? closest(loads, kg * 0.93) : Math.max(jump, Math.min(kg - jump, roundTo(kg * 0.93, jump)));
      if (lower < kg) return { kg: lower, reps: item.min, why: `Last time you got ${low} reps at ${tidy(kg)} kg, under your range. Drop to ${tidy(lower)} kg and build back up.` };
      return { kg, reps: item.min, why: `This is your lightest step. Stay at ${tidy(kg)} kg and aim for ${item.min} reps.` };
    }
    if (low >= item.max && full && top.length === sets.length) {
      if (effort !== null && effort > 9) return { kg, reps: item.max, why: `You reached ${item.max} reps, but it was close to all-out. Repeat ${tidy(kg)} kg once more.` };
      const up = loads ? loads.find((l) => l > kg) : kg + jump;
      if (!up) return { kg, reps: item.max, why: `${tidy(kg)} kg is the heaviest on your list. Lower for three seconds on each rep, or add reps.` };
      if (loads && up > kg * 1.1) {
        // Reps at this weight that suggest the bottom of the range is possible with the next one.
        const ready = Math.min(item.max + 8, Math.ceil(30 * ((up / kg) * (1 + item.min / 30) - 1)));
        if (low < ready) return { kg, reps: low + 1, why: `Your next weight is ${tidy(up)} kg, a big step from ${tidy(kg)} kg. Build up to ${ready} reps first.` };
      }
      return { kg: up, reps: item.min, why: `Every set reached ${item.max} reps. Go up to ${tidy(up)} kg.` };
    }
    if (effort !== null && effort >= 9.5) return { kg, reps: Math.min(low, item.max), why: `Last time was all-out. Repeat ${tidy(kg)} kg and make it smoother.` };
    const reps = Math.min(low + 1, item.max);
    return { kg, reps, why: `Same weight, aim for ${reps} reps on every set.` };
  }

  if (low >= item.max) return { kg, reps: item.max, why: `You've reached ${item.max} ${unit}. ${e.load === 'time' ? 'Hold longer, or swap in a harder exercise.' : 'Add a little weight, slow each rep down, or swap in a harder exercise.'}` };
  const reps = Math.min(item.max, Math.max(item.min, low + (e.load === 'time' ? 5 : 1)));
  return { kg, reps, why: `Last time your lowest set was ${low}. Aim for ${reps} ${unit}.` };
}

/** The same exercise as plain sets, for a lighter week. */
const plainItem = ({ scheme, ...i }: ProgramItem): ProgramItem => (scheme?.minutes ? { ...i, sets: 2, min: 10, max: 15 } : i);

/** With a reason to ease off, every exercise loses one set but keeps at least two. In a lighter week it keeps about half, with less weight. */
export function startSession(state: State, profileId: string, day: Pick<ProgramDay, 'name' | 'items'> & { id?: string }, ease?: string, light?: boolean): Session {
  const own = state.programs[profileId];
  // A program that is a break by itself is already light.
  const rest = !!own?.light && own.days.some((d) => d.id === day.id);
  const why = light ? undefined : ease;
  return {
    id: uid(), profileId, at: new Date().toISOString(), ...(day.id ? { dayId: day.id } : {}), name: day.name, ...(why ? { ease: why } : {}), ...(light || rest ? { light: true } : {}),
    items: day.items.filter((i) => exerciseById.has(i.exerciseId)).map((given) => {
      const i = light ? plainItem(given) : given;
      const e = exerciseById.get(i.exerciseId)!;
      const t = nextTarget(state, profileId, i);
      const row = (kg: number, reps: number): SetLog => ({ kg, ...(t.band ? { band: t.band } : {}), reps, done: false });
      if (light) {
        const kg = t.kg && e.load !== 'body' && e.load !== 'time' ? loadable(state, e, t.kg * 0.9) : t.kg;
        const sets = Math.ceil(i.sets / 2);
        return { ...i, sets, advice: `Lighter week: ${sets} set${sets === 1 ? '' : 's'}${kg && kg < t.kg ? ` at ${tidy(kg)} kg instead of ${tidy(t.kg)} kg` : ''}. Stop well before it gets hard.`, log: Array.from({ length: sets }, () => row(kg, i.min)) };
      }
      const sets = why ? Math.max(Math.min(2, i.sets), i.sets - 1) : i.sets;
      const each = t.each ? t.each.filter((_, n) => n < sets || n >= i.sets) : Array.from({ length: sets }, () => t);
      return { ...i, sets, advice: t.why, log: each.map((x) => row(x.kg, x.reps)) };
    }),
  };
}

/** Same movement first, limited to what is owned. */
export function swaps(e: Exercise, owned: Set<string>): Exercise[] {
  return allExercises().filter((o) => o.id !== e.id && o.pattern === e.pattern && canDo(o, owned));
}
