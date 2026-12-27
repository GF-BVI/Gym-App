import { newTrack, type Track } from './track';

/** Each timer has its own place in storage, so starting one never erases another. */
const CLOCK = 'gym-app-timer:';
const TRACK = 'gym-app-track:';

/** Wall-clock based, so it stays right when the phone sleeps or reloads the page. */
export interface Clock {
  id: string; before: number; since: number | null; skipped: number; extra: Record<number, number>;
  /** Seconds trained, set when the person finishes. The result then waits here until it is saved or discarded. */
  ended?: number;
  /** Screen that shows this timer. */
  href?: string;
  /** When it was last touched. */
  at?: number;
}
export interface End { secs: number; track: Track; at: string }

const read = <T,>(key: string): T | null => { try { return JSON.parse(localStorage.getItem(key) ?? '') as T; } catch { return null; } };
const write = (key: string, v: unknown) => { try { if (v) localStorage.setItem(key, JSON.stringify(v)); else localStorage.removeItem(key); } catch { /* storage unavailable */ } };

/** Versions before this one had room for a single timer. Moves it to its own place. */
export function moveOldTimer() {
  for (const [old, now] of [['gym-app-timer', CLOCK], ['gym-app-track', TRACK]]) {
    const v = read<{ id?: string }>(old);
    if (v?.id) { write(now + v.id, v); write(old, null); }
  }
}
if (typeof localStorage !== 'undefined') moveOldTimer();

/** A timer nobody finished is dropped after a day. A finished one waits until the person decides. */
export const stale = (c: Clock, now = Date.now()) => c.ended === undefined && now - Math.max(c.since ?? 0, c.at ?? 0) > 86400000;

const saved = (id: string): Clock | null => {
  const c = read<Clock>(CLOCK + id);
  return c && c.id === id && c.extra && !stale(c) ? c : null;
};
export const hasClock = (id: string) => !!saved(id);
export const restoreClock = (id: string): Clock => saved(id) ?? { id, before: 0, since: null, skipped: 0, extra: {} };
export const storeClock = (c: Clock) => write(CLOCK + c.id, { ...c, at: Date.now(), href: location.hash });

export function restoreTrack(id: string): Track {
  const t = read<Track>(TRACK + id);
  // A track without its clock belongs to an earlier run.
  return t && t.id === id && Array.isArray(t.parts) && saved(id) ? t : newTrack(id);
}
export const storeTrack = (t: Track) => write(TRACK + t.id, t);

/** Removes a timer and its route, once saved or discarded. */
export function settle(id: string) { write(CLOCK + id, null); write(TRACK + id, null); }

/** A finished timer that still waits to be saved. */
export function endOf(id: string): End | null {
  const c = saved(id);
  return c?.ended === undefined ? null : { secs: c.ended, track: restoreTrack(id), at: new Date(c.at ?? Date.now()).toISOString() };
}

/** Timers of one person that run, are paused, or wait to be saved. Tidies up old ones. */
export function openTimers(profileId: string): Clock[] {
  try {
    const keys = Object.keys(localStorage).filter((k) => k.startsWith(`${CLOCK}${profileId}-`));
    return keys.flatMap((k) => {
      const c = read<Clock>(k);
      if (!c || stale(c)) { settle(k.slice(CLOCK.length)); return []; }
      return c.href?.startsWith('#timer-') ? [c] : [];
    }).sort((a, b) => (b.at ?? 0) - (a.at ?? 0));
  } catch { return []; }
}
export function settleAll(profileId: string) {
  try { for (const k of Object.keys(localStorage)) if (k.startsWith(`${CLOCK}${profileId}-`) || k.startsWith(`${TRACK}${profileId}-`)) localStorage.removeItem(k); } catch { /* storage unavailable */ }
}
