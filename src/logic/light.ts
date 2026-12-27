import { dateKey, daysTo, localDay } from './planner';
import { doneSets } from './strength';
import type { LightPlan, EventSport, State } from './types';

export const LIGHT_EVERY: [LightPlan['every'], string][] = [[4, '4 weeks'], [5, '5 weeks'], [6, '6 weeks'], [8, '8 weeks'], [0, 'Never']];
const DEFAULT: LightPlan = { every: 6 };

export function monday(at: string | Date): Date {
  const d = localDay(at);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d;
}
const plus = (d: Date, weeks: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + weeks * 7);

export interface LightStatus {
  every: LightPlan['every'];
  /** This week is a lighter one. */
  now: boolean;
  /** Monday of the next lighter week. */
  due: Date | null;
  /** Weeks of strength training in a row before this one. */
  trained: number;
  /** Moved from its own week because of this main event. */
  match?: EventSport;
  /** Placed there by the person. */
  chosen: boolean;
}

/**
 * Plans a lighter week after a number of weeks with strength training in a row.
 * A week without strength work counts as rest. A main event within a week of
 * the lighter one pulls it to the week of that event.
 */
export function lightStatus(state: State, profileId: string, now = new Date()): LightStatus {
  const plan = state.light[profileId] ?? DEFAULT;
  const own = state.programs[profileId];
  const week = monday(now);
  const none = { every: plan.every, now: false, due: null, trained: 0, chosen: false };
  if (!own || own.light) return none;
  const mine = state.sessions.filter((s) => s.profileId === profileId && s.items.some((i) => doneSets(i.log).length));
  const hard = new Set(mine.filter((s) => !s.light).map((s) => dateKey(monday(s.at))));
  const easy = new Set(mine.filter((s) => s.light).map((s) => dateKey(monday(s.at))));
  let trained = 0;
  for (let w = plus(week, -1); hard.has(dateKey(w)) && !easy.has(dateKey(w)) && !(plan.since && dateKey(w) < plan.since); w = plus(w, -1)) trained++;
  if (plan.planned && plan.planned >= dateKey(week)) {
    const due = plus(week, Math.round(daysTo(plan.planned, week) / 7));
    return { every: plan.every, now: daysTo(plan.planned, week) === 0, due, trained, chosen: true };
  }
  if (!plan.every) return { ...none, trained };
  // After a skipped week that is still ahead, counting starts there.
  const from = plan.since && plan.since > dateKey(week) ? plus(week, Math.round(daysTo(plan.since, week) / 7)) : week;
  let due = plus(from, Math.max(0, plan.every - trained));
  let match: EventSport | undefined;
  for (const m of state.matches.filter((x) => x.profileId === profileId && x.big).sort((a, b) => a.date.localeCompare(b.date))) {
    const [y, mo, d] = m.date.split('-').map(Number);
    const at = monday(new Date(y, mo - 1, d));
    if (at >= week && Math.abs(daysTo(dateKey(at), due)) <= 7) { due = at; match = m.sport; break; }
  }
  return { every: plan.every, now: dateKey(due) === dateKey(week), due, trained, match, chosen: false };
}

/** The settings after a choice, for the week that the status names. */
export function moveLight(state: State, profileId: string, choice: 'now' | 'later' | 'skip' | LightPlan['every'], now = new Date()): LightPlan {
  const plan = state.light[profileId] ?? DEFAULT;
  const due = lightStatus(state, profileId, now).due ?? monday(now);
  if (typeof choice === 'number') return { ...plan, every: choice, planned: undefined };
  if (choice === 'now') return { ...plan, planned: dateKey(monday(now)) };
  if (choice === 'later') return { ...plan, planned: dateKey(plus(due, 1)) };
  return { every: plan.every, since: dateKey(due) };
}
