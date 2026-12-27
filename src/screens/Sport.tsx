import { useState } from 'react';
import { SOURCES } from '../data/benchmarks';
import { GOLF_MODES, PAINS, SPORT_WHY, STATS, WARMUPS } from '../data/sports';
import { TEST_KINDS, TESTS } from '../data/tests';
import { ZONE_IDS, ZONES } from '../data/zones';
import { fitFor, weeklyLoad, zoneMinutes } from '../logic/coach';
import { FOCUS } from '../logic/goals';
import { heartRange, maxHeart } from '../logic/heart';
import { coming, dateKey, daysTo, poorCheck, sportsOf, testDueIn, todaysCheck } from '../logic/planner';
import { update, useProfile, useStore } from '../logic/store';
import { tidy } from '../logic/strength';
import { uid } from '../logic/trainer';
import type { Court, GolfMode, Mark, Sport, StatId, TestKind } from '../logic/types';
import { Band, Choice, ConfirmButton, EffortField, fmtDate, MultiChoice, NumField, PainField } from '../ui/kit';
import { LineChart } from '../ui/LineChart';
import { Player } from '../ui/Player';
import { Cite } from '../ui/Scale';

const list = (words: string[]) => new Intl.ListFormat('en').format(words);

/** A match or round in under a minute. Only the time is required. */
export function SportLog({ sport, from, onSaved }: { sport: Sport; /** Numbers read from a screenshot. */ from?: { at?: string; mins?: number; hr?: number; peakHr?: number; steps?: number }; onSaved?: () => void }) {
  const me = useProfile();
  const golf = sport === 'golf';
  const blank = { mins: golf ? 240 : 90, stats: {} as Partial<Record<StatId, number>> };
  const [d, set] = useState<{ mins?: number; stats: Partial<Record<StatId, number>>; effort?: number; hr?: number; peakHr?: number; steps?: number; mode?: GolfMode; handicap?: number; pain?: string; result?: Court['result'] }>(() => { const { at: _, ...read } = from ?? {}; return { ...blank, ...read, ...(from && !from.mins ? { mins: undefined } : {}), ...(golf && from?.steps ? { mode: 'walk' as const } : {}) }; });
  const [round, setRound] = useState(0);
  const [note, setNote] = useState('');
  const indoor = d.mode === 'indoor';
  const mixed = !!d.hr && !!d.peakHr && d.hr > d.peakHr;
  const heart = (
    <>
      <NumField whole label="Average heart rate" unit="bpm" max={230} value={d.hr} onChange={(hr) => set({ ...d, hr })} />
      <NumField whole label="Max heart rate" unit="bpm" max={230} value={d.peakHr} onChange={(peakHr) => set({ ...d, peakHr })} />
    </>
  );
  const steps = <NumField whole label="Total steps" max={99999} value={d.steps} onChange={(n) => set({ ...d, steps: n })} />;
  return (
    <section>
      <h2>Log {golf ? 'golf' : `a ${sport} match`}</h2>
      <form key={round} className="stack" onSubmit={(e) => {
        e.preventDefault();
        if (!d.mins || mixed) return;
        const { mins, ...rest } = d;
        update((x) => ({ courts: [...x.courts, { id: uid(), profileId: me.id, at: from?.at ?? new Date().toISOString(), sport, mins, ...rest }] }));
        if (onSaved) return onSaved();
        set(blank);
        setRound(round + 1);
        setNote(`Logged.${d.pain ? ' Rest the sore spot, and see a physiotherapist or doctor if it lasts.' : ''} You can see or delete it under Progress.`);
      }}>
        {golf && <Choice label="How did you play?" value={d.mode ?? ('' as GolfMode)} options={GOLF_MODES} onChange={(mode) => set({
          ...d, mode, steps: mode === 'walk' ? d.steps : undefined,
          // Course numbers don't fit an indoor session.
          ...(mode === 'indoor' ? { stats: {}, handicap: undefined } : {}),
          mins: mode === 'indoor' && d.mins === 240 ? 60 : mode !== 'indoor' && indoor && d.mins === 60 ? 240 : d.mins,
        })} />}
        <div className="two">
          <NumField whole label="Time played" unit="min" max={900} value={d.mins} onChange={(mins) => set({ ...d, mins })} />
          <EffortField label="Effort" value={d.effort} onChange={(effort) => set({ ...d, effort })} />
          {!golf && heart}
          {(!golf || d.mode === 'walk') && steps}
        </div>
        {mixed && <p className="note" role="status">The average heart rate is higher than the maximum. Check the two numbers.</p>}
        <details>
          <summary>Add {golf ? 'your numbers' : 'result and numbers'}</summary>
          <div className="stack">
            {!golf && <Choice label="Result" value={d.result ?? ('' as 'won')} options={[['won', 'Won'], ['lost', 'Lost']]} onChange={(result) => set({ ...d, result })} />}
            <div className="two">
              {golf && !indoor && <NumField label="Handicap now" max={54} value={d.handicap} onChange={(handicap) => set({ ...d, handicap })} />}
              {!indoor && STATS[sport].map((x) => <NumField key={x.id} whole label={x.name} unit={x.unit} max={x.max} value={d.stats[x.id]} onChange={(v) => set({ ...d, stats: { ...d.stats, [x.id]: v } })} />)}
              {golf && heart}
              <PainField options={PAINS} value={d.pain} onChange={(pain) => set({ ...d, pain })} />
            </div>
          </div>
        </details>
        <button disabled={!d.mins || mixed}>Log {indoor ? 'session' : golf ? 'round' : 'match'}</button>
      </form>
      {note && <p role="status">{note}</p>}
    </section>
  );
}

