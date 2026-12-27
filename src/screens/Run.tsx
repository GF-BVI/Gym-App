import { useState } from 'react';
import { SOURCES } from '../data/benchmarks';
import { Cite } from '../ui/Scale';
import { planById, planFor, RUN_PLANS, totalSecs, type Step } from '../data/running';
import { currentFor } from '../logic/goals';
import { ZONES } from '../data/zones';
import { fitFor, nextFit, nextRun } from '../logic/coach';
import { heartRange } from '../logic/heart';
import { sportsOf } from '../logic/planner';
import { update, useProfile, useStore } from '../logic/store';
import { uid } from '../logic/trainer';
import { Band, EffortField, fmtDate, fmtTime, NumField } from '../ui/kit';
import { Player } from '../ui/Player';

export const pace = (secs: number, km?: number) => (km ? `${fmtTime(secs / km)} per km` : '');

function RunForm({ secs, title, onSave }: { secs?: number; title: string; onSave: (secs: number, more: { km?: number; effort?: number; hr?: number }) => void }) {
  const [effort, setEffort] = useState<number>();
  const [hr, setHr] = useState<number>();
  const [min, setMin] = useState<number | undefined>(secs === undefined ? undefined : Math.round(secs / 6) / 10);
  const [km, setKm] = useState<number>();
  return (
    <form className="stack" onSubmit={(e) => { e.preventDefault(); if (min) onSave(Math.round(min * 60), { km: km || undefined, effort, hr: hr || undefined }); }}>
      <h2>{title}</h2>
      <div className="two">
        <NumField label="Time" unit="min" max={1440} value={min} onChange={setMin} />
        <NumField label="Distance (optional)" unit="km" max={300} value={km} onChange={setKm} />
        <EffortField label="Effort" value={effort} onChange={setEffort} />
        <NumField whole label="Average heart rate" unit="bpm" max={230} value={hr} onChange={setHr} />
      </div>
      {min && km ? <p>That's {pace(min * 60, km)}.</p> : null}
      <button className="primary" disabled={!min}>Save run</button>
    </form>
  );
}

export function RunScreen() {
  const s = useStore();
  const me = useProfile();
  const [other, setOther] = useState(false);
  const plan = planById(s.runPlans[me.id]);
  const mine = s.runs.filter((r) => r.profileId === me.id).sort((a, b) => b.at.localeCompare(a.at));
  const done = new Set(mine.map((r) => r.planSession));
  const next = nextRun(s, me.id);
  const court = sportsOf(me).some((x) => x !== 'golf');
  const fits = fitFor(s, me.id).filter((f) => !f.court || court);
  const upcoming = nextFit(s, me.id);
  const choose = (id: string) => update((x) => ({ runPlans: { ...x.runPlans, [me.id]: id } }));
  const finished = plan && !next;
  const goal = s.goals.find((g) => g.profileId === me.id && g.kind === 'distance');
  const longest = goal ? currentFor(s, me.id, 'distance', goal) ?? 0 : 0;
  const forGoal = goal && (longest < goal.target || !plan) ? planFor(goal.target, Math.max(longest, finished ? (plan.id === '5k' ? 5 : 10) : 0)) : undefined;
  const plans = [...RUN_PLANS, ...(goal && goal.target > 10 ? [planById(`long${Math.round(goal.target)}`)!] : [])].sort((a, b) => Number(b.id === forGoal) - Number(a.id === forGoal));
  return (
    <>
      <Band tone="run" title={next ? next.title : finished ? `${plan.name}: done` : 'Start running'}>
        {next && plan ? (
          <>
            <p>{plan.name}, week {next.week} of {plan.weeks}, run {next.day} of 3. {Math.round(totalSecs(next.steps) / 60)} minutes with warm-up.</p>
            <p>{next.note}</p>
            <a className="button light" href={`#timer-run-${next.id}`}>Start run</a>
          </>
        ) : <p>{finished ? 'You finished every run in this plan. Pick what comes next.' : 'Pick a plan. The app guides each run with voice, sound and vibration.'}</p>}
      </Band>
      <main>
        {plan && (
          <section>
            <h2>{plan.name}</h2>
            {me.fitDays !== undefined && me.fitDays < 3 && next && <p className="note">This plan has 3 runs a week, and your profile says {me.fitDays} fitness day{me.fitDays === 1 ? '' : 's'}. The plan will take longer, or you can <a href="#profiles">change your fitness days</a>.</p>}
            <div className="weeks">
              {Array.from({ length: plan.weeks }, (_, w) => (
                <div key={w}>
                  <span>Week {w + 1}</span>
                  {plan.sessions.filter((x) => x.week === w + 1).map((x) => <a key={x.id} href={`#timer-run-${x.id}`} className={done.has(x.id) ? 'done' : x.id === next?.id ? 'next' : undefined}>{x.title}{done.has(x.id) && <em>Done</em>}</a>)}
                </div>
              ))}
            </div>
          </section>
        )}
        <section>
          <h2>Fitness sessions</h2>
          <p>Hills, track laps and zone training. Do one or two a week, and keep hard ones two days apart. <a href="#zones">How the zones work</a></p>
          {fits.map((f) => (
            <a key={f.id} className="fit" href={`#timer-fit-${f.id}`}>
              <b>{f.name}</b><span>{Math.round(totalSecs(f.steps) / 60)} min</span>
              <small>{f.purpose} {f.place}.{f.id === upcoming.id ? ' Suggested next.' : ''}</small>
            </a>
          ))}
          <p className="small gap">The mix of sessions is our own. In one study of 20 trained runners, six weeks of uphill intervals improved 5 km time by about 2%. Source: <Cite s={SOURCES.hills} /></p>
        </section>
        {plans.filter((p) => p.id !== plan?.id).map((p) => (
          <section key={p.id} className="plan"><h2>{p.name}</h2>{p.id === forGoal && <p><b>Your next step towards {goal!.target} km.</b></p>}<p>{p.intro} {p.weeks} weeks.</p>{p.id.startsWith('long') && <p className="small">No long run is more than 10% longer than your longest one before it. In a study of 5,200 runners, a single run more than 10% longer than the longest of the past 30 days was linked to more overuse injuries. Source: <Cite s={SOURCES.longRun} /></p>}<button className={(forGoal ? p.id === forGoal : !plan) ? 'primary' : undefined} onClick={() => { choose(p.id); scrollTo(0, 0); }}>{plan ? 'Switch to this plan' : 'Choose this plan'}</button></section>
        ))}
        {mine.length > 0 && <section><h2>Recent runs</h2>{mine.slice(0, 5).map((r) => <p className="row" key={r.id}><span>{r.km ? `${r.km} km in ` : ''}{fmtTime(r.secs)} <small>{pace(r.secs, r.km)}</small></span><small>{fmtDate(r.at)}</small></p>)}</section>}
        <section>
          {other ? <RunForm title="Log another run" onSave={(secs, more) => { update((x) => ({ runs: [...x.runs, { id: uid(), profileId: me.id, at: new Date().toISOString(), secs, ...more }] })); setOther(false); }} /> : <button onClick={() => setOther(true)}>Log a run without the timer</button>}
        </section>
        <p className="small">If you have a heart condition, chest pain, or haven't exercised for a long time, check with a doctor before you start.</p>
      </main>
    </>
  );
}

export function RunTimer({ id }: { id: string }) {
  const me = useProfile();
  const session = planById(id.split('-')[0])?.sessions.find((x) => x.id === id);
  const [secs, setSecs] = useState<number | null>(null);
  if (!session) return <RunScreen />;
  if (secs === null) return <Player tone="run" id={`${me.id}-${id}`} steps={session.steps} exit="#run" onDone={setSecs} />;
  return (
    <>
      <Band tone="run" title="Well run"><p>{session.title}, {fmtTime(secs)} including walks.</p></Band>
      <main>
        <RunForm title="Save this run" secs={secs} onSave={(n, more) => {
          update((x) => ({ runs: [...x.runs, { id: uid(), profileId: me.id, at: new Date().toISOString(), secs: n, ...more, planSession: id }] }));
          location.hash = '#run';
        }} />
        <p className="small">Saving marks this run as done in your plan. If you stopped early and want to repeat it, <a href="#run">leave without saving</a>.</p>
      </main>
    </>
  );
}

export function FitTimer({ id }: { id: string }) {
  const s = useStore();
  const me = useProfile();
  // Fixed at the start, so that lap times don't change halfway.
  const [fit] = useState(() => fitFor(s, me.id).find((f) => f.id === id));
  const [secs, setSecs] = useState<number | null>(null);
  if (!fit) return <RunScreen />;
  const range = fit.zone && heartRange(me, fit.zone);
  const target = (st: Step) => st.kind === 'work' && fit.zone
    ? <p className="target">{range && <b>{range[0]} to {range[1]} bpm</b>}<small>{ZONES[fit.zone].feel}</small></p>
    : <p className="target"><small>{fit.note ?? 'Keep it easy and relaxed.'}</small></p>;
  if (secs === null) return <Player tone="run" id={`${me.id}-fit-${id}`} steps={fit.steps} target={target} exit="#run" onDone={setSecs} />;
  return (
    <>
      <Band tone="run" title="Well run"><p>{fit.name}, {fmtTime(secs)} in total.</p></Band>
      <main>
        <RunForm title="Save this session" secs={secs} onSave={(n, more) => {
          update((x) => ({ runs: [...x.runs, { id: uid(), profileId: me.id, at: new Date().toISOString(), secs: n, ...more, workoutId: id }] }));
          location.hash = '#run';
        }} />
      </main>
    </>
  );
}
