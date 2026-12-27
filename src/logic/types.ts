import type { EquipId } from '../data/equipment';

export type Goal = 'strength' | 'muscle' | 'fitness';

export interface Profile {
  id: string;
  name: string;
  goal: Goal;
  level: 1 | 2 | 3;
  days: 2 | 3 | 4;
  weightKg?: number;
}

export interface CustomEquipment {
  id: string;
  name: string;
  /** Unlocks the same exercises as this item. */
  like?: EquipId;
}

export interface ProgramItem {
  exerciseId: string;
  sets: number;
  /** Rep range, or seconds for timed exercises. */
  min: number;
  max: number;
}

export interface ProgramDay {
  id: string;
  name: string;
  items: ProgramItem[];
}

export interface Program {
  id: string;
  createdAt: string;
  days: ProgramDay[];
}

export interface SetLog {
  kg: number;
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
  name: string;
  items: ExerciseLog[];
}

export interface OneRm { id: string; profileId: string; at: string; exerciseId: string; kg: number }
export interface Run { id: string; profileId: string; at: string; secs: number; km?: number; planSession?: string }
export interface Ride { id: string; profileId: string; at: string; workoutId: string; secs: number; avgWatts?: number; peakWatts?: number; level?: number; rpm?: number }
export interface Ftp { id: string; profileId: string; at: string; watts: number }
export interface LevelReading { level: number; rpm: number; watts: number }

export interface State {
  version: 1;
  profiles: Profile[];
  activeId: string;
  owned: string[];
  custom: CustomEquipment[];
  /** Smallest weight jump in kg. */
  jumps: { barbell: number; dumbbell: number; kettlebell: number; machine: number };
  programs: Record<string, Program>;
  drafts: Record<string, Session>;
  sessions: Session[];
  oneRms: OneRm[];
  runPlans: Record<string, '5k' | '10k'>;
  runs: Run[];
  rides: Ride[];
  ftps: Ftp[];
  levels: LevelReading[];
}
