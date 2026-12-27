import { deletePhotosOf } from '../logic/photos';
import { useState } from 'react';
import type { Gender } from '../data/benchmarks';
import { EQUIPMENT, equipmentName, KNOWN_GYMS, type EquipId } from '../data/equipment';
import { canDo, EXERCISES } from '../data/exercises';
import { isHomeGym, knownGym, recognise, splitList } from '../logic/equipment';
import { doubleDays } from '../logic/coach';
import { bodyNow, FOCUS, personOf } from '../logic/goals';
import { addProfile, getState, parseState, removeProfile, setState, update, useProfile, useStore } from '../logic/store';
import { ownedSet, uid } from '../logic/trainer';
import { tidy } from '../logic/strength';
import { barLoads, dumbbellLoads, bandKey, KETTLEBELL_SIZES, PLATE_SIZES } from '../logic/weights';
import { BAND_COLORS, swatch } from '../data/bands';
import type { Band as ResistanceBand, Focus, OwnedEquipment, Profile, Weights } from '../logic/types';
import { BmiLine } from './Body';
import { Band, Choice, ConfirmButton, MultiChoice, NumField } from '../ui/kit';

type Draft = Omit<Profile, 'id'>;
const FOCUSES = (Object.keys(FOCUS) as Focus[]).map((f): [Focus, string] => [f, FOCUS[f].name]);
const LEVELS: [1 | 2 | 3, string][] = [[1, 'New to it'], [2, 'Some experience'], [3, 'Experienced']];
const DAYS: [2 | 3 | 4, string][] = [[2, '2 days'], [3, '3 days'], [4, '4 days']];
const FIT_DAYS: [0 | 1 | 2 | 3 | 4 | 5, string][] = [[0, 'None'], [1, '1 day'], [2, '2 days'], [3, '3 days'], [4, '4 days'], [5, '5 days']];
const GROUPS = [...new Set(EQUIPMENT.map((e) => e.group))];
const GENDERS: [Gender, string][] = [['female', 'Female'], ['male', 'Male'], ['other', 'Other or rather not say']];

/** Weight is saved as a measurement, so that it can be followed over time. */
export function saveWeight(profileId: string, weight?: number) {
  if (weight && weight !== bodyNow(getState(), profileId).weight)
    update((x) => ({ measurements: [...x.measurements, { id: uid(), profileId, at: new Date().toISOString(), values: { weight } }] }));
}

export function ProfileForm({ initial, initialWeight, onSave, action }: { initial?: Draft; initialWeight?: number; onSave: (d: Draft, weight?: number) => void; action: string }) {
  const [d, set] = useState<Draft>(initial ?? { name: '', focus: [], level: 1, days: 3, fitDays: 2 });
  const [weight, setWeight] = useState(initialWeight);
  const ready = d.name.trim().length > 0 && d.focus.length > 0;
  const doubles = doubleDays(d);
  const year = new Date().getFullYear();
  const age = d.bornYear ? year - d.bornYear : undefined;
  return (
    <form className="stack" onSubmit={(e) => { e.preventDefault(); if (ready) onSave({ ...d, name: d.name.trim() }, weight); }}>
      <label className="field"><span>Name</span><span className="input"><input value={d.name} maxLength={30} autoComplete="off" onChange={(e) => set({ ...d, name: e.target.value })} /></span></label>
      <Choice label="Gender" value={d.gender ?? ('' as Gender)} options={GENDERS} onChange={(gender) => set({ ...d, gender })} />
      <div className="three">
        <NumField whole label="Age" max={110} value={age} onChange={(a) => set({ ...d, bornYear: a ? year - a : undefined })} />
        <NumField label="Height" unit="cm" max={250} value={d.heightCm} onChange={(heightCm) => set({ ...d, heightCm })} />
        <NumField label="Weight" unit="kg" max={400} value={weight} onChange={setWeight} />
      </div>
      <BmiLine weight={weight} height={d.heightCm} age={age} />
      <MultiChoice label="What are you training for? Choose all that apply" values={d.focus} options={FOCUSES} onChange={(focus) => set({ ...d, focus })} />
      <Choice label="Strength training experience" value={d.level} options={LEVELS} onChange={(level) => set({ ...d, level })} />
      <Choice label="Strength days a week" value={d.days} options={DAYS} onChange={(days) => set({ ...d, days })} />
      <Choice label="Fitness days a week" value={d.fitDays as 0 | 1 | 2 | 3 | 4 | 5} options={FIT_DAYS} onChange={(fitDays) => set({ ...d, fitDays })} />
      <p className="small">Fitness means runs and rides, such as zone 2, zone 3, VO2 max, hills and laps. Matches and rounds come on top. {doubles ? `That is ${d.days + (d.fitDays ?? 0)} sessions a week, so ${doubles === 1 ? 'one day has' : `${doubles} days have`} two sessions and one day stays free for rest.` : 'Your trainer spreads both over the week.'}</p>
      <p className="small">Age, gender, height and weight are optional. They are used for BMI and to compare your goals with published figures, and they stay on this phone.</p>
      {!ready && <p className="small">Add a name and choose at least one thing you train for.</p>}
      <button className="primary" disabled={!ready}>{action}</button>
    </form>
  );
}

