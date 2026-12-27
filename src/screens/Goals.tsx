import { useState } from 'react';
import { compare } from '../data/benchmarks';
import { exerciseById, canDo } from '../data/exercises';
import { planById, planFor } from '../data/running';
import { currentFor, GOAL_KINDS, goalsFor, personOf, progress, reached, showGoal } from '../logic/goals';
import { dateKey } from '../logic/planner';
import { update, useProfile, useStore } from '../logic/store';
import { ownedSet, uid } from '../logic/trainer';
import type { GoalKind } from '../logic/types';
import { GoalDate, GoalOutlook } from './Trends';
import { Compare } from '../ui/Scale';
import { Band, Choice, ConfirmButton, NumField } from '../ui/kit';

/** Times are typed in minutes and kept in seconds. */
const store = (kind: GoalKind, v?: number) => (v && GOAL_KINDS[kind].unit === 'min' ? Math.round(v * 60) : v);

function GoalForm({ onDone }: { onDone: () => void }) {
  const s = useStore();
  const me = useProfile();
  const taken = new Set(s.goals.filter((g) => g.profileId === me.id).map((g) => g.kind));
  // Times played is no longer offered: it doesn't show whether the player improves. Old goals still work.
  const all = (Object.keys(GOAL_KINDS) as GoalKind[]).filter((k) => k !== 'court');
  const mine = goalsFor(me.focus);
  const order = [...mine, ...all.filter((k) => !mine.includes(k))].filter((k) => !taken.has(k));
  const [kind, setKind] = useState<GoalKind>(order[0]);
  const [more, setMore] = useState(false);
  const [target, setTarget] = useState<number>();
  const [start, setStart] = useState<number>();
  const [by, setBy] = useState('');
  if (!order.length) return <p>You have a goal of every type. Remove one to add another.</p>;
  const shown = more ? order : order.filter((k) => mine.includes(k) || k === kind);
  const def = GOAL_KINDS[kind];
  const known = currentFor(s, me.id, kind);
  const now = store(kind, start) ?? (kind === 'court' ? null : known);
  const goal = store(kind, target);
  const e = def.exerciseId ? exerciseById.get(def.exerciseId) : undefined;
  const plan = kind === 'distance' && target ? planById(planFor(target, start ?? known ?? 0)) : undefined;
  return (
    <form className="stack" onSubmit={(ev) => {
      ev.preventDefault();
      if (goal === undefined || (!goal && kind !== 'handicap')) return;
      update((x) => ({
        goals: [...x.goals, { id: uid(), profileId: me.id, at: new Date().toISOString(), kind, target: goal, start: store(kind, start) ?? known ?? undefined, ...(by ? { by } : {}) }],
        runPlans: plan && !x.runPlans[me.id] ? { ...x.runPlans, [me.id]: plan.id } : x.runPlans,
      }));
      onDone();
    }}>
      <Choice label="Type of goal" value={kind} onChange={(k) => { setKind(k); setTarget(undefined); setStart(undefined); }} options={shown.map((k) => [k, GOAL_KINDS[k].name])} />
      {!more && shown.length < order.length && <button type="button" className="link left" onClick={() => setMore(true)}>Show all goal types</button>}
      <NumField key={`t${kind}`} label={def.ask} unit={def.unit === 'handicap' ? undefined : def.unit} whole={!['km', 'min', 'kg', 'handicap', 'km/h'].includes(def.unit)} max={def.max} value={target} onChange={setTarget} />
      <NumField key={`s${kind}`} label={`${def.now} (optional)`} unit={def.unit === 'handicap' ? undefined : def.unit} whole={!['km', 'min', 'kg', 'handicap', 'km/h'].includes(def.unit)} max={def.max} value={start} onChange={setStart} />
      <label className="field"><span>Reach it by (optional)</span><span className="input"><input type="date" min={dateKey(new Date())} value={by} onChange={(ev) => setBy(ev.target.value)} /></span></label>
      {e && !canDo(e, ownedSet(s)) && <p className="note">{e.name} needs equipment you haven't listed. <a href="#equipment">Add it to your list</a> so your trainer can include it.</p>}
      {plan && <p className="note">Your trainer will start you on "{plan.name}"{target! > 10 && !plan.id.startsWith('long') ? `, then build up to ${target} km` : ''}.</p>}
      <Compare now={now} target={goal} comparison={compare(def.benchmark, personOf(s, me.id))} show={(n) => showGoal(kind, n)} lower={def.lowerIsBetter} />
      <button className="primary" disabled={goal === undefined || (!goal && kind !== 'handicap')}>Save goal</button>
    </form>
  );
}

export function Goals() {
  const s = useStore();
  const me = useProfile();
  const goals = s.goals.filter((g) => g.profileId === me.id);
  const [adding, setAdding] = useState(false);
  const setup = !s.programs[me.id];
  const person = personOf(s, me.id);
  const open = adding || !goals.length;
  return (
    <>
      <Band tone="ink" title={goals.length ? 'My goals' : 'Set your goals'} back={setup ? undefined : '#today'}>
        <p>Give your trainer a target. Each one is compared with published figures for people like you.</p>
      </Band>
      <main>
        {goals.map((g) => {
          const def = GOAL_KINDS[g.kind];
          const now = currentFor(s, me.id, g.kind, g);
          const done = reached(g.kind, now, g.target);
          return (
            <section key={g.id} className="goal">
              <h2>{def.name}: {showGoal(g.kind, g.target)}</h2>
              <p>{done ? 'Reached. Time for a new target.' : now !== null ? `${g.kind === 'court' ? 'This week' : g.kind === 'handicap' ? 'Now' : def.stat ? 'Average of your last three' : 'Best so far'}: ${showGoal(g.kind, now)}` : 'Nothing logged yet.'}</p>
              {!compare(def.benchmark, person).rows.length && <div className="meter"><i style={{ width: `${progress(g, now) * 100}%` }} /></div>}
              <Compare now={now} target={g.target} comparison={compare(def.benchmark, person)} show={(n) => showGoal(g.kind, n)} lower={def.lowerIsBetter} />
              {!done && <><GoalOutlook goal={g} />{g.kind !== 'court' && <GoalDate goal={g} />}</>}
              {(person.age === undefined || !person.gender) && <p><a href="#profiles">Add your age and gender</a></p>}
              <ConfirmButton className="link left" ask="Tap again to remove" onConfirm={() => update((x) => ({ goals: x.goals.filter((o) => o.id !== g.id) }))}>Remove goal</ConfirmButton>
            </section>
          );
        })}
        {open ? <section><h2>{goals.length ? 'Add a goal' : 'What do you want to reach?'}</h2><GoalForm key={goals.length} onDone={() => { setAdding(false); scrollTo(0, 0); }} /></section> : <button onClick={() => setAdding(true)}>Add another goal</button>}
        {!setup && goals.length > 0 && <p className="small spaced">To work new goals into your strength program, open Strength and choose Build a new program.</p>}
        {setup && <a className={`button spaced ${goals.length ? 'primary' : ''}`} href="#equipment">{goals.length ? 'Continue to equipment' : 'Skip for now'}</a>}
      </main>
    </>
  );
}
