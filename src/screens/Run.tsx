import { useEffect, useState, type ReactNode } from 'react';
import { SOURCES } from '../data/benchmarks';
import type { FitSession } from '../data/fitness';
import { planById, planFor, RUN_PLANS, totalSecs, type RunPlan, type RunSession, type Step } from '../data/running';
import { ZONES } from '../data/zones';
import { fitById, fitFor, nextFit, nextRun, weekStart } from '../logic/coach';
import { currentFor } from '../logic/goals';
import { heartRange } from '../logic/heart';
import { eventName, eventsBetween } from '../logic/calendar';
import { daysTo, plusDays, when } from '../logic/dates';
import { dateKey, dayPlan, sportsOf } from '../logic/planner';
import { feedback, LONG_SLOWEST, paceRange, readCoachId, runLevel } from '../logic/runcoach';
import { choosePlan, doneSessions, lastWeek, longestLately, longPaceFor, planSteps, repeatWeek } from '../logic/runplan';
import { RUN_TYPES, sessionType, typeName, typeOf } from '../logic/runtype';
import { didSaveFail, getState, update, useProfile, useStore } from '../logic/store';
import { fromTrack, unpackRoute, type Track } from '../logic/track';
import { uid } from '../logic/trainer';
import type { Run, RunType, State } from '../logic/types';
import { Band, Choice, ConfirmButton, EffortField, fmtDate, fmtTime, NumField } from '../ui/kit';
import { Live } from '../ui/Live';
import { shorten } from '../logic/taper';
import { endOf, hasClock, restoreClock, settle, storeClock, type Clock, type End } from '../logic/timers';
import { elapsedOf, Player, useAwake } from '../ui/Player';
import { FieldCards } from './Field';
import { HillRow } from './Hills';
import { RouteShape, RouteView } from '../ui/Route';
import { Cite } from '../ui/Scale';
import { useTrack } from '../ui/useTrack';

export const pace = (secs: number, km?: number) => (km ? `${fmtTime(secs / km)} per km` : '');
export const runsOf = (s: State, profileId: string) => s.runs.filter((r) => r.profileId === profileId).sort((a, b) => b.at.localeCompare(a.at));
/** Middle pace of the last five runs with a distance. */
export function usualPace(runs: Run[]): number | null {
  const p = runs.filter((r) => r.km && r.km >= 1).slice(0, 5).map((r) => r.secs / r.km!).sort((a, b) => a - b);
  return p.length ? p[Math.floor(p.length / 2)] : null;
}
const oneDp = (n: number) => String(Math.round(n * 10) / 10);

export type RunEntry = Pick<Run, 'type' | 'at' | 'secs' | 'km' | 'effort' | 'hr' | 'peakHr'>;
/** Keeps the time of day when only the day changes. */
const onDay = (at: string, day: string) => { const d = new Date(at); const [y, m, n] = day.split('-').map(Number); d.setFullYear(y, m - 1, n); return d.toISOString(); };

