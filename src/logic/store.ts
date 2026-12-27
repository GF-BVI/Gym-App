import { useSyncExternalStore } from 'react';
import { repair } from './repair';
import { settleAll } from './timers';
import { uid } from './trainer';
import { emptyWeights } from './weights';
import { EQUIPMENT, KNOWN_GYMS, type EquipId } from '../data/equipment';
import { setOwn } from '../data/exercises';
import type { Focus, Measurement, OwnedEquipment, Profile, State } from './types';

const KEY = 'gym-app-v1';

export const emptyState = (): State => ({
  version: 1, profiles: [], activeId: '', settings: { gps: true, restSound: true, map: false, paths: false, heights: false, field: { length: 100, width: 70 } },
  equipment: [{ id: 'bike', name: 'Reebok GSB One spinning bike', unlocks: ['spinbike'] },
    { id: 'homegym', name: KNOWN_GYMS[0].name, unlocks: KNOWN_GYMS[0].unlocks, stackKg: KNOWN_GYMS[0].stackKg }],
  ownExercises: [],
  weights: emptyWeights(),
  measurements: [], goals: [], courts: [], checks: [], tests: [], matches: [],
  jumps: { barbell: 2.5, dumbbell: 2, kettlebell: 4, machine: 5 },
  programs: {}, drafts: {}, saved: [], templates: [], workouts: [], light: {}, sessions: [], oneRms: [], runPlans: {}, runs: [], routes: [], hills: [], rides: [], ftps: [], ridePlans: {}, levels: [],
});

const LISTS = ['profiles', 'equipment', 'ownExercises', 'measurements', 'goals', 'courts', 'checks', 'tests', 'matches', 'saved', 'templates', 'workouts', 'sessions', 'oneRms', 'runs', 'routes', 'hills', 'rides', 'ftps', 'levels'] as const;
const MAPS = ['programs', 'drafts', 'light', 'runPlans', 'ridePlans', 'jumps'] as const;

/** Data saved by the first preview, before typed equipment, goals and measurements. */
interface Legacy {
  owned?: EquipId[];
  custom?: { id: string; name: string; like?: EquipId }[];
  equipment?: OwnedEquipment[];
  measurements?: Measurement[];
  profiles?: (Omit<Profile, 'focus'> & { focus?: Focus | Focus[]; goal?: string; weightKg?: number })[];
}

function migrate(raw: Legacy): object {
  // One damaged profile must not make the whole file unreadable.
  if (Array.isArray(raw.profiles)) raw = { ...raw, profiles: raw.profiles.map((p) => (p && typeof p === 'object' ? p : ({} as typeof p))) };
  const out: Legacy & Record<string, unknown> = { ...raw };
  if (!raw.equipment && (Array.isArray(raw.owned) || Array.isArray(raw.custom)))
    out.equipment = [
      ...(raw.owned ?? []).map((id) => ({ id, name: EQUIPMENT.find((e) => e.id === id)?.name ?? id, unlocks: [id] })),
      ...(raw.custom ?? []).map((c) => ({ id: c.id, name: c.name, unlocks: c.like ? [c.like] : [] })),
    ];
  delete out.owned;
  delete out.custom;
  const added: Measurement[] = [];
  if (Array.isArray(raw.profiles))
    out.profiles = raw.profiles.map((p) => {
      const { goal, weightKg, ...rest } = p;
      if (weightKg) added.push({ id: uid(), profileId: p.id, at: new Date().toISOString(), values: { weight: weightKg } });
      const old: Record<string, Focus> = { strength: 'stronger', muscle: 'muscle', fitness: 'fitter' };
      return { ...rest, focus: Array.isArray(p.focus) && p.focus.length ? p.focus : [typeof p.focus === 'string' ? p.focus : old[goal ?? ''] ?? 'fitter'] };
    });
  if (added.length) out.measurements = [...(raw.measurements ?? []), ...added];
  return out;
}

/** Reads saved or imported data, and says how many damaged records were left out. Null when it isn't Gym App data. */
export function readState(text: string): { state: State; dropped: number } | null {
  try {
    const raw = JSON.parse(text);
    if (!raw || typeof raw !== 'object' || raw.version !== 1) return null;
    const { photos: _, ...own } = raw; // a full backup file also holds the photos
    let s = { ...emptyState(), ...migrate(own) } as State;
    if (LISTS.some((k) => !Array.isArray(s[k]))) return null;
    if (MAPS.some((k) => !s[k] || typeof s[k] !== 'object' || Array.isArray(s[k]))) return null;
    const fixed = repair(s);
    s = fixed.state;
    s.jumps = { ...emptyState().jumps, ...s.jumps };
    s.settings = { ...emptyState().settings, ...s.settings };
    s.weights = { ...emptyWeights(), ...s.weights };
    if (![s.weights.plates, s.weights.kettlebells, s.weights.bands].every(Array.isArray)) s.weights = emptyWeights();
    if (!s.profiles.some((p) => p.id === s.activeId)) s.activeId = s.profiles[0]?.id ?? '';
    return { state: s, dropped: fixed.dropped };
  } catch {
    return null;
  }
}
export const parseState = (text: string): State | null => readState(text)?.state ?? null;

