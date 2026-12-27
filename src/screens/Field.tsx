import { useState } from 'react';
import { SOURCES } from '../data/benchmarks';
import { coneSteps, COURTS, drillIn, DRILLS, eightPath, eightSteps, lengthOf, lineSteps, linesOn, lineTotal, type CourtId } from '../data/field';
import { totalSecs, type Step } from '../data/running';
import { currentFor } from '../logic/goals';
import { sportsOf } from '../logic/planner';
import { getState, update, useProfile, useStore } from '../logic/store';
import { Band, Choice, fmtTime, NumField } from '../ui/kit';
import { CourtGround, EightGround, LinesGround } from '../ui/Ground';
import { Cite } from '../ui/Scale';
import { Discard, gpsKm, gpsPart, GuidedRun, RunForm, RunScreen, saveEnd, useEnd } from './Run';

const mins = (steps: Step[]) => `${Math.round(totalSecs(steps) / 60)} min with warm-up`;
const Counts = ({ label, value, onChange, of }: { label: string; value: number; onChange: (n: number) => void; of: number[] }) => <Choice label={label} value={value} onChange={onChange} options={of.map((n) => [n, String(n)])} />;

export function FieldCards() {
  const { settings: { field } } = useStore();
  return (
    <>
      <a className="fit" href="#field-lines"><b>Lines</b><span>{lineTotal(field.length)} m a set</span><small>From the goal line, sprint to each line of a rugby field and walk back.</small></a>
      <a className="fit" href="#field-eight"><b>Figure eight</b><span>{Math.round(lengthOf(eightPath(field.length, field.width)))} m a lap</span><small>Corner to corner over the whole rugby field.</small></a>
      <a className="fit" href="#field-cones"><b>Cone drills</b><span>{DRILLS.length} drills</span><small>Mark out half a tennis or padel court and move as you do in a match.</small></a>
    </>
  );
}

/** Kept in the settings of this phone, once both numbers make sense. */
function FieldSize() {
  const { settings: { field } } = useStore();
  const [length, setLength] = useState<number | undefined>(field.length);
  const [width, setWidth] = useState<number | undefined>(field.width);
  const good = (l?: number, w?: number) => !!l && !!w && l >= 50 && l <= 100 && w >= 30 && w <= 70;
  const save = (l?: number, w?: number) => { if (good(l, w)) update((x) => ({ settings: { ...x.settings, field: { length: l!, width: w! } } })); };
  return (
    <details className="block">
      <summary>Size of your field</summary>
      <div className="two">
        <NumField whole label="Goal line to goal line" unit="m" max={100} value={length} onChange={(n) => { setLength(n); save(n, width); }} />
        <NumField whole label="Width" unit="m" max={70} value={width} onChange={(n) => { setWidth(n); save(length, n); }} />
      </div>
      {!good(length, width) && <p className="note" role="status">Use 50 to 100 m long and 30 to 70 m wide.</p>}
      <p className="small gap">The rules allow 94 to 100 m by 68 to 70 m, without the in-goal areas. On a shorter field the 22 and 10 m lines sit closer together, so the app shortens every sprint by the same share. Your field may be marked differently. Source: <Cite s={SOURCES.rugbyField} /></p>
    </details>
  );
}

export function FieldLines() {
  const me = useProfile();
  const { settings: { field } } = useStore();
  const [sets, setSets] = useState(me.level === 1 ? 1 : 2);
  return (
    <>
      <Band tone="run" title="Lines" back="#run"><p>Every sprint starts on the same goal line. Walk back to it after each one.</p></Band>
      <main className="tone-run">
        <LinesGround {...field} />
        <ol className="cues">{linesOn(field.length).map(([name, m]) => <li key={name}>Sprint {m} m to the {name}, walk back.</li>)}</ol>
        <p>That is one set, {lineTotal(field.length)} m of sprinting.</p>
        <Counts label="Sets" value={sets} onChange={setSets} of={[1, 2, 3, 4]} />
        <p>{mins(lineSteps(sets, field.length))}.</p>
        <a className="button primary" href={`#timer-field-lines-${sets}`}>Open the timer</a>
        <p className="small gap">The longest sprints come last, so start at about eight tenths of your best. Between sets you rest 3 more minutes. The rests are our own suggestion.</p>
        <FieldSize />
      </main>
    </>
  );
}

