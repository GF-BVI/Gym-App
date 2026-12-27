import { useSyncExternalStore } from 'react';
import { uid } from './trainer';
import type { Profile, State } from './types';

const KEY = 'gym-app-v1';

export const emptyState = (): State => ({
  version: 1, profiles: [], activeId: '', owned: ['spinbike'], custom: [],
  jumps: { barbell: 2.5, dumbbell: 2, kettlebell: 4, machine: 5 },
  programs: {}, drafts: {}, sessions: [], oneRms: [], runPlans: {}, runs: [], rides: [], ftps: [], levels: [],
});

const LISTS = ['profiles', 'owned', 'custom', 'sessions', 'oneRms', 'runs', 'rides', 'ftps', 'levels'] as const;
const MAPS = ['programs', 'drafts', 'runPlans', 'jumps'] as const;

/** Reads saved or imported data. Returns null when it isn't a Gym App backup. */
export function parseState(text: string): State | null {
  try {
    const raw = JSON.parse(text);
    if (!raw || typeof raw !== 'object' || raw.version !== 1) return null;
    const s = { ...emptyState(), ...raw } as State;
    if (LISTS.some((k) => !Array.isArray(s[k]))) return null;
    if (MAPS.some((k) => !s[k] || typeof s[k] !== 'object' || Array.isArray(s[k]))) return null;
    if (!s.profiles.every((p) => p && typeof p.id === 'string' && typeof p.name === 'string')) return null;
    s.jumps = { ...emptyState().jumps, ...s.jumps };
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
      sessions: not(s.sessions), oneRms: not(s.oneRms), runs: not(s.runs), rides: not(s.rides), ftps: not(s.ftps),
      programs: omit(s.programs), drafts: omit(s.drafts), runPlans: omit(s.runPlans),
    };
  });
}
