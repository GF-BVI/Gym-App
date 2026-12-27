import type { EquipId } from '../data/equipment';

import type { Gender } from '../data/benchmarks';

/** How sets and reps are prescribed. */
export type Style = 'strength' | 'muscle' | 'fitness';
export type Focus = 'running' | 'tennis' | 'padel' | 'golf' | 'cycling' | 'fitter' | 'stronger' | 'muscle';

export interface Profile {
  id: string;
  name: string;
  /** Everything the person trains for, at least one. */
  focus: Focus[];
  level: 1 | 2 | 3;
  days: 2 | 3 | 4;
  /** Days a week for runs and rides. Profiles made before this question have none. */
  fitDays?: 0 | 1 | 2 | 3 | 4 | 5;
  /** Kept as a year so that age stays right over time. */
  bornYear?: number;
  gender?: Gender;
  heightCm?: number;
  /** Days of the week the person usually plays, 0 is Sunday. */
  playDays?: number[];
  /** Measured maximum heart rate, when known. */
  maxHr?: number;
  /** The person's own rest between sets in seconds, by exercise. The rest follow their goal. */
  rests?: Record<string, number>;
  /** Body measurements the person wants to reach. */
  bodyGoals?: Partial<Record<MeasureId, BodyGoal>>;
}

export interface OwnedEquipment {
  id: string;
  /** As the person typed it. */
  name: string;
  /** Known equipment this counts as. A home gym can have several stations. */
  unlocks: EquipId[];
  /** Heaviest setting of its weight stack. */
  stackKg?: number;
}

/** A resistance band, with the resistance the person entered for it. */
export interface Band { color: string; kg: number }

/** Loose weights the person owns. */
export interface Weights {
  /** Plate sizes with the total number of plates, both sides together. */
  plates: { kg: number; count: number }[];
  /** Weight of the empty bars. */
  barKg?: number;
  ezKg?: number;
  /** One empty dumbbell, for dumbbells that take plates. */
  dumbKg?: number;
  kettlebells: number[];
  bands: Band[];
}

export type MeasureId = 'weight' | 'waist' | 'belly' | 'hips' | 'chest' | 'shoulders' | 'armL' | 'armR' | 'forearmL' | 'forearmR' | 'thighL' | 'thighR' | 'calfL' | 'calfR' | 'neck' | 'fat'
  | 'pinchChest' | 'pinchAbdomen' | 'pinchThigh' | 'pinchTriceps' | 'pinchHip'
  // Saved before left and right were measured apart.
  | 'arm' | 'thigh' | 'calf';
export interface BodyGoal { target: number; start?: number; /** Local day, YYYY-MM-DD. */ by?: string }
export interface Measurement { id: string; profileId: string; at: string; values: Partial<Record<MeasureId, number>> }

export type GoalKind = 'distance' | 'five' | 'ten' | 'court' | 'firstserve' | 'unforced' | 'greens' | 'serve' | 'carry' | 'longjump' | 'handicap' | 'ftp' | 'pullup' | 'pushup' | 'plank' | 'bench' | 'squat' | 'deadlift';
export interface PersonGoal {
  id: string;
  profileId: string;
  at: string;
  kind: GoalKind;
  target: number;
  /** What the person could do when setting the goal. */
  start?: number;
  /** Day to reach it by, YYYY-MM-DD. */
  by?: string;
}
export type Sport = 'tennis' | 'padel' | 'golf';
export type GolfMode = 'walk' | 'cart' | 'indoor';
export type StatId = 'firstServe' | 'doubleFaults' | 'unforced' | 'netPoints' | 'fairways' | 'greens' | 'putts';
/** A match, game or round. */
export interface Court {
  id: string; profileId: string; at: string; sport: Sport; mins: number; handicap?: number;
  effort?: number; result?: 'won' | 'lost'; stats?: Partial<Record<StatId, number>>;
  /** Average heart rate. */
  hr?: number;
  /** Highest heart rate. */
  peakHr?: number;
  steps?: number;
  /** How a round of golf was played. */
  mode?: GolfMode;
  /** Where it hurt, if anywhere. */
  pain?: string;
}