export function Welcome() {
  return (
    <>
      <Band tone="ink" title="Set up your trainer"><p>Start with your own profile. You can add your partner's after this.</p></Band>
      <main><ProfileForm action="Continue to goals" onSave={(d, w) => { saveWeight(addProfile(d), w); location.hash = '#goals'; }} /></main>
    </>
  );
}

function Item({ item }: { item: OwnedEquipment }) {
  const [text, setText] = useState('');
  const patch = (p: Partial<OwnedEquipment>) => update((x) => ({ equipment: x.equipment.map((o) => (o.id === item.id ? { ...o, ...p } : o)) }));
  const gym = knownGym(item.name);
  const ask = isHomeGym(item.name) || !!gym;
  const [open, setOpen] = useState(!item.unlocks.length);
  const [missed, setMissed] = useState<string[]>([]);
  const addStations = () => {
    const parts = splitList(text);
    const found = parts.flatMap((p) => recognise(p, true));
    setMissed(parts.filter((p) => !recognise(p, true).length));
    patch({ unlocks: [...new Set([...item.unlocks, ...found])] });
    setText('');
  };
  return (
    <article className="kit">
      <div className="row"><h3>{item.name}</h3><ConfirmButton ask="Tap to remove" onConfirm={() => update((x) => ({ equipment: x.equipment.filter((o) => o.id !== item.id) }))}>Remove</ConfirmButton></div>
      {item.unlocks.length > 0 && (ask || item.unlocks.length > 1) && <p className="small">Counts as: {item.unlocks.map((u) => equipmentName(u).toLowerCase()).join(', ')}.{item.stackKg ? ` Weight stack: ${item.stackKg} kg.` : ''}</p>}
      {gym && item.stackKg && <p className="small">Filled in from a <a href={gym.url} target="_blank" rel="noreferrer">{gym.source}</a>. Check it against your machine. The listing gives a maximum user weight of {gym.maxUserKg} kg.</p>}
      {!item.unlocks.length && <p className="small">{ask ? 'Which stations does it have?' : 'I don\'t know this one yet. What can you do with it?'}</p>}
      {!open ? <button className="link left" onClick={() => setOpen(true)}>Change what it does</button> : (
        <div className="stack">
          {item.unlocks.length > 0 && <div className="actions">{item.unlocks.map((u) => <button key={u} aria-label={`Remove ${equipmentName(u)}`} onClick={() => patch({ unlocks: item.unlocks.filter((o) => o !== u) })}>{equipmentName(u)} ×</button>)}</div>}
          <label className="field"><span>Choose a station</span>
            <select value="" onChange={(e) => patch({ unlocks: [...item.unlocks, e.target.value as EquipId] })}>
              <option value="" disabled>Select a station</option>
              {GROUPS.map((g) => <optgroup key={g} label={g}>{EQUIPMENT.filter((o) => o.group === g && !item.unlocks.includes(o.id)).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}</optgroup>)}
            </select>
          </label>
          <label className="field"><span>Or type them, with commas between</span><span className="input"><input value={text} placeholder="lat pulldown, leg extension, seated row" onChange={(e) => setText(e.target.value)} /></span></label>
          {missed.length > 0 && <p className="note" role="status">Not recognised: {missed.join(', ')}. Try another name, such as {EQUIPMENT.slice(11, 15).map((e) => e.name.toLowerCase()).join(', ')}.</p>}
          <NumField label="Heaviest weight on its stack (optional)" unit="kg" max={400} value={item.stackKg} onChange={(stackKg) => patch({ stackKg })} />
          <div className="actions"><button disabled={!text.trim()} onClick={addStations}>Add stations</button><button className="link" onClick={() => setOpen(false)}>Close</button></div>
        </div>
      )}
    </article>
  );
}

