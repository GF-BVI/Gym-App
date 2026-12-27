import { useState } from 'react';
import { SOURCES } from '../data/benchmarks';
import { exerciseById } from '../data/exercises';
import { GOAL_NAMES, LEVEL_NAMES, LIBRARY, libraryById, type WorkoutGoal } from '../data/workouts';
import { dayPlan } from '../logic/planner';
import { lightStatus } from '../logic/light';
import { fitItems, minutesFor, slotsOf } from '../logic/programs';
import { update, useProfile, useStore } from '../logic/store';
import { ownedSet, startSession, uid } from '../logic/trainer';
import type { ProgramItem } from '../logic/types';
import { Still } from '../ui/Figure';
import { Band, Choice, ConfirmButton } from '../ui/kit';
import { Cite } from '../ui/Scale';
import { VideoLink } from '../ui/Video';
import { CHANNELS, VIDEO_WORKOUTS, videoWorkoutById } from '../data/videos';
import { equipmentName } from '../data/equipment';
import { ItemList } from './Programs';
import { DayEditor } from './Strength';

const musclesOf = (items: ProgramItem[]) => [...new Set(items.flatMap((i) => exerciseById.get(i.exerciseId)?.muscles.slice(0, 1) ?? []))];
const kitOf = (items: ProgramItem[]) => { const c = items.map((i) => exerciseById.get(i.exerciseId)); return c.every((e) => !e?.needs.length) ? 'none' : c.every((e) => e?.category !== 'machine') ? 'free' : 'gym'; };
type Kit = 'all' | 'none' | 'free' | 'gym';

export function Workouts() {
  const s = useStore();
  const me = useProfile();
  const owned = ownedSet(s);
  const [goal, setGoal] = useState<WorkoutGoal | 'all'>('all');
  const [level, setLevel] = useState('');
  const [mins, setMins] = useState('');
  const [muscle, setMuscle] = useState('');
  const [kit, setKit] = useState<Kit>('all');
  const ours = LIBRARY.map((w) => ({ id: w.id, name: w.name, goal: w.goal as WorkoutGoal | undefined, level: w.level as number | undefined, own: false, items: fitItems(slotsOf(w), owned, me.level, true).items }));
  const mine = s.workouts.map((w) => ({ id: w.id, name: w.name, goal: undefined, level: undefined, own: true, items: w.items }));
  const all = [...mine, ...ours].map((w) => ({ ...w, mins: minutesFor(w.items), muscles: musclesOf(w.items) }));
  const muscles = [...new Set(all.flatMap((w) => w.muscles))].sort();
  const hits = all.filter((w) => (goal === 'all' || w.goal === goal) && (!level || w.level === Number(level)) && (!mins || w.mins <= Number(mins)) && (!muscle || w.muscles.includes(muscle)) && (kit === 'all' || kitOf(w.items) === kit));
  const list = (l: typeof hits) => (
    <div className="exercises">
      {l.map((w) => { const e = exerciseById.get(w.items[0]?.exerciseId); return <a key={w.id} href={`#session-${w.id}`}>{e ? <Still id={e.anim} t={0.8} /> : <span />}<span><b>{w.name}</b><small>{[w.level && LEVEL_NAMES[w.level as 1], w.items.length ? `about ${w.mins} min` : 'no exercises yet', `${w.items.length} exercise${w.items.length === 1 ? '' : 's'}`].filter(Boolean).join(', ')}</small></span></a>; })}
    </div>
  );
  const make = () => { const id = uid(); update((x) => ({ workouts: [...x.workouts, { id, name: 'My workout', items: [] }] })); location.hash = `#session-${id}`; };
  return (
    <>
      <Band tone="strength" title="My workouts" back="#strength"><p>Single workouts to do today or add to your week. Each one is fitted to the equipment you own.</p></Band>
      <main>
        <nav className="list" aria-label="Video workouts"><a href="#videos"><b>Follow a video</b><span>Men's Health and Renshaw</span></a></nav>
        <Choice label="Goal" value={goal} onChange={setGoal} options={[['all', 'All'], ...(Object.entries(GOAL_NAMES) as [WorkoutGoal, string][])]} />
        <div className="two">
          <label className="field"><span>Level</span><select value={level} onChange={(e) => setLevel(e.target.value)}><option value="">Any</option>{Object.entries(LEVEL_NAMES).filter(([n]) => LIBRARY.some((w) => w.level === Number(n))).map(([n, t]) => <option key={n} value={n}>{t}</option>)}</select></label>
          <label className="field"><span>Time</span><select value={mins} onChange={(e) => setMins(e.target.value)}><option value="">Any</option>{[20, 30, 45].map((n) => <option key={n} value={n}>Up to {n} min</option>)}</select></label>
          <label className="field"><span>Muscle</span><select value={muscle} onChange={(e) => setMuscle(e.target.value)}><option value="">Any</option>{muscles.map((m) => <option key={m}>{m}</option>)}</select></label>
          <label className="field"><span>Equipment</span><select value={kit} onChange={(e) => setKit(e.target.value as Kit)}><option value="all">Any I own</option><option value="none">None</option><option value="free">Free weights only</option><option value="gym">With the home gym</option></select></label>
        </div>
        {!hits.length && <p className="note">Nothing matches. Try fewer filters.</p>}
        {hits.some((w) => w.own) && <section><h2>Saved by you</h2>{list(hits.filter((w) => w.own))}</section>}
        {hits.some((w) => !w.own) && <section><h2>From your trainer</h2>{list(hits.filter((w) => !w.own))}</section>}
        <div className="actions"><button onClick={make}>Make my own workout</button><a className="button" href="#programs">Programs of several days</a></div>
        <section>
          <h2>How these were put together</h2>
          <p>They are our own designs. We compared 24 published programs first. Nearly every day in them starts with a big lift, and all of them squat, hinge, press and row. These workouts keep that order.</p>
          <p>They also differ in two ways. Most have fewer sets, because half of those program days asked for 21 or more. And several add sideways steps, standing turns and shoulder rotation, which none of the 24 had and golf, tennis and padel ask for.</p>
          <p className="small">The American College of Sports Medicine suggests 2 to 3 sets an exercise at about 80% of your max for strength, and about 10 sets a week for each muscle group to build muscle. Source: <Cite s={SOURCES.acsmLifting} />. For a short workout, a review suggests at least one leg press movement, one pull and one push: <Cite s={SOURCES.timeReview} />. Times are our own estimate.</p>
        </section>
      </main>
    </>
  );
}

