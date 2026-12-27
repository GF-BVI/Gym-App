import { useEffect, useState } from 'react';
import { allExercises, exerciseById } from '../data/exercises';
import { PUBLISHED } from '../data/programs';
import { bestText, fitTo, readProgram, type ReadDay } from '../logic/importer';
import { CODE_LENGTH, fetchLocked, tidyCode, unlock } from '../logic/family';
import { lightStatus } from '../logic/light';
import { readPicture } from '../logic/ocr';
import { dayPlan } from '../logic/planner';
import { addTemplates, BUILT_IN, doseWords, fitItems, minutesFor, programFrom, readProgramFile, roundsNote, templateById, useProgramFor } from '../logic/programs';
import { update, useProfile, useStore } from '../logic/store';
import { ownedSet, startSession, uid } from '../logic/trainer';
import type { ProgramItem, Template, TemplateItem } from '../logic/types';
import { Still } from '../ui/Figure';
import { Band, ConfirmButton, fmtDate, NumField } from '../ui/kit';
import { Cite } from '../ui/Scale';

const PREVIEW = import.meta.env.MODE === 'preview';
const and = (l: string[]) => new Intl.ListFormat('en').format(l);

/** Exercises with their sets, and the name the program used where ours differs. */
export function ItemList({ items, step }: { items: ProgramItem[]; step?: number }) {
  return (
    <div className="exercises">
      {items.map((i) => {
        const e = exerciseById.get(i.exerciseId);
        return e && <a key={e.id} href={`#exercise-${e.id}`}><Still id={e.anim} t={0.8} /><span><b>{e.name}</b><small>{doseWords(i, step)}</small>{i.called && <small>In the program: {i.called}</small>}{i.note && <small>{i.note}</small>}</span></a>;
      })}
    </div>
  );
}

const line = (t: Template) => [`${t.days.length} day${t.days.length === 1 ? '' : 's'}`, t.weeks && `${t.weeks} weeks`, t.author].filter(Boolean).join(', ');