/** A row of common sizes to tap, plus a field for any other size. */
function Sizes({ label, sizes, chosen, onChange }: { label: string; sizes: number[]; chosen: number[]; onChange: (v: number[]) => void }) {
  const [other, setOther] = useState<number>();
  const [round, setRound] = useState(0);
  const all = [...new Set([...sizes, ...chosen])].sort((a, b) => a - b);
  return (
    <>
      <MultiChoice label={label} values={chosen.map(String)} options={all.map((n): [string, string] => [String(n), `${n} kg`])} onChange={(v) => onChange(v.map(Number).sort((a, b) => a - b))} />
      <form key={round} className="inline" onSubmit={(e) => { e.preventDefault(); if (other) onChange([...new Set([...chosen, other])].sort((a, b) => a - b)); setOther(undefined); setRound(round + 1); }}>
        <NumField label="Another size" unit="kg" max={100} value={other} onChange={setOther} />
        <button disabled={!other}>Add</button>
      </form>
    </>
  );
}

function MyBands() {
  const s = useStore();
  const { bands } = s.weights;
  const [color, setColor] = useState('');
  const [kg, setKg] = useState<number>();
  const [round, setRound] = useState(0);
  const save = (next: ResistanceBand[]) => update((x) => ({ weights: { ...x.weights, bands: next.sort((a, b) => a.kg - b.kg) } }));
  const twice = bands.some((b) => b.color === color && b.kg === kg);
  return (
    <section id="bands">
      <h2>My resistance bands</h2>
      <p>Colours mean different resistances from brand to brand, so enter the number for each of your own bands.</p>
      <ul className="bands">{bands.map((b) => (
        <li key={bandKey(b)} className="row"><span><i style={{ background: swatch(b.color) }} />{b.color}, {tidy(b.kg)} kg</span><ConfirmButton ask="Tap to remove" onConfirm={() => save(bands.filter((o) => o !== b))}>Remove</ConfirmButton></li>
      ))}</ul>
      <form key={round} className="stack" onSubmit={(e) => {
        e.preventDefault();
        if (!color || !kg || twice) return;
        save([...bands, { color, kg }]);
        if (!ownedSet(s).has('bands')) update((x) => ({ equipment: [...x.equipment, { id: uid(), name: 'Resistance bands', unlocks: ['bands'] }] }));
        setColor(''); setKg(undefined); setRound(round + 1);
      }}>
        <div className="two">
          <label className="field"><span>Band colour</span>
            <select value={color} onChange={(e) => setColor(e.target.value)}><option value="" disabled>Choose</option>{BAND_COLORS.map(([n]) => <option key={n}>{n}</option>)}</select>
          </label>
          <NumField label="Resistance" unit="kg" max={150} value={kg} onChange={setKg} />
        </div>
        <p className="small">Look on the band or its packaging. If it shows a range, enter the highest number, and do the same for every band. For pounds, divide by 2.2.</p>
        {twice && <p className="note" role="status">That band is already on your list.</p>}
        <button disabled={!color || !kg || twice}>Add band</button>
      </form>
    </section>
  );
}

