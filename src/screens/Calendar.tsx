import { useState } from 'react';
import { SOURCES } from '../data/benchmarks';
import { planById, planFor } from '../data/running';
import { courtDetails } from '../data/sports';
import { dropDay, endBefore, eventName, eventsBetween, momentOf, resultsFor, unplanned, waiting, type CalendarEvent, type Result } from '../logic/calendar';
import { raceWay } from '../logic/coach';
import { dateKey, dayStart, daysTo, firstOn, plusDays, when } from '../logic/dates';
import { forecast, isRace, phases, PHASES, planFit } from '../logic/events';
import { FOCUS } from '../logic/goals';
import { sportsOf } from '../logic/planner';
import { choosePlan, longestLately } from '../logic/runplan';
import { longWeeks } from '../logic/season';
import { update, useProfile, useStore } from '../logic/store';
import { tidy } from '../logic/strength';
import { uid } from '../logic/trainer';
import type { EventSport, MatchDay, Sport } from '../logic/types';
import { Band, Choice, ConfirmButton, EffortField, fmtDate, fmtTime, MultiChoice, NumField } from '../ui/kit';
import { Cite } from '../ui/Scale';
import { RunForm } from './Run';
import { SportLog } from './Sport';

const WEEKDAYS: [string, string][] = [['1', 'Mon'], ['2', 'Tue'], ['3', 'Wed'], ['4', 'Thu'], ['5', 'Fri'], ['6', 'Sat'], ['0', 'Sun']];
const SPORTS: Sport[] = ['tennis', 'padel', 'golf'];
const longDay = (date: string) => dayStart(date).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
const weekday = (date: string) => dayStart(date).toLocaleDateString(undefined, { weekday: 'long' });
const pace = (secs: number, km: number) => `${fmtTime(secs / km)} per km`;

/** Fits a cell of the month. */
const short = (m: Pick<MatchDay, 'sport' | 'km'>) => (m.sport === 'running' ? (m.km ? `${tidy(m.km)} km` : 'Race') : m.sport === 'cycling' ? 'Ride' : FOCUS[m.sport].name);

/** A target time beside the time that today's form points to. */
function Target({ m, forecast: now }: { m: Pick<MatchDay, 'km' | 'target' | 'date'>; forecast?: number }) {
  const gap = now === undefined ? 0 : Math.round(now - m.target!);
  return (
    <>Your target: <b>{fmtTime(m.target!)}</b>, {pace(m.target!, m.km!)}.{now !== undefined && (gap > 0
      ? ` That is ${fmtTime(gap)} faster than the estimate above.${daysTo(m.date) > 7 ? ' Train at the paces your trainer gives you, which follow your form today, and check again closer to the race.' : ''}`
      : ' The estimate above is already that fast or faster.')}</>
  );
}

/** What was logged for an event, in words. */
function resultWords(r: Result, e?: Pick<MatchDay, 'target'>): string {
  if (r.kind === 'court') return [r.log.result === 'won' ? 'Won' : r.log.result === 'lost' ? 'Lost' : 'Played', `${r.log.mins} min`, ...courtDetails({ ...r.log, result: undefined })].join(', ');
  if (r.kind === 'ride') return [fmtTime(r.log.secs), r.log.avgWatts && `${r.log.avgWatts} W`].filter(Boolean).join(', ');
  const gap = e?.target ? Math.round(r.log.secs - e.target) : undefined;
  return [`${r.log.km ? `${tidy(r.log.km)} km in ` : ''}${fmtTime(r.log.secs)}`, gap !== undefined && (gap <= 0 ? `${gap ? `${fmtTime(-gap)} under` : 'exactly on'} your target` : `${fmtTime(gap)} over your target`)].filter(Boolean).join(', ');
}
const resultLink = (r: Result) => (r.kind === 'court' ? `#played-${r.log.id}` : r.kind === 'run' ? `#run-${r.log.id}` : `#ridden-${r.log.id}`);

/** A weekly event is listed once, on its next day. */
const onceEach = (list: CalendarEvent[]) => list.filter((e, i) => list.findIndex((o) => o.id === e.id) === i);