export type Mark = 1 | 2 | 3;
/** Morning check. 3 is good, 1 is poor. */
export interface Check { id: string; profileId: string; at: string; sleep: Mark; energy: Mark; legs: Mark; pain?: string; sleepHours?: number; restingHr?: number }

export type TestKind = 'longjump' | 'shuttle' | 'pushup' | 'plank' | 'vo2max' | 'serve' | 'carry' | 'run12';
export interface TestResult { id: string; profileId: string; at: string; kind: TestKind; value: number; effort?: number }

export type EventSport = Sport | 'running' | 'cycling';
/** A planned match, round, race or ride, on a local calendar day (YYYY-MM-DD). */
export interface MatchDay { id: string; profileId: string; date: string; sport: EventSport; big: boolean; name?: string; /** Races and rides only. */ km?: number;
  /** Finish time to aim for in a running race, in seconds. */
  target?: number;
  /** Start time as HH:MM. */
  time?: string;
  /** Comes back every week from `date` on. Skipped weeks are listed by their date. */
  repeat?: { until?: string; skip?: string[] };
}

export interface ProgramItem {
  exerciseId: string;
  sets: number;
  /** Rep range, or seconds for timed exercises. */
  min: number;
  max: number;
  /** Name in the published program this came from, when it differs from ours. */
  called?: string;
  note?: string;
  /** Rest between sets in seconds, when the program gives one. */
  rest?: number;
  scheme?: Scheme;
}
/** Ways to count sets that a plain rep range can't hold. `less` goes with a rep goal, the others stand alone. */
export interface Scheme {
  /** Reps for each set, such as 10, 8, 8, 6. */
  reps?: number[];
  /** Reps to reach over all sets together. */
  total?: number;
  /** As many good reps as possible in every set. */
  most?: boolean;
  /** One set of as many reps as possible within this many minutes. */
  minutes?: number;
  /** Share of the one-rep max, for each week in turn. */
  percent?: number[];
  /** One more set with this much less weight, for as many good reps as possible. */
  less?: number;
}

export interface ProgramDay {
  id: string;
  name: string;
  /** Set on a session built for one sport, in programs made before sports were merged. */
  sport?: Sport;
  /** The sports a merged day trains for. */
  sports?: Sport[];
  items: ProgramItem[];
}

export interface Program {
  id: string;
  createdAt: string;
  days: ProgramDay[];
  /** Set when it came from a published program. */
  name?: string;
  from?: string;
  startedAt?: string;
  weeks?: number;
  /** A program that is itself a break from hard training. */
  light?: boolean;
}
export interface SavedProgram extends Program { profileId: string }

/** A program as published, before it is fitted to someone's equipment. */
export interface TemplateItem extends Omit<ProgramItem, 'exerciseId' | 'called'> { name: string; /** Exercises that can stand for it, first choice first. Empty when nothing fits. */ picks: string[] }
export interface Template {
  id: string;
  name: string;
  about?: string;
  author?: string;
  url?: string;
  perWeek?: number;
  weeks?: number;
  notes?: string[];
  light?: boolean;
  days: { name: string; items: TemplateItem[] }[];
}
/** A single workout the person saved, for everyone on this phone. */
export interface OwnWorkout { id: string; name: string; items: ProgramItem[] }
/** When strength training gets lighter. Weeks start on Monday, as YYYY-MM-DD. */
export interface LightPlan { /** Weeks of training before a lighter one. 0 is never. */ every: 0 | 4 | 5 | 6 | 8; planned?: string; /** Training weeks count from here after a skipped one. */ since?: string }

export interface SetLog {
  kg: number;
  /** Band used. Its resistance is kept apart from kg, because it is not weight lifted. */
  band?: Band;
  reps: number;
  /** Effort from 6 (easy) to 10 (nothing left). */
  effort?: number;
  done: boolean;
}

export interface ExerciseLog extends ProgramItem {
  sets: number;
  log: SetLog[];
  advice?: string;
}

export interface Session {
  id: string;
  profileId: string;
  at: string;
  dayId?: string;
  /** Part of a lighter week. It doesn't change what comes next. */
  light?: boolean;
  /** Why the trainer made this session lighter. */
  ease?: string;
  mins?: number;
  /** Effort for the whole session, 0 to 10. */
  effort?: number;
  name: string;
  /** The workout followed on video. Its sets are optional. */
  video?: string;
  items: ExerciseLog[];
}

