import { exerciseById } from '../data/exercises';
import { TESTS } from '../data/tests';
import { activities, loadOf, weekStart, type Activity } from './coach';
import { poorCheck } from './planner';
import { beats, bestSet, loadWords, maxHistory, sessionsWith, tidy } from './strength';
import { belowTarget, doneVolume, growing, GROUP_NAMES, setTarget, type Volume } from './volume';
import type { State, TestKind } from './types';

const DAY = 86400000;
const plus = (d: Date, days: number) => { const x = new Date(d); x.setDate(x.getDate() + days); return x; };
const between = (at: string, from: Date, to: Date) => new Date(at) >= from && new Date(at) < to;
const time = (s: number) => { const r = Math.round(s); return `${Math.floor(r / 60)}:${String(r % 60).padStart(2, '0')}`; };

/** Our own thresholds. They compare a person with themselves and don't predict injuries. */
export const HIGH = 1.5;
export const LOW = 0.6;
export interface LoadCheck { recent: number; usual: number; change: number; level: 'high' | 'steady' | 'low' }

const sum = (l: Activity[]) => l.reduce((n, a) => n + (loadOf(a) ?? 0), 0);
/**
 * Load of the last seven days next to the weekly average of the four weeks before. Null without
 * three weeks of rated training to compare with, or when too many sessions have no rating.
 */
export function loadCheck(state: State, profileId: string, now = new Date()): LoadCheck | null {
  const all = activities(state, profileId).filter((a) => new Date(a.at) <= now);
  const back = (from: number, to: number) => all.filter((a) => { const d = (now.getTime() - Date.parse(a.at)) / DAY; return d >= from && d < to; });
  const weeks = [1, 2, 3, 4].map((w) => back(w * 7, w * 7 + 7));
  const before = weeks.flat();
  if (weeks.filter((w) => sum(w) > 0).length < 3 || before.filter((a) => loadOf(a) === null).length > before.length / 4) return null;
  // Weeks from before the person started don't count as rest.
  const oldest = weeks.findLastIndex((w) => w.length > 0) + 1;
  const usual = sum(before) / oldest;
  const recent = sum(back(0, 7));
  const change = recent / usual;
  return { recent, usual: Math.round(usual), change, level: change >= HIGH ? 'high' : change <= LOW ? 'low' : 'steady' };
}

/** A run more than a tenth longer than the longest of the 30 days before it. */
export function longJump(state: State, profileId: string, from: Date, to: Date): { km: number; before: number } | null {
  const runs = state.runs.filter((r) => r.profileId === profileId && r.km);
  for (const r of runs.filter((x) => between(x.at, from, to)).sort((a, b) => b.km! - a.km!)) {
    const earlier = runs.filter((x) => x.at < r.at && Date.parse(r.at) - Date.parse(x.at) <= 30 * DAY).map((x) => x.km!);
    if (!earlier.length) continue;
    const before = Math.max(...earlier);
    if (r.km! > before * 1.1 && r.km! >= 5) return { km: r.km!, before };
  }
  return null;
}

export interface Review {
  from: Date; to: Date; over: boolean;
  sessions: number; strength: number; fitness: number;
  load: number; before: number | null; unrated: number;
  /** Minutes of runs, rides and matches. */
  active: number; volume: Volume;
  better: string[]; stuck: string[]; next: string[];
}

