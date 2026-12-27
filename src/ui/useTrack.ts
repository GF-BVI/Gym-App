import { useEffect, useRef, useState } from 'react';
import { restoreTrack, storeTrack as store } from '../logic/timers';
import { addFix, newTrack, type Track } from '../logic/track';

export type GpsState = 'off' | 'waiting' | 'on' | 'denied' | 'lost';

/** Follows a run with the phone's GPS. Browsers send positions only while the app is on screen. */
export function useTrack(id: string, wanted: boolean) {
  const [track, setTrack] = useState(() => restoreTrack(id));
  const [running, setRunning] = useState(false);
  const [gps, setGps] = useState<GpsState>('off');
  const now = useRef(track);
  const count = useRef(0);
  const set = (t: Track, save = false) => {
    if (t === now.current) return;
    now.current = t;
    setTrack(t);
    if (save || ++count.current % 10 === 0) store(t);
  };

  useEffect(() => {
    if (!running || !wanted) return;
    if (!('geolocation' in navigator)) { setGps('lost'); return; }
    setGps('waiting');
    const watch = navigator.geolocation.watchPosition(
      ({ coords: c, timestamp }) => {
        setGps('on');
        set(addFix(now.current, { lat: c.latitude, lon: c.longitude, ele: c.altitude, t: timestamp, acc: c.accuracy }));
      },
      (e) => setGps(e.code === e.PERMISSION_DENIED ? 'denied' : 'lost'),
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 },
    );
    const hide = () => store(now.current);
    document.addEventListener('visibilitychange', hide);
    return () => { navigator.geolocation.clearWatch(watch); document.removeEventListener('visibilitychange', hide); store(now.current); };
  }, [running, wanted]);

  return {
    track, gps: wanted ? gps : 'off' as GpsState,
    onRun: (on: boolean, elapsed: number) => {
      // A new start must not add to the route of an earlier run.
      if (on && elapsed < 1) set(newTrack(id), true);
      if (!on && now.current.parts.length) set({ ...now.current, cut: true }, true);
      setRunning(on);
    },
    /** The newest route, also between two renders. */
    latest: () => now.current,
  };
}