/** Workouts on YouTube that can be logged here. */
export function VideoWorkouts() {
  const [channel, setChannel] = useState<'all' | 'mh' | 'rp'>('all');
  const [goal, setGoal] = useState<'all' | 'muscle' | 'fitness'>('all');
  const hits = VIDEO_WORKOUTS.filter((w) => (channel === 'all' || w.video.by === channel) && (goal === 'all' || w.goal === goal));
  return (
    <>
      <Band tone="strength" title="Follow a video" back="#workouts"><p>Workouts by Men's Health and Renshaw's Personal Training. The video opens on YouTube, and you log it here.</p></Band>
      <main>
        <Choice label="Channel" value={channel} onChange={setChannel} options={[['all', 'Both'], ['mh', CHANNELS.mh.name], ['rp', CHANNELS.rp.name]]} />
        <Choice label="Goal" value={goal} onChange={setGoal} options={[['all', 'All'], ['muscle', GOAL_NAMES.muscle], ['fitness', GOAL_NAMES.fitness]]} />
        <nav className="list" aria-label="Video workouts">
          {hits.map((w) => <a key={w.id} href={`#session-${w.id}`}><b>{w.name}</b><span>{w.video.secs ? `${Math.max(1, Math.round(w.video.secs / 60))} min video` : 'Video'}</span></a>)}
        </nav>
        <p className="small gap">The names and goals are our own. The title and the channel of each video are on its page.</p>
      </main>
    </>
  );
}