/** What happened in one week, Monday to Sunday, compared with everything before it. */
export function weekReview(state: State, profileId: string, week: Date, now = new Date()): Review {
  const p = state.profiles.find((x) => x.id === profileId)!;
  const from = weekStart(week);
  const to = plus(from, 7);
  const over = now >= to;
  const all = activities(state, profileId);
  const mine = all.filter((a) => between(a.at, from, to));
  const days = (kinds: string[]) => new Set(mine.filter((a) => kinds.includes(a.kind)).map((a) => new Date(a.at).toDateString())).size;
  const strength = days(['strength']);
  const fitness = days(['run', 'ride']);
  const last = all.filter((a) => between(a.at, plus(from, -7), from));
  const load = sum(mine);
  const carts = new Set(state.courts.filter((c) => c.mode === 'cart').map((c) => c.id));
  const active = Math.round(mine.filter((a) => a.kind !== 'strength' && !carts.has(a.id)).reduce((n, a) => n + (a.mins ?? 0), 0));

  const until = (d: Date): State => ({ ...state, sessions: state.sessions.filter((s) => new Date(s.at) < d) });
  const [then, now2] = [until(from), until(to)];
  const better: string[] = [];
  const stuck: string[] = [];
  const done = state.sessions.filter((s) => s.profileId === profileId && between(s.at, from, to));
  for (const id of new Set(done.flatMap((s) => s.items.map((i) => i.exerciseId)))) {
    const e = exerciseById.get(id);
    const [old, best] = [bestSet(then, profileId, id), bestSet(now2, profileId, id)];
    if (!e || !old || !best) continue;
    const est = (s: State) => Math.max(0, ...maxHistory({ ...s, oneRms: [] }, profileId, id).map((m) => m.kg));
    const [a, b] = [est(then), est(now2)];
    if (beats(id, best, old)) better.push(`${e.name}: best set is now ${loadWords(best)}${best.reps}${e.load === 'time' ? ' seconds' : ''}, up from ${loadWords(old)}${old.reps}.`);
    else if (b > a * 1.01) better.push(`${e.name}: estimated max up from ${tidy(Math.round(a))} to ${tidy(Math.round(b))} kg.`);
    else {
      // Three sessions in a row without beating what came before them.
      const past = sessionsWith(now2, profileId, id).filter((x) => !x.light);
      const start = past.at(-3);
      const base = past.length >= 5 && start ? until(new Date(start.at)) : null;
      const top = base && bestSet(base, profileId, id);
      if (base && top && !beats(id, best, top) && est(now2) <= est(base) * 1.01) stuck.push(`${e.name}: no progress in your last three sessions.`);
    }
  }
  const runs = state.runs.filter((r) => r.profileId === profileId && r.km);
  const [older, fresh] = [runs.filter((r) => new Date(r.at) < from), runs.filter((r) => between(r.at, from, to))];
  const far = (l: typeof runs) => Math.max(0, ...l.map((r) => r.km!));
  if (older.length && far(fresh) > far(older)) better.push(`Longest run so far: ${tidy(far(fresh))} km.`);
  const five = (l: typeof runs) => Math.min(Infinity, ...l.filter((r) => r.km! >= 5).map((r) => (r.secs / r.km!) * 5));
  if (five(fresh) < five(older) && five(older) < Infinity) better.push(`Fastest 5 km pace so far: 5 km in ${time(five(fresh))}, from ${time(five(older))}.`);
  const ftp = state.ftps.filter((f) => f.profileId === profileId).sort((a, b) => a.at.localeCompare(b.at));
  const [oldFtp, newFtp] = [ftp.filter((f) => new Date(f.at) < from).at(-1), ftp.filter((f) => between(f.at, from, to)).at(-1)];
  if (oldFtp && newFtp && newFtp.watts > oldFtp.watts) better.push(`FTP up from ${oldFtp.watts} to ${newFtp.watts} W.`);
  for (const k of Object.keys(TESTS) as TestKind[]) {
    const l = state.tests.filter((t) => t.profileId === profileId && t.kind === k).sort((a, b) => a.at.localeCompare(b.at));
    const [o, n] = [l.filter((t) => new Date(t.at) < from).at(-1), l.filter((t) => between(t.at, from, to)).at(-1)];
    if (o && n && (TESTS[k].lowerIsBetter ? n.value < o.value : n.value > o.value)) better.push(`${TESTS[k].name}: ${tidy(n.value)} ${TESTS[k].unit}, from ${tidy(o.value)}.`);
  }

  const next: string[] = [];
  const lighter = done.some((x) => x.light);
  if (lighter) next.push('This was a lighter week for strength, so fewer sets and less weight were the plan.');
  const checks = state.checks.filter((c) => c.profileId === profileId && between(c.at, from, to));
  const sore = [...new Set(checks.flatMap((c) => (c.pain ? [c.pain.toLowerCase()] : [])))];
  if (sore.length) next.push(`You reported pain (${sore.join(', ')}). Leave out what hurts, and see a physiotherapist or doctor if it lasts.`);
  const check = loadCheck(state, profileId, over ? to : now);
  if (check?.level === 'high') next.push(`Your load was ${Math.round((check.change - 1) * 100)}% above your usual week. Keep the next seven days at or below normal.`);
  const jump = longJump(state, profileId, from, to);
  if (jump) next.push(`Your ${tidy(jump.km)} km run was more than 10% longer than any in the 30 days before (${tidy(jump.before)} km). Keep the next long run at or below ${tidy(Math.round(jump.km * 10) / 10)} km.`);
  if (checks.filter(poorCheck).length >= 2 && !sore.length) next.push('Two or more low morning checks. Sleep and an easier start to the week will help more than another hard session.');
  // Four weeks that each went up, this one included.
  const loads = [3, 2, 1, 0].map((w) => sum(all.filter((a) => between(a.at, plus(from, -7 * w), plus(from, 7 - 7 * w)))));
  if (over && check?.level !== 'high' && loads[0] > 0 && loads.every((l, i) => !i || l > loads[i - 1])) next.push('Your load has gone up every week for a month. Plan an easier week, with about a third less.');
  if (stuck.length && !lighter) next.push(`For ${stuck.length === 1 ? 'the exercise that is' : 'exercises that are'} stuck, take about 10% off the weight and build up again, or swap in a similar exercise under Edit program.`);
  if (over && mine.length) {
    if (strength < p.days) next.push(`You did ${strength} of ${p.days} strength days. If that happens often, choose fewer days in your profile so that the program fits your week.`);
    if (p.fitDays && fitness < p.fitDays) next.push(`You did ${fitness} of ${p.fitDays} fitness days. An easy 30 minutes counts.`);
  }
  const volume = doneVolume(done);
  // After missed days the advice above comes first.
  // An eased week has fewer sets on purpose.
  if (over && !lighter && growing(p) && strength >= p.days && !done.some((x) => x.ease)) {
    const low = belowTarget(volume, p.level);
    if (low.length) next.push(`Below your weekly sets for building muscle: ${low.map((m) => `${GROUP_NAMES[m].toLowerCase()} ${tidy(volume[m])} of ${setTarget(m, p.level)}`).join(', ')}. Check the sets per muscle under Strength.`);
  }
  const unrated = mine.filter((a) => loadOf(a) === null).length;
  if (unrated) next.push(`${unrated} session${unrated === 1 ? ' has' : 's have'} no effort rating or time, so the load is incomplete.`);
  if (!next.length && mine.length) next.push('Nothing to change. Carry on with the plan.');
  return { from, to, over, sessions: mine.length, strength, fitness, load, before: last.length ? sum(last) : null, unrated, active, volume, better, stuck, next };
}
