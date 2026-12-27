import { useEffect, useRef, useState, type ReactNode } from 'react';
import { totalSecs, type Step } from '../data/running';
import { ConfirmButton, fmtTime } from './kit';

const KEY = 'gym-app-timer';

/** Wall-clock based, so it stays right when the phone sleeps or reloads the page. */
export interface Clock { id: string; before: number; since: number | null; skipped: number; extra: Record<number, number> }

export function restoreClock(id: string): Clock {
  try {
    const c = JSON.parse(localStorage.getItem(KEY) ?? '') as Clock;
    if (c.id === id && c.extra) return c;
  } catch { /* nothing saved */ }
  return { id, before: 0, since: null, skipped: 0, extra: {} };
}
export const storeClock = (c: Clock | null) => {
  try { if (c) localStorage.setItem(KEY, JSON.stringify(c)); else localStorage.removeItem(KEY); } catch { /* storage unavailable */ }
};

/** "2 minutes 30 seconds", for the voice. */
const spoken = (secs: number) => {
  const m = Math.floor(secs / 60);
  return [m ? `${m} minute${m === 1 ? '' : 's'}` : '', secs % 60 ? `${secs % 60} seconds` : ''].filter(Boolean).join(' ');
};

export const elapsedOf = (c: Clock) => c.before + (c.since ? (Date.now() - c.since) / 1000 : 0);

/** Keeps the screen on while something runs. */
export function useAwake(running: boolean) {
  useEffect(() => {
    if (!running) return;
    let lock: WakeLockSentinel | undefined;
    let ended = false;
    const ask = () => {
      if (document.visibilityState !== 'visible') return;
      navigator.wakeLock?.request('screen').then((l) => { if (ended) void l.release(); else lock = l; }).catch(() => {});
    };
    ask();
    document.addEventListener('visibilitychange', ask);
    return () => { ended = true; document.removeEventListener('visibilitychange', ask); void lock?.release(); };
  }, [running]);
}

