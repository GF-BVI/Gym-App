import { useEffect, useState } from 'react';
import { didSaveFail, useStore } from './logic/store';
import { Body, BodyAdd, BodyCalc, BodyGoals, BodyPart, BodyPhotos } from './screens/Body';
import { Goals } from './screens/Goals';
import { ExerciseDetail, Library, OwnExerciseForm } from './screens/Library';
import { Progress } from './screens/Progress';
import { RideScreen, RideTimer } from './screens/Ride';
import { MEASURE_IDS } from './logic/goals';
import type { MeasureId } from './logic/types';
import { CoachScreen, RunTest } from './screens/Coach';
import { PlannerScreen, RouteDetail } from './screens/Planner';
import { FitTimer, FreeRun, RunDetail, RunScreen, RunTimer } from './screens/Run';
import { FieldCones, FieldEight, FieldLines, FieldTimer } from './screens/Field';
import { HillDetail, HillsScreen, HillTimer } from './screens/Hills';
import { ShotScreen } from './screens/Shot';
import { planById } from './data/running';
import { Equipment, Profiles, Welcome } from './screens/Setup';
import { EditPlan, Strength, Workout } from './screens/Strength';
import { Routine, Tests, WarmUp, Zones } from './screens/Sport';
import { ROUTINES, WARMUPS } from './data/sports';
import type { Sport } from './logic/types';
import { Calendar } from './screens/Calendar';
import { CourtEdit, RideEdit, SessionEdit } from './screens/Edit';
import { Review } from './screens/Review';
import { Trends } from './screens/Trends';
import { dateKey } from './logic/planner';
import { ProgramAdd, ProgramDetail, Programs } from './screens/Programs';
import { VideoWorkoutDetail, VideoWorkouts, WorkoutDetail, Workouts } from './screens/Workouts';
import { Today } from './screens/Today';
import { RestBar } from './ui/Rest';
import { DataProblem } from './ui/Safety';

const TABS = [['today', 'Today'], ['strength', 'Strength'], ['run', 'Run'], ['ride', 'Ride'], ['body', 'Body'], ['progress', 'Progress']] as const;
const parent = (r: string) => (/^(program|own-exercise|session|videos|library|exercise|edit|workout)/.test(r) ? 'strength' : /^(equipment|profiles|goals|matches)/.test(r) ? 'today' : r.startsWith('body') ? 'body' : r === 'tests' || r === 'review' || r === 'trends' || /^(lifted|ridden|played)-/.test(r) ? 'progress' : /^(run|zones|coach|plan|route|shot|hill|field)/.test(r) ? 'run' : r);
const route = () => location.hash.slice(1) || 'today';

function Screen({ r }: { r: string }) {
  if (r.startsWith('exercise-')) return <ExerciseDetail id={r.slice(9)} />;
  if (r.startsWith('programs-')) return <Programs />;
  if (r.startsWith('program-') && r !== 'program-add') return <ProgramDetail key={r} id={r.slice(8)} />;
  if (r.startsWith('session-video-')) return <VideoWorkoutDetail key={r} id={r.slice(8)} />;
  if (r.startsWith('session-')) return <WorkoutDetail key={r} id={r.slice(8)} />;
  if (r === 'timer-run12') return <RunTest key={r} />;
  if (r.startsWith('timer-run-') && planById(r.slice(10).split('-')[0])?.sessions.find((x) => x.id === r.slice(10))?.test) return <RunTest key={r} session={r.slice(10)} />;
  if (r.startsWith('timer-run-')) return <RunTimer key={r} id={r.slice(10)} />;
  if (r.startsWith('timer-ride-')) return <RideTimer key={r} id={r.slice(11)} />;
  if (r.startsWith('timer-fit-')) return <FitTimer key={r} id={r.slice(10)} />;
  if (r.startsWith('timer-hill-')) return <HillTimer key={r} code={r.slice(11)} />;
  if (r.startsWith('timer-field-')) return <FieldTimer key={r} code={r.slice(12)} />;
  if (r.startsWith('hill-')) return <HillDetail key={r} id={r.slice(5)} />;
  if (r.startsWith('timer-warm-') && r.slice(11) in WARMUPS) return <WarmUp key={r} sport={r.slice(11) as Sport} />;
  if (r.startsWith('timer-warm-') && r.slice(11) in ROUTINES) return <Routine key={r} id={r.slice(11)} />;
  if (r.startsWith('lifted-')) return <SessionEdit key={r} id={r.slice(7)} />;
  if (r.startsWith('ridden-')) return <RideEdit key={r} id={r.slice(7)} />;
  if (/^matches-\d{4}-\d\d-\d\d$/.test(r)) return <Calendar key={r} day={r.slice(8)} />;
  if (r.startsWith('played-')) return <CourtEdit key={r} id={r.slice(7)} />;
  if (r === 'timer-free') return <FreeRun key={r} />;
  if (r.startsWith('route-')) return <RouteDetail key={r} id={r.slice(6)} />;
  if (r.startsWith('run-')) return <RunDetail key={r} id={r.slice(4)} />;
  if (r.startsWith('body-') && MEASURE_IDS.includes(r.slice(5) as MeasureId)) return <BodyPart key={r} m={r.slice(5) as MeasureId} />;
  switch (r) {
    case 'strength': return <Strength />;
    case 'edit-plan': return <EditPlan />;
    case 'workout': return <Workout />;
    case 'videos': return <VideoWorkouts />;
    case 'workouts': return <Workouts />;
    case 'programs': return <Programs />;
    case 'program-add': return <ProgramAdd />;
    case 'library': return <Library />;
    case 'run': return <RunScreen />;
    case 'coach': return <CoachScreen />;
    case 'plan': return <PlannerScreen />;
    case 'field-lines': return <FieldLines />;
    case 'field-eight': return <FieldEight />;
    case 'field-cones': return <FieldCones />;
    case 'hills': return <HillsScreen />;
    case 'shot': return <ShotScreen />;
    case 'ride': return <RideScreen />;
    case 'progress': return <Progress />;
    case 'review': return <Review />;
    case 'trends': return <Trends />;
    case 'own-exercise': return <OwnExerciseForm />;
    case 'goals': return <Goals />;
    case 'matches': return <Calendar />;
    case 'tests': return <Tests />;
    case 'zones': return <Zones />;
    case 'body': return <Body />;
    case 'body-calc': return <BodyCalc />;
    case 'body-goals': return <BodyGoals />;
    case 'body-photos': return <BodyPhotos />;
    case 'body-add': return <BodyAdd />;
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
  // An app that stays open overnight must not show yesterday's advice.
  const [day, setDay] = useState(() => dateKey(new Date()));
  useEffect(() => {
    const look = () => setDay(dateKey(new Date()));
    const t = setInterval(look, 60000);
    document.addEventListener('visibilitychange', look);
    addEventListener('focus', look);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', look); removeEventListener('focus', look); };
  }, []);
  if (!s.profiles.length) return <Welcome />;
  return (
    <>
      {didSaveFail() && <p className="note alert" role="alert">This browser isn't saving your data. Free up space or leave private browsing before you log anything.</p>}
      {r === 'today' && <DataProblem />}
      <Screen key={r === 'today' ? `${s.activeId} ${day}` : s.activeId} r={r} />
      {!r.startsWith('timer-') && <RestBar />}
      {!r.startsWith('timer-') && (
        <nav className="tabs" aria-label="Main">
          {TABS.map(([id, name]) => <a key={id} href={`#${id}`} className={id} aria-current={parent(r) === id ? 'page' : undefined}>{name}</a>)}
        </nav>
      )}
    </>
  );
}