/** The next events and any result still to log, for the first screen. */
export function NextEvents() {
  const s = useStore();
  const me = useProfile();
  const today = dateKey(new Date());
  const open = waiting(s, me.id)[0];
  const soon = onceEach(eventsBetween(s, me.id, today, plusDays(today, 13))).slice(0, 3);
  const main = soon.some((e) => e.big) ? undefined : s.matches.filter((m) => m.profileId === me.id && m.big && m.date > plusDays(today, 13)).sort((a, b) => a.date.localeCompare(b.date))[0];
  return (
    <section>
      <h2>My sporting calendar</h2>
      {open && <p className="note">How did it go? {eventName(open)}, {when(daysTo(open.date))}. <a href={`#matches-${open.date}`}>Log the result</a></p>}
      {[...soon, ...(main ? [main] : [])].map((e) => <a key={'key' in e ? String(e.key) : e.id} className="event" href={`#matches-${e.date}`}><i className={`tag ${e.sport}`}>{short(e)}</i><span><b>{eventName(e)}</b><small>{fmtDate(`${e.date}T12:00`)}{e.time ? `, ${e.time}` : ''}</small></span><small>{when(daysTo(e.date))}</small></a>)}
      <p className="gap"><a className="button" href="#matches">{soon.length || main ? 'Open my calendar' : 'Add a race or match'}</a></p>
    </section>
  );
}

const monthOf = (date: string) => date.slice(0, 7);
const moveMonth = (month: string, n: number) => { const [y, m] = month.split('-').map(Number); return dateKey(new Date(y, m - 1 + n, 1)).slice(0, 7); };

