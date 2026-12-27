import { useEffect, useState } from 'react';
import { didSaveFail, useStore } from './logic/store';
import { Body } from './screens/Body';
import { Goals } from './screens/Goals';
import { ExerciseDetail, Library } from './screens/Library';
import { Progress } from './screens/Progress';
import { RideScreen, RideTimer } from './screens/Ride';
import { FitTimer, RunScreen, RunTimer } from './screens/Run';
import { Equipment, Profiles, Welcome } from './screens/Setup';
import { EditPlan, Strength, Workout } from './screens/Strength';
import { Matches, Tests, WarmUp, Zones } from './screens/Sport';
import { WARMUPS } from './data/sports';
import type { Sport } from './logic/types';
import { Today } from './screens/Today';

const TABS = [['today', 'Today'], ['strength', 'Strength'], ['run', 'Run'], ['ride', 'Ride'], ['progress', 'Progress']] as const;
const parent = (r: string) => (/^(library|exercise|edit|workout)/.test(r) ? 'strength' : /^(equipment|profiles|goals|matches)/.test(r) ? 'today' : r === 'body' || r === 'tests' ? 'progress' : r === 'zones' ? 'run' : r);
const route = () => location.hash.slice(1) || 'today';

function Screen({ r }: { r: string }) {
  if (r.startsWith('exercise-')) return <ExerciseDetail id={r.slice(9)} />;
  if (r.startsWith('timer-run-')) return <RunTimer key={r} id={r.slice(10)} />;
  if (r.startsWith('timer-ride-')) return <RideTimer key={r} id={r.slice(11)} />;
  if (r.startsWith('timer-fit-')) return <FitTimer key={r} id={r.slice(10)} />;
  if (r.startsWith('timer-warm-') && r.slice(11) in WARMUPS) return <WarmUp key={r} sport={r.slice(11) as Sport} />;
  switch (r) {
    case 'strength': return <Strength />;
    case 'edit-plan': return <EditPlan />;
    case 'workout': return <Workout />;
    case 'library': return <Library />;
    case 'run': return <RunScreen />;
    case 'ride': return <RideScreen />;
    case 'progress': return <Progress />;
    case 'goals': return <Goals />;
    case 'matches': return <Matches />;
    case 'tests': return <Tests />;
    case 'zones': return <Zones />;
    case 'body': return <Body />;
    case 'equipment': return <Equipment />;
    case 'profiles': return <Profiles />;
    default: return <Today />;
  }
}

export function App() {
  const s = useStore();
  const [r, setR] = useState(route);
  useEffect(() => {
    const on = () => { setR(route()); scrollTo(0, 0); };
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);
  if (!s.profiles.length) return <Welcome />;
  return (
    <>
      {didSaveFail() && <p className="note alert" role="alert">This browser isn't saving your data. Free up space or leave private browsing before you log anything.</p>}
      <Screen key={s.activeId} r={r} />
      {!r.startsWith('timer-') && (
        <nav className="tabs" aria-label="Main">
          {TABS.map(([id, name]) => <a key={id} href={`#${id}`} className={id} aria-current={parent(r) === id ? 'page' : undefined}>{name}</a>)}
        </nav>
      )}
    </>
  );
}
