import { canDo, exerciseById } from '../data/exercises';
import { PUBLISHED, type Published, type Slot } from '../data/programs';
import type { LibraryWorkout } from '../data/workouts';
import { fitTo } from './importer';
import { uid } from './trainer';
import type { Profile, Program, ProgramItem, SavedProgram, State, Template, TemplateItem } from './types';

const fromSlot = ([name, picks, sets, min, max]: Slot): TemplateItem => ({ name, picks, sets, min, max });
/** Our own workouts name the job of each slot, which isn't shown once an exercise fills it. */
export const slotsOf = (w: LibraryWorkout): TemplateItem[] => w.slots.map((x) => ({ ...fromSlot(x), rest: w.rest }));
const asTemplate = (p: Published): Template => ({ id: p.id, name: p.name, about: p.about, perWeek: p.perWeek, notes: p.notes, days: p.days.map((d) => ({ name: d.name, items: d.slots.map(fromSlot) })) });
export const BUILT_IN: Template[] = PUBLISHED.map(asTemplate);
export const templateById = (s: State, id?: string) => BUILT_IN.find((t) => t.id === id) ?? s.templates.find((t) => t.id === id);

const words = (t: string) => t.toLowerCase().replace(/s\b/g, '').replace(/[^a-z]+/g, ' ').trim();
export interface Fitted { items: ProgramItem[]; /** Names with nothing close that this person can do. */ missing: string[]; /** How many use another exercise than the first choice. */ swapped: number }

/** Turns the exercises of a published day into ones this person can do with their equipment. */
export function fitItems(list: TemplateItem[], owned: Set<string>, level: number, own = false): Fitted {
  const out: Fitted = { items: [], missing: [], swapped: 0 };
  const taken = new Set<string>();
  for (const { name, picks, ...rest } of list) {
    const known = picks.flatMap((id) => exerciseById.get(id) ?? []);
    const open = known.filter((e) => canDo(e, owned) && !taken.has(e.id));
    const id = (open.find((e) => e.level <= level) ?? open[0])?.id ?? (known[0] ? fitTo(known[0].id, owned, level, taken) : null);
    if (!id) { out.missing.push(name); continue; }
    taken.add(id);
    const e = exerciseById.get(id)!;
    const first = known[0];
    const item: ProgramItem = { ...rest, exerciseId: id, ...(own || words(e.name) === words(name) ? {} : { called: name }) };
    if (id !== first.id) {
      out.swapped++;
      // A swap between a timed and a counted exercise, or from a weight to bodyweight, needs other numbers.
      if ((e.load === 'time') !== (first.load === 'time')) { Object.assign(item, e.load === 'time' ? { min: 20, max: 45 } : { min: 8, max: 15 }); delete item.scheme; }
      else if (e.load === 'body' && first.load !== 'body' && e.pattern !== 'power' && item.max <= 8 && !item.scheme && e.level < 3) Object.assign(item, { min: 8, max: 15 });
    }
    out.items.push(item);
  }
  return out;
}

export function programFrom(t: Template, owned: Set<string>, level: number, now = new Date()): Program {
  const at = now.toISOString();
  return { id: uid(), createdAt: at, startedAt: at, name: t.name, from: t.id, ...(t.weeks ? { weeks: t.weeks } : {}), ...(t.light ? { light: true } : {}),
    days: t.days.map((d) => ({ id: uid(), name: d.name, items: fitItems(d.items, owned, level).items })) };
}

/** Puts a program in use. The one it replaces moves to the saved programs, so nothing is lost. */
export function useProgramFor(s: State, profileId: string, program: Program): Partial<State> {
  const old = s.programs[profileId];
  const keep: SavedProgram[] = old && old.id !== program.id && old.days.some((d) => d.items.length) ? [{ ...old, profileId }] : [];
  return { programs: { ...s.programs, [profileId]: program }, saved: [...s.saved.filter((p) => !(p.profileId === profileId && (p.id === program.id || p.id === old?.id))), ...keep] };
}

export const itemUnit = (i: ProgramItem) => (exerciseById.get(i.exerciseId)?.load === 'time' ? 'seconds' : 'reps');
/** Sets and reps in words. */
export function doseWords(i: Pick<ProgramItem, 'sets' | 'min' | 'max' | 'scheme'> & { exerciseId?: string }, step = 0): string {
  const unit = i.exerciseId && itemUnit(i as ProgramItem) === 'seconds' ? 'seconds' : 'reps';
  const sets = `${i.sets} set${i.sets === 1 ? '' : 's'}`;
  const s = i.scheme;
  const range = i.min === i.max ? `${i.min}` : `${i.min} to ${i.max}`;
  if (s?.reps) return `${sets}: ${s.reps.join(', ')} ${unit}`;
  if (s?.total) return `${i.sets} sets, ${s.total} reps in total${s.less ? `, then 1 set with ${s.less}% less` : ''}`;
  if (s?.minutes) return `as many ${unit} as you can in ${s.minutes} minutes`;
  if (s?.most) return `${sets} of as many as you can`;
  if (s?.percent) return `${sets} of ${range} at ${s.percent[Math.min(step, s.percent.length - 1)]}%${s.percent.length > 1 && !step ? ` rising to ${s.percent.at(-1)}%` : ''} of your max`;
  return `${sets} of ${range} ${unit}`;
}

