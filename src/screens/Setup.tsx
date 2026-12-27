import { useState } from 'react';
import { EQUIPMENT, type EquipId } from '../data/equipment';
import { canDo, EXERCISES } from '../data/exercises';
import { addProfile, getState, parseState, removeProfile, setState, update, useProfile, useStore } from '../logic/store';
import { ownedSet, uid } from '../logic/trainer';
import type { Goal, Profile } from '../logic/types';
import { Band, Choice, ConfirmButton, NumField } from '../ui/kit';

type Draft = Omit<Profile, 'id'>;
const GOALS: [Goal, string][] = [['strength', 'Get stronger'], ['muscle', 'Build muscle'], ['fitness', 'Get fitter']];
const LEVELS: [1 | 2 | 3, string][] = [[1, 'New to it'], [2, 'Some experience'], [3, 'Experienced']];
const DAYS: [2 | 3 | 4, string][] = [[2, '2 days'], [3, '3 days'], [4, '4 days']];

export function ProfileForm({ initial, onSave, action }: { initial?: Draft; onSave: (d: Draft) => void; action: string }) {
  const [d, set] = useState<Draft>(initial ?? { name: '', goal: 'strength', level: 1, days: 3 });
  return (
    <form className="stack" onSubmit={(e) => { e.preventDefault(); if (d.name.trim()) onSave({ ...d, name: d.name.trim() }); }}>
      <label className="field"><span>Name</span><span className="input"><input value={d.name} maxLength={30} autoComplete="off" onChange={(e) => set({ ...d, name: e.target.value })} /></span></label>
      <Choice label="Main goal" value={d.goal} options={GOALS} onChange={(goal) => set({ ...d, goal })} />
      <Choice label="Strength training experience" value={d.level} options={LEVELS} onChange={(level) => set({ ...d, level })} />
      <Choice label="Strength days a week" value={d.days} options={DAYS} onChange={(days) => set({ ...d, days })} />
      <NumField label="Body weight (optional, for watts per kg)" unit="kg" max={400} value={d.weightKg} onChange={(weightKg) => set({ ...d, weightKg })} />
      <button className="primary" disabled={!d.name.trim()}>{action}</button>
    </form>
  );
}

export function Welcome() {
  return (
    <>
      <Band tone="ink" title="Set up your trainer"><p>Start with your own profile. You can add your partner's after this.</p></Band>
      <main><ProfileForm action="Continue to equipment" onSave={(d) => { addProfile(d); location.hash = '#equipment'; }} /></main>
    </>
  );
}

export function Equipment() {
  const s = useStore();
  const [name, setName] = useState('');
  const [like, setLike] = useState<EquipId | ''>('');
  const owned = ownedSet(s);
  const count = EXERCISES.filter((e) => canDo(e, owned)).length;
  const toggle = (id: string) => update((x) => ({ owned: x.owned.includes(id) ? x.owned.filter((o) => o !== id) : [...x.owned, id] }));
  const groups = [...new Set(EQUIPMENT.map((e) => e.group))];
  return (
    <>
      <Band tone="ink" title="My equipment" back="#today">
        <p>Tick what you have at home. Your trainer only uses these, and both profiles share the list.</p>
        <p className="figure-line"><b>{count}</b> of {EXERCISES.length} exercises available</p>
      </Band>
      <main>
        {groups.map((g) => (
          <section key={g}>
            <h2>{g}</h2>
            <div className="ticks">
              {EQUIPMENT.filter((e) => e.group === g).map((e) => (
                <label key={e.id}><input type="checkbox" checked={s.owned.includes(e.id)} onChange={() => toggle(e.id)} />{e.name}</label>
              ))}
            </div>
          </section>
        ))}
        <section>
          <h2>Something else</h2>
          <p>For a multi-station home gym, tick each station it has above. Add anything that isn't listed here.</p>
          {s.custom.map((c) => (
            <p className="row" key={c.id}>
              <span>{c.name}{c.like && <small> works like {EQUIPMENT.find((e) => e.id === c.like)?.name.toLowerCase()}</small>}</span>
              <ConfirmButton ask="Tap to remove" onConfirm={() => update((x) => ({ custom: x.custom.filter((o) => o.id !== c.id) }))}>Remove</ConfirmButton>
            </p>
          ))}
          <form className="stack" onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return;
            update((x) => ({ custom: [...x.custom, { id: uid(), name: name.trim(), like: like || undefined }] }));
            setName(''); setLike('');
          }}>
            <label className="field"><span>Equipment name</span><span className="input"><input value={name} maxLength={50} onChange={(e) => setName(e.target.value)} /></span></label>
            <label className="field"><span>Works like</span>
              <select value={like} onChange={(e) => setLike(e.target.value as EquipId | '')}>
                <option value="">Nothing listed, just note it</option>
                {EQUIPMENT.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
              </select>
            </label>
            <button disabled={!name.trim()}>Add equipment</button>
          </form>
        </section>
        <section>
          <h2>Smallest weight jump</h2>
          <p>How much you can add at a time. Your trainer uses this when it raises a weight.</p>
          <div className="two">
            {(['barbell', 'dumbbell', 'kettlebell', 'machine'] as const).map((k) => (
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
          {adding && <ProfileForm action="Add profile" onSave={(d) => { addProfile(d); setAdding(false); }} />}
        </section>
        {!adding && (
          <section>
            <h2>{me.name}'s details</h2>
            <ProfileForm key={me.id} initial={me} action="Save details" onSave={(d) => {
              update((x) => ({ profiles: x.profiles.map((p) => (p.id === me.id ? { ...d, id: p.id } : p)) }));
              setNote('Saved. To rebuild the strength program with these details, open Strength and choose Build a new program.');
            }} />
          </section>
        )}
        {note && <p className="note" role="status">{note}</p>}
        <section>
          <h2>Backup</h2>
          <p>Everything is stored on this phone only. Save a backup now and then, and use it to move to a new phone.</p>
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
          <ConfirmButton className="" ask="Tap again to delete for good" onConfirm={() => removeProfile(me.id)}>Delete profile</ConfirmButton>
        </section>
      </main>
    </>
  );
}