export function FieldEight() {
  const me = useProfile();
  const s = useStore();
  const { field } = s.settings;
  const [laps, setLaps] = useState(me.level === 1 ? 3 : 4);
  const five = currentFor(s, me.id, 'five');
  return (
    <>
      <Band tone="run" title="Figure eight" back="#run"><p>One lap is about {Math.round(lengthOf(eightPath(field.length, field.width)))} m, calculated from the size of your field.</p></Band>
      <main className="tone-run">
        <EightGround {...field} />
        <ol className="cues"><li>Start at corner 1 and run across the field to corner 2.</li><li>Follow the goal line to corner 3.</li><li>Run across the field again to corner 4, then along the goal line back to 1.</li></ol>
        <Counts label="Laps" value={laps} onChange={setLaps} of={[2, 3, 4, 6, 8]} />
        <p>{mins(eightSteps(laps, field.length, field.width, five))}, with 90 seconds of walking between laps.</p>
        <a className="button primary" href={`#timer-field-eight-${laps}`}>Open the timer</a>
        <p className="small gap">Our suggestion: run strongly from corner to corner and jog the goal lines. For an easier day, keep one even pace. {five ? 'The timer uses your best 5 km pace.' : 'The timer allows 7:00 per km until you log a 5 km run.'} Tap Skip part when you finish a lap early.</p>
        <FieldSize />
      </main>
    </>
  );
}

const FIRST: Record<CourtId, string[]> = { tennis: ['1', '6', '8'], padel: ['4', '6', '8'] };
export function FieldCones() {
  const me = useProfile();
  const sports = sportsOf(me);
  const [court, setCourt] = useState<CourtId>(sports.includes('padel') && !sports.includes('tennis') ? 'padel' : 'tennis');
  const [picked, setPicked] = useState(FIRST[court]);
  const [rounds, setRounds] = useState(me.level === 1 ? 4 : 6);
  const [work, setWork] = useState(20);
  const c = COURTS[court];
  const list = DRILLS.filter((x) => x.courts.includes(court));
  const chosen = list.filter((x) => picked.includes(x.id));
  return (
    <>
      <Band tone="run" title="Cone drills" back="#run"><p>Mark out half a court with cones on any flat field.</p></Band>
      <main className="tone-run">
        <Choice label="Court" value={court} onChange={(x) => { setCourt(x); setPicked(FIRST[x]); }} options={(Object.keys(COURTS) as CourtId[]).map((k) => [k, COURTS[k].name])} />
        <section>
          <h2>Set out the court</h2>
          <p>Pace or measure {c.w} m along the {c.back} and {c.d} m up to the net. The service line is {c.s} m from the {c.back}. {court === 'tennis' ? 'This is the singles court.' : 'A padel court is 10 m wide for doubles too.'}</p>
          <p className="small">Sizes from {court === 'tennis' ? <Cite s={SOURCES.tennisCourt} /> : <Cite s={SOURCES.padelCourt} />}. Use as many cones as your drills need, six at most.</p>
        </section>
        <section>
          <h2>Pick your drills</h2>
          {list.map((x) => {
            const path = x.path?.(c);
            return (
              <article className="drill" key={x.id}>
                <CourtGround court={court} drill={x} plain />
                <div>
                  <label className="tick"><input type="checkbox" checked={picked.includes(x.id)} onChange={(e) => setPicked(e.target.checked ? [...picked, x.id] : picked.filter((i) => i !== x.id))} /><b>{x.name}</b></label>
                  <p>{x.how}</p>
                  <p className="small">{path ? `One turn is about ${Math.round(lengthOf(path))} m. Keep going until the timer stops you.` : 'For two people.'}</p>
                </div>
              </article>
            );
          })}
        </section>
        <section>
          <h2>Your session</h2>
          <Counts label="Rounds" value={rounds} onChange={setRounds} of={[4, 5, 6, 8, 10]} />
          <Choice label="Work in each round" value={work} onChange={setWork} options={[[20, '20 seconds'], [30, '30 seconds']]} />
          {chosen.length ? <>
            <p>{mins(coneSteps(chosen, rounds, work))}. {chosen.length > 1 ? 'The drills take turns. ' : ''}You rest {work * 3} seconds after each round.</p>
            <a className="button primary" href={`#timer-field-cones-${court}-${chosen.map((x) => x.id).join('')}-${rounds}-${work}`}>Open the timer</a>
          </> : <p className="note">Pick at least one drill.</p>}
          <p className="small gap">Rest is three times the work. Coaches Kovacs, Roetert and Ellenbecker suggest two to five times for tennis. Most points last under 10 seconds, so 20 to 30 seconds is like a long rally. The drills and rounds are our own suggestion. Source: <Cite s={SOURCES.tennisRest} /></p>
        </section>
      </main>
    </>
  );
}

