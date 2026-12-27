import { useState } from 'react';
import { SOURCES } from '../data/benchmarks';
import { Cite } from '../ui/Scale';
import { equipmentName, type EquipId } from '../data/equipment';
import { allExercises, canDo, CATEGORY_NAMES, exerciseById, isOwn, OWN_MUSCLES, type Category, type Exercise } from '../data/exercises';
import { update, useProfile, useStore } from '../logic/store';
import { loadWords, bestSet, maxHistory, tidy, workingMax } from '../logic/strength';
import { defaultItem, ownedSet, uid } from '../logic/trainer';
import { Figure, Still } from '../ui/Figure';
import type { OwnExercise } from '../logic/types';
import { VideoLink } from '../ui/Video';
import { VIDEOS } from '../data/videos';
import { Band, Choice, ConfirmButton, fmtDate, MultiChoice, NumField } from '../ui/kit';

const needsText = (e: Exercise) => (e.needs.length ? e.needs.map((g) => g.map((id) => equipmentName(id).toLowerCase()).join(' or ')).join(', plus ') : 'no equipment');

/** Search and filters, shared by the library and the exercise picker. */
export function ExerciseList({ onPick }: { onPick?: (e: Exercise) => void }) {
  const s = useStore();
  const owned = ownedSet(s);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<Category | 'all'>('all');
  const [muscle, setMuscle] = useState('');
  const [mine, setMine] = useState(s.equipment.length > 0);
  const muscles = [...new Set(allExercises().flatMap((e) => e.muscles))].sort();
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const hits = allExercises().filter((e) =>
    (cat === 'all' || e.category === cat) && (!muscle || e.muscles.includes(muscle)) && (!mine || canDo(e, owned)) &&
    words.every((w) => `${e.name} ${e.muscles.join(' ')} ${e.needs.flat().map(equipmentName).join(' ')}`.toLowerCase().includes(w)));
  // Machines are listed by the machine itself.
  const groups = new Map<string, Exercise[]>();
  for (const e of hits) {
    const key = isOwn(e.id) ? 'My own exercises' : e.category === 'machine' ? equipmentName(e.needs[0].find((id) => owned.has(id)) ?? (e.needs[0][0] as EquipId)) : CATEGORY_NAMES[e.category];
    groups.set(key, [...(groups.get(key) ?? []), e]);
  }
  const body = (e: Exercise) => <><Still id={e.anim} t={0.8} /><span><b>{e.name}</b><small>{e.muscles.join(', ')}</small></span></>;
  return (
    <>
      <label className="field"><span className="sr">Search exercises</span><span className="input"><input type="search" placeholder="Search by name, muscle or machine" value={q} onChange={(e) => setQ(e.target.value)} /></span></label>
      <Choice label="Category" value={cat} onChange={setCat} options={[['all', 'All'], ['bodyweight', 'Bodyweight'], ['free', 'Dumbbells and barbells'], ['machine', 'Home gym machines']]} />
      <div className="filters">
        <label className="field"><span className="sr">Muscle</span><select value={muscle} onChange={(e) => setMuscle(e.target.value)}><option value="">All muscles</option>{muscles.map((m) => <option key={m}>{m}</option>)}</select></label>
        <label className="tick"><input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} />Only my equipment</label>
      </div>
      {!hits.length && <p className="note">Nothing matches. {mine ? <>Untick "Only my equipment", or <a href="#equipment">update your equipment</a>.</> : 'Try fewer filters.'}</p>}
      {[...groups].map(([name, list]) => (
        <section key={name}>
          <h2>{name}</h2>
          <div className="exercises">
            {list.map((e) => (onPick ? <button key={e.id} onClick={() => onPick(e)}>{body(e)}</button> : <a key={e.id} href={`#exercise-${e.id}`}>{body(e)}</a>))}
          </div>
        </section>
      ))}
    </>
  );
}

const LOAD_WORDS: [OwnExercise['load'], string][] = [['machine', 'Machine or cable'], ['dumbbell', 'Dumbbells'], ['barbell', 'Barbell'], ['kettlebell', 'Kettlebell'], ['body', 'Bodyweight'], ['time', 'Timed hold']];
const MAIN = Object.keys(OWN_MUSCLES);

