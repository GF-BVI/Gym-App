import { useState } from 'react';
import { SOURCES } from '../data/benchmarks';
import { GOLF_MODES, PAINS, ROUTINES, SPORT_WHY, STATS, WARMUPS } from '../data/sports';
import { TEST_KINDS, TESTS } from '../data/tests';
import { ZONE_IDS, ZONES } from '../data/zones';
import { fitFor, weeklyLoad, zoneMinutes, raceWay } from '../logic/coach';
import { longWeeks } from '../logic/season';
import { FOCUS } from '../logic/goals';
import { heartRange, maxHeart } from '../logic/heart';
import { coming, dateKey, daysTo, poorCheck, sportsOf, testDueIn, todaysCheck } from '../logic/planner';
import { update, useProfile, useStore } from '../logic/store';
import { settle } from '../logic/timers';
import { tidy } from '../logic/strength';
import { uid } from '../logic/trainer';
import { forecast, isRace, phases, PHASES, planFit } from '../logic/events';
import { loadCheck } from '../logic/review';
import { LoadWarning } from './Review';
import type { Court, EventSport, GolfMode, Mark, MatchDay, Sport, StatId, TestKind } from '../logic/types';
import { Band, Choice, ConfirmButton, EffortField, fmtDate, fmtTime, MultiChoice, NumField, PainField } from '../ui/kit';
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
  const [sport, setSportOnly] = useState<EventSport>(() => sports[0] ?? (me.focus.includes('cycling') && !me.focus.includes('running') ? 'cycling' : 'running'));
  const [date, setDate] = useState('');
  const [big, setBig] = useState<'no' | 'yes'>(isRace(sport) ? 'yes' : 'no');
  const [name, setName] = useState('');
  const [km, setKm] = useState<number>();
  const race = isRace(sport);
  const setSport = (x: EventSport) => { setSportOnly(x); setBig(isRace(x) ? 'yes' : 'no'); };
  const title = (m: MatchDay) => m.name || `${FOCUS[m.sport].name}${isRace(m.sport) ? (m.km ? ` ${tidy(m.km)} km` : ' event') : ''}`;
  const mine = s.matches.filter((m) => m.profileId === me.id && daysTo(m.date) >= 0).sort((a, b) => a.date.localeCompare(b.date));
  const main = mine.find((m) => m.big);
  const next = coming(s, me.id, new Date(), 14)[0];
  const weeks = main ? daysTo(main.date) / 7 : 0;
  const plays = sports.length > 0 || mine.some((m) => !isRace(m.sport));
  return (
    <>
      <Band tone="ink" title="Season planner" back="#today"><p>{next ? `Next: ${FOCUS[next.sport].name.toLowerCase()} ${when(next.in)}.` : 'Add your races and matches, so that your training leads up to them.'}</p></Band>
      <main>
        {main && isRace(main.sport) && <RaceCard m={main} title={title(main)} />}
        {main && !isRace(main.sport) && (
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
            update((x) => ({ matches: [...x.matches, { id: uid(), profileId: me.id, date, sport, big: big === 'yes', ...(race && name.trim() ? { name: name.trim() } : {}), ...(race && km ? { km } : {}) }] }));
            setDate('');
            setName('');
            setKm(undefined);
          }}>
            <Choice label="Sport" value={sport} onChange={setSport} options={[['tennis', 'Tennis'], ['padel', 'Padel'], ['golf', 'Golf'], ['running', 'Running'], ['cycling', 'Cycling']]} />
            {race && <div className="two"><label className="field"><span>Name (optional)</span><span className="input"><input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} /></span></label><NumField label="Distance" unit="km" max={400} value={km} onChange={setKm} /></div>}
            <label className="field"><span>Date</span><span className="input"><input type="date" min={dateKey(new Date())} value={date} onChange={(e) => setDate(e.target.value)} /></span></label>
            <Choice label="How important is it?" value={big} onChange={setBig} options={[['no', race ? 'Just for training' : 'Normal game'], ['yes', 'Main event']]} />
            <button className="primary" disabled={!date}>Add to planner</button>
          </form>
        </section>
        {mine.length > 0 && <section><h2>Coming up</h2>{mine.map((m) => <p className="row" key={m.id}><span>{title(m)}{m.big ? ', main event' : ''} <small>{fmtDate(`${m.date}T12:00`)}, {when(daysTo(m.date))}</small></span><ConfirmButton ask="Tap to delete" onConfirm={() => update((x) => ({ matches: x.matches.filter((o) => o.id !== m.id) }))}>Delete</ConfirmButton></p>)}</section>}
        <section>
          <h2>How your trainer uses this</h2>
          <ul>
            <li>Before a main run or ride event, runs and rides get about half as long: for one week, or two when you run more than 10 km or ride more than 60 km. They keep their usual speed until the last two days, which are easy and without strength work. Strength loses one set per exercise. A review of studies with competitive athletes found that two weeks with 41 to 60% less training worked best. The one-week version is our own rule for short events. <Cite s={SOURCES.taper} /></li>
            <li>On the way to a main run or ride event, each week gets one long session, at most one harder one, and easy ones around them. Every fourth week they are lighter. A running or cycling plan you chose comes first.</li>
            <li>Three easy days after a main run or ride event.</li>
            <li>No strength work or hard cardio the day before a match, so your last hard session is at least two days earlier.</li>
            <li>An easier day after a hard match.</li>
            <li>If you play so often that no free days are left, strength moves to the day before a normal game, with one set less.</li>
          </ul>
          <p className="small">The rules for matches are coaching rules, not study results. They follow a pattern from published interviews: heavier work early in a tournament week, lighter work close to play. Sources: <Cite s={SOURCES.scheffler} />, <Cite s={SOURCES.coello} /></p>
        </section>
        {plays && (sports.length ? sports : SPORTS.filter((x) => mine.some((m) => m.sport === x))).map((x) => <p key={x}><a className="button" href={`#timer-warm-${x}`}>{FOCUS[x].name} warm-up</a></p>)}
      </main>
    </>
  );
}