export function RunForm({ from, title, action = 'Save run', onSave }: { from?: Partial<RunEntry>; title?: string; action?: string; onSave: (r: RunEntry) => void }) {
  const [type, setType] = useState<RunType>(from?.type ?? 'long');
  const [effort, setEffort] = useState(from?.effort);
  const [hr, setHr] = useState(from?.hr);
  const [peakHr, setPeakHr] = useState(from?.peakHr);
  const [min, setMin] = useState(from?.secs === undefined ? undefined : Math.floor(from.secs / 60));
  const [sec, setSec] = useState(from?.secs === undefined ? undefined : Math.round(from.secs) % 60);
  const [km, setKm] = useState(from?.km);
  const [at] = useState(() => from?.at ?? new Date().toISOString());
  const [day, setDay] = useState(dateKey(new Date(at)));
  const secs = (min ?? 0) * 60 + (sec ?? 0);
  const mixed = !!hr && !!peakHr && hr > peakHr;
  return (
    <form className="stack" onSubmit={(e) => { e.preventDefault(); if (secs && day && !mixed) onSave({ type, at: onDay(at, day), secs, km: km || undefined, effort, hr: hr || undefined, peakHr: peakHr || undefined }); }}>
      {title && <h2>{title}</h2>}
      <Choice label="Kind of run" value={type} onChange={setType} options={RUN_TYPES.map(([k, name]) => [k, name])} />
      <NumField label="Distance" unit="km" max={300} value={km} onChange={setKm} />
      <div className="two">
        <NumField whole label="Minutes" unit="min" max={1440} value={min} onChange={setMin} />
        <NumField whole label="Seconds" unit="s" max={59} value={sec} onChange={setSec} />
      </div>
      {secs && km ? <p>That's {pace(secs, km)}.</p> : null}
      <EffortField label="Effort" value={effort} onChange={setEffort} />
      <div className="two">
        <NumField whole label="Average heart rate" unit="bpm" max={230} value={hr} onChange={setHr} />
        <NumField whole label="Max heart rate" unit="bpm" max={230} value={peakHr} onChange={setPeakHr} />
      </div>
      <label className="field"><span>Date</span><span className="input"><input type="date" max={dateKey(new Date())} value={day} onChange={(e) => setDay(e.target.value)} /></span></label>
      {mixed && <p className="note" role="status">The average heart rate is higher than the maximum. Check the two numbers.</p>}
      <button className="primary" disabled={!secs || !day || mixed}>{action}</button>
    </form>
  );
}

/** Saves a run and opens it. */
export function addRun(profileId: string, r: RunEntry, more: Partial<Run> = {}) {
  const id = uid();
  update((x) => ({ runs: [...x.runs, { ...more, ...r, id, profileId }] }));
  location.hash = `#run-${id}`;
}
/** Saves a run from a timer. The timer keeps its result when the phone couldn't store the run. */
export function saveEnd(id: string, profileId: string, r: RunEntry, more: Partial<Run> = {}) {
  addRun(profileId, r, more);
  if (!didSaveFail()) settle(id);
}
/** The result of a finished timer. It survives a reload until it is saved or discarded. */
export const useEnd = (id: string) => useState<End | null>(() => endOf(id));
export const Discard = ({ id, to = '#run', what = 'run' }: { id: string; to?: string; what?: string }) => (
  <p className="gap"><ConfirmButton ask={`Tap again to discard this ${what}`} onConfirm={() => { settle(id); location.hash = to; }}>Discard without saving</ConfirmButton></p>
);
/** What the phone's GPS adds to a run. */
export function gpsPart(t: Track): Partial<Run> {
  if (t.metres < 50) return {};
  return { ...fromTrack(t.parts), from: 'phone', ...(t.gap ? { gap: Math.round(t.gap) } : {}) };
}
export const gpsKm = (t: Track) => (t.metres >= 50 ? Math.round(t.metres / 10) / 100 : undefined);

function Weeks({ runs }: { runs: Run[] }) {
  const bars = Array.from({ length: 8 }, (_, i) => {
    const from = weekStart(new Date());
    from.setDate(from.getDate() - 7 * (7 - i));
    const to = new Date(from);
    to.setDate(to.getDate() + 7);
    return { from, km: runs.filter((r) => new Date(r.at) >= from && new Date(r.at) < to).reduce((n, r) => n + (r.km ?? 0), 0) };
  });
  const top = Math.max(...bars.map((b) => b.km));
  if (!top) return null;
  return (
    <section>
      <h2>Distance per week</h2>
      <ol className="weekkm">
        {bars.map((b, i) => <li key={i} className={i === 7 ? 'now' : undefined}><b>{b.km ? oneDp(b.km) : ''}</b><i style={{ height: `${(b.km / top) * 100}px` }} /><small>{i === 7 ? 'Now' : b.from.toLocaleDateString(undefined, { day: 'numeric', month: 'numeric' })}</small><span className="sr">{b.km ? '' : 'no distance'}, km in the week from {fmtDate(b.from.toISOString())}</span></li>)}
      </ol>
    </section>
  );
}

export function RunRow({ r }: { r: Run }) {
  return (
    <a className="runrow" href={`#run-${r.id}`}>
      {r.route ? <RouteShape parts={unpackRoute(r.route)} size={56} /> : <span className="noroute" aria-hidden="true" />}
      <span><b>{r.km ? `${r.km} km` : fmtTime(r.secs)}</b><small>{fmtDate(r.at)}{r.climb ? `, ${r.climb} m up` : ''}</small></span>
      <span>{r.km ? <>{fmtTime(r.secs)}<small>{pace(r.secs, r.km)}</small></> : <small>No distance</small>}</span>
    </a>
  );
}

/** Remembered while the app is open. */
let lastKind: RunType | null = null;

export function RunScreen() {
  const s = useStore();
  const me = useProfile();
  const [other, setOther] = useState(false);
  const [all, setAll] = useState(false);
  const [kind, setKindState] = useState<RunType>(() => lastKind ?? sessionType(nextRun(s, me.id) ?? undefined));
  const setKind = (k: RunType) => { lastKind = k; setKindState(k); setAll(false); };
  const plan = planById(s.runPlans[me.id]);
  const mine = runsOf(s, me.id);
  const done = doneSessions(s, me.id);
  const next = nextRun(s, me.id);
  const court = sportsOf(me).some((x) => x !== 'golf');
  const fits = fitFor(s, me.id).filter((f) => !f.court || court);
  const upcoming = nextFit(s, me.id);
  const finished = plan && !next;
  const today = dateKey(new Date());
  const races = eventsBetween(s, me.id, today, plusDays(today, 366)).filter((e) => e.sport === 'running' && !(e.date === today && mine.some((r) => dateKey(new Date(r.at)) === today)));
  const race = races.find((e) => e.big) ?? races[0];
  const goal = s.goals.find((g) => g.profileId === me.id && g.kind === 'distance');
  const longest = goal ? currentFor(s, me.id, 'distance', goal) ?? 0 : 0;
  // A time goal gets its plan once the distance itself is no problem.
  const lately = longestLately(s, me.id);
  const wants = (k: 'five' | 'ten') => s.goals.some((g) => g.profileId === me.id && g.kind === k);
  const timed = wants('ten') && lately >= 8 ? 'fast10' : wants('five') && lately >= 5 ? 'fast5' : undefined;
  const newer = plan?.next && next ? planById(plan.next) : undefined;
  const at = newer?.sessions.find((x) => !done.has(x.id));
  const forGoal = goal && (longest < goal.target || !plan) ? planFor(goal.target, Math.max(longest, finished ? plan.reach ?? 10 : 0)) : timed;
  const plans = [...RUN_PLANS, ...(goal && goal.target > 10 ? [planById(`long${Math.round(goal.target)}`)!] : [])].sort((a, b) => Number(b.id === forGoal) - Number(a.id === forGoal));
  const week = mine.filter((r) => new Date(r.at) >= weekStart(new Date()));
  const weekKm = week.reduce((n, r) => n + (r.km ?? 0), 0);
  const usual = usualPace(mine);
  const nextSteps = next ? planSteps(next.steps, s, me.id) : [];
  const run = next && sessionType(next) === 'long' && nextSteps.filter((x) => x.kind === 'work').reduce((n, x) => n + x.secs, 0);
  const ofKind = mine.filter((r) => typeOf(r) === kind);
  const kindWeek = ofKind.filter((r) => new Date(r.at) >= weekStart(new Date()));
  const far = ofKind.filter((r) => r.km);
  const best: Record<RunType, [string, Run | undefined, (r: Run) => string]> = {
    long: ['Longest', [...far].sort((a, b) => b.km! - a.km!)[0], (r) => `${r.km} km`],
    sprint: ['Most climbing', ofKind.filter((r) => r.climb).sort((a, b) => b.climb! - a.climb!)[0], (r) => `${r.climb} m`],
    lap: ['Fastest average, 1 km or more', far.filter((r) => r.km! >= 1).sort((a, b) => a.secs / a.km! - b.secs / b.km!)[0], (r) => pace(r.secs, r.km)],
  };
  const [bestName, bestRun, bestWords] = best[kind];
  const planKind = plan?.sessions.find((x) => !done.has(x.id) && sessionType(x) === kind);
  const kindFits = fits.filter((f) => f.type === kind);
  const long = longPaceFor(s, me.id);
  const coachRun = plan && readCoachId(plan.id);
  const test = s.tests.filter((t) => t.profileId === me.id && t.kind === 'run12').sort((a, b) => b.at.localeCompare(a.at))[0];
  const routes = s.routes.filter((r) => r.profileId === me.id).sort((a, b) => b.at.localeCompare(a.at));
  const card = (x: RunSession) => <a key={x.id} href={`#timer-run-${x.id}`} className={done.has(x.id) ? 'done' : x.id === next?.id ? 'next' : undefined}>{x.title}{done.has(x.id) && <em>Done</em>}</a>;
  const fitCard = (f: FitSession) => (
    <a key={f.id} className="fit" href={`#timer-fit-${f.id}`}>
      <b>{f.name}</b><span>{Math.round(totalSecs(f.steps) / 60)} min</span>
      <small>{f.purpose} {f.place}.{f.id === upcoming.id ? ' Suggested next.' : ''}</small>
    </a>
  );
  const weekCards = (w: number) => <div key={w}><span>Week {w}</span>{plan!.sessions.filter((x) => x.week === w).map(card)}</div>;
  return (
    <>
      <Band tone="run" title={`${oneDp(weekKm)} km this week`}>
        <p>{week.length ? `${week.length} run${week.length === 1 ? '' : 's'}, ${fmtTime(week.reduce((n, r) => n + r.secs, 0))} in total.` : 'No runs yet this week.'}</p>
        <a className="button light" href="#timer-free">Start a run</a>
      </Band>
      <main className="tone-run">
        {plan && next && (
          <a className="suggest run" href={`#timer-run-${next.id}`}>
            <small>Next in your plan, week {next.week} of {plan.weeks}</small><b>{next.title}</b>
            <span>{Math.round(totalSecs(nextSteps) / 60)} min with warm-up{usual && run && !next.test && !/ km/.test(next.title) ? `, running about ${oneDp(run / usual)} km at your usual pace` : ''}. {next.note}</span>
          </a>
        )}
        {plan && newer && at && (
          <div className="note">
            <p><b>There is a gentler version of this plan.</b> It takes {newer.weeks} weeks instead of {plan.weeks}, because some of the last runs grew too fast. The runs you did count, so you go on at week {at.week}, run {at.day}.</p>
            <button onClick={() => update((x) => choosePlan(x, me.id, newer.id))}>Move to the {newer.weeks}-week plan</button>
          </div>
        )}
        {finished && <p className="note">You finished {plan.name}. {coachRun ? <a href="#coach">Let your coach build the next one</a> : 'Pick what comes next below, or ask your running coach.'}</p>}
        {race && <p className="note"><b>{eventName(race)} {when(daysTo(race.date))}.</b> <a href={`#matches-${race.date}`}>Open my calendar</a></p>}
        <nav className="tiles" aria-label="Running tools">
          <a href="#coach"><b>Running coach</b><small>{test ? `Level ${runLevel(test.value)} of 10` : 'Take the test'}</small></a>
          <a href="#plan"><b>Plan my run</b><small>{routes.length ? `${routes.length} route${routes.length === 1 ? '' : 's'}` : 'Draw a route'}</small></a>
          <a href="#shot"><b>From my watch</b><small>Screenshot or GPX</small></a>
        </nav>
        <div className="kinds" role="group" aria-label="Kind of run">{RUN_TYPES.map(([k, name]) => <button key={k} aria-pressed={k === kind} onClick={() => setKind(k)}>{name}</button>)}</div>
        <section>
          <h2>{typeName(kind)}</h2>
          <p>{RUN_TYPES.find(([k]) => k === kind)![2]}</p>
          <p><b>{kindWeek.length} this week</b>{kindWeek.some((r) => r.km) ? `, ${oneDp(kindWeek.reduce((n, r) => n + (r.km ?? 0), 0))} km` : ''}{bestRun && <>. {bestName}: <a href={`#run-${bestRun.id}`}>{bestWords(bestRun)}</a></>}</p>
          {kind === 'long' && <p className="note"><b>Your long run pace: {paceRange(long.pace)}.</b> {long.from === null ? 'Take the coach test and the app works out the faster end for you.' : <>{long.pace[1] > LONG_SLOWEST ? 'Your easy pace is still slower than 8:00, and long runs should stay easy. This range moves up as you get faster.' : 'The faster end keeps the run easy.'} Calculated from {long.from === 'test' ? 'your 12-minute test' : 'your best 5 km'} with our own rule.</>} Slow down or walk if you can't talk.</p>}
          {planKind && <a className="fit" href={`#timer-run-${planKind.id}`}><b>{planKind.title}</b><span>{Math.round(totalSecs(planSteps(planKind.steps, s, me.id)) / 60)} min</span><small>From {plan!.name}, week {planKind.week}.{planKind.id === next?.id ? ' Next in your plan.' : ''}</small></a>}
          {kind === 'sprint' && <h3>Sprints</h3>}
          {kind === 'sprint' && me.level === 1 && <p className="small">New to running? Start with the 30 m sprints or a gentle hill, once a week, well below your top speed.</p>}
          {kind === 'lap' && <><h3>Field runs</h3><FieldCards /><h3>Laps</h3></>}
          {kindFits.filter((f) => !f.hill).map(fitCard)}
          {kind === 'sprint' && <>
            <h3>Hill runs</h3>
            {s.hills.map((h) => <HillRow key={h.id} h={h} />)}
            <a className="fit" href="#hills"><b>My hills</b><span>{s.hills.length || 'Add one'}</span><small>Save a slope you run on, with its length and climb.</small></a>
            {kindFits.filter((f) => f.hill).map(fitCard)}
          </>}
          {kind === 'lap' && <a className="fit" href="#coach"><b>12-minute test</b><span>26 min</span><small>Sets your level and paces with the running coach.</small></a>}
          <p className="small gap">{kind === 'long' ? 'Keep most of your running easy.' : 'Do one or two hard sessions a week, two days apart.'} <a href="#zones">How the zones work</a>{kind === 'sprint' && <>. In one study of 20 trained runners, six weeks of uphill intervals improved 5 km time by about 2%. Source: <Cite s={SOURCES.hills} /></>}</p>
        </section>
        <section>
          <h2>{ofKind.length ? 'Logged' : 'Nothing logged yet'}</h2>
          {ofKind.slice(0, all ? undefined : 5).map((r) => <RunRow key={r.id} r={r} />)}
          {ofKind.length > 5 && !all && <button className="link" onClick={() => setAll(true)}>Show all {ofKind.length}</button>}
          {ofKind.length > 0 && <p className="small gap">Wrong kind? Open the run and tap Change.</p>}
        </section>
        <Weeks runs={mine} />
        <section>
          {other ? <RunForm title="Log a run" from={{ type: kind }} onSave={(r) => addRun(me.id, r)} /> : <button onClick={() => setOther(true)}>Type in a run</button>}
        </section>
        {routes.length > 0 && <section><h2>Planned routes</h2>{routes.map((r) => <a className="runrow" key={r.id} href={`#route-${r.id}`}><RouteShape parts={unpackRoute(r.route)} size={56} /><span><b>{r.name}</b><small>{fmtDate(r.at)}</small></span><span>{r.km} km{r.climb !== undefined && <small>{r.climb} m up</small>}</span></a>)}</section>}
        {plan && (
          <section>
            <h2>{plan.name}</h2>
            {me.fitDays !== undefined && me.fitDays < 3 && next && !coachRun && <p className="note">This plan has 3 runs a week, and your profile says {me.fitDays} fitness day{me.fitDays === 1 ? '' : 's'}. The plan will take longer, or you can <a href="#profiles">change your fitness days</a>.</p>}
            {next && <div className="weeks">{weekCards(next.week)}</div>}
            {plan.gentle && <Repeat plan={plan} />}
            <details><summary>All {plan.weeks} weeks</summary><div className="weeks">{Array.from({ length: plan.weeks }, (_, w) => weekCards(w + 1))}</div></details>
          </section>
        )}
        <details className="block" open={!plan}>
          <summary>{plan ? 'Change plan' : 'Choose a plan'}</summary>
          <p><a href="#coach">Your running coach</a> can build one from a 12-minute test, or pick a ready-made plan.</p>
          {plans.filter((p) => p.id !== plan?.id).map((p) => (
            <section key={p.id} className="plan"><h2>{p.name}</h2>{p.id === forGoal && <p><b>Your next step towards {p.id === timed ? 'a faster time' : `${goal!.target} km`}.</b></p>}<p>{p.intro} {p.weeks} weeks.</p>
              {!!p.needs && lately < p.needs && <p className="note">Your longest run in the past 30 days is {lately ? `${oneDp(lately)} km` : 'not logged yet'}. Be able to run {p.needs} km first.</p>}
              <PlanWhy id={p.id} />
              <button onClick={() => { update((x) => choosePlan(x, me.id, p.id)); scrollTo(0, 0); }}>{p.sessions.every((x) => done.has(x.id)) ? 'Do this plan again' : plan ? 'Switch to this plan' : 'Choose this plan'}</button></section>
          ))}
        </details>
        <section>
          <h2>Distance by GPS</h2>
          <p>The app can measure your runs with this phone's GPS. Your position stays on the phone.</p>
          <button aria-pressed={s.settings.gps} onClick={() => update((x) => ({ settings: { ...x.settings, gps: !x.settings.gps } }))}>{s.settings.gps ? 'GPS is on. Turn off' : 'GPS is off. Turn on'}</button>
          <p className="small gap">GPS stops when the screen locks or you open another app. If you ran with your watch instead, add the run from a screenshot or GPX file.</p>
        </section>
        <p className="small">If you have a heart condition, chest pain, or haven't exercised for a long time, check with a doctor before you start.</p>
      </main>
    </>
  );
}

/** What a plan rests on. The parts were studied, the plans themselves were not. */
function PlanWhy({ id }: { id: string }) {
  if (id.startsWith('coach_')) return null;
  const video = { '5k9': ['YACmfwcBDnM', 'Couch To 5K: Week 1', 'Global Triathlon Network'], '10k12': ['c-BBROryCU0', 'How to run your first 10k', 'The Running Channel'], fast5: ['81iE6C1eefE', 'How Does Polarized Training Really Work?', 'Global Triathlon Network'], fast10: ['81iE6C1eefE', 'How Does Polarized Training Really Work?', 'Global Triathlon Network'] }[id];
  const speed = id === 'fast5' || id === 'fast10';
  return (
    <details>
      <summary>What this plan is built on</summary>
      <p>This is our own plan, built on these studies and coaching guides. The parts were studied, but this exact plan was not, so it can't promise a time.</p>
      <ul>
        {id === '5k9' && <li>The length, three runs a week and the rest days between them follow the <Cite s={SOURCES.couch} />. In a study of beginner courses, 11 of 15 people who had stopped and were interviewed named an injury: <Cite s={SOURCES.couchStudy} />. So take your time, and repeat a week whenever you like.</li>}
        {id === '10k12' && <li>Easy runs with one longer run a week are also the basis of this well-known coach's beginner plan: <Cite s={SOURCES.higdon} />.</li>}
        {speed && <li>In a trial with 160 recreational runners, a group that swapped two of three weekly runs for 10-20-30 training ran 5 km 38 seconds faster after 8 weeks: <Cite s={SOURCES.tts} />. An earlier 7-week trial also found faster times with about half the running: <Cite s={SOURCES.ttsFirst} />. Both used more of these runs than this plan, which keeps one hard run a week to leave room for strength and matches.</li>}
        {speed && <li>Fast repeats of a few minutes, and steady ones at a pace you could hold for about an hour, come from <Cite s={SOURCES.daniels} />. Your paces come from your 12-minute test, or else from your best 5 km.</li>}
        {id !== '5k9' && <li>No long run is more than 10% longer than your longest one before it. In a study of 5,200 runners, a single run more than 10% longer than the longest of the past 30 days was linked to more overuse injuries: <Cite s={SOURCES.longRun} /></li>}
      </ul>
      {video && <p>Video, for extra help: <a href={`https://www.youtube.com/watch?v=${video[0]}`} target="_blank" rel="noreferrer">{video[1]}</a>, {video[2]}. The plan doesn't come from it.</p>}
    </details>
  );
}

/** Offers the last week of a beginner plan again. */
function Repeat({ plan, note }: { plan: RunPlan; note?: string }) {
  const s = useStore();
  const me = useProfile();
  const week = lastWeek(s, me.id, plan);
  if (!week) return null;
  const button = <ConfirmButton className={note ? '' : 'link'} ask={`Tap again to repeat week ${week}`} onConfirm={() => { update((x) => repeatWeek(x, me.id, plan, week)); location.hash = '#run'; }}>Repeat week {week}</ConfirmButton>;
  return note ? <div className="note"><p>{note}</p>{button}</div> : <p className="gap">{button}</p>;
}

/** Shortens a session in the last weeks before a race, with a way back to the full one. */
export function useTaper(id: string, base: Step[], skip = false) {
  const me = useProfile();
  // A full session that was already started stays full after a reload.
  const [full, setFull] = useState(() => hasClock(`${id}-full`));
  const [taper] = useState(() => dayPlan(getState(), me.id).taper);
  const cut = taper && !skip ? shorten(base) : base;
  const can = totalSecs(cut) < totalSecs(base);
  return {
    id: full ? `${id}-full` : id, steps: full ? base : cut,
    intro: can && <div className="target taper"><small>{full ? 'This is the full session.' : `Shortened for your ${taper!.sport === 'running' ? 'race' : 'ride event'}: ${Math.round(totalSecs(cut) / 60)} minutes instead of ${Math.round(totalSecs(base) / 60)}. Keep the usual effort.`}</small><button onClick={() => setFull(!full)}>{full ? 'Use the short one' : 'Do the full session'}</button></div>,
  };
}

/** Player with distance, pace and route. Hands over the seconds and the track. */
export function GuidedRun({ id, steps, intro, target, noGps, onStep, onDone }: { id: string; intro?: ReactNode; /** For sessions GPS can't measure. */ noGps?: boolean; steps: Step[]; target?: (s: Step) => ReactNode; onStep?: (i: number, secs: number, track: Track) => void; onDone: (end: End) => void }) {
  const { settings } = useStore();
  const measure = settings.gps && !noGps;
  const { track, gps, onRun, latest } = useTrack(id, measure);
  return <Player tone="run" id={id} steps={steps} intro={intro} exit="#run" onRun={onRun} onStep={(i, secs) => onStep?.(i, secs, track)}
    target={(st) => <>{st.pace && <p className="target"><b>{paceRange(st.pace).replace(' per km', '')}</b><small>minutes per km</small></p>}{target?.(st)}</>}
    live={measure ? (st, running, voice) => <Live track={track} gps={gps} running={running} voice={voice} target={st?.pace} /> : undefined}
    onDone={(secs) => onDone({ secs, track: latest(), at: new Date().toISOString() })} />;
}

/** Long runs get the person's long run pace. Run and walk sessions, quicker runs and the big day at the end of a plan don't. */
const longSteps = (steps: Step[], range: [number, number]) => steps.map((x) => (x.kind === 'work' && !x.pace ? { ...x, pace: range } : x));

export function RunTimer({ id }: { id: string }) {
  const me = useProfile();
  const [range] = useState(() => longPaceFor(getState(), me.id).pace);
  const plan = planById(id.split('-')[0]);
  const session = plan?.sessions.find((x) => x.id === id);
  const [fitted] = useState(() => (session ? planSteps(session.steps, getState(), me.id) : []));
  const base = session && sessionType(session) === 'long' && !/^5k9?-/.test(id) && !/^(Run|Steady) /.test(session.title) ? longSteps(fitted, range) : fitted;
  // The last week of a plan is easier already.
  const t = useTaper(`${me.id}-${id}`, base, session?.week === plan?.weeks);
  const [end, setEnd] = useEnd(t.id);
  if (!session) return <RunScreen />;
  if (!end) return <GuidedRun key={t.id} id={t.id} steps={t.steps} intro={t.intro} onDone={setEnd} />;
  return (
    <>
      <Band tone="run" title="Well run"><p>{session.title}, {fmtTime(end.secs)} including walks.</p></Band>
      <main>
        <RunForm title="Save this run" from={{ type: sessionType(session), secs: end.secs, at: end.at, km: gpsKm(end.track) }} onSave={(r) => saveEnd(t.id, me.id, r, { ...gpsPart(end.track), planSession: id })} />
        <p className="small gap">Saving marks this run as done in your plan. If you stopped early and want to repeat it, discard it.</p>
        <Discard id={t.id} />
      </main>
    </>
  );
}

export function FitTimer({ id }: { id: string }) {
  const s = useStore();
  const me = useProfile();
  // Fixed at the start, so that lap times don't change halfway.
  const [fit] = useState(() => fitById(s, me.id, id));
  const [longRange] = useState(() => longPaceFor(s, me.id).pace);
  const t = useTaper(`${me.id}-fit-${id}`, !fit ? [] : fit.type === 'long' ? longSteps(fit.steps, longRange) : fit.steps, id.startsWith('long-'));
  const [end, setEnd] = useEnd(t.id);
  if (!fit) return <RunScreen />;
  const range = fit.zone && heartRange(me, fit.zone);
  const target = (st: Step) => st.kind === 'work' && fit.zone
    ? <p className="target">{range && <b>{range[0]} to {range[1]} bpm</b>}<small>{ZONES[fit.zone].feel}</small></p>
    : <p className="target"><small>{fit.note ?? 'Keep it easy and relaxed.'}</small></p>;
  if (!end) return <GuidedRun key={t.id} id={t.id} steps={t.steps} intro={t.intro} target={target} onDone={setEnd} />;
  return (
    <>
      <Band tone="run" title="Well run"><p>{fit.name}, {fmtTime(end.secs)} in total.</p></Band>
      <main><RunForm title="Save this session" from={{ type: fit.type, secs: end.secs, at: end.at, km: gpsKm(end.track) }} onSave={(r) => saveEnd(t.id, me.id, r, { ...gpsPart(end.track), workoutId: id })} /><Discard id={t.id} /></main>
    </>
  );
}

/** A run without a plan: distance first, stop whenever you like. */
export function FreeRun() {
  const me = useProfile();
  const { settings } = useStore();
  const id = `${me.id}-free`;
  const [clock, setClockState] = useState(() => restoreClock(id));
  const [, tick] = useState(0);
  const [voice, setVoice] = useState(true);
  const [end, setEnd] = useEnd(id);
  const { track, gps, onRun, latest } = useTrack(id, settings.gps);
  const running = clock.since !== null && !end;
  const elapsed = elapsedOf(clock);
  useEffect(() => {
    onRun(running, elapsed);
    if (!running) return;
    const t = setInterval(() => tick((n) => n + 1), 500);
    return () => clearInterval(t);
  }, [running]);
  useAwake(running);
  const setClock = (c: Clock) => { setClockState(c); storeClock(c); };
  if (end)
    return (
      <>
        <Band tone="run" title="Well run"><p>{gpsKm(end.track) ? `${gpsKm(end.track)} km in ` : ''}{fmtTime(end.secs)}.</p></Band>
        <main><RunForm title="Save this run" from={{ secs: end.secs, at: end.at, km: gpsKm(end.track) }} onSave={(r) => saveEnd(id, me.id, r, gpsPart(end.track))} /><Discard id={id} /></main>
      </>
    );
  return (
    <main className="player run work">
      <div className="player-top"><a href="#run">Leave</a><button onClick={() => setVoice(!voice)}>{voice ? 'Voice on' : 'Voice off'}</button></div>
      <div className="player-main">
        <h1>{running ? 'Running' : elapsed > 0 ? 'Paused' : 'Ready when you are'}</h1>
        <p className="clock" role="timer">{fmtTime(elapsed)}</p>
        <Live track={track} gps={gps} running={running} voice={voice} />
        {settings.gps && track.metres >= 200 && <p>{pace(elapsed, track.metres / 1000)} on average</p>}
        {!settings.gps && <p>GPS is off, so type the distance in at the end.</p>}
      </div>
      <div className="player-buttons">
        <button className="big" onClick={() => setClock({ ...clock, before: elapsed, since: running ? null : Date.now() })}>{running ? 'Pause' : elapsed > 0 ? 'Resume' : 'Start'}</button>
        {elapsed > 0 && <ConfirmButton className="wide" ask="Tap again to finish" onConfirm={() => { onRun(false, elapsed); storeClock({ ...clock, before: elapsed, since: null, ended: Math.round(elapsed) }); setEnd({ secs: Math.round(elapsed), track: latest(), at: new Date().toISOString() }); }}>Finish</ConfirmButton>}
      </div>
      <p className="small">Keep this screen open. It stays on while you run. If you lock the phone or switch apps, GPS stops and the app joins the gap with a straight line.</p>
    </main>
  );
}

export function RunDetail({ id }: { id: string }) {
  const s = useStore();
  const [edit, setEdit] = useState(false);
  const r = s.runs.find((x) => x.id === id);
  if (!r) return <RunScreen />;
  const session = r.planSession ? planById(r.planSession.split('-')[0])?.sessions.find((x) => x.id === r.planSession) : undefined;
  const says = feedback(r, session);
  const plan = r.planSession ? planById(s.runPlans[r.profileId]) : undefined;
  const sore = s.checks.some((c) => c.profileId === r.profileId && c.pain && dateKey(new Date(c.at)) === dateKey(new Date()));
  // Only for the latest run, while the plan is still going on.
  const redo = !!plan?.gentle && !r.redo && runsOf(s, r.profileId).find((x) => x.planSession)?.id === id && ((r.effort ?? 0) >= 8 || sore);
  const splits = r.splits ?? [];
  const slow = Math.max(...splits);
  const facts: [string, string][] = [
    ['Kind', typeName(typeOf(r))],
    ['Time', fmtTime(r.secs)], ...(r.km ? [['Average pace', `${fmtTime(r.secs / r.km)} /km`] as [string, string]] : []), ...(r.climb !== undefined ? [['Climbed', `${r.climb} m`] as [string, string]] : []), ...(r.cadence ? [['Cadence', `${r.cadence} steps a minute`] as [string, string]] : []),
    ...(r.hill ? [['Hill', r.hill.name], ['Sprints', `${r.hill.reps} x ${r.hill.metres} m, ${(r.hill.slope * 100).toFixed(1)}% slope`]] as [string, string][] : []), ...(r.hr ? [['Average heart rate', `${r.hr} bpm`] as [string, string]] : []), ...(r.peakHr ? [['Max heart rate', `${r.peakHr} bpm`] as [string, string]] : []), ...(r.effort !== undefined ? [['Effort', `${r.effort} of 10`] as [string, string]] : []),
  ];
  return (
    <>
      <Band tone="run" title={r.km ? `${r.km} km` : fmtTime(r.secs)} back="#run"><p>{new Date(r.at).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}{session ? `, ${session.title.toLowerCase()}` : ''}</p></Band>
      <main className="tone-run">
        {edit ? <RunForm title="Change this run" action="Save changes" from={{ ...r, type: typeOf(r) }} onSave={(n) => { update((x) => ({ runs: x.runs.map((o) => (o.id === id ? { ...o, ...n } : o)) })); setEdit(false); }} /> : (
          <>
            <dl className="facts">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
            {says && <p className="note"><b>Your coach says:</b> {says}</p>}
            {redo && <Repeat plan={plan!} note={`${sore ? 'You reported pain today. Rest until it settles.' : 'That run felt hard.'} Doing a week again is normal, and part of how the NHS course works too.`} />}
            {r.field && <p><b>Session:</b> {r.field}.</p>}
            {r.hill && <p className="small">Climb calculated from your sprints and the slope you saved for this hill.</p>}
            {r.gap ? <p className="note">The phone had no GPS for {fmtTime(r.gap)} of this run, so that part is a straight line and the distance may be short.</p> : null}
            {r.route && <RouteView route={r.route} />}
            {r.laps && (
              <section>
                <h2>Laps</h2>
                <table><thead><tr><th>Lap</th><th>Time</th><th>km</th><th>Heart rate</th><th>Pace</th></tr></thead><tbody>{r.laps.map((l, i) => <tr key={i}><td>{i + 1}</td><td>{fmtTime(l.secs)}</td><td>{l.km}</td><td>{l.hr ?? ''}</td><td>{fmtTime(l.secs / l.km)}</td></tr>)}</tbody></table>
              </section>
            )}
            {!r.laps && splits.length > 0 && (
              <section>
                <h2>Kilometre times</h2>
                <ol className="splits">{splits.map((x, i) => <li key={i}><span>{i + 1}</span><i style={{ width: `${(x / slow) * 100}%` }} /><b>{fmtTime(x)}</b></li>)}</ol>
              </section>
            )}
            {!r.route && <p className="small">No route. A run gets a map when this phone's GPS measures it, or when you add it from a GPX file.</p>}
            <div className="actions"><button onClick={() => setEdit(true)}>Change</button><ConfirmButton ask="Tap again to delete" onConfirm={() => { update((x) => ({ runs: x.runs.filter((o) => o.id !== id) })); location.hash = '#run'; }}>Delete run</ConfirmButton></div>
          </>
        )}
      </main>
    </>
  );
}
