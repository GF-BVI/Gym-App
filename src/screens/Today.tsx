import { activities, daysAgo, suggest, weekStart, type Kind } from '../logic/coach';
import { currentFtp } from '../logic/power';
import { update, useProfile, useStore } from '../logic/store';

const NAMES: Record<Kind, string> = { strength: 'Strength', run: 'Run', ride: 'Ride' };

const WORDS: Record<Kind, string> = { strength: 'strength work', run: 'a run', ride: 'a ride' };

/** A barbell that gains a plate for every session this week. */
function WeekBar({ kinds }: { kinds: Kind[] }) {
  const sides = [-1, 1];
  const list = kinds.slice(0, 7);
  const label = kinds.length ? `${kinds.length} sessions this week: ${kinds.map((k) => NAMES[k].toLowerCase()).join(', ')}` : 'No sessions yet this week';
  return (
    <svg className="weekbar" viewBox="0 0 360 130" role="img" aria-label={label}>
      <rect className="bar" x={4} y={62} width={352} height={6} rx={3} />
      {sides.map((s) => (
        <g key={s}>
          <rect className="collar" x={180 + s * 54 - 4} y={54} width={8} height={22} rx={2} />
          {list.map((k, i) => {
            const h = 112 - i * 9;
            return <rect key={i} className={`plate ${k}`} x={180 + s * (68 + i * 15) - 6} y={65 - h / 2} width={12} height={h} rx={3} />;
          })}
        </g>
      ))}
    </svg>
  );
}

export function Today() {
  const s = useStore();
  const me = useProfile();
  const all = activities(s, me.id);
  const start = weekStart(new Date());
  const week = all.filter((a) => new Date(a.at) >= start).reverse();
  const next = suggest(s, me.id);
  const today = all.filter((a) => daysAgo(a.at) === 0);
  const draft = s.drafts[me.id];
  const program = s.programs[me.id];
  const ftp = currentFtp(s, me.id);
  return (
    <>
      <header className="band ink home">
        <div className="who">
          {s.profiles.length > 1 && s.profiles.length < 4 ? s.profiles.map((p) => <SwitchTo key={p.id} id={p.id} name={p.name} on={p.id === me.id} />) : <span>{me.name}</span>}
          <a href="#profiles">Profiles</a>
        </div>
        <WeekBar kinds={week.map((a) => a.kind)} />
        <h1>{week.length === 0 ? 'Empty bar. Load it up.' : `${week.length} session${week.length > 1 ? 's' : ''} on the bar this week`}</h1>
        <p className="key"><span className="strength">Strength</span><span className="run">Run</span><span className="ride">Ride</span></p>
      </header>
      <main>
        {draft && <a className="suggest strength" href="#workout"><small>In progress</small><b>{draft.name}</b><span>Pick up where you left off.</span></a>}
        {!draft && today.length > 0 && <div className="suggest plain"><small>Your trainer says</small><b>Done for today</b><span>You logged {new Intl.ListFormat('en').format([...new Set(today.map((a) => WORDS[a.kind]))])}. Eat, sleep and come back tomorrow.</span></div>}
        {!draft && next && <a className={`suggest ${next.kind}`} href={next.href}><small>Your trainer suggests</small><b>{next.title}</b><span>{next.why}</span></a>}
        {!program && <a className="suggest strength" href="#strength"><small>First step</small><b>Get your strength program</b><span>Built from your goal and your equipment.</span></a>}
        <nav className="list" aria-label="More">
          <a href="#equipment"><b>My equipment</b><span>{s.owned.length + s.custom.length} items</span></a>
          <a href="#library"><b>Exercise library</b><span>See how each one is done</span></a>
          {!s.runPlans[me.id] && <a href="#run"><b>Choose a running plan</b><span>First 5 km or first 10 km</span></a>}
          <a href="#ride"><b>Cycling power</b><span>{ftp ? `FTP ${ftp.watts} W` : 'Take the power test'}</span></a>
          {s.profiles.length === 1 && <a href="#profiles"><b>Add a second person</b><span>Separate program and records</span></a>}
        </nav>
      </main>
    </>
  );
}

function SwitchTo({ id, name, on }: { id: string; name: string; on: boolean }) {
  return <button aria-pressed={on} onClick={() => update(() => ({ activeId: id }))}>{name}</button>;
}