/** Plates, bars and kettlebells, so that the trainer only suggests weights that exist. */
function MyWeights() {
  const s = useStore();
  const w = s.weights;
  const owned = ownedSet(s);
  const set = (p: Partial<Weights>) => update((x) => ({ weights: { ...x.weights, ...p } }));
  const bar = owned.has('barbell');
  const ez = owned.has('ezbar');
  const pair = dumbbellLoads(w, true);
  const single = dumbbellLoads(w, false);
  const loads = bar && w.barKg ? barLoads(w.barKg, w.plates) : [];
  const own = (name: string, unlocks: EquipId) => update((x) => ({ equipment: [...x.equipment, { id: uid(), name, unlocks: [unlocks] }] }));
  return (
    <>
    <section>
      <h2>My plates</h2>
      <Sizes label="Which plate sizes do you have?" sizes={PLATE_SIZES} chosen={w.plates.map((p) => p.kg)}
        onChange={(v) => set({ plates: v.map((kg) => w.plates.find((p) => p.kg === kg) ?? { kg, count: 2 }) })} />
      {w.plates.length > 0 && (
        <div className="stack">
          <p>How many of each? Count every plate you own.</p>
          <div className="three">{w.plates.map((p) => <NumField key={p.kg} whole label={`${p.kg} kg plates`} max={40} value={p.count} onChange={(count) => set({ plates: w.plates.map((o) => (o.kg === p.kg ? { ...o, count: count ?? 0 } : o)) })} />)}</div>
          <div className="two">
            {bar && <NumField label="Empty barbell" unit="kg" max={40} value={w.barKg} onChange={(barKg) => set({ barKg: barKg || undefined })} />}
            {ez && <NumField label="Empty EZ bar" unit="kg" max={40} value={w.ezKg} onChange={(ezKg) => set({ ezKg: ezKg || undefined })} />}
            <NumField label="Empty dumbbell" unit="kg" max={20} value={w.dumbKg} onChange={(dumbKg) => { set({ dumbKg: dumbKg || undefined }); if (dumbKg && !owned.has('dumbbells')) own('Dumbbells', 'dumbbells'); }} />
          </div>
          <p className="small">For the dumbbell, enter one handle with its collars. Leave it empty if your dumbbells have a fixed weight.</p>
          {single && <p className="small">{pair ? `Two dumbbells can be loaded from ${tidy(pair[0].kg)} to ${tidy(pair.at(-1)!.kg)} kg each, and one on its own up to ${tidy(single.at(-1)!.kg)} kg.` : `One dumbbell can be loaded up to ${tidy(single.at(-1)!.kg)} kg. Loading two alike takes at least four plates of the same size.`} This assumes your plates fit the handles.</p>}
          {!bar && !ez && !w.dumbKg && <p className="note">Your trainer uses plates with a bar or with dumbbells. Do you have a bar? <button className="link" onClick={() => own('Barbell and plates', 'barbell')}>Add a barbell</button></p>}
          {((bar && !w.barKg) || (ez && !w.ezKg)) && <p className="small">Weigh the empty bar, or check its label. Your trainer needs it to work out the total.</p>}
          {loads.length > 1 && <p className="small">Your barbell can be loaded from {tidy(loads[0].kg)} to {tidy(loads.at(-1)!.kg)} kg. Your trainer only suggests totals you can make with equal plates on both sides.</p>}
        </div>
      )}
    </section>
    <section>
      <h2>My kettlebells</h2>
      <Sizes label="Which kettlebell weights do you have?" sizes={KETTLEBELL_SIZES} chosen={w.kettlebells} onChange={(kettlebells) => { set({ kettlebells }); if (kettlebells.length && !owned.has('kettlebell')) own('Kettlebell', 'kettlebell'); }} />
      {w.kettlebells.length > 0 && <p className="small">Your trainer moves you between {new Intl.ListFormat('en').format(w.kettlebells.map((k) => `${k} kg`))}. When the next one is much heavier, it builds up your reps first.</p>}
    </section>
    </>
  );
}

