import { useState, type CSSProperties } from 'react';
import { exerciseById, type Exercise } from '../data/exercises';
import { update, useProfile, useStore } from '../logic/store';
import { beats, bestSet, doneSets, loadWords, sessionVolume, tidy } from '../logic/strength';
import { dayPlan, playWords, sportsOf } from '../logic/planner';
import { SportWhy } from './Sport';
import { partsFor } from '../data/sports';
import { swatch } from '../data/bands';
import { bandKey, bandsFor, barLoadsFor, usesBand } from '../logic/weights';
import { FOCUS, focusNames } from '../logic/goals';
import { buildProgram, defaultItem, nextDay, nextTarget, ownedSet, PATTERN_WORDS, sportSlots, startSession, swaps, topUp, uid } from '../logic/trainer';
import type { Band, ExerciseLog, Program, ProgramItem, Session, SetLog } from '../logic/types';
import { Still } from '../ui/Figure';
import { Band as Header, ConfirmButton, EffortField, NumField } from '../ui/kit';
import { MuscleTable, MuscleWhy } from '../ui/MuscleSets';
import { belowTarget, GROUP_NAMES, growing, plannedVolume, setsIn } from '../logic/volume';
import { needsWarmUp, warmUpSets } from '../logic/warmup';
import { restFor } from '../logic/rest';
import { useAwake } from '../ui/Player';
import { RestSelect, startRest, stopRest, undoRest, useRest } from '../ui/Rest';
import { SOURCES } from '../data/benchmarks';
import { Cite } from '../ui/Scale';
import { ExerciseList } from './Library';

const unitOf = (i: ProgramItem) => (exerciseById.get(i.exerciseId)?.load === 'time' ? ' s' : ' reps');

