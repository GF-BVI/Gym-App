import { useState } from 'react';
import { hillSteps, SPRINTS } from '../data/fitness';
import { totalSecs } from '../data/running';
import { getState, update, useProfile, useStore } from '../logic/store';
import type { End } from '../logic/timers';
import { uid } from '../logic/trainer';
import type { Hill } from '../logic/types';
import { Band, Choice, ConfirmButton, fmtTime, NumField } from '../ui/kit';
import { Discard, gpsKm, gpsPart, GuidedRun, RunForm, RunScreen, saveEnd, useEnd } from './Run';

export const slopeOf = (h: Pick<Hill, 'metres' | 'climb'>) => h.climb / h.metres;
const percent = (n: number) => `${(n * 100).toFixed(1)}%`;
/** Sprints are 30 to 400 m, so a longer hill is run in part. */
const lengthsFor = (metres: number) => [...new Set([...Object.keys(SPRINTS).map(Number).filter((m) => m <= metres), ...(metres <= 400 ? [Math.round(metres)] : [])])].sort((a, b) => a - b);

export function HillRow({ h }: { h: Hill }) {
  return <a className="fit" href={`#hill-${h.id}`}><b>{h.name}</b><span>{percent(slopeOf(h))}</span><small>{h.metres} m long, {h.climb} m up</small></a>;
}