export interface OwnExercise { id: string; name: string; main: string; helpers: string[]; load: 'barbell' | 'dumbbell' | 'kettlebell' | 'machine' | 'body' | 'time'; how?: string; /** Removed from the lists, but kept so that old workouts still show its name. */ gone?: boolean }
export interface OneRm { id: string; profileId: string; at: string; exerciseId: string; kg: number }
export type RunType = 'long' | 'sprint' | 'lap';
export interface Run { /** Chosen by the person. Without it the session decides, see runtype.ts. */ type?: RunType; id: string; profileId: string; at: string; secs: number; km?: number; planSession?: string; /** From a week that the person does again, so the session is open again. */ redo?: true; workoutId?: string; effort?: number; hr?: number;
  peakHr?: number;
  /** Packed route, see track.ts. */
  route?: string;
  /** Metres climbed. */
  climb?: number;
  /** Seconds for each full kilometre. */
  splits?: number[];
  /** Laps as the watch recorded them. */
  laps?: { secs: number; km: number; hr?: number }[];
  /** Steps a minute. */
  cadence?: number;
  /** Where the route came from. */
  from?: 'phone' | 'file';
  /** Seconds the phone lost GPS during the run. */
  gap?: number;
  /** Sprints on a saved hill, copied so that they outlive it. */
  /** Field session, as planned. */
  field?: string;
  hill?: { name: string; metres: number; reps: number; slope: number };
}
/** A hill the person runs on, shared by everyone on this phone. */
export interface Hill { id: string; name: string; metres: number; /** Metres climbed from bottom to top. */ climb: number }
/** A route planned on the map. */
export interface PlannedRoute { id: string; profileId: string; at: string; name: string; km: number; climb?: number; /** Packed route, see track.ts. */ route: string }
export interface Ride { id: string; profileId: string; at: string; workoutId: string; secs: number; avgWatts?: number; peakWatts?: number; level?: number; rpm?: number; effort?: number; hr?: number; /** Session of the cycling plan, such as 'power-3-1'. */ planSession?: string }
export interface Ftp { id: string; profileId: string; at: string; watts: number }
/** The cycling plan someone follows. Rides before `at` don't count towards it. */
export interface OwnRidePlan { id: 'feel' | 'power'; at: string; rides: 2 | 3; /** Counts how often the plan with watts was started. */ round: number }
export interface LevelReading { level: number; rpm: number; watts: number }

export interface State {
  version: 1;
  profiles: Profile[];
  activeId: string;
  /** Choices for this phone. Maps are off until the person turns them on, because map pictures come from another service. */
  settings: { gps: boolean; /** Beep when a rest between sets is over. */ restSound: boolean; map: boolean; /** Planned routes follow paths, worked out by an online service. */ paths: boolean; /** Planned routes get heights from online height maps. */ heights: boolean; /** The person's rugby field in metres. */ field: { length: number; width: number } };
  equipment: OwnedEquipment[];
  /** Exercises added by the person, shared by everyone on this phone. */
  ownExercises: OwnExercise[];
  weights: Weights;
  measurements: Measurement[];
  goals: PersonGoal[];
  courts: Court[];
  checks: Check[];
  tests: TestResult[];
  matches: MatchDay[];
  /** Smallest weight jump in kg. */
  jumps: { barbell: number; dumbbell: number; kettlebell: number; machine: number };
  programs: Record<string, Program>;
  drafts: Record<string, Session>;
  /** Programs the person switched away from. */
  saved: SavedProgram[];
  /** Published programs that were added on this phone, for everyone who uses it. */
  templates: Template[];
  workouts: OwnWorkout[];
  light: Record<string, LightPlan>;
  sessions: Session[];
  oneRms: OneRm[];
  runPlans: Record<string, string>;
  runs: Run[];
  routes: PlannedRoute[];
  hills: Hill[];
  rides: Ride[];
  ftps: Ftp[];
  ridePlans: Record<string, OwnRidePlan>;
  levels: LevelReading[];
}