interface Plan { name: string; words: string; steps: Step[]; court?: CourtId }
/** Reads the address of a session. Fixed at the start, so that the parts don't change halfway. */
function planOf(code: string, profileId: string): Plan | null {
  const s = getState();
  const { length, width } = s.settings.field;
  const [kind, a, b, c, e] = code.split('-');
  const n = Number(kind === 'cones' ? c : a);
  if (!(n >= 1 && n <= 10)) return null;
  if (kind === 'lines') return { name: 'Lines', words: `${n} set${n === 1 ? '' : 's'} of ${lineTotal(length)} m`, steps: lineSteps(n, length) };
  if (kind === 'eight') return { name: 'Figure eight', words: `${n} laps of ${Math.round(lengthOf(eightPath(length, width)))} m`, steps: eightSteps(n, length, width, currentFor(s, profileId, 'five')) };
  const drills = DRILLS.filter((x) => b?.includes(x.id));
  const work = Number(e);
  if (kind !== 'cones' || !(a in COURTS) || !drills.length || !(work === 20 || work === 30)) return null;
  return { name: 'Cone drills', words: `${n} rounds of ${work} seconds: ${drills.map((x) => x.name).join(', ')}`, steps: coneSteps(drills, n, work), court: a as CourtId };
}

export function FieldTimer({ code }: { code: string }) {
  const me = useProfile();
  const [plan] = useState(() => planOf(code, me.id));
  const [end, setEnd] = useEnd(`${me.id}-field-${code}`);
  if (!plan) return <RunScreen />;
  const { court } = plan;
  const target = (st: Step) => {
    const drill = court && drillIn(st.label);
    if (drill) return <div className="player-ground"><CourtGround court={court} drill={drill} plain /></div>;
    return <p className="target"><small>{st.kind === 'work' ? 'Strong and tall. Slow down gently after the line.' : st.kind === 'rest' ? 'Breathe and shake your legs loose.' : 'Easy and relaxed.'}</small></p>;
  };
  // GPS is too rough to measure steps between cones.
  if (!end) return <GuidedRun id={`${me.id}-field-${code}`} steps={plan.steps} target={target} noGps={!!court} onDone={setEnd} />;
  return (
    <>
      <Band tone="run" title="Well run"><p>{plan.name}, {fmtTime(end.secs)} in total.</p></Band>
      <main>
        <RunForm title="Save this session" from={{ type: 'lap', secs: end.secs, at: end.at, km: court ? undefined : gpsKm(end.track) }} onSave={(r) => saveEnd(`${me.id}-field-${code}`, me.id, r, { ...(court ? {} : gpsPart(end.track)), workoutId: `field-${code.split('-')[0]}`, field: `${plan.name}, ${plan.words}` })} />
        <p className="small gap">The session is saved as planned. If you stopped early, the time shows it.</p>
        <Discard id={`${me.id}-field-${code}`} what="session" />
      </main>
    </>
  );
}
