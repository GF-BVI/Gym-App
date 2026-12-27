import { useEffect, useMemo, useRef, useState } from 'react';
import { bmi, bmiClass, SOURCES, waistClass, type Source } from '../data/benchmarks';
import { calcHistory, FOLDS, valuesOf, weeklyPace, fatSource, type CalcId, type Dated, type FatFrom, type Sex } from '../logic/body';
import { daysAgo } from '../logic/coach';
import { bodyNow, MEASURE_IDS, MEASURES, measurementsOf, OLD_SIDES, personOf } from '../logic/goals';
import { deletePhoto, photoBackup, photosOf, restorePhotos, savePhoto, shrink, type Photo, type Pose } from '../logic/photos';
import { dateKey } from '../logic/planner';
import { update, useProfile, useStore } from '../logic/store';
import { tidy } from '../logic/strength';
import { uid } from '../logic/trainer';
import type { BodyGoal, MeasureId, Measurement } from '../logic/types';
import { Cite } from '../ui/Scale';
import { LineChart } from '../ui/LineChart';
import { Band, Choice, ConfirmButton, fmtDate, NumField } from '../ui/kit';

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
          <p className="small">Healthy weight is 18.5 to 24.9. For people with an Asian, Middle Eastern, Black African or African-Caribbean background, overweight starts at 23 and obesity at 27.5. BMI can't tell muscle from fat. Source: <Cite s={SOURCES.nice} /></p>
        </>
      )}
      {!adult && <p className="small">Adult BMI ranges don't apply under 18.</p>}
    </div>
  );
}


const LEFT: [MeasureId, string, number, number][] = [['shoulders', 'Shoulders', 146, 92], ['armR', 'Right arm', 133, 140], ['waist', 'Waist', 158, 178], ['forearmR', 'Right forearm', 120, 192], ['hips', 'Hips', 152, 226], ['thighR', 'Right thigh', 158, 278], ['calfR', 'Right calf', 160, 356]];
const RIGHT: [MeasureId, string, number, number][] = [['neck', 'Neck', 186, 72], ['chest', 'Chest', 202, 120], ['armL', 'Left arm', 227, 140], ['forearmL', 'Left forearm', 240, 192], ['belly', 'Belly', 200, 198], ['thighL', 'Left thigh', 202, 278], ['calfL', 'Left calf', 200, 356]];
const HALF = 'M180 78 L180 84 C196 86 214 88 220 100 C230 118 232 140 238 162 C244 184 250 204 254 222 L245 226 C236 206 228 188 224 168 C220 150 216 136 211 126 C210 146 206 164 206 180 C210 200 214 216 214 236 C214 270 208 296 206 316 C212 338 208 366 202 398 L190 398 C190 370 186 344 188 318 C186 290 184 264 180 244 Z';

/** Front view with a value beside each place a tape goes. */
function BodyMap({ now }: { now: Partial<Record<MeasureId, number>> }) {
  const label = ([id, name, x, y]: [MeasureId, string, number, number], i: number, right: boolean) => {
    const ly = 34 + i * 58;
    const lx = right ? 268 : 92;
    return (
      <a key={id} href={`#body-${id}`} aria-label={`${MEASURES[id].name}, ${now[id] ? `${tidy(now[id]!)} cm` : 'not measured'}`}>
        <rect x={right ? 262 : 0} y={ly - 24} width={98} height={52} />
        <path d={`M${lx} ${ly}L${right ? 256 : 104} ${ly}L${x} ${y}`} /><circle cx={x} cy={y} r={3.5} />
        <text x={right ? 272 : 88} y={ly - 3} textAnchor={right ? 'start' : 'end'}>{name}</text>
        <text className="num" x={right ? 272 : 88} y={ly + 17} textAnchor={right ? 'start' : 'end'}>{now[id] ? `${tidy(now[id]!)} cm` : 'Add'}</text>
      </a>
    );
  };
  return (
    <>
      <svg className="bodymap" viewBox="0 0 360 416" role="group" aria-label="Your measurements">
        <g className="man" aria-hidden="true"><ellipse cx="180" cy="48" rx="17" ry="21" /><path d="M173 64 H187 V88 H173 Z" /><path d={HALF} /><path d={HALF} transform="matrix(-1 0 0 1 360 0)" /></g>
        {LEFT.map((l, i) => label(l, i, false))}{RIGHT.map((l, i) => label(l, i, true))}
      </svg>
      <p className="small">The figure faces you, so your right side is on the left. Tap a place to see its graph, set a target or learn how to measure.</p>
    </>
  );
}