let saveFailed = false;
/** Where the original text goes when all or part of it couldn't be read. */
const COPY = `${KEY}-unreadable`;
function keepCopy(text: string) {
  // A longer copy holds more of the person's data, so a later, smaller one never replaces it.
  if ((localStorage.getItem(COPY)?.length ?? 0) < text.length) localStorage.setItem(COPY, text);
}
export const problemCopy = () => { try { return localStorage.getItem(COPY); } catch { return null; } };
export const dropProblemCopy = () => { localStorage.removeItem(COPY); emit(); };
/** The saved text as it is, for a rescue copy when the app can't show it. */
export const rawData = () => { try { return localStorage.getItem(KEY) ?? ''; } catch { return ''; } };

function load(): State {
  let good: State | undefined;
  try {
    const text = localStorage.getItem(KEY);
    if (!text) return emptyState();
    const parsed = readState(text);
    good = parsed?.state;
    if (parsed && !parsed.dropped) return parsed.state;
    keepCopy(text); // never overwrite silently
    if (parsed) { localStorage.setItem(KEY, JSON.stringify(parsed.state)); return parsed.state; }
  } catch {
    saveFailed = true;
  }
  return good ?? emptyState();
}

let state = load();
setOwn(state.ownExercises);
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function setState(next: State) {
  if (next.ownExercises !== state.ownExercises) setOwn(next.ownExercises);
  state = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    saveFailed = false;
  } catch {
    saveFailed = true;
  }
  emit();
}

/** Replaces everything with a backup. Goes back to what was there when the phone can't store it. */
export function restoreState(next: State): boolean {
  const before = state;
  setState(next);
  if (!saveFailed) return true;
  setState(before);
  return false;
}

const BACKED_UP = 'gym-app-backup-at';
export const lastBackup = () => { try { return localStorage.getItem(BACKED_UP); } catch { return null; } };
export const noteBackup = () => { try { localStorage.setItem(BACKED_UP, new Date().toISOString()); } catch { /* storage unavailable */ } emit(); };
export const BACKUP_DAYS = 30;
/** Days since the last backup file, when it is time for a new one. Null when all is well. */
export function backupDue(s: State, last: string | null, now = new Date()): { days: number | null } | null {
  const since = s.sessions.length + s.runs.length + s.rides.length + s.courts.length;
  if (since < 3) return null;
  if (!last) return { days: null };
  const days = Math.floor((now.getTime() - Date.parse(last)) / 86400000);
  return days >= BACKUP_DAYS ? { days } : null;
}

export const update = (fn: (s: State) => Partial<State>) => setState({ ...state, ...fn(state) });
export const getState = () => state;
export const didSaveFail = () => saveFailed;

if (typeof window !== 'undefined')
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY || !e.newValue) return;
    const parsed = parseState(e.newValue);
    if (parsed) { state = parsed; setOwn(state.ownExercises); emit(); }
  });

const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const useStore = () => useSyncExternalStore(subscribe, getState);

export function useProfile(): Profile {
  const s = useStore();
  return s.profiles.find((p) => p.id === s.activeId)!;
}

export function addProfile(p: Omit<Profile, 'id'>) {
  const id = uid();
  update((s) => ({ profiles: [...s.profiles, { ...p, id }], activeId: id }));
  return id;
}

export function removeProfile(id: string) {
  settleAll(id);
  update((s) => {
    const not = <T extends { profileId: string }>(l: T[]) => l.filter((r) => r.profileId !== id);
    const omit = <T,>(m: Record<string, T>) => Object.fromEntries(Object.entries(m).filter(([k]) => k !== id));
    const profiles = s.profiles.filter((p) => p.id !== id);
    return {
      profiles, activeId: s.activeId === id ? profiles[0]?.id ?? '' : s.activeId,
      sessions: not(s.sessions), oneRms: not(s.oneRms), runs: not(s.runs), routes: not(s.routes), rides: not(s.rides), ftps: not(s.ftps),
      measurements: not(s.measurements), goals: not(s.goals), courts: not(s.courts), checks: not(s.checks), tests: not(s.tests), matches: not(s.matches),
      programs: omit(s.programs), light: omit(s.light), saved: not(s.saved), drafts: omit(s.drafts), runPlans: omit(s.runPlans), ridePlans: omit(s.ridePlans),
    };
  });
}
