import { useRef, useState } from 'react';
import { SOURCES } from '../data/benchmarks';
import { planById } from '../data/running';
import { choosePlan, doneSessions } from '../logic/runplan';
import { daysAgo } from '../logic/coach';
import { COACH_GOALS, coachId, COACH_WEEKS, LONG_SLOWEST, longPace, nextLevelAt, paceRange, paces, predict, readCoachId, runLevel, startLong, TEST_STEPS, vo2From12, type PaceId } from '../logic/runcoach';
import { didSaveFail, update, useProfile, useStore } from '../logic/store';
import type { Track } from '../logic/track';
import { uid } from '../logic/trainer';
import { Band, Choice, EffortField, fmtDate, fmtTime, NumField } from '../ui/kit';
import { LineChart } from '../ui/LineChart';
import { Cite } from '../ui/Scale';
import { settle } from '../logic/timers';
import { Discard, gpsKm, gpsPart, GuidedRun, RunScreen, useEnd } from './Run';

const PACE_WORDS: Record<PaceId, [string, string]> = { easy: ['Easy and long runs', 'You can chat the whole way. This is zone 2.'], steady: ['Steady runs', 'Strong and even, close to your 10 km pace.'], fast: ['Fast runs', 'About your 12-minute test pace.'] };

export function CoachScreen() {
  const s = useStore();
  const me = useProfile();
  const tests = s.tests.filter((t) => t.profileId === me.id && t.kind === 'run12').sort((a, b) => a.at.localeCompare(b.at));
  const last = tests.at(-1);
  const plan = planById(s.runPlans[me.id]);
  const mine = plan && readCoachId(plan.id);
  const beginner = plan?.id === '5k9' || plan?.id === '5k';
  const done = doneSessions(s, me.id);
  const left = plan?.sessions.filter((x) => !done.has(x.id)).length ?? 0;
  const wish = s.goals.find((g) => g.profileId === me.id && g.kind === 'distance')?.target ?? 5;
  const [goal, setGoal] = useState(mine?.goal ?? (wish > 10 ? 21 : wish > 5 ? 10 : 5));
  const [runs, setRuns] = useState(mine?.runs ?? Math.min(4, Math.max(2, me.fitDays ?? 3)));
  const [metres, setMetres] = useState<number>();
  const [effort, setEffort] = useState<number>();
  const level = last ? runLevel(last.value) : 0;
  const p = last && paces(last.value);
  const up = last && nextLevelAt(last.value);
  const build = () => {
    update((x) => ({ runPlans: { ...x.runPlans, [me.id]: coachId(goal, last!.value, startLong(x, me.id, last!.value), runs, Date.now().toString(36)) } }));
    location.hash = '#run';
  };
  return (
    <>
      <Band tone="run" title={last ? `Level ${level} of 10` : 'Your running coach'} back="#run">
        <p>{last ? `${last.value} m in 12 minutes, ${fmtDate(last.at)}.${up ? ` Level ${level + 1} starts at ${up} m.` : ' That is the top level.'}` : 'Run for 12 minutes. Your coach then sets your level and paces, and builds a four-week plan.'}</p>
        <a className="button light" href="#timer-run12">{last ? 'Test again' : 'Start the test'}</a>
      </Band>
      <main className="tone-run">
        {!last && (
          <section>
            <h2>How it works</h2>
            <ol className="cues">
              <li>Warm up, then cover as much distance as you can in 12 minutes on flat ground. Walking is fine.</li>
              <li>The phone's GPS measures the distance, or you type it in. On a track, count your laps of 400 m.</li>
              <li>You get a level, target paces and a plan. Every four weeks you test again.</li>
            </ol>
            <p className="note">Only take the test if you already exercise regularly and feel healthy. It is a hard effort. If you're new to running or have sore joints, start with the walk and run plan <a href="#run">First steps to 5 km</a>. If you have a heart condition or chest pain, talk to a doctor first. Source: <Cite s={SOURCES.run12} /></p>
          </section>
        )}
        {last && p && (
          <>
            {last.effort !== undefined && last.effort < 7 && <p className="note">You rated the test {last.effort} of 10, so you probably have more in you. Your true level may be higher.</p>}
            {daysAgo(last.at) > 42 && <p className="note">Your last test was more than six weeks ago. Test again when you feel fresh, so that your paces fit.</p>}
            {level === 1 ? (
              <section>
                <h2>Start with First steps to 5 km</h2>
                <p>At this level, short runs with walks in between build you up best. Test again when you finish that plan.</p>
                <button className="primary" onClick={() => { if (!beginner) update((x) => choosePlan(x, me.id, '5k9')); location.hash = '#run'; }}>{beginner ? 'Open my plan' : 'Choose First steps to 5 km'}</button>
              </section>
            ) : (
              <section>
                <h2>{mine && left ? 'Your plan' : 'Build your plan'}</h2>
                {mine && left > 0 && <p>{plan.sessions.length - left} of {plan.sessions.length} runs done. <a href="#run">Open it</a></p>}
                {plan && !mine && left > 0 && <p className="note">You're doing {plan.name}. A coach plan takes its place. The runs you finished stay in your history.</p>}
                <Choice label="Train for" value={goal} onChange={setGoal} options={COACH_GOALS} />
                <Choice label="Runs a week" value={runs} onChange={setRuns} options={[[2, '2'], [3, '3'], [4, '4']]} />
                <button className={mine && left ? undefined : 'primary'} onClick={build}>{mine && left ? 'Build a new plan' : `Build my ${COACH_WEEKS} weeks`}</button>
                <p className="small gap">Each plan has {COACH_WEEKS} weeks with one harder run a week, one long run and easy running around them. The last run is the test again. Your first long run is no longer than your longest in the past 30 days, or than your test distance, with 2 km as the smallest, and each next one grows by at most a tenth.{goal === 21 ? ' A half marathon takes several plans in a row.' : ''} The coach moves a hard run back when you have a match the next day, or did hard work the day before.</p>
              </section>
            )}
            <section>
              <h2>Your paces</h2>
              {longPace(p.easy)[1] > LONG_SLOWEST && <p className="note">Your easy pace is still slower than 8:00 per km. Keep it there, because long runs should be easy. It moves up as you get faster.</p>}
              {(Object.keys(PACE_WORDS) as PaceId[]).map((k) => <p className="row" key={k}><span>{PACE_WORDS[k][0]}<br /><small>{PACE_WORDS[k][1]}</small></span><b>{paceRange(k === 'easy' ? longPace(p[k]) : p[k]).replace(' per km', '')}</b></p>)}
              <p className="small gap">Minutes per km. During coach runs the app shows your live pace and tells you when to ease off. The ranges are our own coaching rule, built on the test and the times below. <a href="#zones">Your heart rate zones</a></p>
            </section>
            <section>
              <h2>What you could run today</h2>
              {COACH_GOALS.map(([km, name]) => <p className="row" key={km}><span>{name}</span><b>{fmtTime(predict(last.value, km === 21 ? 21.0975 : km))}</b></p>)}
              {last.value >= 1000 && <p className="row"><span>Estimated VO2 max</span><b>{vo2From12(last.value).toFixed(0)} ml/kg/min</b></p>}
              <p className="small gap">Calculated from your test, so take them as estimates. Longer races need the training to match. A review of studies put the link between this kind of test and lab-measured VO2 max at 0.78, where 1 is perfect. Sources: <Cite s={SOURCES.run12Formula} />, <Cite s={SOURCES.run12Valid} />, <Cite s={SOURCES.raceTimes} /></p>
            </section>
            {tests.length > 1 && <LineChart title="12-minute test" unit="m" points={tests.map((t) => ({ at: t.at, value: t.value }))} />}
          </>
        )}
        <details className="block">
          <summary>Type in a test you did elsewhere</summary>
          <form className="stack" onSubmit={(e) => { e.preventDefault(); if (!metres || metres < 400) return; update((x) => ({ tests: [...x.tests, { id: uid(), profileId: me.id, at: new Date().toISOString(), kind: 'run12', value: metres, effort }] })); scrollTo(0, 0); }}>
            <NumField whole label="Distance in 12 minutes" unit="m" max={5000} value={metres} onChange={setMetres} />
            <EffortField label="How hard was it?" value={effort} onChange={setEffort} />
            <button disabled={!metres || metres < 400}>Save result</button>
          </form>
        </details>
        <section>
          <h2>What this coach can't do</h2>
          <p>It doesn't get live heart rate from your watch, so it guides you by pace, time and how hard a run feels. The ten levels are our own steps of distance, so they won't match the level Samsung Health shows. It can't judge your running form.</p>
        </section>
      </main>
    </>
  );
}

interface Mark { secs: number; metres: number }
/** The 12-minute test. Works on its own and as the last run of a coach plan. */
export function RunTest({ session }: { session?: string }) {
  const me = useProfile();
  const id = `${me.id}-${session ?? 'run12'}`;
  const key = 'gym-app-test-marks';
  const marks = useRef<{ id: string; from?: Mark; to?: Mark }>((() => { try { const m = JSON.parse(localStorage.getItem(key) ?? ''); if (m.id === id) return m; } catch { /* none */ } return { id }; })());
  const [end, setEnd] = useEnd(id);
  /** Metres of the 12-minute part, when GPS followed all of it. */
  const measured = (track: Track) => {
    const { from, to } = marks.current;
    return from && to && Math.abs(to.secs - from.secs - 720) <= 5 && track.metres > 50 ? Math.round(to.metres - from.metres) : undefined;
  };
  const [metres, setMetres] = useState<number | undefined>(() => (end ? measured(end.track) : undefined));
  const [effort, setEffort] = useState<number>();
  if (session && !planById(session.split('-')[0])) return <RunScreen />;
  const at = TEST_STEPS.findIndex((x) => x.test);
  const onStep = (i: number, secs: number, track: Track) => {
    if (i === 0) marks.current = { id };
    if (i === at) marks.current = { id, from: { secs, metres: track.metres } };
    else if ((i > at || i === -1) && marks.current.from && !marks.current.to) marks.current.to = { secs, metres: track.metres };
    try { localStorage.setItem(key, JSON.stringify(marks.current)); } catch { /* storage unavailable */ }
  };
  if (!end) return <GuidedRun id={id} steps={TEST_STEPS} onStep={onStep} target={(st) => <p className="target"><small>{st.test ? 'As far as you can, at an even pace. Start a little slower than you think.' : 'Easy and relaxed.'}</small></p>}
    onDone={(e) => { setMetres(measured(e.track)); setEnd(e); }} />;
  const save = () => {
    const now = end.at;
    const run = uid();
    update((x) => ({
      tests: [...x.tests, { id: uid(), profileId: me.id, at: now, kind: 'run12', value: metres!, effort }],
      runs: [...x.runs, { ...gpsPart(end.track), id: run, profileId: me.id, at: now, secs: end.secs, km: gpsKm(end.track), effort, ...(session ? { planSession: session } : { workoutId: 'run12' }) }],
    }));
    if (!didSaveFail()) settle(id);
    location.hash = '#coach';
  };
  return (
    <>
      <Band tone="run" title="Test done"><p>Well run. Now the result.</p></Band>
      <main>
        <form className="stack" onSubmit={(e) => { e.preventDefault(); if (metres && metres >= 400) save(); }}>
          <NumField whole label="Distance in the 12 minutes" unit="m" max={5000} value={metres} onChange={setMetres} />
          <p className="small">{metres ? 'GPS can be off by a few percent. Change it if you counted laps.' : 'Type in the distance of the 12-minute part only. It has to be the full 12 minutes.'}</p>
          <EffortField label="How hard was it?" value={effort} onChange={setEffort} />
          <button className="primary" disabled={!metres || metres < 400}>Save and see my level</button>
        </form>
        <Discard id={id} to="#coach" what="test" />
      </main>
    </>
  );
}
