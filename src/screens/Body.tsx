import { useState } from 'react';
import { bmi, bmiClass, SOURCES, waistClass } from '../data/benchmarks';
import { bodyNow, MEASURE_IDS, MEASURES, measurementsOf, personOf } from '../logic/goals';
import { update, useProfile, useStore } from '../logic/store';
import { tidy } from '../logic/strength';
import { uid } from '../logic/trainer';
import type { MeasureId } from '../logic/types';
import { LineChart } from '../ui/LineChart';
import { Band, ConfirmButton, fmtDate, NumField } from '../ui/kit';

export function BmiLine({ weight, height, age }: { weight?: number; height?: number; age?: number }) {
  const v = bmi(weight, height);
  if (!v || !Number.isFinite(v) || v < 8 || v > 100) return null;
  const adult = age === undefined || age >= 18;
  const at = Math.min(100, Math.max(0, ((v - 15) / 25) * 100));
  return (
    <div className="bmi" role="status">
      <p className="figure-line"><b>{v.toFixed(1)}</b> BMI{adult ? `, ${bmiClass(v).toLowerCase()}` : ''}</p>
      {adult && (
        <>
          <div className="bmi-scale" aria-hidden="true"><i style={{ flexGrow: 3.5 }} /><i className="ok" style={{ flexGrow: 6.5 }} /><i style={{ flexGrow: 5 }} /><i style={{ flexGrow: 10 }} /><u style={{ left: `${at}%` }} /></div>
          <p className="small">Healthy weight is 18.5 to 24.9. For people with an Asian, Middle Eastern, Black African or African-Caribbean background, overweight starts at 23 and obesity at 27.5. BMI can't tell muscle from fat. Source: <a href={SOURCES.nice.url} target="_blank" rel="noreferrer">{SOURCES.nice.name}</a></p>
        </>
      )}
      {!adult && <p className="small">Adult BMI ranges don't apply under 18.</p>}
    </div>
  );
}

export function Body() {
  const s = useStore();
  const me = useProfile();
  const now = bodyNow(s, me.id);
  const list = measurementsOf(s, me.id);
  const [entry, setEntry] = useState<Partial<Record<MeasureId, number>>>({});
  const [round, setRound] = useState(0);
  const [pick, setPick] = useState<MeasureId>('weight');
  const [note, setNote] = useState('');
  const filled = Object.fromEntries(Object.entries(entry).filter(([, v]) => v)) as Partial<Record<MeasureId, number>>;
  const tracked = MEASURE_IDS.filter((id) => list.some((m) => m.values[id]));
  const id = tracked.includes(pick) ? pick : tracked[0];
  const points = id ? list.filter((m) => m.values[id]).map((m) => ({ at: m.at, value: m.values[id]! })) : [];
  const change = points.length > 1 ? points[points.length - 1].value - points[0].value : 0;
  const ratio = now.waist && me.heightCm ? now.waist / me.heightCm : null;
  const age = personOf(s, me.id).age;
  return (
    <>
      <Band tone="progress" title="Body measurements" back="#progress"><p>Measure every two to four weeks, at the same time of day.</p></Band>
      <main className="tone-body">
        {!me.heightCm && <p className="note"><a href="#profiles">Add your height</a> to see your BMI.</p>}
        <BmiLine weight={now.weight} height={me.heightCm} age={age} />
        {ratio && (age === undefined || age >= 18) && <p><b>Waist to height: {ratio.toFixed(2)}.</b> {waistClass(ratio)}. Aim to keep your waist under half your height. <a href={SOURCES.nice.url} target="_blank" rel="noreferrer">Source</a></p>}
        {id && (
          <section>
            <h2>Your trend</h2>
            <label className="field"><span className="sr">Measurement</span><select value={id} onChange={(e) => setPick(e.target.value as MeasureId)}>{tracked.map((m) => <option key={m} value={m}>{MEASURES[m].name}</option>)}</select></label>
            {points.length > 1 && <p className="figure-line gap"><b>{change > 0 ? '+' : ''}{tidy(change)} {MEASURES[id].unit}</b> since {fmtDate(points[0].at)}</p>}
            <LineChart key={id} title={MEASURES[id].name} unit={MEASURES[id].unit} points={points} />
          </section>
        )}
        <section>
          <h2>Add today's measurements</h2>
          <form key={round} className="stack" onSubmit={(e) => {
            e.preventDefault();
            if (!Object.keys(filled).length) return;
            update((x) => ({ measurements: [...x.measurements, { id: uid(), profileId: me.id, at: new Date().toISOString(), values: filled }] }));
            setEntry({}); setRound(round + 1); setNote('Saved.');
          }}>
            <p>Fill in only what you measured.</p>
            <div className="two">
              {MEASURE_IDS.map((m) => <NumField key={m} label={`${MEASURES[m].name}${now[m] ? ` (last ${tidy(now[m]!)})` : ''}`} unit={MEASURES[m].unit} max={MEASURES[m].max} value={entry[m]} onChange={(v) => { setEntry({ ...entry, [m]: v }); setNote(''); }} />)}
            </div>
            <details><summary>How to measure</summary><ul>{MEASURE_IDS.filter((m) => MEASURES[m].how).map((m) => <li key={m}><b>{MEASURES[m].name}:</b> {MEASURES[m].how}</li>)}</ul></details>
            <button className="primary" disabled={!Object.keys(filled).length}>Save measurements</button>
            {note && <p role="status">{note}</p>}
          </form>
        </section>
        {list.length > 0 && <section><h2>History</h2>{[...list].reverse().map((m) => <p className="row" key={m.id}><span><small>{fmtDate(m.at)}</small> {MEASURE_IDS.filter((k) => m.values[k]).map((k) => `${MEASURES[k].name.toLowerCase()} ${tidy(m.values[k]!)} ${MEASURES[k].unit}`).join(', ')}</span><ConfirmButton ask="Tap to delete" onConfirm={() => update((x) => ({ measurements: x.measurements.filter((o) => o.id !== m.id) }))}>Delete</ConfirmButton></p>)}</section>}
      </main>
    </>
  );
}
