import { currentFor, GOAL_KINDS, showGoal } from '../logic/goals';
import { update, useProfile, useStore } from '../logic/store';
import { economy, months, outlook, type Economy, type Span } from '../logic/trends';
import type { PersonGoal } from '../logic/types';
import { dateKey } from '../logic/planner';
import { Band, fmtDate, fmtTime } from '../ui/kit';
import { LineChart } from '../ui/LineChart';

const day = (key: string) => new Date(`${key}T12:00`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

/** Whether a goal is on track, in one or two sentences. */
export function GoalOutlook({ goal }: { goal: PersonGoal }) {
  const s = useStore();
  const me = useProfile();
  if (goal.kind === 'court') return null;
  const now = currentFor(s, me.id, goal.kind, goal);
  const lower = GOAL_KINDS[goal.kind].lowerIsBetter;
  if (now !== null && (lower ? now <= goal.target : now >= goal.target)) return null;
  const o = outlook(s, me.id, goal);
  const show = (n: number) => showGoal(goal.kind, Math.max(0, n));
  if (o.is === 'few') return <p className="small">A forecast needs results from three different weeks in the last four months.{goal.kind === 'five' || goal.kind === 'ten' ? ' Easy runs and repeats don\'t count, so run the distance hard now and then, or enter a race.' : ''}</p>;
  if (o.is === 'flat') return <p><b>No clear progress in the last four months.</b>{goal.by ? ` At this rate you won't reach it by ${day(goal.by)}.` : ''} Change something in your training, or choose a nearer target first.</p>;
  const at = new Date(Date.now() + Math.min(o.days, 3650) * 86400000);
  const when = o.days < 7 ? 'within about a week' : o.days > 365 ? 'more than a year from now' : `around ${at.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}`;
  if (!goal.by || o.onTime === undefined) return <p>At your current rate you reach this <b>{when}</b>.</p>;
  return <p><b>{o.onTime ? 'On track.' : 'Behind schedule.'}</b> At your current rate you would be at about {show(o.atDate!)} on {day(goal.by)}{o.onTime ? '.' : `, and reach the target ${when}.`}</p>;
}

export function GoalDate({ goal }: { goal: PersonGoal }) {
  return (
    <label className="field"><span>Reach it by (optional)</span><span className="input"><input type="date" min={dateKey(new Date())} value={goal.by ?? ''} onChange={(e) => { const by = e.target.value || undefined; update((x) => ({ goals: x.goals.map((g) => (g.id === goal.id ? { ...g, by } : g)) })); }} /></span></label>
  );
}

const ROWS: [string, (x: Span) => number, string][] = [
  ['Sessions', (x) => x.sessions, ''], ['Hours', (x) => Math.round(x.hours * 10) / 10, ''], ['Strength workouts', (x) => x.strength, ''],
  ['Weight lifted', (x) => Math.round(x.lifted), ' kg'], ['Distance run', (x) => Math.round(x.km * 10) / 10, ' km'], ['Training load', (x) => x.load, ''],
];
const num = (n: number, unit = '') => `${n.toLocaleString()}${unit}`;

function Beat({ e, title, unit, words }: { e: Economy; title: string; unit: string; words: string }) {
  const pct = e.change === null ? null : Math.round(e.change * 100);
  return (
    <>
      {pct !== null && <p><b>{pct >= 2 ? `Up ${pct}%.` : pct <= -2 ? `Down ${-pct}%.` : 'About the same.'}</b> {pct >= 2 ? `You ${words} for the same heart rate than one to three months ago, a sign of better fitness.` : pct <= -2 ? 'Heat, tiredness, illness or hills can cause this, so watch it for a few more weeks.' : 'Your last four weeks match the two months before.'}</p>}
      {pct === null && <p>Two sessions in the last four weeks and two in the two months before show whether you are improving.</p>}
      <LineChart title={title} unit={unit} points={e.points} />
    </>
  );
}

export function Trends() {
  const s = useStore();
  const me = useProfile();
  const m = months(s, me.id);
  const run = economy(s, me.id, 'run');
  const ride = economy(s, me.id, 'ride');
  const goals = s.goals.filter((g) => g.profileId === me.id && g.kind !== 'court');
  const past = m.past.slice(0, m.past.findLastIndex((x) => x.sessions > 0) + 1);
  const newest = run.points.at(-1);
  return (
    <>
      <Band tone="progress" title="Trends" back="#progress"><p>Are you getting fitter, and will you reach your goals in time?</p></Band>
      <main className="tone-run">
        <section>
          <h2>Goals</h2>
          {goals.map((g) => <div key={g.id} className="outlook"><b>{GOAL_KINDS[g.kind].name}: {showGoal(g.kind, g.target)}</b><GoalOutlook goal={g} /></div>)}
          <p><a href="#goals">{goals.length ? 'Change goals and dates' : 'Set a goal to see a forecast'}</a></p>
          {goals.length > 0 && <p className="small">A forecast carries the best result of each week forward in a straight line. Progress usually slows down, so take it as the hopeful side.</p>}
        </section>
        <section>
          <h2>This month so far</h2>
          <p>Next to the same days of last month.</p>
          <table>
            <thead><tr><th scope="col"><span className="sr">Measure</span></th><th scope="col">This month</th><th scope="col">Last month</th></tr></thead>
            <tbody>{ROWS.map(([name, get, unit]) => <tr key={name}><th scope="row">{name}</th><td>{num(get(m.now), unit)}</td><td>{num(get(m.before), unit)}</td></tr>)}</tbody>
          </table>
        </section>
        {past.length > 0 && (
          <section>
            <h2>Full months</h2>
            <table>
              <thead><tr><th scope="col">Month</th><th scope="col">Sessions</th><th scope="col">Hours</th><th scope="col">km run</th></tr></thead>
              <tbody>{past.map((x) => <tr key={x.from.getTime()}><th scope="row">{x.from.toLocaleDateString(undefined, { month: 'short', year: '2-digit' })}</th><td>{x.sessions}</td><td>{num(ROWS[1][1](x))}</td><td>{num(ROWS[4][1](x))}</td></tr>)}</tbody>
            </table>
          </section>
        )}
        <section>
          <h2>Pace against heart rate</h2>
          {run.points.length ? <>
            <Beat e={run} title="Metres run for each heartbeat, easy and long runs" unit="m" words="run further" />
            {newest && <p>Your run on {fmtDate(newest.at)} works out at about <b>{fmtTime(60000 / (newest.value * run.hr))} per km</b> at {run.hr} bpm, your usual heart rate on these runs.</p>}
          </> : <p className="note">Save the average heart rate from your watch with your easy runs of 3 km or more. This then shows whether you run faster for the same effort.</p>}
          <p className="small">Higher is better. Our own simple measure. Compare runs on similar routes and in similar weather.</p>
        </section>
        {ride.points.length > 0 && <section><h2>Watts against heart rate</h2><Beat e={ride} title={'Watts for every 100 beats a minute, zone 2 rides'} unit="W" words="hold more watts" /></section>}
      </main>
    </>
  );
}