const MARKS: Record<'sleep' | 'energy' | 'legs', { label: string; words: [string, string, string] }> = {
  sleep: { label: 'Sleep', words: ['Poor', 'OK', 'Good'] },
  energy: { label: 'Energy', words: ['Low', 'OK', 'High'] },
  legs: { label: 'Muscles', words: ['Very sore', 'A bit sore', 'Fresh'] },
};

export function MorningCheck() {
  const s = useStore();
  const me = useProfile();
  const done = todaysCheck(s, me.id);
  const [open, setOpen] = useState(false);
  const [d, set] = useState<{ sleep?: Mark; energy?: Mark; legs?: Mark; pain?: string; sleepHours?: number; restingHr?: number }>({});
  if (done && !open)
    return <p className="note">{poorCheck(done) ? 'Morning check: take it easier today.' : 'Morning check: good to train as planned.'} <button className="link" onClick={() => { set(done); setOpen(true); }}>Change</button></p>;
  if (!open) return <button className="spaced-below" onClick={() => setOpen(true)}>Morning check, 20 seconds</button>;
  const ready = d.sleep && d.energy && d.legs;
  return (
    <section>
      <h2>Morning check</h2>
      <form className="stack" onSubmit={(e) => {
        e.preventDefault();
        if (!d.sleep || !d.energy || !d.legs) return;
        const check = { id: done?.id ?? uid(), profileId: me.id, at: done?.at ?? new Date().toISOString(), sleep: d.sleep, energy: d.energy, legs: d.legs, pain: d.pain, sleepHours: d.sleepHours, restingHr: d.restingHr };
        update((x) => ({ checks: [...x.checks.filter((c) => c.id !== check.id), check] }));
        setOpen(false);
      }}>
        {(Object.keys(MARKS) as (keyof typeof MARKS)[]).map((k) => (
          <Choice key={k} label={MARKS[k].label} value={d[k] ?? (0 as Mark)} options={MARKS[k].words.map((w, i) => [(i + 1) as Mark, w])} onChange={(v) => set({ ...d, [k]: v })} />
        ))}
        <PainField options={PAINS} value={d.pain} onChange={(pain) => set({ ...d, pain })} />
        <details open={!!(d.sleepHours || d.restingHr)}><summary>Add numbers from your watch</summary>
          <div className="two">
            <NumField label="Sleep" unit="hours" max={16} value={d.sleepHours} onChange={(sleepHours) => set({ ...d, sleepHours })} />
            <NumField whole label="Resting heart rate" unit="bpm" max={150} value={d.restingHr} onChange={(restingHr) => set({ ...d, restingHr })} />
          </div>
        </details>
        <button className="primary" disabled={!ready}>Save check</button>
      </form>
    </section>
  );
}

const WEEKDAYS: [string, string][] = [['1', 'Mon'], ['2', 'Tue'], ['3', 'Wed'], ['4', 'Thu'], ['5', 'Fri'], ['6', 'Sat'], ['0', 'Sun']];
const when = (n: number) => (n === 0 ? 'today' : n === 1 ? 'tomorrow' : n < 14 ? `in ${n} days` : `in ${Math.round(n / 7)} weeks`);

