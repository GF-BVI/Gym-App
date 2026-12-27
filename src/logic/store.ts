import { useSyncExternalStore } from 'react';
import { uid } from './trainer';
import { emptyWeights } from './weights';
import { EQUIPMENT, KNOWN_GYMS, type EquipId } from '../data/equipment';
import type { Focus, Measurement, OwnedEquipment, Profile, State } from './types';

const KEY = 'gym-app-v1';

export const emptyState = (): State => ({
  version: 1, profiles: [], activeId: '', settings: { gps: true, map: false, paths: false, heights: false, field: { length: 100, width: 70 } },
  equipment: [{ id: 'bike', name: 'Reebok GSB One spinning bike', unlocks: ['spinbike'] },
    { id: 'homegym', name: KNOWN_GYMS[0].name, unlocks: KNOWN_GYMS[0].unlocks, stackKg: KNOWN_GYMS[0].stackKg }],
  weights: emptyWeights(),
  measurements: [], goals: [], courts: [], checks: [], tests: [], matches: [],
  jumps: { barbell: 2.5, dumbbell: 2, kettlebell: 4, machine: 5 },
  programs: {}, drafts: {}, sessions: [], oneRms: [], runPlans: {}, runs: [], routes: [], hills: [], rides: [], ftps: [], levels: [],
});

const LISTS = ['profiles', 'equipment', 'measurements', 'goals', 'courts', 'checks', 'tests', 'matches', 'sessions', 'oneRms', 'runs', 'routes', 'hills', 'rides', 'ftps', 'levels'] as const;
const MAPS = ['programs', 'drafts', 'runPlans', 'jumps'] as const;

/** Data saved by the first preview, before typed equipment, goals and measurements. */
interface Legacy {
  owned?: EquipId[];
  custom?: { id: string; name: string; like?: EquipId }[];
  equipment?: OwnedEquipment[];
  measurements?: Measurement[];
  profiles?: (Omit<Profile, 'focus'> & { focus?: Focus | Focus[]; goal?: string; weightKg?: number })[];
}

function migrate(raw: Legacy): object {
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

/** Reads saved or imported data. Returns null when it isn't a Gym App backup. */
export function parseState(text: string): State | null {
  try {
    const raw = JSON.parse(text);
    if (!raw || typeof raw !== 'object' || raw.version !== 1) return null;
    const s = { ...emptyState(), ...migrate(raw) } as State;
    if (LISTS.some((k) => !Array.isArray(s[k]))) return null;
    if (MAPS.some((k) => !s[k] || typeof s[k] !== 'object' || Array.isArray(s[k]))) return null;
    if (!s.profiles.every((p) => p && typeof p.id === 'string' && typeof p.name === 'string')) return null;
    s.jumps = { ...emptyState().jumps, ...s.jumps };
    s.settings = { ...emptyState().settings, ...s.settings };
    s.weights = { ...emptyWeights(), ...s.weights };
    if (![s.weights.plates, s.weights.kettlebells, s.weights.bands].every(Array.isArray)) s.weights = emptyWeights();
    if (!s.profiles.some((p) => p.id === s.activeId)) s.activeId = s.profiles[0]?.id ?? '';
    return s;
  } catch {
    return null;
  }
}

let saveFailed = false;

function load(): State {
  try {
    const text = localStorage.getItem(KEY);
    if (!text) return emptyState();
    const parsed = parseState(text);
    if (parsed) return parsed;
    localStorage.setItem(`${KEY}-unreadable`, text); // keep it, never overwrite silently
  } catch {
    saveFailed = true;
  }
  return emptyState();
}

let state = load();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export function setState(next: State) {
  state = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    saveFailed = false;
  } catch {
    saveFailed = true;
  }
  emit();
}

export const update = (fn: (s: State) => Partial<State>) => setState({ ...state, ...fn(state) });
export const getState = () => state;
export const didSaveFail = () => saveFailed;

if (typeof window !== 'undefined')
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY || !e.newValue) return;
    const parsed = parseState(e.newValue);
    if (parsed) { state = parsed; emit(); }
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
  update((s) => {
    const not = <T extends { profileId: string }>(l: T[]) => l.filter((r) => r.profileId !== id);
    const omit = <T,>(m: Record<string, T>) => Object.fromEntries(Object.entries(m).filter(([k]) => k !== id));
    const profiles = s.profiles.filter((p) => p.id !== id);
    return {
      profiles, activeId: s.activeId === id ? profiles[0]?.id ?? '' : s.activeId,
      sessions: not(s.sessions), oneRms: not(s.oneRms), runs: not(s.runs), routes: not(s.routes), rides: not(s.rides), ftps: not(s.ftps),
      measurements: not(s.measurements), goals: not(s.goals), courts: not(s.courts), checks: not(s.checks), tests: not(s.tests), matches: not(s.matches),
      programs: omit(s.programs), drafts: omit(s.drafts), runPlans: omit(s.runPlans),
    };
  });
}