export function OwnExerciseForm() {
  const s = useStore();
  const [name, setName] = useState('');
  const [main, setMain] = useState(MAIN[0]);
  const [helpers, setHelpers] = useState<string[]>([]);
  const [load, setLoad] = useState<OwnExercise['load']>('machine');
  const [how, setHow] = useState('');
  const clean = name.trim();
  const taken = allExercises().some((e) => e.name.toLowerCase() === clean.toLowerCase());
  return (
    <>
      <Band tone="strength" title="Add your own exercise" back="#library"><p>It works like any other: in your program, records, charts and sets per muscle.</p></Band>
      <main>
        <form className="stack" onSubmit={(ev) => {
          ev.preventDefault();
          if (!clean || taken) return;
          const id = `own-${uid()}`;
          update((x) => ({ ownExercises: [...x.ownExercises, { id, name: clean, main, helpers: helpers.filter((h) => h !== main), load, ...(how.trim() ? { how: how.trim() } : {}) }] }));
          location.hash = `#exercise-${id}`;
        }}>
          <label className="field"><span>Name</span><span className="input"><input value={name} maxLength={50} onChange={(e) => setName(e.target.value)} /></span></label>
          {taken && <p className="note" role="status">There is already an exercise with this name.</p>}
          <label className="field"><span>Main muscle</span><select value={main} onChange={(e) => setMain(e.target.value)}>{MAIN.map((m) => <option key={m}>{m}</option>)}</select></label>
          <MultiChoice label="Muscles that help (optional)" values={helpers} options={MAIN.filter((m) => m !== main).map((m) => [m, m])} onChange={setHelpers} />
          <Choice label="What do you use?" value={load} onChange={setLoad} options={LOAD_WORDS} />
          <label className="field"><span>How to do it (optional)</span><textarea rows={3} maxLength={400} value={how} onChange={(e) => setHow(e.target.value)} /></label>
          <button className="primary" disabled={!clean || taken}>Save exercise</button>
        </form>
        <p className="small gap">Your trainer never picks these by itself. Add them to a day from the exercise page or under Edit program.{s.profiles.length > 1 ? ' Everyone on this phone can use them.' : ''}</p>
      </main>
    </>
  );
}

export function Library() {
  return <><Band tone="strength" title="Exercise library" back="#strength" /><main><p><a className="button" href="#own-exercise">Add your own exercise</a></p><ExerciseList /></main></>;
}