export function Matches() {
  const s = useStore();
  const me = useProfile();
  const sports = sportsOf(me);
  const [sport, setSport] = useState<Sport>(sports[0] ?? 'tennis');
  const [date, setDate] = useState('');
  const [big, setBig] = useState<'no' | 'yes'>('no');
  const mine = s.matches.filter((m) => m.profileId === me.id && daysTo(m.date) >= 0).sort((a, b) => a.date.localeCompare(b.date));
  const main = mine.find((m) => m.big);
  const next = coming(s, me.id, new Date(), 14)[0];
  const weeks = main ? daysTo(main.date) / 7 : 0;
  return (
    <>
      <Band tone="ink" title="Season planner" back="#today"><p>{next ? `Next: ${FOCUS[next.sport].name.toLowerCase()} ${when(next.in)}.` : 'Tell your trainer when you play, so hard sessions stay away from match days.'}</p></Band>
      <main>
        {main && (
          <section className="note">
            <b>Main event {when(daysTo(main.date))}</b>
            <p>{weeks > 1 ? `Keep building strength for now. Your trainer takes one set off each exercise in the last seven days${weeks > 2 ? `, from ${fmtDate(new Date(new Date(`${main.date}T12:00`).getTime() - 7 * 86400000).toISOString())}` : ''}.` : 'Ease-off week. One set less on each exercise, so you arrive fresh.'}</p>
          </section>
        )}
        {sports.length > 0 && <MultiChoice label={`Days you usually play${sports.length > 1 ? '' : ` ${sports[0]}`}`} values={(me.playDays ?? []).map(String)} options={WEEKDAYS}
          onChange={(v) => update((x) => ({ profiles: x.profiles.map((p) => (p.id === me.id ? { ...p, playDays: v.map(Number) } : p)) }))} />}
        <section>
          <h2>Add a match or event</h2>
          <form className="stack" onSubmit={(e) => {
            e.preventDefault();
            if (!date) return;
            update((x) => ({ matches: [...x.matches, { id: uid(), profileId: me.id, date, sport, big: big === 'yes' }] }));
            setDate('');
          }}>
            <Choice label="Sport" value={sport} onChange={setSport} options={[['tennis', 'Tennis'], ['padel', 'Padel'], ['golf', 'Golf']]} />
            <label className="field"><span>Date</span><span className="input"><input type="date" min={dateKey(new Date())} value={date} onChange={(e) => setDate(e.target.value)} /></span></label>
            <Choice label="How important is it?" value={big} onChange={setBig} options={[['no', 'Normal game'], ['yes', 'Main event']]} />
            <button className="primary" disabled={!date}>Add to planner</button>
          </form>
        </section>
        {mine.length > 0 && <section><h2>Coming up</h2>{mine.map((m) => <p className="row" key={m.id}><span>{FOCUS[m.sport].name}{m.big ? ', main event' : ''} <small>{fmtDate(`${m.date}T12:00`)}, {when(daysTo(m.date))}</small></span><ConfirmButton ask="Tap to delete" onConfirm={() => update((x) => ({ matches: x.matches.filter((o) => o.id !== m.id) }))}>Delete</ConfirmButton></p>)}</section>}
        <section>
          <h2>How your trainer uses this</h2>
          <ul>
            <li>No strength work or hard cardio the day before a match, so your last hard session is at least two days earlier.</li>
            <li>An easier day after a hard match.</li>
            <li>If you play so often that no free days are left, strength moves to the day before a normal game, with one set less.</li>
          </ul>
          <p className="small">These are coaching rules, not study results. They follow a pattern from published interviews: heavier work early in a tournament week, lighter work close to play. Sources: <Cite s={SOURCES.scheffler} />, <Cite s={SOURCES.coello} /></p>
        </section>
        {(sports.length ? sports : [sport]).map((x) => <p key={x}><a className="button" href={`#timer-warm-${x}`}>{FOCUS[x].name} warm-up</a></p>)}
      </main>
    </>
  );
}

export function WarmUp({ sport }: { sport: Sport }) {
  const me = useProfile();
  return <Player tone="strength" id={`${me.id}-warm-${sport}`} steps={WARMUPS[sport]} exit="#matches" endNote="You're warm. Go and play, or start your session." endLabel="Done" onDone={() => { location.hash = '#today'; }} />;
}

