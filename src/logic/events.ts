import { planById } from '../data/running';
import { isFresh, predict, recentFive } from './runcoach';
import type { EventSport, MatchDay, State } from './types';

export const isRace = (x: EventSport): x is 'running' | 'cycling' => x === 'running' || x === 'cycling';

/** Two weeks before a long event, one before a short one. Our own split. */
export const taperDays = (m: Pick<MatchDay, 'sport' | 'km'>) => (isRace(m.sport) && (m.km ?? 0) > (m.sport === 'running' ? 10 : 60) ? 14 : 7);
/** Share of the normal amount to keep. The review in SOURCES.taper found that 41 to 60% less worked best. */
export const TAPER_SHARE = 0.5;

export type PhaseId = 'base' | 'build' | 'peak' | 'taper';
export const PHASES: Record<PhaseId, { name: string; text: string }> = {
  base: { name: 'Base', text: 'Mostly easy sessions, a little longer every week. Build strength now, while there is time to recover from it.' },
  build: { name: 'Build', text: 'Add one harder session a week, such as zone 3 or VO2 max, and keep the long session growing.' },
  peak: { name: 'Peak', text: 'Your biggest weeks. Do your longest session now, and practise at the effort, and with the food and kit, of the day itself.' },
  taper: { name: 'Taper', text: 'Half the usual amount, with some of it still brisk. You keep your fitness and lose the tiredness.' },
};

export interface Phase { id: PhaseId; from: number; to: number }
/** Phases counted back from the event, in days before it. Only those that still fit from today. */
export function phases(m: MatchDay, daysLeft: number): Phase[] {
  const t = taperDays(m);
  const all: Phase[] = [{ id: 'base', from: Infinity, to: t + 63 }, { id: 'build', from: t + 63, to: t + 21 }, { id: 'peak', from: t + 21, to: t }, { id: 'taper', from: t, to: 0 }];
  return all.filter((p) => daysLeft > p.to || p.id === 'taper').map((p) => ({ ...p, from: Math.min(p.from, daysLeft) }));
}

/** Finish time from a recent 12-minute test or 5 km, or from the newest older one. Too rough beyond a half marathon. */
export function forecast(state: State, profileId: string, km?: number, now = new Date()): { secs: number; from: 'test' | 'five'; old: boolean } | null {
  if (!km || km < 3 || km > 21.2) return null;
  const test = state.tests.filter((t) => t.profileId === profileId && t.kind === 'run12').sort((a, b) => b.at.localeCompare(a.at))[0];
  const five = recentFive(state, profileId, now);
  if (test && (isFresh(test.at, now) || !five || (five.old && test.at > five.at))) return { secs: predict(test.value, km), from: 'test', old: !isFresh(test.at, now) };
  return five ? { secs: five.secs * (km / 5) ** 1.07, from: 'five', old: five.old } : null;
}

/** How the chosen running plan fits the time that is left. */
export function planFit(state: State, profileId: string, daysLeft: number): { left: number; aWeek: number; name: string } | null {
  const plan = planById(state.runPlans[profileId]);
  if (!plan) return null;
  const done = new Set(state.runs.filter((r) => r.profileId === profileId).map((r) => r.planSession));
  const left = plan.sessions.filter((x) => !done.has(x.id)).length;
  return left ? { left, name: plan.name, aWeek: Math.ceil(left / Math.max(1, daysLeft / 7)) } : null;
}
