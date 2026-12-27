import { FTP_TEST } from '../data/rides';
import { currentFtp } from './power';
import type { Ftp, OwnRidePlan, State } from './types';

/**
 * Our own cycling plans. Each week has at most one hard ride, so there is room for matches and strength.
 * Targets are shares of FTP, so they turn into watts as soon as there is a power test and follow every retest.
 */
export interface RideSession { id: string; week: number; workoutId: string; hard?: boolean; /** Third ride of the week. */ extra?: boolean }
export interface RidePlan { id: OwnRidePlan['id']; name: string; weeks: number; about: string; sessions: RideSession[] }

const HARD = (id: string) => !['endurance', 'endurance-30', 'gcn-wjAYieMdQbQ'].includes(id);
const plan = (id: RidePlan['id'], name: string, about: string, weeks: string[][]): RidePlan => ({
  id, name, about, weeks: weeks.length,
  sessions: weeks.flatMap((w, i) => w.map((workoutId, j) => ({ id: `${id}-${i + 1}-${j + 1}`, week: i + 1, workoutId, ...(HARD(workoutId) ? { hard: true } : {}), ...(j === 2 ? { extra: true } : {}) }))),
});

export const RIDE_PLANS: Record<OwnRidePlan['id'], RidePlan> = {
  feel: plan('feel', 'Ride by effort', 'Four weeks by effort and heart rate. It ends with the power test, once your legs know the bike.', [
    ['gcn-wjAYieMdQbQ', 'endurance-30', 'endurance-30'],
    ['tempo-2', 'endurance-30', 'endurance-30'],
    ['gcn-paPUOE14KLk', 'endurance', 'endurance-30'],
    ['endurance-30', FTP_TEST.id],
  ]),
  power: plan('power', 'Raise your watts', 'Eight weeks from zone 3 to threshold to VO2 max, with an easier week in the middle and a new power test at the end.', [
    ['tempo', 'endurance', 'endurance-30'],
    ['sweetspot', 'endurance', 'endurance-30'],
    ['threshold', 'endurance', 'endurance-30'],
    ['endurance-30', 'gcn-wjAYieMdQbQ'],
    ['gcn-br5q9MrVVeU', 'endurance', 'endurance-30'],
    ['vo2', 'endurance', 'endurance-30'],
    ['vo2-long', 'endurance', 'endurance-30'],
    ['endurance-30', FTP_TEST.id],
  ]),
};

/** The plan with only the rides this person does, and which of them are done. */
export function ownRidePlan(state: State, profileId: string) {
  const own = state.ridePlans[profileId];
  if (!own) return null;
  const p = RIDE_PLANS[own.id];
  const sessions = p.sessions.filter((x) => own.rides === 3 || !x.extra);
  const done = new Set(state.rides.filter((r) => r.profileId === profileId && r.at >= own.at && r.planSession).map((r) => r.planSession!));
  const left = sessions.filter((x) => !done.has(x.id));
  return { own, plan: p, sessions, done, left, next: left[0] as RideSession | undefined };
}

/** The open session a ride counts for: the first one with this workout in the week the person is in. */
export function sessionFor(state: State, profileId: string, workoutId: string): string | undefined {
  const p = ownRidePlan(state, profileId);
  return p?.left.find((x) => x.week === p.next!.week && x.workoutId === workoutId)?.id;
}

export const startPlan = (state: State, profileId: string, rides: 2 | 3, now = new Date()): Partial<State> => ({
  ridePlans: { ...state.ridePlans, [profileId]: { id: currentFtp(state, profileId) ? 'power' : 'feel', at: now.toISOString(), rides, round: 1 } },
});

/**
 * Saves a power test and builds the plan on it. The first result starts the plan with watts. Later ones
 * change the watts and keep the place in the plan, unless the test was its last ride: then a new round starts.
 */
export function saveFtp(state: State, profileId: string, ftp: Omit<Ftp, 'profileId'>, planSession?: string): Partial<State> {
  const ftps = [...state.ftps, { ...ftp, profileId }];
  const own = state.ridePlans[profileId];
  // A date after the ride that was just saved, so that the test itself doesn't count twice.
  const at = new Date(Math.max(Date.now(), Date.parse(ftp.at) + 1)).toISOString();
  const last = own?.id === 'power' && planSession === RIDE_PLANS.power.sessions.at(-1)!.id;
  if (own?.id === 'power' && !last) return { ftps };
  return { ftps, ridePlans: { ...state.ridePlans, [profileId]: { id: 'power', at, rides: own?.rides ?? 2, round: last ? own.round + 1 : 1 } } };
}