/** Why a sport session looks the way it does, with its sources. */
export function SportWhy({ sport }: { sport: Sport }) {
  return (
    <details>
      <summary>Why this work for {sport}</summary>
      <p>{SPORT_WHY[sport].text}</p>
      <p className="small">Our own suggestion for a home gym, inspired by these sources. It isn't any player's program. Stop two or three reps before failure. Sources: {SPORT_WHY[sport].sources.map((x, i) => <span key={x.url}>{i > 0 && ', '}<Cite s={x} /></span>)}</p>
    </details>
  );
}

function TestRow({ kind }: { kind: TestKind }) {
  const s = useStore();
  const me = useProfile();
  const [value, setValue] = useState<number>();
  const [round, setRound] = useState(0);
  const t = TESTS[kind];
  const past = s.tests.filter((x) => x.profileId === me.id && x.kind === kind).sort((a, b) => a.at.localeCompare(b.at));
  const last = past.at(-1);
  return (
    <section>
      <h2>{t.name}</h2>
      <p>{t.how}</p>
      <form key={round} className="inline" onSubmit={(e) => {
        e.preventDefault();
        if (!value) return;
        update((x) => ({ tests: [...x.tests, { id: uid(), profileId: me.id, at: new Date().toISOString(), kind, value }] }));
        setValue(undefined);
        setRound(round + 1);
      }}>
        <NumField label={last ? `Result (last ${tidy(last.value)})` : 'Result'} unit={t.unit} max={t.max} value={value} onChange={setValue} /><button disabled={!value}>Save</button>
      </form>
      {past.length > 1 && <LineChart title={`${t.name}${t.lowerIsBetter ? ', lower is better' : ''}`} unit={t.unit} points={past.map((x) => ({ at: x.at, value: x.value }))} />}
      {last && <p className="row"><span>{tidy(last.value)} {t.unit} <small>{fmtDate(last.at)}</small></span><ConfirmButton ask="Tap to delete" onConfirm={() => update((x) => ({ tests: x.tests.filter((o) => o.id !== last.id) }))}>Delete last</ConfirmButton></p>}
    </section>
  );
}

export function Tests() {
  const s = useStore();
  const me = useProfile();
  const sports = sportsOf(me);
  const due = testDueIn(s, me.id);
  return (
    <>
      <Band tone="progress" title="Test day" back="#progress"><p>{due === null ? 'Test yourself now, then again every six to eight weeks, to see if the training works.' : due === 0 ? 'Your tests are due again.' : `Next test day ${when(due)}.`}</p></Band>
      <main className="tone-body">
        <p>Warm up for ten minutes first, and pick a day when you feel fresh. Do the jump and shuttle before the push-ups and plank.</p>
        {TEST_KINDS.filter((k) => !TESTS[k].sport || sports.includes(TESTS[k].sport!)).map((k) => <TestRow key={k} kind={k} />)}
        <section><h2>Cycling power</h2><p>The 20-minute test sets your watt targets. Do it on another day.</p><a className="button" href="#timer-ride-ftp-test">Start the power test</a></section>
        <p className="small">The six-to-eight-week cycle is a coaching rule, not a study result.</p>
      </main>
    </>
  );
}

