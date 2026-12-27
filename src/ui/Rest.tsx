import { useEffect, useState, useSyncExternalStore } from 'react';
import { exerciseById, type Exercise } from '../data/exercises';
import { goalRest, REST_CHOICES } from '../logic/rest';
import { getState, update, useProfile, useStore } from '../logic/store';
import type { ProgramItem } from '../logic/types';
import { fmtTime } from './kit';

/** The rest that is running. It lives outside the workout screen, so it goes on while the person looks something up. */
export interface Rest { until: number; profileId: string; exerciseId: string; set: number }
const KEY = 'gym-app-rest';

let rest: Rest | null = (() => {
  try { const r = JSON.parse(localStorage.getItem(KEY) ?? '') as Rest; return r.until > Date.now() && r.exerciseId ? r : null; } catch { return null; }
})();
const listeners = new Set<() => void>();
const put = (r: Rest | null) => {
  rest = r;
  try { if (r) localStorage.setItem(KEY, JSON.stringify(r)); else localStorage.removeItem(KEY); } catch { /* storage unavailable */ }
  listeners.forEach((l) => l());
};

let audio: AudioContext | null = null;
/** Browsers only allow sound after a tap, so this runs when a set is ticked. */
function wakeSound() {
  try { audio ??= new AudioContext(); void audio.resume(); } catch { /* no sound on this browser */ }
}
function chime() {
  if (!audio || !getState().settings.restSound) return;
  [0, 0.25, 0.5].forEach((wait, i) => {
    const o = audio!.createOscillator();
    const g = audio!.createGain();
    const at = audio!.currentTime + wait;
    o.frequency.value = i === 2 ? 990 : 660;
    g.gain.setValueAtTime(0.3, at);
    g.gain.exponentialRampToValueAtTime(0.001, at + 0.22);
    o.connect(g).connect(audio!.destination);
    o.start(at);
    o.stop(at + 0.22);
  });
}

export function startRest(secs: number, r: Omit<Rest, 'until'>) { wakeSound(); put({ ...r, until: Date.now() + secs * 1000 }); }
export const stopRest = () => put(null);
/** Unticking a set takes back its own rest, not one from another set. */
export const undoRest = (exerciseId: string, set: number) => { if (rest?.exerciseId === exerciseId && rest.set === set) put(null); };
export const useRest = () => useSyncExternalStore((l) => { listeners.add(l); return () => { listeners.delete(l); }; }, () => rest);

function Bar({ r }: { r: Rest }) {
  const [, tick] = useState(0);
  const left = Math.ceil((r.until - Date.now()) / 1000);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 250); return () => clearInterval(t); }, []);
  useEffect(() => {
    if (left > 0) return;
    // Long over, for example after the phone was locked: no late alarm.
    if (left > -5) { navigator.vibrate?.([200, 100, 200]); chime(); }
    stopRest();
  }, [left <= 0]);
  return (
    <div className="restbar" role="timer" aria-label={`Rest after ${exerciseById.get(r.exerciseId)?.name ?? 'your set'}`}>
      <span>Rest</span><b>{fmtTime(left)}</b>
      <button onClick={() => put({ ...r, until: r.until + 30000 })}>+30 s</button><button onClick={stopRest}>Skip</button>
    </div>
  );
}

export function RestBar() {
  const r = useRest();
  const me = useProfile();
  return r && r.profileId === me.id ? <Bar key={`${r.exerciseId}-${r.set}`} r={r} /> : null;
}

/** Rest for one exercise: the goal's own, or a time the person picks. */
export function RestSelect({ e, item }: { e: Exercise; item: Pick<ProgramItem, 'min' | 'max' | 'rest'> }) {
  useStore();
  const me = useProfile();
  const own = me.rests?.[e.id];
  const set = (v?: number) => update((x) => ({ profiles: x.profiles.map((p) => { if (p.id !== me.id) return p; const { [e.id]: _, ...rests } = p.rests ?? {}; return { ...p, rests: v ? { ...rests, [e.id]: v } : rests }; }) }));
  return (
    <label className="restpick"><span>Rest between sets</span>
      <select aria-label={`Rest between sets of ${e.name}`} value={own ?? ''} onChange={(ev) => set(ev.target.value ? Number(ev.target.value) : undefined)}>
        <option value="">{item.rest ? `${fmtTime(item.rest)}, from the program` : `${fmtTime(goalRest(e, item, me))}, for your goal`}</option>
        {REST_CHOICES.map((n) => <option key={n} value={n}>{fmtTime(n)}</option>)}
      </select>
    </label>
  );
}
