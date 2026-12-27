import { useState } from 'react';
import { exerciseById } from '../data/exercises';
import { workoutById } from '../data/rides';
import { FOCUS } from '../logic/goals';
import { summary } from '../logic/coach';
import { update, useProfile, useStore } from '../logic/store';
import { bestSet, doneSets, maxHistory, sessionVolume, tidy } from '../logic/strength';
import { Band, Choice, ConfirmButton, fmtDate, fmtTime } from '../ui/kit';
import { LineChart } from '../ui/LineChart';
import { pace } from './Run';

type Tab = 'strength' | 'run' | 'ride' | 'court';

export function Progress() {
  const s = useStore();
  const me = useProfile();
  const [tab, setTab] = useState<Tab>('strength');
  const [pick, setPick] = useState('');
  const [note, setNote] = useState('');
  const mine = <T extends { profileId: string; at: string }>(l: T[]) => l.filter((r) => r.profileId === me.id).sort((a, b) => a.at.localeCompare(b.at));
  const sessions = mine(s.sessions);
  const runs = mine(s.runs);
  const rides = mine(s.rides);
  const ftps = mine(s.ftps);
  const courts = mine(s.courts);
  const caps = courts.filter((c) => c.handicap !== undefined);
  const used = [...new Set([...sessions.flatMap((x) => x.items.map((i) => i.exerciseId)), ...s.oneRms.filter((r) => r.profileId === me.id).map((r) => r.exerciseId)])].filter((id) => exerciseById.has(id));
  const id = used.includes(pick) ? pick : used[0];
  const e = id ? exerciseById.get(id)! : null;
  const maxes = id ? maxHistory(s, me.id, id) : [];
  const best = id ? bestSet(s, me.id, id) : null;
  const weighted = e && e.load !== 'body' && e.load !== 'time';
  const reps = id && !weighted ? sessions.flatMap((x) => x.items.filter((i) => i.exerciseId === id).map((i) => ({ at: x.at, value: Math.max(...i.log.map((l) => l.reps)) }))) : [];
  const del = (key: 'sessions' | 'runs' | 'rides' | 'ftps' | 'courts', rid: string) => update((x) => ({ [key]: (x[key] as { id: string }[]).filter((r) => r.id !== rid) }));
  const Del = ({ k, rid }: { k: 'sessions' | 'runs' | 'rides' | 'ftps' | 'courts'; rid: string }) => <ConfirmButton ask="Tap to delete" onConfirm={() => del(k, rid)}>Delete</ConfirmButton>;
  const far = runs.reduce((n, r) => Math.max(n, r.km ?? 0), 0);

  return (
    <>
      <Band tone="progress" title="Progress">
        <div className="totals">
          <span><b>{sessions.length}</b>workouts</span><span><b>{tidy(runs.reduce((n, r) => n + (r.km ?? 0), 0))}</b>km run</span><span><b>{ftps[ftps.length - 1]?.watts ?? '-'}</b>FTP watts</span>
        </div>
      </Band>
      <main className={`tone-${tab}`}>
        <nav className="list links" aria-label="Also track"><a href="#body"><b>Body measurements</b><span>Weight, BMI, waist and more</span></a><a href="#goals"><b>My goals</b><span>{s.goals.filter((g) => g.profileId === me.id).length || 'None yet'}</span></a></nav>
        <Choice label="Show" value={tab} onChange={setTab} options={[['strength', 'Strength'], ['run', 'Running'], ['ride', 'Cycling'], ...(courts.length ? [['court', 'Sport'] as [Tab, string]] : [])]} />
        {tab === 'strength' && (
          <>
            {e ? (
              <>
                <label className="field"><span>Exercise</span><select value={id} onChange={(ev) => setPick(ev.target.value)}>{used.map((u) => <option key={u} value={u}>{exerciseById.get(u)!.name}</option>)}</select></label>
                {best && <p className="figure-line"><b>{best.kg ? `${tidy(best.kg)} kg x ` : ''}{best.reps}</b> best set, {fmtDate(best.at)}</p>}
                {weighted && (maxes.length ? <LineChart key={id} title="One-rep max, tested and estimated" unit="kg" points={maxes.map((m) => ({ at: m.at, value: Math.round(m.kg * 2) / 2, note: m.tested ? 'tested' : 'estimated' }))} /> : <p>Log a set of 10 reps or fewer to see an estimated max.</p>)}
                {reps.length > 0 && <LineChart key={id} title={e.load === 'time' ? 'Longest hold' : 'Most reps in a set'} unit={e.load === 'time' ? 's' : 'reps'} points={reps} />}
              </>
            ) : <p className="note">Your charts start with your first workout. <a href="#strength">Go to Strength</a></p>}
            {sessions.length > 0 && <section><h2>Workout history</h2>{[...sessions].reverse().map((x) => (
              <details key={x.id} className="entry"><summary><span>{x.name}</span><small>{fmtDate(x.at)}{sessionVolume(x) ? `, ${Math.round(sessionVolume(x)).toLocaleString()} kg` : ''}</small></summary>
                {x.items.map((i) => <p key={i.exerciseId}><b>{exerciseById.get(i.exerciseId)?.name ?? i.exerciseId}</b><br />{doneSets(i.log).map((l) => (l.kg ? `${tidy(l.kg)} kg x ${l.reps}` : `${l.reps}`)).join(', ')}</p>)}
                <Del k="sessions" rid={x.id} />
              </details>))}</section>}
          </>
        )}
        {tab === 'run' && (
          <>
            {far > 0 && <p className="figure-line"><b>{tidy(far)} km</b> longest run</p>}
            {far > 0 ? <LineChart title="Distance per run" unit="km" points={runs.filter((r) => r.km).map((r) => ({ at: r.at, value: r.km!, note: pace(r.secs, r.km) }))} /> : <p className="note">Add a distance when you save a run to see your chart. <a href="#run">Go to Run</a></p>}
            {runs.length > 0 && <section><h2>Run history</h2>{[...runs].reverse().map((r) => <p className="row" key={r.id}><span>{r.km ? `${r.km} km in ` : ''}{fmtTime(r.secs)} <small>{fmtDate(r.at)}</small></span><Del k="runs" rid={r.id} /></p>)}</section>}
          </>
        )}
        {tab === 'ride' && (
          <>
            {ftps.length > 0 && <LineChart title="FTP" unit="W" points={ftps.map((f) => ({ at: f.at, value: f.watts }))} />}
            {rides.some((r) => r.avgWatts) && <LineChart title="Average watts per ride" unit="W" points={rides.filter((r) => r.avgWatts).map((r) => ({ at: r.at, value: r.avgWatts!, note: workoutById(r.workoutId)?.name }))} />}
            {!ftps.length && !rides.length && <p className="note">Your watts show up here after your first ride. <a href="#ride">Go to Ride</a></p>}
            {rides.length > 0 && <section><h2>Ride history</h2>{[...rides].reverse().map((r) => <p className="row" key={r.id}><span>{workoutById(r.workoutId)?.name ?? 'Ride'}{r.avgWatts ? <b> {r.avgWatts} W</b> : ''}{r.peakWatts ? <small> peak {r.peakWatts} W</small> : ''} <small>{fmtDate(r.at)}</small></span><Del k="rides" rid={r.id} /></p>)}</section>}
            {ftps.length > 0 && <section><h2>FTP history</h2>{[...ftps].reverse().map((f) => <p className="row" key={f.id}><span>{f.watts} W <small>{fmtDate(f.at)}</small></span><Del k="ftps" rid={f.id} /></p>)}</section>}
          </>
        )}
        {tab === 'court' && (
          <>
            {caps.length > 0 && <LineChart title="Golf handicap" unit="handicap" points={caps.map((c) => ({ at: c.at, value: c.handicap! }))} />}
            <section><h2>Games and rounds</h2>{[...courts].reverse().map((c) => <p className="row" key={c.id}><span>{FOCUS[c.sport].name}, {c.mins} min{c.handicap !== undefined ? `, handicap ${c.handicap}` : ''} <small>{fmtDate(c.at)}</small></span><Del k="courts" rid={c.id} /></p>)}</section>
          </>
        )}
        <section>
          <h2>Ask Claude for a review</h2>
          <p>Copies a summary of your last four weeks, without your name. Paste it into your Gym App project for coaching advice.</p>
          <button onClick={() => navigator.clipboard.writeText(summary(s, me.id)).then(() => setNote('Copied.'), () => setNote('Copying was blocked by the browser.'))}>Copy summary</button>
          {note && <p role="status">{note}</p>}
        </section>
      </main>
    </>
  );
}