export function Zones() {
  const s = useStore();
  const me = useProfile();
  const max = maxHeart(me);
  const done = zoneMinutes(s, me.id);
  const fits = fitFor(s, me.id);
  const rides = { z2: 'endurance', z3: 'tempo', vo2: 'vo2-long' };
  return (
    <>
      <Band tone="run" title="Training zones" back="#run"><p>Mostly zone 2, with a little zone 3 and VO2 max work on top.</p></Band>
      <main>
        <section>
          <h2>Your maximum heart rate</h2>
          <NumField whole label="Measured maximum, if you know it" unit="bpm" max={230} value={me.maxHr} onChange={(v) => update((x) => ({ profiles: x.profiles.map((p) => (p.id === me.id ? { ...p, maxHr: v && v >= 100 ? v : undefined } : p)) }))} />
          {max ? <p className="figure-line"><b>{max.bpm}</b> bpm{max.measured ? ', measured' : ', estimated from your age'}</p> : <p className="note"><a href="#profiles">Add your age</a> or type a measured maximum to see your heart rate ranges.</p>}
          {max && !max.measured && <p className="small">Estimated as 208 minus 0.7 times your age. In one study of 99 people, single estimates could be about 20 beats too high or too low, so trust how it feels when the two disagree. Source: <Cite s={SOURCES.maxHr} /></p>}
        </section>
        {ZONE_IDS.map((id) => {
          const z = ZONES[id];
          const r = heartRange(me, id);
          const fit = fits.find((f) => f.zone === id)!;
          return (
            <section key={id}>
              <h2>{z.name}</h2>
              <table><tbody>
                <tr><th>Heart rate</th><td>{r ? `${r[0]} to ${r[1]} bpm` : `${Math.round(z.hr[0] * 100)} to ${Math.round(z.hr[1] * 100)}% of maximum`}</td></tr>
                <tr><th>Cycling power</th><td>{z.power} of FTP</td></tr>
                <tr><th>Feels like</th><td>{z.feel}</td></tr>
                {done[id] > 0 && <tr><th>This week</th><td>{Math.round(done[id])} minutes</td></tr>}
              </tbody></table>
              <p className="gap">{z.why} {z.how}{id === 'vo2' && <> Source: <Cite s={SOURCES.vo2} /></>}</p>
              <div className="actions"><a className="button" href={`#timer-fit-${fit.id}`}>Run it</a><a className="button" href={`#timer-ride-${rides[id]}`}>Ride it</a></div>
            </section>
          );
        })}
        <section>
          <h2>A simple week</h2>
          <p>Two zone 2 sessions and one harder one: zone 3 one week, VO2 max the next. After a hard run or ride from these sessions, your trainer suggests an easy one next. This is a coaching rule. A 2025 review found that zone 2 is not proven to be the best intensity, and that harder work matters most when you train only a few hours a week. Source: <Cite s={SOURCES.zone2Review} /></p>
        </section>
        <section>
          <h2>Which zones are these?</h2>
          <p>Heart rate uses the common five-zone system: zone 2 is 60 to 70% of maximum and zone 3 is 70 to 80%. VO2 max intervals sit in zone 5, at 90 to 95%. Cycling power uses a different seven-zone system based on FTP, where VO2 max is also zone 5. The two systems don't line up exactly.</p>
          <p>Your watch may number its zones differently. Go by the beats per minute shown here. The effort that counts as zone 2 also varies a lot between people, so use the talk test too.</p>
          <p className="small">Sources: <Cite s={SOURCES.hrZones} />, <Cite s={SOURCES.power} />, <Cite s={SOURCES.zone2} /></p>
        </section>
        <p className="small">If you have a heart condition, chest pain, take heart medicine, or haven't exercised for a long time, check with a doctor before hard intervals.</p>
      </main>
    </>
  );
}

export function LoadView() {
  const s = useStore();
  const me = useProfile();
  const weeks = weeklyLoad(s, me.id);
  const unrated = weeks.reduce((n, w) => n + w.unrated, 0);
  const now = weeks.at(-1);
  const checks = s.checks.filter((c) => c.profileId === me.id).sort((a, b) => a.at.localeCompare(b.at));
  const resting = checks.filter((c) => c.restingHr);
  const sleep = checks.filter((c) => c.sleepHours);
  return (
    <>
      {weeks.some((w) => w.load) ? (
        <>
          <p className="figure-line"><b>{now!.load.toLocaleString()}</b> training load this week</p>
          <LineChart title="Training load per week" unit="load" points={weeks.map((w) => ({ at: w.at, value: w.load, note: 'week starting' }))} />
        </>
      ) : <p className="note">Rate the effort when you save a workout, run, ride or match. Your weekly training load then shows here.</p>}
      {unrated > 0 && <p>{unrated} session{unrated > 1 ? 's have' : ' has'} no effort rating or time, so {unrated > 1 ? 'they are' : 'it is'} not counted.</p>}
      <p className="small">Load is minutes times effort from 0 to 10, added up over all activities. A 90-minute match rated 6 scores 540. Use it to compare your own weeks, not to compare people. Source: <Cite s={SOURCES.load} /></p>
      {resting.length > 0 && <LineChart title="Resting heart rate" unit="bpm" points={resting.map((c) => ({ at: c.at, value: c.restingHr! }))} />}
      {sleep.length > 0 && <LineChart title="Sleep" unit="hours" points={sleep.map((c) => ({ at: c.at, value: c.sleepHours! }))} />}
      {checks.length > 0 && <section><h2>Morning checks</h2>{checks.slice(-7).reverse().map((c) => <p className="row" key={c.id}><span>{list((Object.keys(MARKS) as (keyof typeof MARKS)[]).map((k) => `${MARKS[k].label.toLowerCase()} ${MARKS[k].words[c[k] - 1].toLowerCase()}`))}{c.pain ? `, pain: ${c.pain.toLowerCase()}` : ''} <small>{fmtDate(c.at)}</small></span></p>)}</section>}
    </>
  );
}
