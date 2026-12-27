import { useState } from 'react';
import { SOURCES } from '../data/benchmarks';
import { weekStart } from '../logic/coach';
import { HIGH, weekReview, type LoadCheck } from '../logic/review';
import { useProfile, useStore } from '../logic/store';
import { Band, fmtDate } from '../ui/kit';
import { growing } from '../logic/volume';
import { MuscleTable, MuscleWhy } from '../ui/MuscleSets';
import { Cite } from '../ui/Scale';

/** Shown when the last seven days are far above what the person is used to. */
export function LoadWarning({ check }: { check: LoadCheck | null }) {
  if (check?.level !== 'high') return null;
  return <p className="note" role="status"><b>Your training jumped.</b> The last seven days add up to {check.recent.toLocaleString()}, about {Math.round((check.change - 1) * 100)}% above your usual {check.usual.toLocaleString()} a week. Make the next few days easy.</p>;
}

export function Review() {
  const s = useStore();
  const me = useProfile();
  // Early in the week there is more to learn from the week before.
  const [back, setBack] = useState(() => ((new Date().getDay() + 6) % 7 < 3 ? 1 : 0));
  const monday = weekStart(new Date());
  monday.setDate(monday.getDate() - 7 * back);
  const r = weekReview(s, me.id, monday);
  const last = new Date(r.to);
  last.setDate(last.getDate() - 1);
  const list = (items: string[]) => <ul>{items.map((x) => <li key={x}>{x}</li>)}</ul>;
  const facts: [string, string][] = [
    ['Strength days', `${r.strength} of ${me.days}`], ['Fitness days', me.fitDays ? `${r.fitness} of ${me.fitDays}` : String(r.fitness)],
    ['Training load', r.load.toLocaleString()], ['Week before', r.before === null ? 'None' : r.before.toLocaleString()],
  ];
  return (
    <>
      <Band tone="progress" title={back === 0 ? 'This week' : back === 1 ? 'Last week' : `${back} weeks ago`} back="#progress"><p>{fmtDate(r.from.toISOString())} to {fmtDate(last.toISOString())}. {r.sessions} session{r.sessions === 1 ? '' : 's'}{r.over ? '' : ' so far'}.</p></Band>
      <main>
        <div className="actions"><button onClick={() => setBack(back + 1)}>Week before</button><button disabled={!back} onClick={() => setBack(back - 1)}>Week after</button></div>
        {!r.sessions ? <p className="note">Nothing was logged in this week.</p> : (
          <>
            <dl className="facts gap">{facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
            <section><h2>What improved</h2>{r.better.length ? list(r.better) : <p>No new bests{r.over ? '' : ' yet'}. That is normal in most weeks.</p>}</section>
            {r.stuck.length > 0 && <section><h2>What is stuck</h2>{list(r.stuck)}</section>}
            <section><h2>What to do next</h2>{list(r.next)}</section>
            {r.strength > 0 && <section><h2>Sets per muscle</h2><MuscleTable volume={r.volume} level={me.level} targets={growing(me)} /><MuscleWhy /></section>}
            <section>
              <h2>Active minutes</h2>
              <p className="figure-line"><b>{r.active}</b> of 150 minutes</p>
              <p className="small">Runs, rides and matches, with their warm-ups. Golf with a cart and strength work are not counted. Adults are advised to do at least 150 minutes of moderate activity a week, or half that if it is vigorous, with strength work on top. Source: <Cite s={SOURCES.who} /></p>
            </section>
          </>
        )}
        <p className="small">Load is minutes times effort. The app warns you when seven days reach {HIGH} times the average of the four weeks before. That threshold is our own rule for spotting a jump. It does not predict injuries, and researchers have criticised the use of such ratios for that. Source: <Cite s={SOURCES.loadRatio} /></p>
      </main>
    </>
  );
}