export function Calendar({ day: asked }: { day?: string }) {
  const s = useStore();
  const me = useProfile();
  const today = dateKey(new Date());
  const [day, setDay] = useState(asked ?? today);
  const [month, setMonth] = useState(monthOf(day));
  const [form, setForm] = useState<{ of?: CalendarEvent } | null>(null);
  const [log, setLog] = useState<string>();
  const [note, setNote] = useState('');
  const pick = (d: string) => { setDay(d); setMonth(monthOf(d)); setForm(null); setLog(undefined); setNote(''); };

  const first = `${month}-01`;
  const from = plusDays(firstOn(first, 1), first === firstOn(first, 1) ? 0 : -7);
  const weeks = Math.ceil(daysTo(`${moveMonth(month, 1)}-01`, dayStart(from)) / 7);
  const to = plusDays(from, weeks * 7 - 1);
  const events = eventsBetween(s, me.id, from, to);
  const results = resultsFor(s, events);
  const extra = unplanned(s, me.id, from, to, results);
  const next = eventsBetween(s, me.id, today, plusDays(today, 400));
  const ahead = onceEach(next);
  const now = resultsFor(s, next.filter((e) => e.date === today));
  const main = next.find((e) => e.big && !isRace(e.sport) && !now.has(e.key));
  const race = next.find((e) => e.big && isRace(e.sport) && !now.has(e.key));
  const list = events.filter((e) => e.date === day);
  const also = extra.filter((c) => dateKey(new Date(c.at)) === day);
  const plays = SPORTS.filter((x) => sportsOf(me).includes(x) || next.some((e) => e.sport === x));
  const name = dayStart(first).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
  const saved = () => { setLog(undefined); setNote('Result saved. You can also find it under Progress.'); };
  return (
    <>
      <Band tone="ink" title="My sporting calendar" back="#today"><p>{next[0] ? `Next: ${eventName(next[0])} ${when(daysTo(next[0].date))}.` : 'Add your races and matches, so that your training leads up to them.'}</p></Band>
      <main>
        <section>
          <div className="monthhead">
            <button aria-label="Previous month" onClick={() => setMonth(moveMonth(month, -1))}>‹</button>
            <h2 aria-live="polite">{name}</h2>
            <button aria-label="Next month" onClick={() => setMonth(moveMonth(month, 1))}>›</button>
          </div>
          <div className="month">
            {WEEKDAYS.map(([k, w]) => <small key={k}>{w}</small>)}
            {Array.from({ length: weeks * 7 }, (_, i) => plusDays(from, i)).map((d) => {
              const here = events.filter((e) => e.date === d);
              const tags = [...here.map((e) => ({ key: e.key, sport: e.sport, text: short(e), big: e.big, done: results.has(e.key) })),
                ...extra.filter((c) => dateKey(new Date(c.at)) === d).map((c) => ({ key: c.id, sport: c.sport as EventSport, text: FOCUS[c.sport].name, big: false, done: true }))];
              const shown = tags.length > 2 ? 1 : 2;
              return (
                <button key={d} className={monthOf(d) === month ? undefined : 'other'} aria-pressed={d === day} aria-current={d === today ? 'date' : undefined}
                  aria-label={[longDay(d), ...tags.map((t) => `${t.text}${t.big ? ', main event' : ''}${t.done ? ', logged' : ''}`)].join(', ')} onClick={() => pick(d)}>
                  <b>{Number(d.slice(8))}</b>
                  {tags.slice(0, shown).map((t) => <i key={t.key} className={`tag ${t.sport}${t.big ? ' big' : ''}`}>{t.done && '✓'}{t.text}</i>)}
                  {tags.length > shown && <em>+{tags.length - shown}</em>}
                </button>
              );
            })}
          </div>
          <p className="small gap">✓ is logged, an outline is a main event.{day !== today || month !== monthOf(today) ? <> <button className="link" onClick={() => pick(today)}>Back to today</button></> : ''}</p>
        </section>

        <section>
          <h2>{longDay(day)}</h2>
          {note && <p className="note" role="status">{note}</p>}
          {!list.length && !also.length && !form && <p>Nothing planned.</p>}
          {list.map((e) => (form?.of?.key === e.key ? null : (
            <EventRow key={e.key} e={e} result={results.get(e.key)} logging={log === e.key} onLog={() => { setLog(log === e.key ? undefined : e.key); setNote(''); setForm(null); }} onSaved={saved} onEdit={() => { setForm({ of: e }); setLog(undefined); setNote(''); }} />
          )))}
          {also.map((c) => <article className="planned" key={c.id}><h3><i className={`tag ${c.sport}`}>{FOCUS[c.sport].name}</i>{resultWords({ kind: 'court', log: c })}</h3><p><a href={`#played-${c.id}`}>Change</a></p></article>)}
          {form ? <EventForm key={form.of?.key ?? day} of={form.of} day={day} onClose={() => setForm(null)} onSaved={(d, words) => { pick(d); setNote(words); }} />
            : <button className={list.length || log ? undefined : 'primary'} onClick={() => { setForm({}); setLog(undefined); setNote(''); }}>Add a race or match</button>}
        </section>

        {next.length > 0 && (
          <section>
            <h2>Coming up</h2>
            {ahead.slice(0, 8).map((e) => <button key={e.key} className="event" onClick={() => { pick(e.date); scrollTo(0, 0); }}><i className={`tag ${e.sport}`}>{short(e)}</i><span><b>{eventName(e)}</b><small>{fmtDate(`${e.date}T12:00`)}{e.time ? `, ${e.time}` : ''}{e.big ? ', main event' : e.weekly ? ', every week' : ''}</small></span><small>{when(daysTo(e.date))}</small></button>)}
          </section>
        )}
        {race && <RaceCard m={race} />}
        {main && (
          <section className="note">
            <b>{eventName(main)}, main event, {when(daysTo(main.date))}</b>
            <p>{daysTo(main.date) > 7 ? `Keep building strength for now. Your trainer takes one set off each exercise in the last seven days${daysTo(main.date) > 14 ? `, from ${fmtDate(`${plusDays(main.date, -7)}T12:00`)}` : ''}.` : 'Ease-off week. One set less on each exercise, so you arrive fresh.'}</p>
          </section>
        )}
        <details className="block">
          <summary>How your trainer uses this</summary>
          <ul>
            <li>Before a main run or ride event, runs and rides get about half as long: for one week, or two when you run more than 10 km or ride more than 60 km. They keep their usual speed until the last two days, which are easy and without strength work. Strength loses one set per exercise. A review of studies with competitive athletes found that two weeks with 41 to 60% less training worked best. The one-week version is our own rule for short events. <Cite s={SOURCES.taper} /></li>
            <li>On the way to a main run or ride event, each week gets one long session, at most one harder one, and easy ones around them. Every fourth week they are lighter. A running or cycling plan you chose comes first.</li>
            <li>Three easy days after a main run or ride event.</li>
            <li>No strength work or hard cardio the day before a match, so your last hard session is at least two days earlier.</li>
            <li>An easier day after a hard match.</li>
            <li>If you play so often that no free days are left, strength moves to the day before a normal game, with one set less.</li>
            <li>Weekly games count like any other game. A single event of the same sport takes the place of the weekly one that day, and a main event takes the place of all weekly ones.</li>
          </ul>
          <p className="small">The rules for matches are coaching rules, not study results. They follow a pattern from published interviews: heavier work early in a tournament week, lighter work close to play. Sources: <Cite s={SOURCES.scheffler} />, <Cite s={SOURCES.coello} /></p>
        </details>
        {plays.length > 0 && <section>{plays.map((x) => <p key={x}><a className="button" href={`#timer-warm-${x}`}>{FOCUS[x].name} warm-up</a></p>)}</section>}
      </main>
    </>
  );
}