export function Player({ id, steps: base, target, onDone, exit, tone, endNote, endLabel = 'Save', live, onRun, onStep }: {
  id: string; steps: Step[]; target?: (s: Step) => ReactNode; onDone: (secs: number) => void; exit: string; tone: string; endNote?: string; endLabel?: string;
  /** Shown under the clock for the whole session. */
  live?: (step: Step | null, running: boolean, voice: boolean) => ReactNode;
  /** Told when the clock starts or stops, with the seconds so far. */
  onRun?: (running: boolean, elapsed: number) => void;
  /** Told when a part begins, and once more at the end, with the seconds really spent so far. */
  onStep?: (index: number, secs: number) => void;
}) {
  const [clock, setClockState] = useState(() => restoreClock(id));
  const [, tick] = useState(0);
  const [voice, setVoice] = useState(true);
  const audio = useRef<AudioContext | null>(null);
  const said = useRef(-1);
  const beeped = useRef('');
  const setClock = (c: Clock) => { setClockState(c); storeClock(c); };

  const steps = base.map((s, i) => ({ ...s, secs: s.secs + (clock.extra[i] ?? 0) }));
  const total = totalSecs(steps);
  const elapsed = Math.min(elapsedOf(clock), total);
  let i = 0;
  let start = 0;
  while (i < steps.length - 1 && elapsed >= start + steps[i].secs) start += steps[i++].secs;
  const step = steps[i];
  const left = start + step.secs - elapsed;
  const over = elapsed >= total;
  const running = clock.since !== null && !over;

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => tick((n) => n + 1), 250);
    return () => clearInterval(t);
  }, [running]);
  useAwake(running);
  useEffect(() => { onRun?.(running, elapsed); }, [running]);

  const part = over ? steps.length : i;
  useEffect(() => { if (elapsed > 0) onStep?.(part, elapsed - clock.skipped); }, [part, elapsed > 0]);

  const beep = (hz: number, secs: number) => {
    const a = audio.current;
    if (!a) return;
    const o = a.createOscillator();
    const g = a.createGain();
    o.frequency.value = hz;
    g.gain.setValueAtTime(0.25, a.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + secs);
    o.connect(g).connect(a.destination);
    o.start();
    o.stop(a.currentTime + secs);
  };
  const say = (text: string) => {
    if (!voice || !('speechSynthesis' in window)) return;
    speechSynthesis.cancel();
    speechSynthesis.speak(new SpeechSynthesisUtterance(text));
  };

  useEffect(() => {
    if (!running && !over) return;
    const now = over ? steps.length : i;
    if (said.current === now) return;
    const first = said.current === -1;
    said.current = now;
    if (first && over) return;
    beep(over ? 660 : 880, 0.5);
    navigator.vibrate?.(step.kind === 'work' ? [200, 100, 200] : 300);
    say(over ? 'Finished. Well done.' : `${step.label}, ${spoken(step.secs)}`);
  });

  useEffect(() => {
    const n = Math.ceil(left);
    if (running && n <= 3 && n > 0 && beeped.current !== `${i}-${n}`) { beeped.current = `${i}-${n}`; beep(520, 0.12); }
  });
  useEffect(() => () => { if ('speechSynthesis' in window) speechSynthesis.cancel(); void audio.current?.close(); }, []);

  const toggle = () => {
    if (!audio.current && 'AudioContext' in window) audio.current = new AudioContext();
    void audio.current?.resume();
    if (running) said.current = i;
    setClock({ ...clock, before: elapsed, since: running ? null : Date.now() });
  };
  const jump = (to: number) => {
    const gap = to - elapsed;
    setClock({ ...clock, before: to, since: running ? Date.now() : null, skipped: clock.skipped + gap });
  };
  const finish = () => { storeClock(null); onStep?.(-1, elapsed - clock.skipped); onDone(Math.max(0, Math.round(elapsed - clock.skipped))); };
  const next = steps[i + 1];

  return (
    <main className={`player ${tone} ${over ? 'easy' : step.kind}`}>
      <div className="player-top">
        <a href={exit}>Leave</a>
        <button onClick={() => { if (voice && 'speechSynthesis' in window) speechSynthesis.cancel(); setVoice(!voice); }}>{voice ? 'Voice on' : 'Voice off'}</button>
      </div>
      <div className="player-main">
        <h1>{over ? 'Finished' : step.label}</h1>
        <p className="clock" role="timer">{over ? fmtTime(elapsed - clock.skipped) : fmtTime(Math.ceil(left))}</p>
        {!over && target?.(step)}
        {live?.(over ? null : step, running, voice)}
        <p className="next">{over ? endNote ?? 'Save it to your progress.' : next ? `Next: ${next.label}, ${fmtTime(next.secs)}` : 'Last part'}</p>
      </div>
      <div className="track" aria-hidden="true">
        {steps.map((s, j) => <i key={j} className={s.kind} style={{ flexGrow: s.secs }}><b style={{ width: `${j < i || over ? 100 : j > i ? 0 : (1 - left / s.secs) * 100}%` }} /></i>)}
      </div>
      <div className="player-buttons">
        {!over && <button className="big" onClick={toggle}>{running ? 'Pause' : elapsed > 0 ? 'Resume' : 'Start'}</button>}
        {!over && <button onClick={() => setClock({ ...clock, extra: { ...clock.extra, [i]: (clock.extra[i] ?? 0) + 60 } })}>Add 1 min</button>}
        {!over && <button onClick={() => jump(start + step.secs)}>Skip part</button>}
        {over ? <button className="big" onClick={finish}>{endLabel}</button> : elapsed > 0 && <ConfirmButton className="" ask="Tap again to finish" onConfirm={finish}>Finish early</ConfirmButton>}
      </div>
      <p className="small">Keep this screen open. It stays on while the timer runs. If you lock the phone or switch apps, cues can go quiet{live ? ' and GPS stops' : ''}.</p>
    </main>
  );
}