/** A workout on YouTube. The sets are added while following it, or it is logged by time alone. */
export function VideoWorkoutDetail({ id }: { id: string }) {
  const s = useStore();
  const me = useProfile();
  const w = videoWorkoutById.get(id);
  if (!w) return <><Band tone="strength" title="Workout not found" back="#workouts" /><main /></>;
  const plan = dayPlan(s, me.id);
  const missing = w.kit && !ownedSet(s).has(w.kit);
  const start = () => { update((x) => ({ drafts: { ...x.drafts, [me.id]: { ...startSession(x, me.id, { name: w.name, items: [] }), video: w.id } } })); location.hash = '#workout'; };
  return (
    <>
      <Band tone="strength" title={w.name} back="#videos"><p>{w.parts}. A workout by {CHANNELS[w.video.by].name}.</p></Band>
      <main>
        <VideoLink video={w.video} />
        <p>{w.kit ? `Uses ${equipmentName(w.kit).toLowerCase()}.` : 'The title doesn\'t say what you need, so look at the video first.'}{missing ? <> You haven't listed them. <a href="#equipment">My equipment</a></> : ''}</p>
        <p>Watch it once before you start. The workout itself can take longer than the video.</p>
        {s.drafts[me.id] ? <p className="note">You have a workout in progress. <a href="#workout">Finish it first</a></p> : <button className="primary" onClick={start}>Start this workout</button>}
        {!plan.lift && <p className="note">You play {plan.matchIn === 0 ? 'today' : 'tomorrow'}, so your trainer would rest from strength work.</p>}
        <p className="small gap">Start opens a log. Add the exercises you do, or save only your time and effort. These workouts are theirs and we haven't tested them. Leave out anything that hurts.</p>
      </main>
    </>
  );
}

export function WorkoutDetail({ id }: { id: string }) {
  const s = useStore();
  const me = useProfile();
  const [said, setSaid] = useState('');
  const [editing, setEditing] = useState(false);
  const own = s.workouts.find((w) => w.id === id);
  const w = libraryById.get(id);
  if (!own && !w) return <><Band tone="strength" title="Workout not found" back="#workouts" /><main /></>;
  const fitted = w ? fitItems(slotsOf(w), ownedSet(s), me.level, true) : null;
  const items = own ? own.items : fitted!.items;
  const name = own?.name ?? w!.name;
  const plan = dayPlan(s, me.id);
  const save = (p: Partial<NonNullable<typeof own>>) => update((x) => ({ workouts: x.workouts.map((o) => (o.id === id ? { ...o, ...p } : o)) }));
  const start = () => { update((x) => ({ drafts: { ...x.drafts, [me.id]: startSession(x, me.id, { name, items }, plan.ease, lightStatus(x, me.id).now) } })); location.hash = '#workout'; };
  const addDay = () => {
    update((x) => { const p = x.programs[me.id] ?? { id: uid(), createdAt: new Date().toISOString(), days: [] }; return { programs: { ...x.programs, [me.id]: { ...p, days: [...p.days, { id: uid(), name, items }] } } }; });
    setSaid('Added as the last day of your program.');
  };
  const copy = () => { const n = uid(); update((x) => ({ workouts: [...x.workouts, { id: n, name: `${name} (mine)`, items }] })); location.hash = `#session-${n}`; };
  const days = s.programs[me.id]?.days ?? [];
  return (
    <>
      <Band tone="strength" title={name} back="#workouts">{w && <p>{w.about}</p>}<p>{[w && LEVEL_NAMES[w.level], items.length > 0 && `about ${minutesFor(items)} minutes`, w && GOAL_NAMES[w.goal]].filter(Boolean).join(', ')}</p></Band>
      <main>
        {items.length > 0 && !editing && (
          <div className="stack">
            {s.drafts[me.id] ? <p className="note">You have a workout in progress. <a href="#workout">Finish it first</a></p> : <button className="primary" onClick={start}>Start this workout</button>}
            {!plan.lift && <p className="note">You play {plan.matchIn === 0 ? 'today' : 'tomorrow'}, so your trainer would rest from strength work{w?.goal === 'easy' ? ' or keep it as easy as this' : ''}.</p>}
            {said ? <p className="note" role="status">{said} <a href="#strength">See your program</a></p> : days.length < 7 && <button onClick={addDay}>Add to my weekly program</button>}
          </div>
        )}
        {fitted && fitted.missing.length > 0 && <p className="note">Left out, because your equipment has nothing close: {new Intl.ListFormat('en').format(fitted.missing.map((m) => m.toLowerCase()))}.</p>}
        {own && (editing || !own.items.length) ? <DayEditor name={own.name} items={own.items} onName={(n) => save({ name: n })} onItems={(fn) => update((x) => ({ workouts: x.workouts.map((o) => (o.id === id ? { ...o, items: fn(o.items) } : o)) }))} /> : <section><h2>Exercises</h2><ItemList items={items} /></section>}
        <div className="actions">
          {own ? <>{own.items.length > 0 && <button onClick={() => setEditing(!editing)}>{editing ? 'Done editing' : 'Edit'}</button>}<ConfirmButton ask="Tap again to delete" onConfirm={() => { update((x) => ({ workouts: x.workouts.filter((o) => o.id !== id) })); location.hash = '#workouts'; }}>Delete</ConfirmButton></> : <button onClick={copy}>Save a copy to change</button>}
        </div>
      </main>
    </>
  );
}