function EventRow({ e, result, logging, onLog, onSaved, onEdit }: { e: CalendarEvent; result?: Result; logging: boolean; onLog: () => void; onSaved: () => void; onEdit: () => void }) {
  const s = useStore();
  const me = useProfile();
  const left = daysTo(e.date);
  const time = e.sport === 'running' && left >= 0 && !result ? forecast(s, me.id, e.km) : null;
  const facts = [e.time, e.name && FOCUS[e.sport].name, e.name && e.km && `${tidy(e.km)} km`, e.big && 'main event', e.weekly && `every ${weekday(e.date)}${e.repeat?.until ? ` until ${fmtDate(`${e.repeat.until}T12:00`)}` : ''}`].filter(Boolean).join(', ');
  const at = momentOf(e);
  return (
    <article className="planned">
      <h3><i className={`tag ${e.sport}`}>{short(e)}</i>{eventName(e)}</h3>
      {facts && <p>{facts[0].toUpperCase() + facts.slice(1)}</p>}
      {result && <p><b>{resultWords(result, e)}.</b> <a href={resultLink(result)}>{result.kind === 'run' ? 'Open the run' : 'Change'}</a></p>}
      {!result && time && <p>{time.old ? 'From an older result' : "On today's form"}: about <b>{fmtTime(time.secs)}</b>, an estimate. <Cite s={SOURCES.raceTimes} /></p>}
      {!result && e.target && e.km && <p>{left >= 0 ? <Target m={e} forecast={time?.secs} /> : <>Your target was <b>{fmtTime(e.target)}</b>.</>}</p>}
      <div className="actions">
        {left <= 0 && !result && <button className={logging ? undefined : 'primary'} aria-expanded={logging} onClick={onLog}>{logging ? 'Close' : 'Log the result'}</button>}
        <button className="link" onClick={onEdit}>{e.weekly ? 'Change every week' : 'Change'}</button>
        {e.weekly
          ? <><ConfirmButton ask="Tap to skip" onConfirm={() => update((x) => dropDay(x, e))}>Skip this day</ConfirmButton><ConfirmButton ask="Tap to stop" onConfirm={() => update((x) => endBefore(x, e))}>Stop from here</ConfirmButton></>
          : <ConfirmButton ask="Tap to delete" onConfirm={() => update((x) => dropDay(x, e))}>{left < 0 && !result ? "Didn't happen, delete" : 'Delete'}</ConfirmButton>}
      </div>
      {logging && (e.sport === 'running'
        ? <RunForm title="Log your race" action="Save result" from={{ type: 'long', km: e.km, at }} onSave={(r) => { update((x) => ({ runs: [...x.runs, { ...r, id: uid(), profileId: me.id }] })); onSaved(); }} />
        : e.sport === 'cycling' ? <RideLog at={at} onSaved={onSaved} />
        : <SportLog sport={e.sport} from={{ at, mins: e.sport === 'golf' ? 240 : 90 }} onSaved={onSaved} />)}
      {logging && <p className="small gap">Or <a href="#shot">read it from a Samsung Health screenshot</a>. It lands on the right day by itself.</p>}
    </article>
  );
}

/** A ride event is logged by its time. Its id counts as a hard ride for the days after it. */
function RideLog({ at, onSaved }: { at: string; onSaved: () => void }) {
  const me = useProfile();
  const [mins, setMins] = useState<number>();
  const [avg, setAvg] = useState<number>();
  const [hr, setHr] = useState<number>();
  const [effort, setEffort] = useState<number>();
  return (
    <form className="stack" onSubmit={(e) => { e.preventDefault(); if (!mins) return; update((x) => ({ rides: [...x.rides, { id: uid(), profileId: me.id, at, workoutId: 'event', secs: mins * 60, avgWatts: avg || undefined, hr: hr || undefined, effort }] })); onSaved(); }}>
      <h2>Log your ride</h2>
      <div className="two">
        <NumField whole label="Time" unit="min" max={1440} value={mins} onChange={setMins} />
        <EffortField label="Effort" value={effort} onChange={setEffort} />
        <NumField whole label="Average watts" unit="W" max={1500} value={avg} onChange={setAvg} />
        <NumField whole label="Average heart rate" unit="bpm" max={230} value={hr} onChange={setHr} />
      </div>
      <button className="primary" disabled={!mins}>Save result</button>
    </form>
  );
}

