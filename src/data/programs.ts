import type { Source } from './benchmarks';
import { SOURCES } from './benchmarks';

/** One line of a published program: its own name there, exercises that can stand for it (first choice first), sets and range. */
export type Slot = [name: string, picks: string[], sets: number, min: number, max: number];
export interface Published {
  id: string;
  name: string;
  /** What the person sees first. */
  about: string;
  perWeek: number;
  notes: string[];
  days: { name: string; slots: Slot[] }[];
  sources: Source[];
}

const LUNGE: Slot = ['Forward lunge', ['db-lunge', 'reverse-lunge'], 3, 5, 10];
const LEG_HOLD: Slot = ['Bent-leg raise', ['bent-leg-hold'], 3, 30, 60];
const QUAD: Slot = ['Quadraplex', ['bird-dog'], 3, 30, 60];
const SQUAT = ['back-squat', 'smith-squat', 'leg-press', 'goblet-squat', 'cable-squat', 'bw-squat'];
const BENCH = ['bench-press', 'db-bench', 'chest-press-machine', 'smith-bench', 'pushup', 'incline-pushup'];
const ROW = ['bent-row', 'cable-row', 'db-row', 'band-row', 'inverted-row', 'prone-w'];
const PRESS = ['overhead-press', 'db-shoulder-press', 'shoulder-press-machine', 'smith-ohp', 'pike-pushup', 'incline-pushup'];
const PULL = ['lat-pulldown', 'pullup', 'chin-up', 'band-pulldown', 'db-pullover', 'prone-w'];

/** Programs from US government publications, and well-known methods. All words are our own. */
export const PUBLISHED: Published[] = [
  {
    id: 'army', name: 'US Army strength week', perWeek: 3,
    about: 'The three strength days from a sample training week in a US Army fitness test guide of 2018.',
    notes: [
      'Sets and reps come from the guide. Where it gives a range of sets, this uses the highest.',
      'The guide puts running on the days in between and adds warm-up, stability and recovery drills. Those are not included here. The Run tab has hill runs and intervals.',
      'The Army has since changed its test, so use this as general strength training and not to prepare for the test.',
    ],
    days: [
      { name: 'Army day 1', slots: [LUNGE, ['Sumo squat', ['sumo-squat', 'bw-squat'], 3, 12, 15], LEG_HOLD, QUAD] },
      { name: 'Army day 2', slots: [LUNGE, ['Incline bench', ['incline-db', 'db-bench', 'chest-press-machine', 'pushup', 'incline-pushup'], 3, 8, 10], ['Overhead push-press', PRESS, 3, 5, 10], ['Bent-over row', ROW, 3, 8, 10], LEG_HOLD, QUAD] },
      { name: 'Army day 3', slots: [LUNGE, ['Alternating grip pull-up', ['pullup', 'chin-up', 'band-pulldown', 'lat-pulldown', 'db-pullover', 'prone-w'], 1, 5, 10], ['Power jump', ['squat-jump'], 1, 5, 10], ['Leg tuck and twist', ['leg-tuck-twist'], 2, 5, 10]] },
    ],
    sources: [SOURCES.armyGuide],
  },
  {
    id: 'nia', name: 'Gentle home workout', perWeek: 2,
    about: 'Strength exercises from a booklet by the US National Institute on Aging. Good for a first month, a comeback or a light day.',
    notes: [
      'The booklet suggests 3 sets of 10 to 15 for each exercise. It was written for older adults, and its balance and stretching parts are left out here.',
      'It says nothing about days a week. Two is our own suggestion.',
    ],
    days: [{ name: 'Gentle workout', slots: [['Wall push-up', ['incline-pushup'], 3, 10, 15], ['Overhead arm raise', ['db-shoulder-press', 'pike-pushup'], 3, 10, 15], ['Back leg raise', ['back-leg-raise'], 3, 10, 15], ['Side leg raise', ['side-leg-raise'], 3, 10, 15], ['Toe stand', ['bw-calf'], 3, 10, 15]] }],
    sources: [SOURCES.niaWorkout],
  },
  {
    id: '5x5', name: '5x5 strength', perWeek: 3,
    about: 'Five sets of five on a few big lifts. Two workouts take turns, with a rest day between them.',
    notes: [
      'This is the layout that StrongLifts describes: squat every time, bench press and row on one day, overhead press and one set of deadlifts on the other. The app is not connected to StrongLifts.',
      'Add weight when you finish every set of five. If you miss reps, StrongLifts repeats the weight. Your trainer here lowers it a little instead.',
      'Start light. Five sets get heavy within weeks.',
    ],
    days: [
      { name: '5x5 day A', slots: [['Squat', SQUAT, 5, 5, 5], ['Bench press', BENCH, 5, 5, 5], ['Barbell row', ROW, 5, 5, 5]] },
      { name: '5x5 day B', slots: [['Squat', SQUAT, 5, 5, 5], ['Overhead press', PRESS, 5, 5, 5], ['Deadlift', ['deadlift', 'barbell-rdl', 'dumbbell-rdl', 'pull-through', 'kb-swing', 'single-leg-rdl', 'glute-bridge'], 1, 5, 5]] },
    ],
    sources: [SOURCES.fiveByFive],
  },
  {
    id: 'ppl', name: 'Push, pull, legs', perWeek: 3,
    about: 'One day for pressing, one for pulling and one for legs. A common way to split up a week.',
    notes: [
      'The split is the method. The exercises, 3 sets and 8 to 12 reps are our own choice.',
      'You can run it once or twice a week. A review of 14 studies found no real difference in strength or muscle between split and full-body programs with the same amount of work, so pick what you enjoy.',
    ],
    days: [
      { name: 'Push', slots: [['Chest press', BENCH, 3, 8, 12], ['Shoulder press', PRESS, 3, 8, 12], ['Chest fly', ['pec-deck', 'cable-crossover', 'db-fly'], 3, 8, 12], ['Side raise', ['lateral-raise'], 3, 8, 12], ['Triceps', ['triceps-pushdown', 'db-triceps', 'close-grip-bench', 'dips'], 3, 8, 12]] },
      { name: 'Pull', slots: [['Pulldown', PULL, 3, 8, 12], ['Row', ROW, 3, 8, 12], ['Rear shoulders', ['face-pull', 'rear-fly', 'band-pull-apart'], 3, 8, 12], ['Curl', ['preacher-curl', 'db-curl', 'ez-curl', 'cable-curl'], 3, 8, 12]] },
      { name: 'Legs', slots: [['Squat', SQUAT, 3, 8, 12], ['Hip hinge', ['barbell-rdl', 'dumbbell-rdl', 'pull-through', 'single-leg-rdl', 'glute-bridge'], 3, 8, 12], ['Knee extension', ['leg-extension', 'split-squat', 'reverse-lunge'], 3, 8, 12], ['Leg curl', ['leg-curl', 'glute-bridge'], 3, 8, 12], ['Calves', ['calf-machine', 'db-calf', 'bw-calf'], 3, 8, 12]] },
    ],
    sources: [SOURCES.ppl, SOURCES.splitReview],
  },
];