export function Strength() {
  const s = useStore();
  const me = useProfile();
  const program = s.programs[me.id];
  const draft = s.drafts[me.id];
  const next = nextDay(s, me.id);
  const sports = sportsOf(me);
  const plan = dayPlan(s, me.id);
  const slots = sportSlots(me.focus, me.days);
  const extras = !sports.length && slots.length > 0 && new Intl.ListFormat('en').format(slots.map((p) => PATTERN_WORDS[p] ?? p));
  const merged = program?.days.find((d) => d.sports)?.sports;
  const build = () => update((x) => ({ programs: { ...x.programs, [me.id]: buildProgram(me, ownedSet(x), x) } }));
  const blank = () => update((x) => ({ programs: { ...x.programs, [me.id]: { id: uid(), createdAt: new Date().toISOString(), days: [{ id: uid(), name: 'Day 1', items: [] }] } } }));
  const begin = (id: string) => {
    const day = program!.days.find((d) => d.id === id)!;
    update((x) => ({ drafts: { ...x.drafts, [me.id]: startSession(x, me.id, day, plan.ease) } }));
    location.hash = '#workout';
  };

  if (!program) {
    return (
      <>
        <Header tone="strength" title="Your strength program"><p>Your trainer picks exercises for {me.days} days a week from the equipment you own, then adjusts weights and reps from what you log.</p>{sports.length > 0 && <p>One program covers {new Intl.ListFormat('en').format(sports)} together, with fast work first.</p>}{extras && <p>For {focusNames(me.focus)}, it puts extra focus on {extras}.</p>}</Header>
        <main className="stack">
          {![...ownedSet(s)].some((o) => o !== 'spinbike' && o !== 'treadmill') && <p className="note">You haven't listed any strength equipment, so this will be a bodyweight program. <a href="#equipment">List your equipment first</a></p>}
          <button className="primary" onClick={build}>Build my program</button>
          <button onClick={() => { blank(); location.hash = '#edit-plan'; }}>Make my own from the library</button>
          <a className="button" href="#library">Browse the exercise library</a>
        </main>
      </>
    );
  }
  return (
    <>
      <Header tone="strength" title={draft ? draft.name : next?.name ?? 'Your program'}>
        <p>{draft ? 'Workout in progress.' : 'Next strength session'}</p>
        {draft ? <a className="button light" href="#workout">Continue</a> : next && next.items.length > 0 && <button className="light" onClick={() => begin(next.id)}>Start workout</button>}
      </Header>
      <main>
        {!draft && plan.ease && <p className="note">{plan.ease} This session will have one set less on each exercise.</p>}
        {!draft && !plan.lift && <p className="note">{playWords(plan)}, so your trainer would rest from strength work. <a href="#matches">Season planner</a></p>}
        {sports.length > 0 && !program.days.some((d) => d.sports) && (
          <div className="note">
            <p>Your sports can now share one program of {me.days} days a week. It replaces the days below, including changes you made to them. Your logged workouts and weights stay.</p>
            <ConfirmButton className="" ask="Tap again to replace this program" onConfirm={build}>Merge into one program</ConfirmButton>
          </div>
        )}
        {merged && <section><h2>One program for {new Intl.ListFormat('en').format(merged.map((x) => FOCUS[x].name.toLowerCase()))}</h2>{partsFor(merged).map((t) => <p key={t}>{t}</p>)}</section>}
        {extras && <p className="small">For {focusNames(me.focus)}, your trainer looks after {extras}.</p>}
        {program.days.map((d) => (
          <section key={d.id}>
            <h2 className="row"><span>{d.name}</span>{!draft && d.id !== next?.id && d.items.length > 0 && <button className="link" onClick={() => begin(d.id)}>Do this one</button>}</h2>
            {d.sports?.length && <p><a href={`#timer-warm-${d.sports[0]}`}>Warm up first</a></p>}
            {!d.sports?.length && !d.sport && d.id === (draft?.dayId ?? next?.id) && <p><a href="#timer-warm-lift">Warm up first</a></p>}
            {d.sport && <p><a href={`#timer-warm-${d.sport}`}>Warm up for {d.sport} first</a></p>}
            <div className="exercises">
              {d.items.map((i) => {
                const e = exerciseById.get(i.exerciseId);
                if (!e) return null;
                const t = nextTarget(s, me.id, i);
                return <a key={i.exerciseId} href={`#exercise-${e.id}`}><Still id={e.anim} t={0.8} /><span><b>{e.name}</b><small>{i.sets} sets of {i.min} to {i.max}{unitOf(i)}{t.band ? `, next ${t.band.color.toLowerCase()} band` : t.kg ? `, next ${tidy(t.kg)} kg` : ''}</small></span></a>;
              })}
              {!d.items.length && <p>No exercises yet.</p>}
            </div>
            {d.sport && <SportWhy sport={d.sport} />}
          </section>
        ))}
        {merged?.map((x) => <SportWhy key={x} sport={x} />)}
        <WeeklySets program={program} />
        <div className="actions">
          <a className="button" href="#edit-plan">Edit program</a>
          <a className="button" href="#library">Exercise library</a>
          <ConfirmButton className="" ask="Tap again to replace this program" onConfirm={build}>Build a new program</ConfirmButton>
        </div>
      </main>
    </>
  );
}

/** Weekly sets per muscle in the program, with an offer to fill the gaps. */
function WeeklySets({ program }: { program: Program }) {
  const s = useStore();
  const me = useProfile();
  const volume = plannedVolume(program.days);
  if (!program.days.some((d) => d.items.length)) return null;
  if (!growing(me)) {
    return (
      <details>
        <summary>Sets per muscle</summary>
        <MuscleTable volume={volume} level={me.level} targets={false} />
        <p className="small gap">To have your trainer plan enough sets for each muscle, choose "Build muscle" in <a href="#profiles">your profile</a> and build a new program.</p>
      </details>
    );
  }
  const low = belowTarget(volume, me.level);
  const names = new Intl.ListFormat('en').format(low.map((m) => GROUP_NAMES[m].toLowerCase()));
  const fuller = topUp(program, me, ownedSet(s), s);
  const total = (p: Program) => p.days.reduce((n, d) => n + setsIn(d.items), 0);
  const more = total(fuller) - total(program);
  const fresh = fuller.days.flatMap((d, n) => d.items.slice(program.days[n].items.length)).length;
  return (
    <section>
      <h2>Sets per muscle</h2>
      <MuscleTable volume={volume} level={me.level} targets />
      <p className="gap">{!low.length ? 'Every muscle reaches its weekly target.' : more > 0 ? `Below target: ${names}.` : `Below target: ${names}. Your sessions are full, or your equipment has no exercise for it. ${me.days < 4 ? 'Another strength day in your profile gives the most room.' : 'Swapping an exercise under Edit program can shift sets to these muscles.'}`}</p>
      {more > 0 && (
        <div className="stack">
          <ConfirmButton className="" ask={`Tap again to add ${more} set${more === 1 ? '' : 's'} a week`} onConfirm={() => update((x) => ({ programs: { ...x.programs, [me.id]: fuller } }))}>Fill the gaps</ConfirmButton>
          <p className="small">Adds {more} set{more === 1 ? '' : 's'} a week{fresh ? `, including ${fresh} extra exercise${fresh === 1 ? '' : 's'}` : ''}. Nothing you have now is removed.</p>
        </div>
      )}
      <MuscleWhy />
    </section>
  );
}

export function EditPlan() {
  const s = useStore();
  const me = useProfile();
  const program = s.programs[me.id];
  const [adding, setAdding] = useState<string | null>(null);
  if (!program) return <Strength />;
  const save = (days: Program['days']) => update((x) => ({ programs: { ...x.programs, [me.id]: { ...program, days } } }));
  const patchDay = (id: string, fn: (items: ProgramItem[]) => ProgramItem[]) => save(program.days.map((d) => (d.id === id ? { ...d, items: fn(d.items) } : d)));
  if (adding) {
    const day = program.days.find((d) => d.id === adding);
    return (
      <>
        <Header tone="strength" title={`Add to ${day?.name}`}><button className="light" onClick={() => setAdding(null)}>Back to program</button></Header>
        <main><ExerciseList onPick={(e) => { patchDay(adding, (l) => (l.some((i) => i.exerciseId === e.id) ? l : [...l, defaultItem(e, me)])); setAdding(null); scrollTo(0, 0); }} /></main>
      </>
    );
  }
  const owned = ownedSet(s);
  return (
    <>
      <Header tone="strength" title="Edit program" back="#strength" />
      <main>
        {program.days.map((d) => (
          <section key={d.id} className="edit-day">
            <label className="field"><span className="sr">Day name</span><span className="input"><input value={d.name} maxLength={40} onChange={(e) => save(program.days.map((o) => (o.id === d.id ? { ...o, name: e.target.value } : o)))} /></span></label>
            {d.items.map((i, n) => {
              const e = exerciseById.get(i.exerciseId);
              if (!e) return null;
              const patch = (p: Partial<ProgramItem>) => patchDay(d.id, (l) => l.map((o) => (o.exerciseId === i.exerciseId ? { ...o, ...p } : o)));
              const options = swaps(e, owned).filter((o) => !d.items.some((x) => x.exerciseId === o.id));
              return (
                <article key={i.exerciseId}>
                  <h3>{e.name}</h3>
                  <div className="three">
                    <NumField whole label="Sets" max={10} value={i.sets} onChange={(v) => v && patch({ sets: v })} />
                    <NumField whole label={e.load === 'time' ? 'From (s)' : 'Reps from'} max={600} value={i.min} onChange={(v) => v && patch({ min: v, max: Math.max(v, i.max) })} />
                    <NumField whole label="To" max={600} value={i.max} onChange={(v) => v && patch({ max: v, min: Math.min(v, i.min) })} />
                  </div>
                  <RestSelect e={e} item={i} />
                  <div className="actions tight">
                    {options.length > 0 && <select aria-label={`Swap ${e.name}`} value="" onChange={(ev) => { const o = exerciseById.get(ev.target.value)!; patchDay(d.id, (l) => l.map((y) => (y.exerciseId === i.exerciseId ? defaultItem(o, me) : y))); }}><option value="">Swap</option>{options.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</select>}
                    {n > 0 && <button className="link" onClick={() => patchDay(d.id, (l) => { const c = [...l]; [c[n - 1], c[n]] = [c[n], c[n - 1]]; return c; })}>Move up</button>}
                    <button className="link" onClick={() => patchDay(d.id, (l) => l.filter((o) => o.exerciseId !== i.exerciseId))}>Remove</button>
                  </div>
                </article>
              );
            })}
            <div className="actions">
              <button onClick={() => { setAdding(d.id); scrollTo(0, 0); }}>Add exercise</button>
              {program.days.length > 1 && <ConfirmButton ask="Tap to remove day" onConfirm={() => save(program.days.filter((o) => o.id !== d.id))}>Remove day</ConfirmButton>}
            </div>
          </section>
        ))}
        {program.days.length < 7 && <button onClick={() => save([...program.days, { id: uid(), name: `Day ${program.days.length + 1}`, items: [] }])}>Add a day</button>}
        <WeeklySets program={program} />
      </main>
    </>
  );
}

/** Where the rest times come from, with the sound switch. */
function RestWhy() {
  const { settings } = useStore();
  return (
    <details>
      <summary>Rest times and sound</summary>
      <p>Your rest follows your goal: longest for heavy strength sets and jumps, medium for building muscle, and short for fitness. You can pick another time for each exercise.</p>
      <ul>
        <li>Strength: a review found that people with training experience need more than 2 minutes to gain the most strength, and that 60 to 120 seconds is enough for beginners. <Cite s={SOURCES.restStrength} /></li>
        <li>Muscle: a review found a small benefit from resting more than 60 seconds, and no clear gain beyond 90. <Cite s={SOURCES.restMuscle} /></li>
        <li>Fast, powerful work: power held up better over several sets with 3 or 5 minutes than with 1. <Cite s={SOURCES.restReview} /></li>
        <li>Muscular endurance: less than 90 seconds, with lighter weights. <Cite s={SOURCES.restAcsm} /></li>
      </ul>
      <p className="small">The exact times within these ranges are our own choice. Take longer whenever you still feel out of breath.</p>
      <button aria-pressed={settings.restSound} onClick={() => update((x) => ({ settings: { ...x.settings, restSound: !x.settings.restSound } }))}>{settings.restSound ? 'Rest sound is on. Turn off' : 'Rest sound is off. Turn on'}</button>
    </details>
  );
}

/** Time and effort for the session just saved. */
function Rate({ id }: { id: string }) {
  const s = useStore();
  const x = s.sessions.find((o) => o.id === id);
  if (!x) return null;
  const patch = (p: Partial<Session>) => update((y) => ({ sessions: y.sessions.map((o) => (o.id === id ? { ...o, ...p } : o)) }));
  return (
    <section>
      <h2>Rate this workout</h2>
      <div className="two">
        <NumField whole label="Time" unit="min" max={600} value={x.mins} onChange={(mins) => patch({ mins })} />
        <EffortField label="Effort" value={x.effort} onChange={(effort) => patch({ effort })} />
      </div>
      <p className="small gap">Time and effort give your training load, which you can see under Progress.</p>
    </section>
  );
}

function BandSelect({ label, bands, value, onChange }: { label: string; bands: Band[]; value?: Band; onChange: (b: Band | undefined) => void }) {
  // A band that was removed from the list stays readable on the set that used it.
  const all = value && !bands.some((b) => bandKey(b) === bandKey(value)) ? [...bands, value] : bands;
  return (
    <span className="bandpick" style={{ '--band': value ? swatch(value.color) : 'transparent' } as CSSProperties}>
      <select aria-label={label} value={value ? bandKey(value) : ''} onChange={(e) => onChange(all.find((b) => bandKey(b) === e.target.value))}>
        <option value="">None</option>{all.map((b) => <option key={bandKey(b)} value={bandKey(b)}>{b.color}, {tidy(b.kg)} kg</option>)}
      </select>
    </span>
  );
}

/** What to put on the bar for the next set. */
function Plates({ e, kg }: { e: Exercise; kg: number }) {
  const s = useStore();
  const load = kg > 0 && barLoadsFor(s, e)?.find((l) => l.kg === kg);
  if (!load) return null;
  return <p className="small">For {tidy(kg)} kg: {tidy(load.bar)} kg {e.load === 'dumbbell' ? 'empty dumbbell' : 'bar'}{load.side.length ? `, with ${load.side.join(' + ')} kg on each side` : ' on its own'}.</p>;
}

/** Lighter sets to do first. They are not logged, so they never count as work. */
function WarmSets({ e, item }: { e: Exercise; item: ExerciseLog }) {
  const s = useStore();
  if (item.log.some((l) => l.done)) return null;
  const sets = warmUpSets(s, e, item.log[0]?.kg ?? 0, item.min);
  if (!sets.length) return null;
  return <p className="small"><b>Warm-up sets first:</b> {new Intl.ListFormat('en').format(sets.map((x) => `${x.reps} x ${tidy(x.kg)} kg`))}. Don't log these.</p>;
}

export function Workout() {
  const s = useStore();
  const me = useProfile();
  const draft = s.drafts[me.id];
  const rest = useRest();
  useAwake(!!draft);
  const [adding, setAdding] = useState(false);
  const [done, setDone] = useState<{ session: Session; records: string[] } | null>(null);

  if (done) {
    const sets = done.session.items.reduce((n, i) => n + doneSets(i.log).length, 0);
    const volume = sessionVolume(done.session);
    return (
      <>
        <Header tone="strength" title="Workout saved"><p>{sets} set{sets === 1 ? '' : 's'}{volume ? `, ${Math.round(volume).toLocaleString()} kg lifted in total` : ''}.</p></Header>
        <main>
          {done.records.length > 0 && <section><h2>New personal bests</h2><ul>{done.records.map((r) => <li key={r}>{r}</li>)}</ul></section>}
          <Rate id={done.session.id} />
          <section>
            <h2>What changes next time</h2>
            {done.session.items.map((i) => <p key={i.exerciseId}><b>{exerciseById.get(i.exerciseId)!.name}.</b> {nextTarget(s, me.id, i).why}</p>)}
          </section>
          <a className="button primary" href="#today">Done</a>
        </main>
      </>
    );
  }
  if (!draft) return <><Header tone="strength" title="No workout in progress" back="#strength" /><main><a className="button primary" href="#strength">Choose a workout</a></main></>;

  const setItems = (fn: (l: ExerciseLog[]) => ExerciseLog[]) => update((x) => (x.drafts[me.id] ? { drafts: { ...x.drafts, [me.id]: { ...x.drafts[me.id], items: fn(x.drafts[me.id].items) } } } : {}));
  const patchSet = (id: string, n: number, p: Partial<SetLog>) => setItems((l) => l.map((i) => (i.exerciseId === id ? { ...i, log: i.log.map((o, j) => (j === n ? { ...o, ...p } : o)) } : i)));
  const drop = () => { stopRest(); update((x) => { const { [me.id]: _, ...drafts } = x.drafts; return { drafts }; }); };
  const count = draft.items.reduce((n, i) => n + doneSets(i.log).length, 0);
  const finish = () => {
    const spent = Math.round((Date.now() - new Date(draft.at).getTime()) / 60000);
    // A workout left open for hours has no honest duration.
    const session: Session = { ...draft, mins: spent >= 1 && spent <= 180 ? spent : undefined, items: draft.items.map((i) => ({ ...i, advice: undefined, log: doneSets(i.log) })).filter((i) => i.log.length) };
    const records = session.items.flatMap((i) => {
      const old = bestSet(s, me.id, i.exerciseId);
      const top = i.log.reduce((a, b) => (beats(i.exerciseId, b, a) ? b : a));
      if (!old || !beats(i.exerciseId, top, old)) return [];
      return [`${exerciseById.get(i.exerciseId)!.name}: ${loadWords(top)}${top.reps}${unitOf(i)}`];
    });
    update((x) => { const { [me.id]: _, ...drafts } = x.drafts; return { drafts, sessions: [...x.sessions, session] }; });
    stopRest();
    setDone({ session, records });
    scrollTo(0, 0);
  };
  const add = (e: Exercise) => {
    const item = defaultItem(e, me);
    const t = nextTarget(s, me.id, item);
    setItems((l) => (l.some((i) => i.exerciseId === e.id) ? l : [...l, { ...item, advice: t.why, log: Array.from({ length: item.sets }, () => ({ kg: t.kg, ...(t.band ? { band: t.band } : {}), reps: t.reps, done: false })) }]));
    setAdding(false);
  };

  const warm = needsWarmUp(draft.items);
  if (adding) return <><Header tone="strength" title="Add an exercise"><button className="light" onClick={() => setAdding(false)}>Back to workout</button></Header><main><ExerciseList onPick={add} /></main></>;
  return (
    <>
      <Header tone="strength" title={draft.name} back="#strength">{draft.ease && <p>Lighter today. {draft.ease}</p>}<p>Tick each set when it's done. Everything saves as you go.</p></Header>
      <main className={rest ? 'resting' : undefined}>
        {draft.items.map((i) => {
          const e = exerciseById.get(i.exerciseId)!;
          const power = e.pattern === 'power';
          // Bodyweight exercises take added weight, such as a vest or belt.
          const weighted = e.load !== 'time' && !power;
          const bands = bandsFor(s, e);
          return (
            <section key={e.id} className="lift">
              <a className="lift-head" href={`#exercise-${e.id}`}><Still id={e.anim} t={0.8} /><span><b>{e.name}</b><small>How to do it</small></span></a>
              {i.advice && <p className="advice">{i.advice}</p>}
              {usesBand(e) && !bands.length && <p className="small"><a href="#equipment">Add your bands by colour</a>, and your trainer will tell you which one to use.</p>}
              {warm.has(e.id) && <WarmSets e={e} item={i} />}
              <Plates e={e} kg={(i.log.find((l) => !l.done) ?? i.log.at(-1))?.kg ?? 0} />
              <div className={`sets${weighted ? '' : ' nokg'}`}>
                <div className="sets-head" aria-hidden="true"><span>Set</span>{weighted && <span>{bands.length ? 'Band' : e.load === 'body' ? '+ kg' : 'kg'}</span>}<span>{e.load === 'time' ? 'Seconds' : 'Reps'}</span><span>Effort</span><span>Done</span></div>
                {i.log.map((l, n) => (
                  <div key={n} className={l.done ? 'done' : undefined}>
                    <span>{n + 1}</span>
                    {bands.length > 0 && <BandSelect label={`Set ${n + 1} band`} bands={bands} value={l.band} onChange={(band) => setItems((all) => all.map((o) => (o.exerciseId === e.id ? { ...o, log: o.log.map((m, j) => (j === n || (j > n && !m.done && m.band?.color === l.band?.color && m.band?.kg === l.band?.kg) ? { ...m, band, kg: 0 } : m)) } : o)))} />}
                    {weighted && !bands.length && <NumField hideLabel label={`Set ${n + 1} ${e.load === 'body' ? 'added weight' : 'weight'} in kg`} max={1000} value={l.kg || undefined} onChange={(v) => setItems((all) => all.map((o) => (o.exerciseId === e.id ? { ...o, log: o.log.map((m, j) => (j === n || (j > n && !m.done && m.kg === l.kg) ? { ...m, kg: v ?? 0 } : m)) } : o)))} />}
                    <NumField hideLabel whole label={`Set ${n + 1} ${e.load === 'time' ? 'seconds' : 'reps'}`} max={999} value={l.reps} onChange={(v) => patchSet(e.id, n, { reps: v ?? 0 })} />
                    <select aria-label={`Set ${n + 1} effort`} value={l.effort ?? ''} onChange={(ev) => patchSet(e.id, n, { effort: ev.target.value ? Number(ev.target.value) : undefined })}>
                      <option value="">Rate</option><option value="6">Easy</option><option value="8">Good</option><option value="9">Hard</option><option value="10">All-out</option>
                    </select>
                    <input type="checkbox" aria-label={`Set ${n + 1} done`} checked={l.done} disabled={!l.reps} onChange={(ev) => { patchSet(e.id, n, { done: ev.target.checked }); if (ev.target.checked) startRest(restFor(e, i, me), { profileId: me.id, exerciseId: e.id, set: n }); else undoRest(e.id, n); }} />
                  </div>
                ))}
              </div>
              <RestSelect e={e} item={i} />
              <div className="actions tight">
                <button className="link" onClick={() => setItems((l) => l.map((o) => (o.exerciseId === e.id ? { ...o, log: [...o.log, { ...(o.log[o.log.length - 1] ?? { kg: 0, reps: i.min }), effort: undefined, done: false }] } : o)))}>Add set</button>
                {i.log.length > 1 && !i.log[i.log.length - 1].done && <button className="link" onClick={() => setItems((l) => l.map((o) => (o.exerciseId === e.id ? { ...o, log: o.log.slice(0, -1) } : o)))}>Remove set</button>}
                <ConfirmButton ask="Tap to remove" onConfirm={() => setItems((l) => l.filter((o) => o.exerciseId !== e.id))}>Remove exercise</ConfirmButton>
              </div>
            </section>
          );
        })}
        <RestWhy />
        <div className="stack">
          <button onClick={() => { setAdding(true); scrollTo(0, 0); }}>Add an exercise</button>
          <button className="primary" disabled={!count} onClick={finish}>{count ? `Finish and save ${count} set${count > 1 ? 's' : ''}` : 'Tick a set to finish'}</button>
          <ConfirmButton ask="Tap again to discard this workout" onConfirm={() => { drop(); location.hash = '#strength'; }}>Discard workout</ConfirmButton>
        </div>
      </main>
    </>
  );
}