function HillForm({ from, action, onSave }: { from?: Hill; action: string; onSave: (h: Omit<Hill, 'id'>) => void }) {
  const [name, setName] = useState(from?.name ?? '');
  const [metres, setMetres] = useState(from?.metres);
  const [climb, setClimb] = useState(from?.climb);
  const slope = metres && climb ? climb / metres : 0;
  const wrong = slope > 0.45;
  const ok = !!name.trim() && !!metres && metres >= 30 && !!climb && !wrong;
  return (
    <form className="stack" onSubmit={(e) => { e.preventDefault(); if (ok) onSave({ name: name.trim(), metres, climb }); }}>
      <label className="field"><span>Name</span><span className="input"><input maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /></span></label>
      <div className="two">
        <NumField whole label="Length" unit="m" max={10000} value={metres} onChange={setMetres} />
        <NumField label="Climb" unit="m" max={2000} value={climb} onChange={setClimb} />
      </div>
      {metres !== undefined && metres < 30 && <p className="note" role="status">A hill needs at least 30 m, the shortest sprint.</p>}
      {wrong ? <p className="note" role="status">That's steeper than any street. Check the two numbers.</p> : slope > 0 && <p>Average slope {percent(slope)}, calculated as climb divided by length.</p>}
      <button className="primary" disabled={!ok}>{action}</button>
    </form>
  );
}

export function HillsScreen() {
  const s = useStore();
  return (
    <>
      <Band tone="run" title="My hills" back="#run"><p>Save the slopes you run on, and sprint them with a timer.</p></Band>
      <main className="tone-run">
        {s.hills.length > 0 && <section><h2>Saved hills</h2>{s.hills.map((h) => <HillRow key={h.id} h={h} />)}<p className="small gap">Everyone who uses this phone sees the same hills. They stay on the phone.</p></section>}
        <section>
          <h2>Add a hill</h2>
          <HillForm key={s.hills.length} action="Save hill" onSave={(h) => { const id = uid(); update((x) => ({ hills: [...x.hills, { ...h, id }] })); location.hash = `#hill-${id}`; }} />
          <p className="small gap">Don't know the numbers? Draw the hill from bottom to top in <a href="#plan">Plan my run</a> with elevation on, save it, and tap Use as a hill. Online heights can be a few metres off, so on a short hill the slope is rough.</p>
        </section>
      </main>
    </>
  );
}

export function HillDetail({ id }: { id: string }) {
  const s = useStore();
  const h = s.hills.find((x) => x.id === id);
  const [picked, setPicked] = useState<number>();
  const [count, setCount] = useState<number>();
  const [edit, setEdit] = useState(false);
  if (!h) return <HillsScreen />;
  const lengths = lengthsFor(h.metres);
  const metres = picked !== undefined && lengths.includes(picked) ? picked : lengths.filter((m) => m <= 100).at(-1)!;
  const usual = metres <= 60 ? 8 : metres <= 100 ? 6 : metres <= 200 ? 4 : 3;
  const reps = count ?? usual;
  const steps = hillSteps(metres, reps, slopeOf(h));
  return (
    <>
      <Band tone="run" title={h.name} back="#hills"><p>{h.metres} m long, {h.climb} m up, {percent(slopeOf(h))} on average.</p></Band>
      <main className="tone-run">
        {edit ? <HillForm from={h} action="Save changes" onSave={(n) => { update((x) => ({ hills: x.hills.map((o) => (o.id === id ? { ...n, id } : o)) })); setEdit(false); }} /> : (
          <>
            <section>
              <h2>Hill sprints</h2>
              <Choice label="Distance" value={metres} onChange={(m) => { setPicked(m); setCount(undefined); }} options={lengths.map((m) => [m, `${m} m`])} />
              <Choice label="Repeats" value={reps} onChange={setCount} options={[3, 4, 6, 8, 10].map((n) => [n, String(n)])} />
              <p>{Math.round(totalSecs(steps) / 60)} min with warm-up. About {Math.round(metres * slopeOf(h) * reps)} m of climbing in total.</p>
              <a className="button primary" href={`#timer-hill-${h.id}-${metres}-${reps}`}>Open the timer</a>
              <p className="small gap">Run up fast and tall, then walk back down as your rest. Stop if your form goes. The repeats and rests are our own suggestion. Leave two days between hard sessions.{h.metres > 400 ? ' This hill is longer than 400 m, so pick its steepest part.' : ''}</p>
            </section>
            <div className="actions"><button onClick={() => setEdit(true)}>Change</button><ConfirmButton ask="Tap again to delete" onConfirm={() => { update((x) => ({ hills: x.hills.filter((o) => o.id !== id) })); location.hash = '#hills'; }}>Delete hill</ConfirmButton></div>
          </>
        )}
      </main>
    </>
  );
}

/** `code` is the hill, the metres of each sprint and the repeats. */
export function HillTimer({ code }: { code: string }) {
  const me = useProfile();
  const [id, metres, reps] = [code.split('-')[0], Number(code.split('-')[1]), Number(code.split('-')[2])];
  const [h] = useState(() => getState().hills.find((x) => x.id === id));
  const [end, setEnd] = useEnd(`${me.id}-hill-${code}`);
  if (!h || !(metres >= 30 && metres <= 400) || !(reps >= 1 && reps <= 20)) return <RunScreen />;
  const slope = slopeOf(h);
  if (!end) return <GuidedRun id={`${me.id}-hill-${code}`} steps={hillSteps(metres, reps, slope)} onDone={setEnd}
    target={(st) => <p className="target"><small>{st.kind === 'work' ? `${percent(slope)} on average. Drive your arms and stay tall.` : st.kind === 'rest' ? 'Full rest. Get back to the bottom before you go again.' : 'Easy and relaxed.'}</small></p>} />;
  return <HillDone timer={`${me.id}-hill-${code}`} h={h} metres={metres} reps={reps} end={end} />;
}

function HillDone({ timer, h, metres, reps, end }: { timer: string; h: Hill; metres: number; reps: number; end: End }) {
  const me = useProfile();
  const [done, setDone] = useState<number | undefined>(reps);
  const n = done ?? 0;
  const slope = slopeOf(h);
  return (
    <>
      <Band tone="run" title="Well run"><p>{h.name}, {fmtTime(end.secs)} in total.</p></Band>
      <main>
        <NumField whole label="Sprints finished" unit="" max={20} value={done} onChange={setDone} />
        <RunForm title="Save this session" from={{ type: 'sprint', secs: end.secs, at: end.at, km: gpsKm(end.track) }}
          onSave={(r) => saveEnd(timer, me.id, r, { ...gpsPart(end.track), workoutId: 'hills-own', ...(n ? { climb: Math.round(n * metres * slope), hill: { name: h.name, metres, reps: n, slope: Math.round(slope * 1000) / 1000 } } : {}) })} />
        <Discard id={timer} what="session" />
      </main>
    </>
  );
}