/** Our own estimate: five minutes to warm up, then the time each set takes plus the rest after it. */
export function minutesFor(items: Pick<ProgramItem, 'sets' | 'min' | 'max' | 'rest' | 'scheme' | 'exerciseId'>[]): number {
  const secs = items.reduce((n, i) => {
    if (i.scheme?.minutes) return n + i.scheme.minutes * 60 + 60;
    const work = itemUnit(i) === 'seconds' ? (i.min + i.max) / 2 : ((i.min + i.max) / 2) * 4;
    return n + (i.sets + (i.scheme?.less ? 1 : 0)) * (work + plannedRest(i));
  }, 0);
  return Math.max(5, Math.round((secs / 60 + 5) / 5) * 5);
}
const plannedRest = (i: Pick<ProgramItem, 'rest' | 'max'>) => i.rest ?? (i.max <= 6 ? 150 : 90);

const KIND = 'gym-app-programs';
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const whole = (v: unknown, lo: number, hi: number, or: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, Math.round(v))) : or);

/** Reads a file with programs. Returns null when it isn't one. Everything in it is checked, because files can come from anywhere. */
export function readProgramFile(raw: string): Template[] | null {
  let data: { kind?: unknown; version?: unknown; templates?: unknown };
  try { data = JSON.parse(raw); } catch { return null; }
  if (!data || data.kind !== KIND || data.version !== 1 || !Array.isArray(data.templates)) return null;
  const nums = (v: unknown) => (Array.isArray(v) && v.length && v.length <= 20 && v.every((n) => typeof n === 'number' && n > 0 && n <= 600) ? (v as number[]) : undefined);
  const item = (i: Record<string, unknown>): TemplateItem | null => {
    const name = text(i?.name, 80);
    if (!name) return null;
    const min = whole(i.min, 1, 600, 8);
    const s = (i.scheme ?? {}) as Record<string, unknown>;
    const reps = nums(s.reps); const percent = nums(s.percent);
    const scheme = reps ? { reps } : percent ? { percent } : s.total ? { total: whole(s.total, 1, 600, 30), ...(s.less ? { less: whole(s.less, 5, 60, 20) } : {}) } : s.minutes ? { minutes: whole(s.minutes, 1, 30, 5) } : s.most ? { most: true } : undefined;
    return { name, picks: Array.isArray(i.picks) ? i.picks.filter((p): p is string => typeof p === 'string' && exerciseById.has(p)) : [], sets: reps?.length ?? whole(i.sets, 1, 10, 3), min, max: Math.max(min, whole(i.max, 1, 600, min)),
      ...(text(i.note, 400) ? { note: text(i.note, 400) } : {}), ...(i.rest ? { rest: whole(i.rest, 5, 600, 90) } : {}), ...(scheme ? { scheme } : {}) };
  };
  const out = data.templates.slice(0, 100).flatMap((t): Template[] => {
    const name = text(t?.name, 80);
    const id = text(t?.id, 60);
    if (!name || !id || !Array.isArray(t.days) || BUILT_IN.some((b) => b.id === id)) return [];
    const days = t.days.slice(0, 7).map((d: { name?: unknown; items?: unknown }) => ({ name: text(d?.name, 60) || 'Day', items: (Array.isArray(d?.items) ? d.items : []).slice(0, 30).flatMap((i: Record<string, unknown>) => item(i) ?? []) })).filter((d: { items: unknown[] }) => d.items.length);
    if (!days.length) return [];
    const url = text(t.url, 300);
    return [{ id, name, days, ...(text(t.author, 80) ? { author: text(t.author, 80) } : {}), ...(/^https:\/\//.test(url) ? { url } : {}), ...(t.perWeek ? { perWeek: whole(t.perWeek, 1, 7, 3) } : {}), ...(t.weeks ? { weeks: whole(t.weeks, 1, 52, 8) } : {}),
      ...(t.light === true ? { light: true } : {}), ...(Array.isArray(t.notes) ? { notes: t.notes.slice(0, 8).map((n: unknown) => text(n, 800)).filter(Boolean) } : {}) }];
  });
  return out.length ? out : null;
}

/** Adds programs to this phone. One that is already there is replaced by the new copy. */
export const addTemplates = (s: State, list: Template[]): Partial<State> => ({ templates: [...s.templates.filter((t) => !list.some((n) => n.id === t.id)), ...list] });

export const roundsNote = (program: Pick<Program, 'days'>, me: Profile) => (program.days.length > me.days ? `This program has ${program.days.length} days and your profile is set to ${me.days} strength days a week, so one round takes longer than a week. The days simply follow each other.` : '');
