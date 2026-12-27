import { useEffect, useRef, useState } from 'react';
import { recentPace, type Track } from '../logic/track';
import { paceHint } from '../logic/runcoach';
import { fmtTime } from './kit';
import type { GpsState } from './useTrack';

const WORDS: Record<GpsState, string> = {
  off: '', waiting: 'Looking for GPS. Best outdoors, with a clear view of the sky.', on: '',
  denied: 'Location is blocked for this app. Allow it in your browser settings to measure distance.',
  lost: 'No GPS signal right now. The clock keeps running.',
};
const speak = (text: string) => { if ('speechSynthesis' in window) speechSynthesis.speak(new SpeechSynthesisUtterance(text)); };

/** Distance and pace during a run, with a spoken note at each kilometre and when the pace drifts from the target. */
export function Live({ track, gps, running, voice, target }: { track: Track; gps: GpsState; running: boolean; voice: boolean; target?: [number, number] }) {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => tick((n) => n + 1), 2000);
    return () => clearInterval(t);
  }, [running]);
  const now = running ? recentPace(track) : null;
  const hint = running ? paceHint(target, now) : null;
  const whole = Math.floor(track.metres / 1000);
  const told = useRef(whole);
  const spoke = useRef(0);
  useEffect(() => {
    if (whole <= told.current) return;
    told.current = whole;
    navigator.vibrate?.(150);
    if (voice) speak(`${whole} kilometre${whole === 1 ? '' : 's'}.`);
  }, [whole, voice]);
  useEffect(() => { spoke.current = Date.now(); }, [target?.[0]]);
  useEffect(() => {
    if (!voice || !hint || hint.startsWith('Right') || Date.now() - spoke.current < 60000) return;
    spoke.current = Date.now();
    speak(hint);
  });
  if (gps === 'off') return null;
  return (
    <div className="live">
      <div><span><b>{(track.metres / 1000).toFixed(2)}</b> km</span><span><b>{now ? fmtTime(now) : '-:--'}</b> per km now</span></div>
      {hint && <p role="status">{hint}</p>}
      {running && WORDS[gps] && <p role="status">{WORDS[gps]}</p>}
    </div>
  );
}