const SPORTS: Sport[] = ['tennis', 'padel', 'golf'];

/** The way to a run or ride event: phases, the plan and a rough finish time. */
function RaceCard({ m, title }: { m: MatchDay; title: string }) {
  const s = useStore();
  const me = useProfile();
  const left = daysTo(m.date);
  const list = phases(m, left);
  const now = list[0];
  const on = (daysBefore: number) => fmtDate(new Date(new Date(`${m.date}T12:00`).getTime() - daysBefore * 86400000).toISOString());
  const fit = m.sport === 'running' ? planFit(s, me.id, left) : null;
  const run = m.sport === 'running';
  const way = left > 0 && !fit ? raceWay(s, me.id) : null;
  const week = way?.w.race.id === m.id ? way.w : null;
  const ahead = week ? longWeeks(s, me.id, m) : [];
  const size = (n: number) => (run ? `${tidy(n)} km` : `${n} min`);
  const longest = Math.max(0, ...ahead.map((x) => x.size));
  const short = run ? !!m.km && m.km > 10 && longest < m.km * 0.6 : !!m.km && longest < (m.km / 25) * 60 * 0.5;
  const time = m.sport === 'running' ? forecast(s, me.id, m.km) : null;
  return (
    <section className="note">
      <h2>{title} {when(left)}</h2>
      {left > 0 && <p><b>Now: {PHASES[now.id].name}.</b> {PHASES[now.id].text}</p>}
      {left > 0 && <table><thead><tr><th>Phase</th><th>From</th><th>Until</th></tr></thead><tbody>{list.map((p, i) => <tr key={p.id} aria-current={i === 0 ? 'step' : undefined}><td>{PHASES[p.id].name}</td><td>{i === 0 ? 'Now' : on(p.from)}</td><td>{on(p.to)}</td></tr>)}</tbody></table>}
      {time && <p className="gap">{time.old ? 'From an older result, so only a rough guide' : "On today's form"}: about <b>{fmtTime(time.secs)}</b> for {tidy(m.km!)} km, estimated from {time.from === 'test' ? 'your 12-minute test' : time.old ? 'an older 5 km' : 'your best 5 km of the last three months'}.{time.easy ? ' Your recent runs were easy ones, so you are probably faster than this.' : time.old ? ' Easy runs since then don\'t count against you.' : ''} Source: <Cite s={SOURCES.raceTimes} /></p>}
      {m.sport === 'running' && left > 0 && (fit
        ? <p className="gap">{fit.name} has {fit.left} run{fit.left === 1 ? '' : 's'} left. {fit.aWeek > 4 ? `That would take ${fit.aWeek} runs a week, which is too many. Don't rush it: pick the long runs, or a shorter plan.` : `${fit.aWeek} run${fit.aWeek === 1 ? '' : 's'} a week gets you there in time.`}</p>
        : null)}
      {week && (
        <>
          <h3>This week{week.light ? ', a lighter one' : ''}</h3>
          <ul>
            {week.long !== null && <li>{run ? 'Long run' : 'Long ride'}: <b>{size(week.long)}</b>{week.longDone ? ', done' : ', at the weekend or as your last session'}</li>}
            <li>Harder sessions: {week.hard ? `${week.hard}${week.hardDone >= week.hard ? ', done' : ''}` : 'none'}</li>
            <li>{run ? 'All other runs' : 'All other rides'} easy</li>
          </ul>
          {short && week.phase !== 'taper' && <p><b>Your long {run ? 'run' : 'ride'} gets to about {size(longest)} in the time left, which is short for {tidy(m.km!)} km.</b> Plan walk breaks or an easier pace on the day, or choose a shorter or later event.</p>}
          {ahead.length > 1 && week.phase !== 'taper' && (
            <details>
              <summary>The long {run ? 'runs' : 'rides'} ahead</summary>
              <table><thead><tr><th>Week of</th><th>Long {run ? 'run' : 'ride'}</th></tr></thead><tbody>{ahead.map((x) => <tr key={x.monday.getTime()}><td>{fmtDate(x.monday.toISOString())}</td><td>{size(x.size)}{x.light ? ', lighter week' : ''}</td></tr>)}</tbody></table>
              <p className="small">Worked out again every week from what you really do. {run ? 'Each is at most 10% longer than your longest run of the 30 days before' : 'Each is at most 15% longer than your longest ride of the 30 days before'}, and none is planned over three hours. The peak lengths and every fourth week lighter are our own rules.{run && <> A study of recreational runners linked bigger jumps to more injuries. Source: <Cite s={SOURCES.longRun} /></>}</p>
            </details>
          )}
          {run && <p>Your trainer suggests these sessions on Today. <a href="#run">Choose a running plan</a> if you want a fixed one instead.</p>}
        </>
      )}
      <p className="small">The dates of the phases are our own rule.</p>
    </section>
  );
}

export function WarmUp({ sport }: { sport: Sport }) {
  const me = useProfile();
  return <Player tone="strength" id={`${me.id}-warm-${sport}`} steps={WARMUPS[sport]} exit="#matches" endNote="You're warm. Go and play, or start your session." endLabel="Done" onDone={() => { settle(`${me.id}-warm-${sport}`); location.hash = '#today'; }} />;
}

/** A guided warm-up or mobility routine. It isn't logged as training. */
export function Routine({ id }: { id: string }) {
  const me = useProfile();
  const timer = `${me.id}-warm-${id}`;
  const to = id === 'lift' ? '#strength' : '#today';
  return <Player tone="strength" id={timer} steps={ROUTINES[id].steps} exit={to} intro={<p className="target"><small>{ROUTINES[id].text} Move gently, and never into pain.</small></p>} endNote={id === 'lift' ? "You're warm. Start with the lighter sets." : 'Done. Do this two or three times a week.'} endLabel="Done" onDone={() => { settle(timer); location.hash = to; }} />;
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
          <LoadWarning check={loadCheck(s, me.id)} />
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