export function Equipment() {
  const s = useStore();
  const [text, setText] = useState('');
  const owned = ownedSet(s);
  const count = EXERCISES.filter((e) => canDo(e, owned)).length;
  const [added, setAdded] = useState('');
  // A typed item such as "Dumbbells 2 to 20 kg" also counts as the one in the drop-down.
  const has = (name: string) => {
    const known = EQUIPMENT.find((e) => e.name === name);
    return s.equipment.some((o) => o.name.toLowerCase() === name.toLowerCase() || (!!known && o.unlocks.length === 1 && o.unlocks[0] === known.id));
  };
  const pick = (name: string) => {
    if (has(name)) return;
    const gym = knownGym(name);
    const known = EQUIPMENT.find((e) => e.name === name);
    update((x) => ({ equipment: [...x.equipment, { id: uid(), name, unlocks: gym?.unlocks ?? (known ? [known.id] : []), stackKg: gym?.stackKg }] }));
    setAdded(name);
  };
  const option = (name: string, label = name) => <option key={name} value={name} disabled={has(name)}>{has(name) ? `${label} (on your list)` : label}</option>;
  const preview = splitList(text).map((name) => ({ name, unlocks: knownGym(name)?.unlocks ?? recognise(name) }));
  const add = () => {
    update((x) => ({
      equipment: [...x.equipment, ...preview
        .filter((p) => !x.equipment.some((o) => o.name.toLowerCase() === p.name.toLowerCase()))
        .map((p) => ({ id: uid(), name: p.name, unlocks: p.unlocks as EquipId[], stackKg: knownGym(p.name)?.stackKg }))],
    }));
    setText('');
  };
  return (
    <>
      <Band tone="ink" title="My equipment" back="#today">
        <p>Your trainer only uses what is on this list. All profiles share it.</p>
        <p className="figure-line"><b>{count}</b> of {EXERCISES.length} exercises available</p>
      </Band>
      <main>
        <section>
          <h2>Add what you have</h2>
          <label className="field"><span>Choose your equipment</span>
            <select value="" onChange={(e) => pick(e.target.value)}>
              <option value="" disabled>Select an item to add it</option>
              <optgroup label="Home gyms">{KNOWN_GYMS.map((g) => option(g.name))}{option('Home gym', 'Another home gym')}</optgroup>
              {GROUPS.map((g) => <optgroup key={g} label={g}>{EQUIPMENT.filter((e) => e.group === g).map((e) => option(e.name))}</optgroup>)}
            </select>
          </label>
          {added && has(added) && <p className="note" role="status">{added} is on your list. Choose another item to add more.</p>}
          <details>
          <summary>Not in the list? Type it</summary>
          <form className="stack" onSubmit={(e) => { e.preventDefault(); if (preview.length) add(); }}>
            <label className="field"><span>One item per line, or with commas between</span><textarea rows={4} value={text} placeholder={'Dumbbells 2 to 20 kg\nPull-up bar\nFlat bench'} onChange={(e) => setText(e.target.value)} /></label>
            {preview.length > 0 && <ul className="found" aria-live="polite">{preview.map((p, i) => <li key={i}><b>{p.name}</b> {p.unlocks.length ? <span>{p.unlocks.map((u) => equipmentName(u).toLowerCase()).join(', ')}</span> : <span>{isHomeGym(p.name) ? 'home gym, add its stations next' : 'not recognised, you can explain it next'}</span>}</li>)}</ul>}
            <button className="primary" disabled={!preview.length}>Add to my list</button>
          </form>
          </details>
        </section>
        <section>
          <h2>On your list</h2>
          {s.equipment.length ? [...s.equipment].reverse().map((e) => <Item key={e.id} item={e} />) : <p>Nothing yet. Your program will use bodyweight exercises.</p>}
        </section>
        <MyWeights />
        <MyBands />
        <section>
          <h2>Smallest weight jump</h2>
          <p>How much you can add at a time. Your trainer uses this when it raises a weight.</p>
          <div className="two">
            {(['barbell', 'dumbbell', 'kettlebell', 'machine'] as const).filter((k) => !(k === 'kettlebell' && s.weights.kettlebells.length) && !(k === 'barbell' && s.weights.barKg && s.weights.plates.length) && !(k === 'dumbbell' && dumbbellLoads(s.weights, true))).map((k) => (
              <NumField key={k} label={k[0].toUpperCase() + k.slice(1)} unit="kg" max={50} value={s.jumps[k]} onChange={(n) => { if (n && n >= 0.25) update((x) => ({ jumps: { ...x.jumps, [k]: n } })); }} />
            ))}
          </div>
        </section>
        <a className="button primary" href={s.programs[s.activeId] ? '#today' : '#strength'}>Done</a>
      </main>
    </>
  );
}