const DISTANCES: [number, string][] = [[5, '5 km'], [10, '10 km'], [21.1, 'Half marathon'], [42.2, 'Marathon']];

function EventForm({ of, day, onClose, onSaved }: { of?: CalendarEvent; day: string; onClose: () => void; onSaved: (day: string, words: string) => void }) {
  const s = useStore();
  const me = useProfile();
  // A weekly event is changed as a whole, from its first day on.
  const start = of ? s.matches.find((m) => m.id === of.id)?.date ?? of.date : day;
  const [sport, setSport] = useState<EventSport>(() => of?.sport ?? (me.focus.includes('running') ? 'running' : sportsOf(me)[0] ?? (me.focus.includes('cycling') ? 'cycling' : 'running')));
  const [name, setName] = useState(of?.name ?? '');
  const [date, setDate] = useState(start);
  const [time, setTime] = useState(of?.time ?? '');
  const [km, setKm] = useState(of?.km);
  const [aim, setAim] = useState<{ h?: number; m?: number; s?: number }>(of?.target ? { h: Math.floor(of.target / 3600) || undefined, m: Math.floor((of.target % 3600) / 60), s: of.target % 60 } : {});
  const [weekly, setWeekly] = useState<'no' | 'yes'>(of?.repeat ? 'yes' : 'no');
  const [days, setDays] = useState<string[]>([]);
  const [until, setUntil] = useState(of?.repeat?.until ?? '');
  const [big, setBig] = useState<'no' | 'yes'>(of ? (of.big ? 'yes' : 'no') : isRace(sport) ? 'yes' : 'no');
  const race = isRace(sport);
  const run = sport === 'running';
  const target = (aim.h ?? 0) * 3600 + (aim.m ?? 0) * 60 + (aim.s ?? 0);
  // Outside these paces it is almost certainly a typing mistake.
  const odd = run && !!km && target > 0 && (target / km < 150 || target / km > 1200);
  const repeat = weekly === 'yes';
  const wrong = repeat && !!until && until < date;
  const on = date ? (days.length ? days : [String(dayStart(date).getDay())]) : [];
  const save = () => {
    const m: Omit<MatchDay, 'id' | 'date'> = {
      profileId: me.id, sport, big: !repeat && big === 'yes', ...(name.trim() ? { name: name.trim() } : {}), ...(race && km ? { km } : {}),
      ...(run && km && target ? { target } : {}), ...(time ? { time } : {}),
    };
    if (of) {
      const skip = s.matches.find((x) => x.id === of.id)?.repeat?.skip;
      update((x) => ({ matches: x.matches.map((o) => (o.id === of.id ? { ...m, id: o.id, date, ...(repeat ? { repeat: { ...(until ? { until } : {}), ...(skip ? { skip } : {}) } } : {}) } : o)) }));
      return onSaved(repeat && of.date >= date ? firstOn(of.date, dayStart(date).getDay()) : date, 'Saved.');
    }
    const add: MatchDay[] = repeat ? on.map((d) => ({ ...m, id: uid(), date: firstOn(date, Number(d)), repeat: until ? { until } : {} })) : [{ ...m, id: uid(), date }];
    update((x) => ({ matches: [...x.matches, ...add] }));
    onSaved(add.map((a) => a.date).sort()[0], repeat ? 'Added for every week.' : 'Added.');
  };
  return (
    <form className="stack planned" onSubmit={(e) => { e.preventDefault(); if (date && !wrong && !odd) save(); }}>
      <h3>{of ? 'Change' : 'Add a race or match'}</h3>
      <Choice label="What is it?" value={sport} onChange={(x) => { setSport(x); if (isRace(x) !== race) setBig(isRace(x) ? 'yes' : 'no'); }} options={[['running', 'Running race'], ['padel', 'Padel'], ['tennis', 'Tennis'], ['golf', 'Golf'], ['cycling', 'Cycling event']]} />
      <label className="field"><span>{race ? 'Name (optional)' : 'Opponent or event (optional)'}</span><span className="input"><input value={name} maxLength={40} onChange={(e) => setName(e.target.value)} /></span></label>
      {run && <Choice label="Distance" value={km ?? 0} onChange={(v) => setKm(v)} options={DISTANCES} />}
      {race && <NumField label={run ? 'Or another distance' : 'Distance'} unit="km" max={400} value={km} onChange={setKm} />}
      {run && !!km && (
        <fieldset className="choice"><legend>Target time (optional)</legend>
          <div className="three">
            <NumField whole label="Hours" max={23} value={aim.h} onChange={(h) => setAim({ ...aim, h })} />
            <NumField whole label="Minutes" max={59} value={aim.m} onChange={(m) => setAim({ ...aim, m })} />
            <NumField whole label="Seconds" max={59} value={aim.s} onChange={(x) => setAim({ ...aim, s: x })} />
          </div>
          {target > 0 && <p className="gap" role="status">That's {pace(target, km)}.{odd && ' Check the time and the distance.'}</p>}
        </fieldset>
      )}
      <div className="two">
        <label className="field"><span>{repeat ? 'First date' : 'Date'}</span><span className="input"><input type="date" required value={date} onChange={(e) => setDate(e.target.value)} /></span></label>
        <label className="field"><span>Start time (optional)</span><span className="input"><input type="time" value={time} onChange={(e) => setTime(e.target.value)} /></span></label>
      </div>
      <Choice label="How often?" value={weekly} onChange={setWeekly} options={[['no', 'Once'], ['yes', 'Every week']]} />
      {repeat && !of && <MultiChoice label="On these days" values={on} options={WEEKDAYS} onChange={(v) => v.length && setDays(v)} />}
      {repeat && <label className="field"><span>Last date (optional)</span><span className="input"><input type="date" min={date} value={until} onChange={(e) => setUntil(e.target.value)} /></span></label>}
      {wrong && <p className="note" role="status">The last date is before the first one.</p>}
      {!repeat && <Choice label="How important is it?" value={big} onChange={setBig} options={[['yes', 'Main event'], ['no', race ? 'Just for training' : 'Normal game']]} />}
      {!repeat && big === 'yes' && <p className="small">Your trainer builds up to a main event and makes the last days before it easier.</p>}
      <div className="actions">
        <button className="primary" disabled={!date || wrong || odd}>{of ? 'Save changes' : 'Add to my calendar'}</button>
        <button type="button" className="link" onClick={onClose}>Cancel</button>
      </div>
    </form>
  );
}

/** The way to a run or ride event: phases, the plan and a rough finish time. */
function RaceCard({ m }: { m: MatchDay }) {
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
  const time = run ? forecast(s, me.id, m.km) : null;
  // A ready-made plan for this distance that still fits before the day, for someone who can start it now.
  const plan = run && m.km && !fit ? planById(planFor(m.km, longestLately(s, me.id))) : undefined;
  const offer = plan && plan.reach && plan.reach >= Math.round(m.km!) && plan.weeks * 7 <= left && (plan.needs ?? 0) <= longestLately(s, me.id) ? plan : undefined;
  return (
    <section className="note">
      <h2>{eventName(m)} {when(left)}</h2>
      {left > 0 && <p><b>Now: {PHASES[now.id].name}.</b> {PHASES[now.id].text}</p>}
      {left > 0 && <table><thead><tr><th>Phase</th><th>From</th><th>Until</th></tr></thead><tbody>{list.map((p, i) => <tr key={p.id} aria-current={i === 0 ? 'step' : undefined}><td>{PHASES[p.id].name}</td><td>{i === 0 ? 'Now' : on(p.from)}</td><td>{on(p.to)}</td></tr>)}</tbody></table>}
      {time && <p className="gap">{time.old ? 'From an older result, so only a rough guide' : "On today's form"}: about <b>{fmtTime(time.secs)}</b> for {tidy(m.km!)} km, estimated from {time.from === 'test' ? 'your 12-minute test' : time.old ? 'an older 5 km' : 'your best 5 km of the last three months'}.{time.easy ? ' Your recent runs were easy ones, so you are probably faster than this.' : time.old ? ' Easy runs since then don\'t count against you.' : ''} Source: <Cite s={SOURCES.raceTimes} /></p>}
      {run && m.target && m.km && <p><Target m={m} forecast={time?.secs} /></p>}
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
          {run && <p>Your trainer suggests these sessions on Today. {offer ? <>If you want a fixed plan instead, <b>{offer.name}</b> takes {offer.weeks} weeks, and you have {Math.floor(left / 7)} full weeks left.</> : <><a href="#run">Choose a running plan</a> if you want a fixed one instead.</>}</p>}
          {offer && <button onClick={() => update((x) => choosePlan(x, me.id, offer.id))}>Use this plan</button>}
        </>
      )}
      <p className="small">The dates of the phases are our own rule.</p>
    </section>
  );
}