export function ExerciseDetail({ id }: { id: string }) {
  const s = useStore();
  const me = useProfile();
  const e = exerciseById.get(id);
  const [kg, setKg] = useState<number>();
  const [note, setNote] = useState('');
  if (!e) return <><Band tone="strength" title="Exercise not found" back="#library" /><main /></>;
  const weighted = e.load !== 'body' && e.load !== 'time';
  const max = workingMax(s, me.id, id);
  const best = bestSet(s, me.id, id);
  const tested = s.oneRms.filter((r) => r.profileId === me.id && r.exerciseId === id).sort((a, b) => b.at.localeCompare(a.at));
  const program = s.programs[me.id];
  return (
    <>
      <Band tone="strength" title={e.name} back="#library"><p>{e.muscles.join(', ')}</p></Band>
      <main>
        {isOwn(id) && <p className="small">Your own exercise. The figure shows a similar one for the same muscle.</p>}
        <Figure key={id} id={e.anim} name={e.name} body={e.load !== 'dumbbell'} />
        <div className="stills">
          <figure><Still id={e.anim} t={0} label={`${e.name}, start position`} /><figcaption>Start</figcaption></figure>
          <figure><Still id={e.anim} t={1} label={`${e.name}, end position`} /><figcaption>End</figcaption></figure>
        </div>
        {['db-fly', 'rear-fly'].includes(id) && <p className="small">The figure shows the arm path from the front. Follow the steps for your body position.</p>}
        <ol className="cues">{e.cues.map((c) => <li key={c}>{c}</li>)}</ol>
        {e.avoid && <p className="avoid"><b>Avoid:</b> {e.avoid}</p>}
        {VIDEOS[id] && (
          <section>
            <h2>Watch video</h2>
            {VIDEOS[id].map((v) => <VideoLink key={v.yt} video={v} />)}
            <p className="small gap">Opens YouTube and uses data. The steps above are our own, so a video can show a slightly different style.</p>
          </section>
        )}
        {!isOwn(id) && <p className="small">You need {needsText(e)}. {canDo(e, ownedSet(s)) ? '' : <a href="#equipment">You haven't listed this equipment.</a>}</p>}
        {program && (
          <section>
            <h2>Add to your program</h2>
            <div className="actions">
              {program.days.map((d) => {
                const has = d.items.some((i) => i.exerciseId === id);
                return <button key={d.id} disabled={has} onClick={() => update((x) => ({ programs: { ...x.programs, [me.id]: { ...program, days: program.days.map((o) => (o.id === d.id ? { ...o, items: [...o.items, defaultItem(e, me)] } : o)) } } }))}>{has ? `In ${d.name}` : d.name}</button>;
              })}
            </div>
          </section>
        )}
        {isOwn(id) && !s.ownExercises.find((o) => o.id === id)?.gone && (
          <p><ConfirmButton className="link left" ask="Tap again to remove it everywhere" onConfirm={() => {
            update((x) => ({
              ownExercises: x.ownExercises.map((o) => (o.id === id ? { ...o, gone: true } : o)),
              workouts: x.workouts.map((w) => ({ ...w, items: w.items.filter((i) => i.exerciseId !== id) })),
              saved: x.saved.map((p) => ({ ...p, days: p.days.map((d) => ({ ...d, items: d.items.filter((i) => i.exerciseId !== id) })) })),
              programs: Object.fromEntries(Object.entries(x.programs).map(([k, p]) => [k, { ...p, days: p.days.map((d) => ({ ...d, items: d.items.filter((i) => i.exerciseId !== id) })) }])),
            }));
            location.hash = '#library';
          }}>Remove this exercise</ConfirmButton> <small>It leaves the library and all programs. Saved workouts keep it.</small></p>
        )}
        {best && <p>Best set: <b>{loadWords(best)}{best.reps}{e.load === 'time' ? ' seconds' : best.kg || best.band ? '' : ' reps'}</b> on {fmtDate(best.at)}</p>}
        {weighted && (
          <section>
            <h2>One-rep max</h2>
            {max && <p className="figure-line"><b>{tidy(Math.round(max.kg * 2) / 2)} kg</b> {max.tested ? 'tested' : 'estimated from your sets'}, {fmtDate(max.at)}</p>}
            <form className="inline" onSubmit={(ev) => {
              ev.preventDefault();
              if (!kg) return;
              const old = Math.max(0, ...maxHistory(s, me.id, id).filter((m) => m.tested).map((m) => m.kg));
              update((x) => ({ oneRms: [...x.oneRms, { id: uid(), profileId: me.id, at: new Date().toISOString(), exerciseId: id, kg }] }));
              setNote(old && kg > old ? `New record, up ${tidy(kg - old)} kg.` : 'Saved.');
              setKg(undefined);
            }}>
              <NumField label="Record a tested max" unit="kg" max={1000} value={kg} onChange={setKg} />
              <button disabled={!kg}>Save</button>
            </form>
            {note && <p className="note" role="status">{note}</p>}
            {tested.map((r) => <p className="row" key={r.id}><span>{tidy(r.kg)} kg <small>{fmtDate(r.at)}</small></span><ConfirmButton ask="Tap to delete" onConfirm={() => update((x) => ({ oneRms: x.oneRms.filter((o) => o.id !== r.id) }))}>Delete</ConfirmButton></p>)}
            <p className="small">Test a max only when warmed up, with a spotter or safety arms. You don't have to: your logged sets of up to 10 reps give an estimate, using the Epley formula: weight x (1 + reps / 30). In one study, sets of 5 reps predicted a max better than sets of 10. Source: <Cite s={SOURCES.oneRm} /></p>
          </section>
        )}
      </main>
    </>
  );
}