const LOCKED = 'gym-app-family';
/** Opens the family's own programs, once on each phone. A link with the code does the typing. */
function Unlock() {
  const s = useStore();
  const [code, setCode] = useState('');
  const [state, setState] = useState<'' | 'busy' | 'wrong' | 'offline' | number>('');
  const open = async (typed: string) => {
    setState('busy');
    try {
      const list = await unlock(await fetchLocked(), typed);
      if (!list) { setState('wrong'); return; }
      update((x) => addTemplates(x, list));
      try { localStorage.setItem(LOCKED, '1'); } catch { /* storage unavailable */ }
      setState(list.length);
    } catch { setState('offline'); }
  };
  useEffect(() => {
    const m = /^#programs-(.+)$/.exec(location.hash);
    if (!m) return;
    history.replaceState(null, '', '#programs'); // the code shouldn't stay in the address
    void open(m[1]);
  }, []);
  if (typeof state === 'number') return <p className="note" role="status">{state} programs are ready below.</p>;
  if (state === 'busy') return <p className="note" role="status">Opening your programs…</p>;
  const had = (() => { try { return !!localStorage.getItem(LOCKED); } catch { return false; } })();
  return (
    <details className="block" open={state !== '' || (!had && !s.templates.length)}>
      <summary>{had ? 'Load the family programs again' : 'Unlock the family programs'}</summary>
      <form className="stack" onSubmit={(e) => { e.preventDefault(); void open(code); }}>
        <p>Type your family code. You only do this once on each phone.</p>
        <label className="field"><span>Family code</span><span className="input"><input value={code} autoCapitalize="characters" autoComplete="off" spellCheck={false} maxLength={40} onChange={(e) => { setCode(e.target.value); setState(''); }} /></span></label>
        {state === 'wrong' && <p className="note" role="alert">That code doesn't fit. It has 5 groups of 4 letters and digits.</p>}
        {state === 'offline' && <p className="note" role="alert">The programs could not be loaded. Check your internet connection and try again.</p>}
        <button disabled={tidyCode(code).length !== CODE_LENGTH}>Unlock</button>
      </form>
    </details>
  );
}

export function Programs() {
  const s = useStore();
  const me = useProfile();
  const now = s.programs[me.id];
  const saved = s.saved.filter((p) => p.profileId === me.id);
  const card = (t: Template) => <a key={t.id} href={`#program-${t.id}`}><b>{t.name}</b><span>{line(t)}</span></a>;
  return (
    <>
      <Band tone="strength" title="Programs" back="#strength"><p>{now ? `${me.name} is on ${now.name ?? 'a program from your trainer'}.` : 'Pick a program to follow, or add your own.'}</p></Band>
      <main>
        <a className="button primary" href="#program-add">Add a program</a>
        {!PREVIEW && <Unlock />}
        {s.templates.length > 0 && <section><h2>Your programs</h2><nav className="list" aria-label="Added programs">{s.templates.map(card)}</nav></section>}
        <section>
          <h2>Public programs and known methods</h2>
          <p>Written in our own words from published sources, and fitted to your equipment.</p>
          <nav className="list" aria-label="Public programs">{BUILT_IN.map(card)}</nav>
        </section>
        {saved.length > 0 && (
          <section>
            <h2>Programs you used before</h2>
            {saved.map((p) => (
              <article key={p.id} className="saved">
                <p><b>{p.name ?? 'Program from your trainer'}</b><br /><small>{and(p.days.map((d) => d.name))}. Made on {fmtDate(p.createdAt)}.</small></p>
                <div className="actions tight">
                  <button onClick={() => { update((x) => { const { profileId: _, ...program } = p; return useProgramFor(x, me.id, program); }); location.hash = '#strength'; }}>Use it again</button>
                  <ConfirmButton ask="Tap to delete it" onConfirm={() => update((x) => ({ saved: x.saved.filter((o) => o.id !== p.id) }))}>Delete</ConfirmButton>
                </div>
              </article>
            ))}
          </section>
        )}
      </main>
    </>
  );
}

export function ProgramDetail({ id }: { id: string }) {
  const s = useStore();
  const me = useProfile();
  const t = templateById(s, id);
  if (!t) return <><Band tone="strength" title="Program not found" back="#programs" /><main /></>;
  const owned = ownedSet(s);
  const builtIn = PUBLISHED.find((p) => p.id === id);
  const days = t.days.map((d) => ({ name: d.name, ...fitItems(d.items, owned, me.level) }));
  const swapped = days.reduce((n, d) => n + d.swapped, 0);
  const missing = [...new Set(days.flatMap((d) => d.missing))];
  const using = s.programs[me.id]?.from === t.id;
  const use = () => { update((x) => useProgramFor(x, me.id, programFrom(t, ownedSet(x), me.level))); location.hash = '#strength'; };
  return (
    <>
      <Band tone="strength" title={t.name} back="#programs">{t.about && <p>{t.about}</p>}<p>{line(t)}</p></Band>
      <main>
        {using ? <p className="note">You are on this program now. <a href="#strength">Go to your next workout</a></p>
          : <div className="stack"><button className="primary" onClick={use}>Use this program</button>{s.programs[me.id] && <p className="small">The program you have now moves to your saved programs. Logged workouts and weights stay.</p>}</div>}
        {t.days.length > me.days && <p className="small">{roundsNote({ days: programFrom(t, owned, me.level).days }, me)}</p>}
        {swapped > 0 && <p className="note">{swapped} exercise{swapped === 1 ? ' uses' : 's use'} a swap for the equipment on your list. You can change any of them under Edit program.</p>}
        {missing.length > 0 && <p className="note">Left out, because nothing here comes close: {and(missing)}.</p>}
        {t.notes && t.notes.length > 0 && <section><h2>Good to know</h2><ul>{t.notes.map((n) => <li key={n}>{n}</li>)}</ul></section>}
        {days.map((d, n) => (
          <section key={n}>
            <h2 className="row"><span>{d.name}</span>{!s.drafts[me.id] && d.items.length > 0 && <button className="link" onClick={() => { update((x) => ({ drafts: { ...x.drafts, [me.id]: startSession(x, me.id, d, dayPlan(x, me.id).ease, !t.light && lightStatus(x, me.id).now) } })); location.hash = '#workout'; }}>Do once</button>}</h2>
            <p className="small">About {minutesFor(d.items)} minutes, by our own estimate.</p>
            <ItemList items={d.items} />
          </section>
        ))}
        {builtIn && <p className="small">Source: {builtIn.sources.map((x, i) => <span key={x.url}>{i > 0 && ', '}<Cite s={x} /></span>)}</p>}
        {!builtIn && (t.author || t.url) && <p className="small">Source: {t.url ? <a href={t.url} target="_blank" rel="noreferrer">{t.author ? `${t.author}, ${t.name}` : t.name}</a> : t.author}. Kept on this phone for your own use.</p>}
        {!builtIn && <ConfirmButton ask="Tap again to delete it from this phone" onConfirm={() => { update((x) => ({ templates: x.templates.filter((o) => o.id !== t.id) })); location.hash = '#programs'; }}>Delete this program</ConfirmButton>}
      </main>
    </>
  );
}

/** Files that Android's share menu handed over, passed on by the screenshot screen. */
let handed: File[] = [];
export const handOver = (files: File[]) => { handed = files; location.hash = '#program-add'; };

interface Row { name: string; pick: string; item: Omit<TemplateItem, 'name' | 'picks'>; guess?: boolean; close?: boolean }

export function ProgramAdd() {
  const s = useStore();
  const me = useProfile();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [added, setAdded] = useState<Template[]>([]);
  const [days, setDays] = useState<{ name: string; rows: Row[] }[] | null>(null);
  const [weeks, setWeeks] = useState(0);
  const [name, setName] = useState('');
  const [author, setAuthor] = useState('');
  const [url, setUrl] = useState('');
  const owned = ownedSet(s);
  const options = allExercises().sort((a, b) => a.name.localeCompare(b.name));

  const rowsFor = (d: ReadDay): Row[] => {
    const taken = new Set<string>();
    return d.items.map(({ name: called, exerciseId, guess, ...item }) => {
      const pick = exerciseId ? fitTo(exerciseId, owned, me.level, taken) ?? '' : '';
      if (pick) taken.add(pick);
      return { name: called, pick, item, guess, close: !!exerciseId && pick !== exerciseId };
    });
  };
  const read = (from = text) => {
    const found = readProgram(from);
    setError(found.days.length ? '' : 'I found no exercises in this text. Put each exercise on its own line, such as "Goblet squat 3 x 10".');
    setDays(found.days.length ? found.days.map((d) => ({ name: d.name, rows: rowsFor(d) })) : null);
    setWeeks(found.weeks);
  };
  const open = async (files: File[]) => {
    setError(''); setAdded([]); setDays(null);
    if (!files.length) return;
    if (files.some((f) => f.size > 40e6)) return setError('That file is too big.');
    const parts: string[] = [];
    setBusy(0);
    try {
      for (const [n, f] of files.slice(0, 8).entries()) {
        const step = (x: number) => setBusy((n + x) / Math.min(8, files.length));
        const pdf = f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
        if (PREVIEW && (pdf || f.type.startsWith('image/'))) throw new Error('preview');
        if (pdf) { if (!PREVIEW) parts.push(await (await import('../logic/pdf')).readPdf(f, step)); } else if (f.type.startsWith('image/')) parts.push(bestText(await readPicture(f, step, true)));
        else {
          const raw = await f.text();
          const list = readProgramFile(raw);
          if (list) { update((x) => addTemplates(x, list)); setAdded((a) => [...a, ...list]); } else if (/^\s*[{[]/.test(raw)) setError('That file has no programs in it. A backup of your records goes in under Profiles.');
          else parts.push(raw.slice(0, 60000));
        }
      }
      const all = parts.join('\n').trim();
      if (all) { setText(all); read(all); } else if (parts.length) setError('No text found in that file.');
    } catch (e) {
      setError((e as Error).message === 'preview' ? 'Reading pictures and PDFs works in the installed app, not in this preview.'
        : navigator.onLine ? 'That file could not be read. Try a screenshot of the page, or paste the text.' : 'The first time, reading a picture or PDF needs internet to fetch the reader. After that it works offline.');
    }
    setBusy(null);
  };
  useEffect(() => { const f = handed; handed = []; if (f.length) void open(f); }, []);

  const patch = (d: number, r: number, p: Partial<Row>) => setDays((all) => all!.map((x, i) => (i === d ? { ...x, rows: x.rows.map((y, j) => (j === r ? { ...y, ...p } : y)) } : x)));
  const save = () => {
    const template: Template = {
      id: `own-${uid()}`, name: name.trim() || 'My program', ...(author.trim() ? { author: author.trim() } : {}), ...(/^https:\/\//.test(url.trim()) ? { url: url.trim() } : {}), ...(weeks > 1 ? { weeks } : {}),
      days: days!.map((d) => ({ name: d.name, items: d.rows.filter((r) => r.pick).map((r) => ({ ...r.item, name: r.name, picks: [r.pick] })) })).filter((d) => d.items.length),
    };
    update((x) => addTemplates(x, [template]));
    location.hash = `#program-${template.id}`;
  };
  const all = days?.flatMap((d) => d.rows) ?? [];
  const none = all.filter((r) => !r.pick).length;
  return (
    <>
      <Band tone="strength" title="Add a program" back="#programs"><p>Paste a program, or open a screenshot, PDF or program file. It is read on this phone and stays here.</p></Band>
      <main>
        <section>
          <div className="stack">
            <label className="button primary pick">Choose a PDF, screenshots or program file<input type="file" multiple onChange={(e) => { void open([...e.target.files ?? []]); e.target.value = ''; }} /></label>
            <label className="field"><span>Or paste the text here</span><textarea rows={days ? 5 : 9} value={text} placeholder={'Day 1\nGoblet squat 3 x 10\nDumbbell row 3 x 8-12'} onChange={(e) => setText(e.target.value)} /></label>
            <button disabled={!text.trim() || busy !== null} onClick={() => read()}>{days ? 'Read the text again' : 'Read this program'}</button>
          </div>
          {busy !== null && <p className="gap" role="status">Reading, {Math.round(busy * 100)}%.</p>}
          {error && <p className="note gap" role="alert">{error}</p>}
        </section>
        {added.length > 0 && (
          <section role="status">
            <h2>{added.length} program{added.length === 1 ? '' : 's'} added</h2>
            <p>They are on this phone for everyone who uses it. Open one to see it with your equipment, then choose "Use this program".</p>
            <nav className="list" aria-label="Programs just added">{added.map((t) => <a key={t.id} href={`#program-${t.id}`}><b>{t.name}</b><span>{line(t)}</span></a>)}</nav>
          </section>
        )}
        {days && (
          <section>
            <h2>Check what I read</h2>
            <p>{all.length} exercises on {days.length} day{days.length === 1 ? '' : 's'}. Compare them with the original, because reading can go wrong. {weeks > 1 && 'This program changes by week. Only the first week was read.'}</p>
            {none > 0 && <p className="note">{none} exercise{none === 1 ? ' has' : 's have'} no match yet. Pick one, or leave {none === 1 ? 'it' : 'them'} out.</p>}
            {days.map((d, n) => (
              <section key={n} className="edit-day">
                <label className="field"><span className="sr">Day name</span><span className="input"><input value={d.name} maxLength={60} onChange={(e) => setDays(days.map((x, i) => (i === n ? { ...x, name: e.target.value } : x)))} /></span></label>
                {d.rows.map((r, m) => {
                  const e = exerciseById.get(r.pick);
                  const timed = e?.load === 'time';
                  return (
                    <article key={m}>
                      <h3>{r.name}</h3>
                      <label className="field"><span className="sr">Exercise for {r.name}</span><select value={r.pick} onChange={(ev) => patch(n, m, { pick: ev.target.value, close: false })}><option value="">Leave out</option>{options.map((o) => <option key={o.id} value={o.id} disabled={o.id !== r.pick && d.rows.some((x) => x.pick === o.id)}>{o.name}</option>)}</select></label>
                      {r.close && <p className="small">The closest you can do with your equipment.</p>}
                      {r.item.scheme ? <p>{doseWords({ ...r.item, exerciseId: r.pick })}. <button className="link" onClick={() => patch(n, m, { item: { ...r.item, scheme: undefined } })}>Use a rep range instead</button></p> : (
                        <div className="three gap">
                          <NumField whole label="Sets" max={10} value={r.item.sets} onChange={(v) => v && patch(n, m, { item: { ...r.item, sets: v } })} />
                          <NumField whole label={timed ? 'From (s)' : 'Reps from'} max={600} value={r.item.min} onChange={(v) => v && patch(n, m, { item: { ...r.item, min: v, max: Math.max(v, r.item.max) } })} />
                          <NumField whole label="To" max={600} value={r.item.max} onChange={(v) => v && patch(n, m, { item: { ...r.item, max: v, min: Math.min(v, r.item.min) } })} />
                        </div>
                      )}
                      {r.guess && <p className="small">The text gave no clear sets or reps here, so check these.</p>}
                      <button className="link" onClick={() => setDays(days.map((x, i) => (i === n ? { ...x, rows: x.rows.filter((_, j) => j !== m) } : x)))}>Remove</button>
                    </article>
                  );
                })}
              </section>
            ))}
            <div className="stack gap">
              <label className="field"><span>Name</span><span className="input"><input value={name} maxLength={80} placeholder="My program" onChange={(e) => setName(e.target.value)} /></span></label>
              <label className="field"><span>Who made it (optional)</span><span className="input"><input value={author} maxLength={80} onChange={(e) => setAuthor(e.target.value)} /></span></label>
              <label className="field"><span>Link (optional)</span><span className="input"><input inputMode="url" value={url} maxLength={300} placeholder="https://" onChange={(e) => setUrl(e.target.value)} /></span></label>
              <button className="primary" disabled={!all.some((r) => r.pick)} onClick={save}>Save this program</button>
            </div>
          </section>
        )}
      </main>
    </>
  );
}