const TABS = [['body', 'Measure'], ['body-calc', 'Calculated'], ['body-goals', 'Targets'], ['body-photos', 'Photos']] as const;
const Views = ({ on }: { on: string }) => <nav className="views" aria-label="Body views">{TABS.map(([id, name]) => <a key={id} href={`#${id}`} aria-current={on === id ? 'page' : undefined}>{name}</a>)}</nav>;
const signed = (n: number) => `${n > 0 ? '+' : ''}${tidy(n)}`;
const PINCHES = MEASURE_IDS.filter((m) => m.startsWith('pinch'));

function MeasureRow({ id }: { id: MeasureId }) {
  const s = useStore();
  const me = useProfile();
  const v = valuesOf(s, me.id, id);
  const last = v.at(-1);
  return <a href={`#body-${id}`}><b>{MEASURES[id].name}</b><span>{last ? `${tidy(last.value)} ${MEASURES[id].unit}${v.length > 1 ? ` (${signed(last.value - v[0].value)})` : ''}` : 'Add'}</span></a>;
}

export function Body() {
  const s = useStore();
  const me = useProfile();
  const now = bodyNow(s, me.id);
  const list = measurementsOf(s, me.id);
  const last = list.at(-1);
  const weights = valuesOf(s, me.id, 'weight');
  const old = OLD_SIDES.filter((m) => list.some((x) => x.values[m]));
  return (
    <>
      <Band tone="body" title={now.weight ? `${tidy(now.weight)} kg` : 'Body'}>
        <p>{weights.length > 1 ? `${signed(weights.at(-1)!.value - weights[0].value)} kg since ${fmtDate(weights[0].at)}. ` : ''}{last ? `Last measured ${fmtDate(last.at)}.` : 'Track your weight, tape measurements, calipers and photos.'}</p>
        <a className="button light" href="#body-add">Add measurements</a>
      </Band>
      <main className="tone-body">
        <Views on="body" />
        {last && daysAgo(last.at) > 28 && <p className="note">It's more than four weeks since you last measured. Same time of day, same spots, before you train.</p>}
        <BodyMap now={now} />
        <nav className="list" aria-label="More measurements">
          <MeasureRow id="weight" /><MeasureRow id="fat" />
          <a href="#profiles"><b>Height</b><span>{me.heightCm ? `${tidy(me.heightCm)} cm` : 'Add'}</span></a>
        </nav>
        <section><h2>Calipers</h2><nav className="list" aria-label="Caliper readings">{PINCHES.map((m) => <MeasureRow key={m} id={m} />)}</nav></section>
        {old.length > 0 && <section><h2>Measured before left and right</h2><nav className="list" aria-label="Older measurements">{old.map((m) => <MeasureRow key={m} id={m} />)}</nav></section>}
        {list.length > 0 && (
          <section>
            <h2>History</h2>
            {[...list].reverse().map((m) => <details key={m.id} className="entry"><summary><span>{fmtDate(m.at)}</span><small>{Object.keys(m.values).length} value{Object.keys(m.values).length === 1 ? '' : 's'}</small></summary>{MEASURE_IDS.filter((k) => m.values[k]).map((k) => <p className="row" key={k}><span>{MEASURES[k].name}</span><span>{tidy(m.values[k]!)} {MEASURES[k].unit}</span></p>)}<ConfirmButton ask="Tap to delete this day" onConfirm={() => update((x) => ({ measurements: x.measurements.filter((o) => o.id !== m.id) }))}>Delete</ConfirmButton></details>)}
          </section>
        )}
      </main>
    </>
  );
}

/** Noon for an earlier day, the real time for today. */
const stamp = (day: string) => (day === dateKey(new Date()) ? new Date().toISOString() : new Date(`${day}T12:00`).toISOString());
const DayField = ({ day, onChange }: { day: string; onChange: (d: string) => void }) => <label className="field"><span>Date</span><span className="input"><input type="date" max={dateKey(new Date())} value={day} onChange={(e) => onChange(e.target.value)} /></span></label>;

const GROUPS: [string, MeasureId[]][] = [
  ['Scale', ['weight', 'fat']], ['Tape', ['neck', 'shoulders', 'chest', 'waist', 'belly', 'hips']],
  ['Left and right', ['armL', 'armR', 'forearmL', 'forearmR', 'thighL', 'thighR', 'calfL', 'calfR']], ['Calipers', PINCHES],
];

export function BodyAdd() {
  const s = useStore();
  const me = useProfile();
  const now = bodyNow(s, me.id);
  const [day, setDay] = useState(dateKey(new Date()));
  const [entry, setEntry] = useState<Partial<Record<MeasureId, number>>>({});
  const filled = Object.fromEntries(Object.entries(entry).filter(([, v]) => v)) as Measurement['values'];
  const folds = me.gender === 'female' ? FOLDS.female : me.gender === 'male' ? FOLDS.male : null;
  return (
    <>
      <Band tone="body" title="Add measurements" back="#body"><p>Fill in only what you measured. The last value is in brackets.</p></Band>
      <main>
        <form className="stack" onSubmit={(e) => {
          e.preventDefault();
          if (!day || !Object.keys(filled).length) return;
          update((x) => ({ measurements: [...x.measurements, { id: uid(), profileId: me.id, at: stamp(day), values: filled }] }));
          location.hash = '#body';
        }}>
          <DayField day={day} onChange={setDay} />
          {GROUPS.map(([title, ids], i) => (
            <details key={title} className="block" open={i < 2 || ids.some((m) => now[m]) || undefined}>
              <summary>{title}</summary>
              {title === 'Calipers' && folds && <p className="small">Your body fat estimate needs {new Intl.ListFormat('en').format(folds.map((f) => MEASURES[f].name.replace('Caliper, ', '')))}.</p>}
              <div className="two">{ids.map((m) => <NumField key={m} label={`${MEASURES[m].name.replace('Caliper, ', '').replace(/^./, (c) => c.toUpperCase())}${now[m] ? ` (${tidy(now[m]!)})` : ''}`} unit={MEASURES[m].unit} max={MEASURES[m].max} value={entry[m]} onChange={(v) => setEntry({ ...entry, [m]: v })} />)}</div>
            </details>
          ))}
          <button className="primary" disabled={!day || !Object.keys(filled).length}>Save measurements</button>
        </form>
        <details className="block"><summary>How to measure</summary><ul>{MEASURE_IDS.filter((m) => MEASURES[m].how).map((m) => <li key={m}><b>{MEASURES[m].name}:</b> {MEASURES[m].how}</li>)}</ul><FoldNote /></details>
      </main>
    </>
  );
}

const FoldNote = () => <p className="small">Calipers: pinch skin and fat between thumb and finger, away from the muscle, always at the same spot. Places for chest, abdomen, thigh and hip follow <Cite s={SOURCES.skinfoldHow} />.</p>;

/** Share of the way from where the target was set, 0 to 1. */
function toGoal(g: BodyGoal, now?: number) {
  if (now === undefined || g.start === undefined || g.start === g.target) return now === g.target ? 1 : 0;
  return Math.min(1, Math.max(0, (now - g.start) / (g.target - g.start)));
}
const setGoal = (profileId: string, m: MeasureId, g?: BodyGoal) => update((x) => ({
  profiles: x.profiles.map((p) => { if (p.id !== profileId) return p; const { [m]: _, ...rest } = p.bodyGoals ?? {}; return { ...p, bodyGoals: g ? { ...rest, [m]: g } : rest }; }),
}));

function GoalForm({ m }: { m: MeasureId }) {
  const s = useStore();
  const me = useProfile();
  const have = me.bodyGoals?.[m];
  const now = bodyNow(s, me.id)[m];
  const [target, setTarget] = useState(have?.target);
  const [dated, setDated] = useState(!!have?.by);
  const [by, setBy] = useState(have?.by ?? '');
  const low = m === 'weight' && target && me.heightCm && (personOf(s, me.id).age ?? 18) >= 18 && bmi(target, me.heightCm)! < 18.5;
  return (
    <form className="stack" onSubmit={(e) => { e.preventDefault(); if (target && (!dated || by)) setGoal(me.id, m, { target, start: have && have.target === target ? have.start : now, ...(dated ? { by } : {}) }); }}>
      <NumField label="Target" unit={MEASURES[m].unit} max={MEASURES[m].max} value={target} onChange={setTarget} />
      <label className="tick"><input type="checkbox" checked={dated} onChange={(e) => setDated(e.target.checked)} />Reach it by a date</label>
      {dated && <label className="field"><span>Target date</span><span className="input"><input type="date" min={dateKey(new Date())} value={by} onChange={(e) => setBy(e.target.value)} /></span></label>}
      {low && <p className="note">This weight would put your BMI under 18.5, which counts as underweight. Talk to a doctor before you aim this low. Source: <Cite s={SOURCES.nice} /></p>}
      <button disabled={!target || (dated && !by)}>{have ? 'Change target' : 'Set target'}</button>
    </form>
  );
}

/** Target, distance left and the pace it takes. */
function GoalLine({ m, g }: { m: MeasureId; g: BodyGoal }) {
  const s = useStore();
  const me = useProfile();
  const points = valuesOf(s, me.id, m);
  const now = points.at(-1)?.value;
  const share = toGoal(g, now);
  const weeks = g.by ? (Date.parse(`${g.by}T12:00`) - Date.now()) / 604800000 : null;
  const there = share >= 1;
  return (
    <>
      <p className="row"><span>Target <b>{tidy(g.target)} {MEASURES[m].unit}</b>{g.by ? ` by ${fmtDate(`${g.by}T12:00`)}` : ''}</span><span>{now === undefined ? 'Not measured' : there ? 'Reached' : `${tidy(Math.abs(g.target - now))} ${MEASURES[m].unit} to go`}</span></p>
      <span className="meter"><i style={{ width: `${share * 100}%` }} /></span>
      {!there && now !== undefined && weeks !== null && (weeks > 0.5 ? <p className="small">That takes {signed((g.target - now) / weeks)} {MEASURES[m].unit} a week from now.</p> : weeks < 0 && <p className="small">The date has passed. Set a new one if you still want it.</p>)}
    </>
  );
}

export function BodyPart({ m }: { m: MeasureId }) {
  const s = useStore();
  const me = useProfile();
  const def = MEASURES[m];
  const [value, setValue] = useState<number>();
  const [day, setDay] = useState(dateKey(new Date()));
  const [round, setRound] = useState(0);
  const points = valuesOf(s, me.id, m);
  const old = OLD_SIDES.includes(m);
  const week = weeklyPace(points);
  const goal = me.bodyGoals?.[m];
  const drop = (id: string) => update((x) => ({
    measurements: x.measurements.flatMap((o) => { if (o.id !== id) return [o]; const { [m]: _, ...rest } = o.values; return Object.keys(rest).length ? [{ ...o, values: rest }] : []; }),
  }));
  /** Moves old values to one side. A day that already has that side keeps both numbers as they are. */
  const move = (side: 'L' | 'R') => {
    const to = `${m}${side}` as MeasureId;
    update((x) => ({ measurements: x.measurements.map((o) => { if (o.profileId !== me.id || !o.values[m] || o.values[to]) return o; const { [m]: v, ...rest } = o.values; return { ...o, values: { ...rest, [to]: v } }; }) }));
    location.hash = `#body-${to}`;
  };
  return (
    <>
      <Band tone="body" title={def.name} back="#body"><p>{points.length ? `${tidy(points.at(-1)!.value)} ${def.unit}, ${fmtDate(points.at(-1)!.at)}${points.length > 1 ? `. ${signed(points.at(-1)!.value - points[0].value)} since ${fmtDate(points[0].at)}` : ''}.` : 'Not measured yet.'}</p></Band>
      <main className="tone-body">
        {old ? (
          <section><p className="note">You logged this before the app kept left and right apart. Which side was it? Your values and dates stay the same.</p><div className="actions"><button onClick={() => move('L')}>Left side</button><button onClick={() => move('R')}>Right side</button></div></section>
        ) : (
          <form key={round} className="stack" onSubmit={(e) => {
            e.preventDefault();
            if (!value || !day) return;
            update((x) => ({ measurements: [...x.measurements, { id: uid(), profileId: me.id, at: stamp(day), values: { [m]: value } }] }));
            setValue(undefined); setRound(round + 1);
          }}>
            <div className="two"><NumField label="New value" unit={def.unit} max={def.max} value={value} onChange={setValue} /><DayField day={day} onChange={setDay} /></div>
            <button className="primary" disabled={!value || !day}>Save</button>
            {def.how && <p className="small">{def.how}</p>}
          </form>
        )}
        {points.length > 1 ? <LineChart title={def.name} unit={def.unit} points={points.map((p) => ({ ...p, value: Number(tidy(p.value)) }))} /> : points.length === 1 && <p className="note gap">Your graph starts with the second measurement.</p>}
        {week !== null && Math.abs(week) >= 0.05 && <p>On average {signed(Math.round(week * 10) / 10)} {def.unit} a week.</p>}
        {!old && <section><h2>Target</h2>{goal && <GoalLine m={m} g={goal} />}<GoalForm key={goal ? 1 : 0} m={m} />{goal && <ConfirmButton ask="Tap to remove" onConfirm={() => setGoal(me.id, m)}>Remove target</ConfirmButton>}</section>}
        {m.startsWith('pinch') && <FoldNote />}
        {points.length > 0 && <section><h2>All values</h2>{measurementsOf(s, me.id).filter((o) => o.values[m]).reverse().map((o) => <p className="row" key={o.id}><span>{tidy(o.values[m]!)} {def.unit} <small>{fmtDate(o.at)}</small></span><ConfirmButton ask="Tap to delete" onConfirm={() => drop(o.id)}>Delete</ConfirmButton></p>)}</section>}
      </main>
    </>
  );
}

export function BodyGoals() {
  const s = useStore();
  const me = useProfile();
  const now = bodyNow(s, me.id);
  const all = MEASURE_IDS.filter((m) => !OLD_SIDES.includes(m));
  const set = all.filter((m) => me.bodyGoals?.[m]);
  return (
    <>
      <Band tone="body" title="Body targets"><p>{set.length ? `You have ${set.length} target${set.length === 1 ? '' : 's'}.` : 'Pick a measurement and set a target, with a date if you like.'}</p></Band>
      <main className="tone-body">
        <Views on="body-goals" />
        {set.map((m) => <a key={m} className="goalcard" href={`#body-${m}`}><b>{MEASURES[m].name}</b><GoalLine m={m} g={me.bodyGoals![m]!} /></a>)}
        <section><h2>Set a target</h2><nav className="list" aria-label="Measurements">{all.filter((m) => !set.includes(m)).map((m) => <a key={m} href={`#body-${m}`}><b>{MEASURES[m].name}</b><span>{now[m] ? `${tidy(now[m]!)} ${MEASURES[m].unit}` : 'Not measured'}</span></a>)}</nav></section>
      </main>
    </>
  );
}

const FAT_NAMES: Record<FatFrom, string> = { fat: 'the body fat you entered', pinch: 'your caliper readings', tape: 'the US Navy tape method' };

function CalcCard({ title, points, unit, dp = 1, missing, info, sources, word }: { title: string; points: Dated[]; unit: string; dp?: number; missing: string; info: string; sources?: Source[]; word?: string }) {
  const last = points.at(-1);
  const fix = (n: number) => Number(n.toFixed(dp));
  return (
    <section className="calc">
      <h2>{title}</h2>
      {last ? <p className="figure-line"><b>{last.value.toFixed(dp)}</b> {unit}{word ? ` ${word}` : ''} <small>{fmtDate(last.at)}</small></p> : <p>{missing}</p>}
      {points.length > 1 && <LineChart title={title} unit={unit} points={points.map((p) => ({ at: p.at, value: fix(p.value) }))} />}
      {points.length === 1 && <p className="small">The graph starts with your second measurement.</p>}
      <details><summary>What this means</summary><p className="small">{info}{sources && <> Source: {sources.map((x, i) => <span key={x.url}>{i > 0 && ', '}<Cite s={x} /></span>)}</>}</p></details>
    </section>
  );
}

export function BodyCalc() {
  const s = useStore();
  const me = useProfile();
  const now = bodyNow(s, me.id);
  const age = personOf(s, me.id).age;
  const adult = age === undefined || age >= 18;
  const from = fatSource(s, me);
  const sexes: Sex[] = me.gender === 'male' || me.gender === 'female' ? [me.gender] : ['male', 'female'];
  const get = (id: CalcId, sex?: Sex) => calcHistory(s, me, id, from ?? 'tape', sex);
  const height = get('height');
  const ratio = height.at(-1)?.value;
  const risk = ratio ? waistClass(ratio, bmi(now.weight, me.heightCm)) : null;
  const suffix = (sex: Sex) => (sexes.length > 1 ? `, ${sex} formula` : '');
  const fatNote = from ? ` Your lean and fat mass use ${FAT_NAMES[from]}.` : '';
  const bmis = get('bmi');
  return (
    <>
      <Band tone="body" title="Calculated values"><p>Worked out from your measurements. Use them to follow change, not as exact figures.</p></Band>
      <main className="tone-body">
        <Views on="body-calc" />
        {!me.heightCm && <p className="note"><a href="#profiles">Add your height</a> to see most of these.</p>}
        <BmiLine weight={now.weight} height={me.heightCm} age={age} />
        {bmis.length > 1 && <LineChart title="BMI" unit="BMI" points={bmis.map((p) => ({ at: p.at, value: Number(p.value.toFixed(1)) }))} />}
        {adult && (
          <>
            {sexes.map((sex) => <CalcCard key={`l${sex}`} title={`Lean body mass${from === 'fat' ? '' : suffix(sex)}`} points={get('lean', sex)} unit="kg" missing="Needs your weight, and body fat from calipers, a tape or a scale." info={`Your weight without its fat: muscle, bone, organs and water.${fatNote} An error in body fat carries over here.`} />).slice(0, from === 'fat' ? 1 : 2)}
            {sexes.map((sex) => <CalcCard key={`f${sex}`} title={`Fat mass${from === 'fat' ? '' : suffix(sex)}`} points={get('fatmass', sex)} unit="kg" missing="Needs the same measurements as lean mass." info={`Your weight times your body fat percentage.${fatNote}`} />).slice(0, from === 'fat' ? 1 : 2)}
            {sexes.map((sex) => <CalcCard key={`p${sex}`} title={`Body fat by calipers${suffix(sex)}`} points={get('pinchfat', sex)} unit="%" missing={`Needs your birth year and three folds: ${new Intl.ListFormat('en').format(FOLDS[sex].map((f) => MEASURES[f].name.replace('Caliper, ', '')))}.`}
              info={`Three folds give body density, which the Siri equation turns into fat. ${sex === 'male' ? 'The equation was made with men aged 18 to 61.' : 'The equation was made with women aged 18 to 55.'} In one study the caliper equations read about ${sex === 'male' ? '1.3 points lower than a body scan for men' : '3 points lower than a body scan for women'}. Pinching the same way each time matters most.`} sources={[sex === 'male' ? SOURCES.skinfoldMen : SOURCES.skinfoldWomen, SOURCES.skinfoldSites, SOURCES.skinfoldCheck]} />)}
            {sexes.map((sex) => <CalcCard key={`t${sex}`} title={`Body fat by tape${suffix(sex)}`} points={get('tapefat', sex)} unit="%" dp={0} missing={`Needs your height, waist${sex === 'female' ? ', hips' : ''} and neck.`}
              info="The US Navy method. In a US Marine Corps study, the tape read on average about 2.5 points lower than a body scan for men, and 1.3 to 2.3 points higher for women, with a standard deviation of 3.7 to 4.8 points. The method measures a man's waist at the navel and a woman's at the narrowest point, so your midway waist can shift the result a little." sources={[SOURCES.navy, SOURCES.tape]} />)}
          </>
        )}
        <CalcCard title="Waist to height" points={height} unit="" dp={2} word={risk?.toLowerCase()} missing="Needs your waist and height." info={`Aim to keep your waist under half your height. ${ratio && !risk ? 'NICE gives risk levels for this ratio only when BMI is under 35, so none is shown for you.' : 'The risk levels are for adults with a BMI under 35, including muscular people.'}`} sources={[SOURCES.nice]} />
        <CalcCard title="Waist to hip" points={get('hip')} unit="" dp={2} missing="Needs your waist and hips." info="Your waist divided by your hips. The app shows the number so that you can follow it, without a rating." />
      </main>
    </>
  );
}

const POSES: [Pose, string][] = [['front', 'Front'], ['side', 'Side'], ['back', 'Back']];

function Pic({ p }: { p: Photo }) {
  const url = useMemo(() => URL.createObjectURL(p.blob), [p.id]);
  return <img src={url} alt={`${p.pose} view, ${fmtDate(p.at)}`} />;
}

export function BodyPhotos() {
  const me = useProfile();
  const [photos, setPhotos] = useState<Photo[] | null>(null);
  const [pose, setPose] = useState<Pose>('front');
  const [day, setDay] = useState(dateKey(new Date()));
  const [note, setNote] = useState('');
  const [pair, setPair] = useState<[string, string]>(['', '']);
  const alive = useRef(true);
  const load = () => photosOf(me.id).then((l) => { if (alive.current) setPhotos(l); }, () => { if (alive.current) { setPhotos([]); setNote("This browser can't store photos here."); } });
  useEffect(() => { alive.current = true; void load(); return () => { alive.current = false; }; }, []);
  const take = async (file?: File) => {
    if (!file || !day) return;
    setNote('Saving.');
    try {
      const blob = await shrink(file);
      await savePhoto({ id: uid(), profileId: me.id, at: stamp(day), pose, blob });
      void navigator.storage?.persist?.().catch(() => {});
      setNote('Saved on this phone.');
      await load();
    } catch { setNote('That photo could not be saved. The phone may be out of space, or the file is not a picture.'); }
  };
  const same = (photos ?? []).filter((p) => p.pose === pose);
  const at = (id: string, other: Photo | undefined) => same.find((p) => p.id === id) ?? other;
  const [a, b] = [at(pair[0], same.at(-1)), at(pair[1], same[0])];
  const pick = (i: 0 | 1, p?: Photo) => <label className="field"><span>{i ? 'With' : 'Compare'}</span><select value={p?.id} onChange={(e) => setPair(i ? [pair[0], e.target.value] : [e.target.value, pair[1]])}>{same.map((x) => <option key={x.id} value={x.id}>{new Date(x.at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })}</option>)}</select></label>;
  const backup = async () => {
    const url = URL.createObjectURL(await photoBackup(me.id));
    const link = document.createElement('a');
    link.href = url; link.download = `gym-app-photos-${dateKey(new Date())}.json`; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 20000);
    setNote('Photo backup saved to your downloads. Anyone with that file can see the photos, so keep it private.');
  };
  return (
    <>
      <Band tone="body" title="Progress photos"><p>Kept on this phone only. Anyone who opens the app here can see them.</p></Band>
      <main className="tone-body">
        <Views on="body-photos" />
        <Choice label="View" value={pose} onChange={(v) => { setPose(v); setPair(['', '']); }} options={POSES} />
        <div className="stack">
          <DayField day={day} onChange={setDay} />
          <div className="two">
            <label className="button primary pick">Take a photo<input type="file" accept="image/*" capture="environment" onChange={(e) => { void take(e.target.files?.[0]); e.target.value = ''; }} /></label>
            <label className="button pick">Choose one<input type="file" accept="image/*" onChange={(e) => { void take(e.target.files?.[0]); e.target.value = ''; }} /></label>
          </div>
        </div>
        {note && <p className="gap" role="status">{note}</p>}
        <p className="small gap">Same light, same distance and the same clothes make photos easier to compare.</p>
        {a && b && a.id !== b.id && <section><h2>Then and now</h2><div className="two">{pick(0, a)}{pick(1, b)}</div><div className="two photos gap"><Pic key={a.id} p={a} /><Pic key={b.id} p={b} /></div></section>}
        {same.length > 0 && <section><h2>{POSES.find(([k]) => k === pose)![1]} photos</h2><div className="two photos">{same.map((p) => <figure key={p.id}><Pic p={p} /><figcaption>{fmtDate(p.at)} <ConfirmButton ask="Tap to delete" onConfirm={() => void deletePhoto(p.id).then(load)}>Delete</ConfirmButton></figcaption></figure>)}</div></section>}
        {photos && !same.length && <p className="note">No {pose} photos yet.</p>}
        <section>
          <h2>Photo backup</h2>
          <p>The backup file in <a href="#profiles">Profiles</a> includes the photos of everyone on this phone. This one holds only your photos.</p>
          <div className="actions">
            {import.meta.env.MODE !== 'preview' && <button disabled={!photos?.length} onClick={() => void backup()}>Save photo backup</button>}
            <label className="button pick">Restore photos<input type="file" onChange={async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; const n = await restorePhotos(await f.text(), me.id).catch(() => null); setNote(n === null ? 'That is not a Gym App photo backup.' : `${n} photo${n === 1 ? '' : 's'} restored for ${me.name}.`); void load(); }} /></label>
          </div>
        </section>
      </main>
    </>
  );
}
