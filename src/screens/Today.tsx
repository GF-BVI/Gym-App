import { activities, daysAgo, isLight, suggest, weekDone, weekStart, type Kind } from '../logic/coach';
import { coming, daysTo, sportsOf, testDueIn } from '../logic/planner';
import { loadCheck } from '../logic/review';
import { openTimers, type Clock } from '../logic/timers';
import { LoadWarning } from './Review';
import { MorningCheck, SportLog } from './Sport';
import { bodyNow, currentFor, FOCUS, GOAL_KINDS, progress, showGoal } from '../logic/goals';
import { currentFtp } from '../logic/power';
import { backupDue, lastBackup, update, useProfile, useStore } from '../logic/store';

const NAMES: Record<Kind, string> = { strength: 'Strength', run: 'Run', ride: 'Ride', court: 'Sport' };

const WORDS: Record<Kind, string> = { strength: 'strength work', run: 'a run', ride: 'a ride', court: 'your sport' };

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
  const done = weekDone(s, me.id);
  const draft = s.drafts[me.id];
  const program = s.programs[me.id];
  const ftp = currentFtp(s, me.id);
  const goals = s.goals.filter((g) => g.profileId === me.id);
  const weight = bodyNow(s, me.id).weight;
  const sports = sportsOf(me);
  const match = coming(s, me.id, new Date(), 14)[0];
  const due = testDueIn(s, me.id);
  const backup = backupDue(s, lastBackup());
  const main = s.matches.filter((m) => m.profileId === me.id && m.big && daysTo(m.date) > 14).sort((a, b) => a.date.localeCompare(b.date))[0];
  return (
    <>
      <header className="band ink home">
        <div className="who">
          {s.profiles.length > 1 && s.profiles.length < 4 ? s.profiles.map((p) => <SwitchTo key={p.id} id={p.id} name={p.name} on={p.id === me.id} />) : <span>{me.name}</span>}
          <a href="#profiles">Profiles</a>
        </div>
        <WeekBar kinds={week.map((a) => a.kind)} />
        <h1>{week.length === 0 ? 'Empty bar. Load it up.' : `${week.length} session${week.length > 1 ? 's' : ''} on the bar this week`}</h1>
        <p className="key"><span className="strength">Strength</span><span className="run">Run</span><span className="ride">Ride</span>{week.some((a) => a.kind === 'court') && <span className="court">Sport</span>}</p>
        <p>Strength {done.strength} of {me.days} days{me.fitDays ? `, fitness ${done.fitness} of ${me.fitDays} days` : ''}</p>
      </header>
      <main>
        {openTimers(me.id).map((c) => <Unfinished key={c.id} c={c} />)}
        {draft && <a className="suggest strength" href="#workout"><small>In progress</small><b>{draft.name}</b><span>Pick up where you left off.</span></a>}
        {!draft && !next && today.some((a) => !isLight(a)) && <div className="suggest plain"><small>Your trainer says</small><b>Done for today</b><span>You logged {new Intl.ListFormat('en').format([...new Set(today.map((a) => WORDS[a.kind]))])}. Eat, sleep and come back tomorrow.</span></div>}
        {!draft && next && <a className={`suggest ${next.kind}`} href={next.href}><small>Your trainer suggests</small><b>{next.title}</b><span>{next.why}</span></a>}
        {!program && <a className="suggest strength" href="#strength"><small>First step</small><b>Get your strength program</b><span>Built from your goal and your equipment.</span></a>}
        {me.fitDays === undefined && <p className="note">How many days a week do you want fitness training? <a href="#profiles">Choose in your profile</a></p>}
        <LoadWarning check={loadCheck(s, me.id)} />
        {backup && <p className="note">{backup.days === null ? 'Your training is only on this phone, and you have no backup yet.' : `Your last backup is ${backup.days} days old.`} <a href="#profiles">Save a backup</a></p>}
        <MorningCheck />
        {due === 0 && <p className="note">It's six weeks since your last fitness tests. <a href="#tests">Plan a test day</a></p>}
        {goals.length > 0 && (
          <section>
            <h2>My goals</h2>
            <div className="goals">
              {goals.map((g) => {
                const now = currentFor(s, me.id, g.kind, g);
                return <a key={g.id} href="#goals"><span><b>{GOAL_KINDS[g.kind].name}</b><small>{now === null ? 'Goal' : `Now ${showGoal(g.kind, now)}, goal`} {showGoal(g.kind, g.target)}</small></span><span className="meter"><i style={{ width: `${progress(g, now) * 100}%` }} /></span></a>;
              })}
            </div>
          </section>
        )}
        {sports.map((sport) => <SportLog key={sport} sport={sport} />)}
        <p><a href="#shot">Fill in a run or match from a Samsung Health screenshot</a></p>
        <nav className="list" aria-label="More">
          {!goals.length && <a href="#goals"><b>Set a goal</b><span>Compare with published figures</span></a>}
          {all.length > 0 && <a href="#review"><b>Weekly review</b><span>What improved, what to change</span></a>}
          <a href="#matches"><b>Season planner</b><span>{match ? `${FOCUS[match.sport].name} ${match.in === 0 ? 'today' : match.in === 1 ? 'tomorrow' : `in ${match.in} days`}` : main ? `Main event in ${Math.round(daysTo(main.date) / 7)} weeks` : 'Add a race or match'}</span></a>
          {all.length > 0 && <a href="#trends"><b>Trends</b><span>Goals, months and fitness</span></a>}
          <a href="#timer-warm-mobility"><b>Mobility</b><span>10 minutes for hips, back and shoulders</span></a>
          <a href="#zones"><b>Training zones</b><span>Zone 2, zone 3 and VO2 max</span></a>
          <a href="#tests"><b>Test day</b><span>{due === null ? 'Jump, shuttle, push-ups and more' : due === 0 ? 'Due now' : `Next in ${due} days`}</span></a>
          <a href="#body"><b>Body measurements</b><span>{weight ? `${weight} kg` : 'Start tracking'}</span></a>
          <a href="#equipment"><b>My equipment</b><span>{s.equipment.length} items</span></a>
          <a href="#library"><b>Exercise library</b><span>See how each one is done</span></a>
          {!s.runPlans[me.id] && <a href="#run"><b>Choose a running plan</b><span>First 5 km or first 10 km</span></a>}
          <a href="#ride"><b>Cycling power</b><span>{ftp ? `FTP ${ftp.watts} W` : 'By effort, then by watts'}</span></a>
          {s.profiles.length === 1 && <a href="#profiles"><b>Add a second person</b><span>Separate program and records</span></a>}
        </nav>
      </main>
    </>
  );
}

/** A run or ride that still waits to be saved, or whose clock was left. */
function Unfinished({ c }: { c: Clock }) {
  const kind = c.id.includes('-ride-') ? 'ride' : c.id.includes('-warm-') ? 'warm-up' : 'run';
  return (
    <a className={`suggest ${kind === 'ride' ? 'ride' : kind === 'run' ? 'run' : 'strength'}`} href={c.href}>
      <small>{c.ended !== undefined ? 'Not saved yet' : c.since ? 'Timer is running' : 'Paused'}</small>
      <b>{c.ended !== undefined ? `Save your ${kind}` : `Back to your ${kind}`}</b>
      <span>{c.ended !== undefined ? 'It is finished, but not in your progress yet.' : 'Pick up where you left off, or finish it.'}</span>
    </a>
  );
}

function SwitchTo({ id, name, on }: { id: string; name: string; on: boolean }) {
  return <button aria-pressed={on} onClick={() => update(() => ({ activeId: id }))}>{name}</button>;
}