export function Profiles() {
  const s = useStore();
  const me = useProfile();
  const [adding, setAdding] = useState(false);
  const [note, setNote] = useState('');
  const [paste, setPaste] = useState('');
  const backup = () => JSON.stringify(getState());
  const load = (text: string) => {
    const next = parseState(text);
    if (!next || !next.profiles.length) return setNote('That is not a Gym App backup. Nothing was changed.');
    setState(next);
    setNote('Backup restored.');
    setPaste('');
  };
  const save = async () => {
    const file = new File([backup()], `gym-app-${new Date().toLocaleDateString('sv')}.json`, { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    setNote('Backup file created. Check your downloads.');
  };
  return (
    <>
      <Band tone="ink" title="Profiles and backup" back="#today"><p>Each profile has its own program, records and plans.</p></Band>
      <main>
        <section>
          <h2>Who is training</h2>
          <div className="people">
            {s.profiles.map((p) => <button key={p.id} aria-pressed={p.id === me.id} onClick={() => update(() => ({ activeId: p.id }))}>{p.name}</button>)}
            <button onClick={() => setAdding(!adding)}>{adding ? 'Cancel' : 'Add a person'}</button>
          </div>
          {adding && <ProfileForm action="Add profile" onSave={(d, w) => { saveWeight(addProfile(d), w); setAdding(false); location.hash = '#goals'; }} />}
        </section>
        {!adding && (
          <section>
            <h2>{me.name}'s details</h2>
            <ProfileForm key={me.id} initial={me} initialWeight={personOf(s, me.id).weightKg} action="Save details" onSave={(d, w) => {
              saveWeight(me.id, w);
              update((x) => ({ profiles: x.profiles.map((p) => (p.id === me.id ? { ...d, id: p.id } : p)) }));
              setNote('Saved. To rebuild the strength program with these details, open Strength and choose Build a new program.');
            }} />
          </section>
        )}
        {note && <p className="note" role="status">{note}</p>}
        <section>
          <h2>Backup</h2>
          <p>Everything is stored on this phone only. Progress photos have <a href="#body-photos">their own backup</a>. Save a backup now and then, and use it to move to a new phone.</p>
          <div className="actions">
            {import.meta.env.MODE !== 'preview' && <button onClick={save}>Save backup file</button>}
            <button onClick={() => navigator.clipboard.writeText(backup()).then(() => setNote('Backup copied.'), () => setNote('Copying was blocked. Use the backup file instead.'))}>Copy backup</button>
          </div>
          <details>
            <summary>Restore a backup</summary>
            <p>This replaces everything on this phone, for all profiles.</p>
            <label className="field"><span>Backup file</span><input type="file" accept="application/json,.json" onChange={async (e) => { const f = e.target.files?.[0]; if (f) setPaste(await f.text()); }} /></label>
            <label className="field"><span>Or paste it here</span><textarea rows={3} value={paste} onChange={(e) => setPaste(e.target.value)} /></label>
            {paste && <ConfirmButton className="" ask="Tap again to replace everything" onConfirm={() => load(paste)}>Restore</ConfirmButton>}
          </details>
        </section>
        <section>
          <h2>Remove {me.name}</h2>
          <p>Deletes this profile and all its records from this phone.</p>
          <ConfirmButton className="" ask="Tap again to delete for good" onConfirm={() => { void deletePhotosOf(me.id).catch(() => {}); removeProfile(me.id); }}>Delete profile</ConfirmButton>
        </section>
      </main>
    </>
  );
}
