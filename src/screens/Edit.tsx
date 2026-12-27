import { useState } from 'react';
import { exerciseById } from '../data/exercises';
import { workoutById } from '../data/rides';
import { FOCUS } from '../logic/goals';
import { dateKey } from '../logic/planner';
import { update, useStore } from '../logic/store';
import { doneSets } from '../logic/strength';
import type { Court, Ride, Session, SetLog } from '../logic/types';
import { Band, ConfirmButton, EffortField, NumField } from '../ui/kit';

/** Keeps the time of day when only the day changes. */
const onDay = (at: string, day: string) => { const d = new Date(at); const [y, m, n] = day.split('-').map(Number); d.setFullYear(y, m - 1, n); return d.toISOString(); };
const DayField = ({ day, onChange }: { day: string; onChange: (d: string) => void }) => (
  <label className="field"><span>Date</span><span className="input"><input type="date" required max={dateKey(new Date())} value={day} onChange={(e) => onChange(e.target.value)} /></span></label>
);
const Gone = () => <><Band tone="progress" title="Not found" back="#progress"><p>This entry was deleted.</p></Band><main /></>;
const back = () => { location.hash = '#progress'; };

/** Corrects a saved workout: the day, the rating and every set. */
export function SessionEdit({ id }: { id: string }) {
  const s = useStore();
  const saved = s.sessions.find((x) => x.id === id);
  const [d, set] = useState<Session | undefined>(saved);
  const [day, setDay] = useState(saved ? dateKey(new Date(saved.at)) : '');
  if (!saved || !d) return <Gone />;
  const patch = (ex: string, n: number, p: Partial<SetLog> | null) => set({
    ...d, items: d.items.map((i) => (i.exerciseId !== ex ? i : { ...i, log: p ? i.log.map((l, k) => (k === n ? { ...l, ...p } : l)) : i.log.filter((_, k) => k !== n) })),
  });
  const items = d.items.map((i) => ({ ...i, log: doneSets(i.log) })).filter((i) => i.log.length);
  // A video workout may be saved without sets.
  const bare = !items.length && !saved.video;
  return (
    <>
      <Band tone="strength" title={saved.name} back="#progress"><p>Correct this workout. Your records and next weights follow the change.</p></Band>
      <main>
        <form className="stack" onSubmit={(e) => { e.preventDefault(); if (!day || bare) return; update((x) => ({ sessions: x.sessions.map((o) => (o.id === id ? { ...d, items, at: onDay(d.at, day) } : o)) })); back(); }}>
          <DayField day={day} onChange={setDay} />
          <div className="two">
            <NumField whole label="Time" unit="min" max={600} value={d.mins} onChange={(mins) => set({ ...d, mins })} />
            <EffortField label="Effort" value={d.effort} onChange={(effort) => set({ ...d, effort })} />
          </div>
          {d.items.map((i) => {
            const e = exerciseById.get(i.exerciseId);
            const time = e?.load === 'time';
            return i.log.length > 0 && (
              <section key={i.exerciseId} className="fixsets">
                <h2>{e?.name ?? i.exerciseId}</h2>
                {i.log.map((l, n) => (
                  <div key={n}>
                    <span>{n + 1}</span>
                    {l.band ? <span>{l.band.color}</span> : time ? <span /> : <NumField label={n ? `Set ${n + 1}, kg` : 'kg'} hideLabel={n > 0} max={1000} value={l.kg || undefined} onChange={(v) => patch(i.exerciseId, n, { kg: v ?? 0 })} />}
                    <NumField whole label={`${n ? `Set ${n + 1}, ` : ''}${time ? 'Seconds' : 'Reps'}`} hideLabel={n > 0} max={999} value={l.reps || undefined} onChange={(v) => patch(i.exerciseId, n, { reps: v ?? 0 })} />
                    <button type="button" className="link" aria-label={`Remove set ${n + 1} of ${e?.name ?? 'this exercise'}`} onClick={() => patch(i.exerciseId, n, null)}>Remove</button>
                  </div>
                ))}
              </section>
            );
          })}
          {bare && <p className="note" role="status">No sets are left. Delete the workout under Progress instead.</p>}
          <button className="primary" disabled={!day || bare}>Save changes</button>
        </form>
      </main>
    </>
  );
}

export function RideEdit({ id }: { id: string }) {
  const s = useStore();
  const saved = s.rides.find((x) => x.id === id);
  const [d, set] = useState<Ride | undefined>(saved);
  const [day, setDay] = useState(saved ? dateKey(new Date(saved.at)) : '');
  if (!saved || !d) return <Gone />;
  return (
    <>
      <Band tone="ride" title={workoutById(saved.workoutId)?.name ?? 'Ride'} back="#progress"><p>Correct this ride.</p></Band>
      <main>
        <form className="stack" onSubmit={(e) => { e.preventDefault(); if (!day || !d.secs) return; update((x) => ({ rides: x.rides.map((o) => (o.id === id ? { ...d, at: onDay(d.at, day) } : o)) })); back(); }}>
          <DayField day={day} onChange={setDay} />
          <div className="two">
            <NumField whole label="Time" unit="min" max={1440} value={Math.round(d.secs / 60)} onChange={(m) => set({ ...d, secs: (m ?? 0) * 60 })} />
            <EffortField label="Effort" value={d.effort} onChange={(effort) => set({ ...d, effort })} />
            <NumField whole label="Average watts" unit="W" max={1500} value={d.avgWatts} onChange={(avgWatts) => set({ ...d, avgWatts })} />
            <NumField whole label="Average heart rate" unit="bpm" max={230} value={d.hr} onChange={(hr) => set({ ...d, hr })} />
          </div>
          {saved.workoutId === 'ftp-test' && <p className="small">Changing the watts here doesn't change your FTP. Correct that under Ride, "Know your FTP already?".</p>}
          <button className="primary" disabled={!day || !d.secs}>Save changes</button>
        </form>
      </main>
    </>
  );
}

export function CourtEdit({ id }: { id: string }) {
  const s = useStore();
  const saved = s.courts.find((x) => x.id === id);
  const [d, set] = useState<Court | undefined>(saved);
  const [day, setDay] = useState(saved ? dateKey(new Date(saved.at)) : '');
  if (!saved || !d) return <Gone />;
  return (
    <>
      <Band tone="progress" title={FOCUS[saved.sport].name} back="#progress"><p>Correct this game or round.</p></Band>
      <main>
        <form className="stack" onSubmit={(e) => { e.preventDefault(); if (!day || !d.mins) return; update((x) => ({ courts: x.courts.map((o) => (o.id === id ? { ...d, at: onDay(d.at, day) } : o)) })); back(); }}>
          <DayField day={day} onChange={setDay} />
          <div className="two">
            <NumField whole label="Time played" unit="min" max={900} value={d.mins || undefined} onChange={(m) => set({ ...d, mins: m ?? 0 })} />
            <EffortField label="Effort" value={d.effort} onChange={(effort) => set({ ...d, effort })} />
            <NumField whole label="Average heart rate" unit="bpm" max={230} value={d.hr} onChange={(hr) => set({ ...d, hr })} />
            {saved.sport === 'golf' && <NumField label="Handicap" max={54} value={d.handicap} onChange={(handicap) => set({ ...d, handicap })} />}
          </div>
          {d.pain && <ConfirmButton className="link left" ask="Tap again to remove it" onConfirm={() => set({ ...d, pain: undefined })}>Remove the note about pain ({d.pain.toLowerCase()})</ConfirmButton>}
          <button className="primary" disabled={!day || !d.mins}>Save changes</button>
        </form>
      </main>
    </>
  );
}
