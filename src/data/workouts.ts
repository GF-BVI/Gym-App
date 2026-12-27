import type { Slot } from './programs';

export type WorkoutGoal = 'strength' | 'muscle' | 'fitness' | 'sport' | 'easy';
export const GOAL_NAMES: Record<WorkoutGoal, string> = { strength: 'Get stronger', muscle: 'Build muscle', fitness: 'Get fitter', sport: 'For my sport', easy: 'Easy day' };
export const LEVEL_NAMES = { 1: 'Beginner', 2: 'Intermediate', 3: 'Advanced' } as const;

export interface LibraryWorkout {
  id: string;
  name: string;
  goal: WorkoutGoal;
  level: 1 | 2 | 3;
  about: string;
  /** Seconds between sets. */
  rest: number;
  slots: Slot[];
}

const w = (id: string, name: string, goal: WorkoutGoal, level: 1 | 2 | 3, rest: number, about: string, slots: Slot[]): LibraryWorkout => ({ id, name, goal, level, about, rest, slots });

const squat = ['back-squat', 'smith-squat', 'leg-press', 'goblet-squat', 'cable-squat', 'bw-squat'];
const easySquat = ['goblet-squat', 'cable-squat', 'leg-press', 'bw-squat'];
const hinge = ['barbell-rdl', 'dumbbell-rdl', 'pull-through', 'single-leg-rdl', 'glute-bridge'];
const chest = ['chest-press-machine', 'db-bench', 'bench-press', 'smith-bench', 'pushup', 'incline-pushup'];
const row = ['cable-row', 'db-row', 'bent-row', 'band-row', 'inverted-row', 'prone-w'];
const pull = ['lat-pulldown', 'pullup', 'band-pulldown', 'db-pullover', 'prone-w'];
const press = ['db-shoulder-press', 'overhead-press', 'shoulder-press-machine', 'smith-ohp', 'pike-pushup', 'incline-pushup'];
const lunge = ['db-lunge', 'cable-split-squat', 'reverse-lunge'];
const calf = ['calf-machine', 'db-calf', 'bw-calf'];
const rear = ['face-pull', 'rear-fly', 'band-pull-apart', 'prone-w'];
const biceps = ['preacher-curl', 'db-curl', 'ez-curl', 'cable-curl'];
const triceps = ['triceps-pushdown', 'db-triceps', 'dips'];
const cuff = ['pulley-external-rotation', 'band-external-rotation', 'rear-fly', 'prone-w'];
const turn = ['pulley-rotation', 'band-rotation', 'leg-tuck-twist'];
const chop = ['pulley-chop', 'band-rotation', 'leg-tuck-twist'];

/** Our own sessions. Each slot names the job and lists exercises that can do it, first choice first. */
export const LIBRARY: LibraryWorkout[] = [
  w('start-a', 'First steps A', 'fitness', 1, 90, 'Five basic moves for the whole body. Take turns with First steps B.', [
    ['Squat', easySquat, 2, 10, 12], ['Chest press', ['chest-press-machine', 'incline-pushup'], 2, 10, 12], ['Row', row, 2, 10, 12], ['Hips', ['glute-bridge'], 2, 10, 15], ['Middle', ['dead-bug'], 2, 8, 10]]),
  w('start-b', 'First steps B', 'fitness', 1, 90, 'The partner of First steps A, with a hip hinge and an overhead pull.', [
    ['Hip hinge', ['pull-through', 'dumbbell-rdl', 'glute-bridge'], 2, 10, 12], ['Pulldown', ['lat-pulldown', 'band-row', 'prone-w'], 2, 10, 12], ['Shoulder press', ['db-shoulder-press', 'incline-pushup'], 2, 10, 12], ['Lunge', ['reverse-lunge'], 2, 8, 10], ['Side plank', ['side-plank'], 2, 15, 30]]),
  w('full-gym', 'Whole body on the home gym', 'muscle', 1, 90, 'Seven stations, front to back. No bar to load.', [
    ['Knee extension', ['leg-extension', 'goblet-squat', 'bw-squat'], 3, 10, 12], ['Chest press', chest, 3, 8, 12], ['Pulldown', pull, 3, 8, 12], ['Leg curl', ['leg-curl', 'glute-bridge'], 3, 10, 12], ['Low row', row, 3, 8, 12], ['Curl', biceps, 2, 10, 12], ['Pushdown', triceps, 2, 10, 12]]),
  w('full-strong', 'Whole body, heavy', 'strength', 2, 150, 'Four big lifts with long rests. Stop a rep or two before you would fail.', [
    ['Squat', squat, 4, 4, 6], ['Chest press', ['bench-press', 'db-bench', 'chest-press-machine', 'pushup'], 4, 4, 6], ['Row', ['bent-row', 'cable-row', 'db-row', 'inverted-row'], 4, 5, 8], ['Hip hinge', ['deadlift', 'barbell-rdl', 'dumbbell-rdl', 'pull-through', 'single-leg-rdl'], 2, 4, 6]]),
  w('full-short', 'Short on time', 'muscle', 1, 60, 'One push, one pull and one leg exercise. A review of time-saving training names these three as the least to include.', [
    ['Legs', ['leg-press', 'goblet-squat', 'cable-squat', 'bw-squat'], 3, 8, 12], ['Push', chest, 3, 8, 12], ['Pull', pull, 3, 8, 12]]),
  w('full-db', 'Dumbbells only, whole body', 'muscle', 2, 90, 'Everything from one pair of dumbbells, with one leg at a time to make light weights count.', [
    ['Split squat', ['split-squat', 'db-lunge', 'reverse-lunge'], 3, 8, 10], ['Press', ['db-bench', 'db-floor-press', 'pushup'], 3, 8, 12], ['One-arm row', ['db-row', 'band-row', 'prone-w'], 3, 8, 12], ['Hip hinge', ['dumbbell-rdl', 'single-leg-rdl'], 3, 8, 12], ['Side raise', ['lateral-raise', 'pike-pushup'], 2, 12, 15], ['Weighted hold', ['static-hold', 'plank'], 2, 30, 45]]),
  w('full-none', 'No equipment', 'fitness', 1, 60, 'For travel or a busy day. Needs only floor space and a step.', [
    ['Squat', ['bw-squat'], 3, 12, 20], ['Push-up', ['pushup', 'incline-pushup'], 3, 6, 15], ['Single-leg hinge', ['single-leg-rdl', 'glute-bridge'], 3, 8, 12], ['Back', ['prone-w'], 3, 10, 15], ['Step-up', ['step-up', 'reverse-lunge'], 2, 8, 12], ['Side plank', ['side-plank'], 2, 20, 40]]),
  w('upper-even', 'Upper body, push and pull in balance', 'muscle', 2, 90, 'As much pulling as pushing, and rear shoulders before arms.', [
    ['Chest press', ['db-bench', 'bench-press', 'chest-press-machine', 'pushup'], 3, 8, 12], ['Row', row, 3, 8, 12], ['Shoulder press', press, 3, 8, 12], ['Pulldown', pull, 3, 8, 12], ['Rear shoulders', rear, 2, 12, 15], ['Curl', biceps, 2, 10, 12], ['Triceps', triceps, 2, 10, 12]]),
  w('upper-heavy', 'Upper body, heavy', 'strength', 2, 150, 'Two presses and two pulls for five reps or so, then shoulder care.', [
    ['Bench press', ['bench-press', 'db-bench', 'chest-press-machine', 'pushup'], 4, 4, 6], ['Pull-up or pulldown', ['pullup', 'lat-pulldown', 'band-pulldown', 'inverted-row'], 4, 4, 6], ['Overhead press', ['overhead-press', 'db-shoulder-press', 'smith-ohp', 'pike-pushup'], 3, 5, 8], ['Row', ['bent-row', 'cable-row', 'db-row', 'inverted-row'], 3, 5, 8], ['Shoulder rotation', cuff, 2, 12, 15]]),
  w('lower-even', 'Legs and hips', 'muscle', 2, 90, 'Front and back of the legs get the same amount of work.', [
    ['Squat', squat, 3, 8, 10], ['Hip hinge', hinge, 3, 8, 10], ['Lunge', lunge, 2, 8, 12], ['Leg curl', ['leg-curl', 'glute-bridge'], 3, 10, 12], ['Calves', calf, 3, 12, 15], ['Middle', ['pulley-hold', 'plank'], 2, 20, 40]]),
  w('lower-heavy', 'Legs, heavy', 'strength', 2, 180, 'Squat and hinge for few reps with full rests, then single-leg work.', [
    ['Squat', squat, 5, 4, 6], ['Hip hinge', hinge, 3, 5, 8], ['Split squat', ['split-squat', 'cable-split-squat', 'db-lunge', 'reverse-lunge'], 3, 6, 8], ['Calves', calf, 3, 8, 12]]),
  w('glutes', 'Glutes and hips', 'muscle', 1, 75, 'Hip thrusts first, then the outer and inner hips.', [
    ['Hip thrust', ['db-hip-thrust', 'hip-thrust', 'glute-bridge'], 4, 8, 12], ['Romanian deadlift', ['dumbbell-rdl', 'pull-through', 'single-leg-rdl'], 3, 10, 12], ['Side lunge', ['db-lateral-lunge', 'lateral-lunge'], 2, 8, 10], ['Outer thigh', ['hip-abduction', 'side-leg-raise'], 2, 12, 15], ['Inner thigh', ['hip-adduction', 'sumo-squat', 'bw-squat'], 2, 12, 15]]),
  w('chest-back', 'Chest and back in turns', 'muscle', 2, 60, 'Do one set of a press, rest a minute, then one set of a pull. The other side rests while you work.', [
    ['Incline press', ['incline-db', 'chest-press-machine', 'pushup', 'incline-pushup'], 3, 8, 12], ['Row', row, 3, 8, 12], ['Chest fly', ['pec-deck', 'cable-crossover', 'db-fly', 'incline-pushup'], 3, 10, 15], ['Pulldown', pull, 3, 8, 12]]),
  w('shoulders-arms', 'Shoulders and arms', 'muscle', 1, 60, 'A shorter day for the end of the week.', [
    ['Shoulder press', press, 3, 8, 12], ['Side raise', ['lateral-raise', 'band-pull-apart'], 3, 12, 15], ['Hammer curl', ['hammer-curl', 'cable-curl', 'db-curl'], 3, 8, 12], ['Triceps', triceps, 3, 8, 12], ['Rear shoulders', rear, 2, 12, 15]]),
  w('core', 'Core that holds and turns', 'fitness', 1, 45, 'Holding still, bending and turning, in that order.', [
    ['Bird dog', ['bird-dog'], 2, 20, 30], ['Hold against rotation', ['pulley-hold', 'side-plank'], 3, 15, 30], ['Dead bug', ['dead-bug'], 2, 8, 12], ['Chop', chop, 2, 10, 12], ['Plank', ['plank'], 2, 30, 60]]),
  w('circuit', 'Strength circuit', 'fitness', 2, 30, 'Keep moving. Do one set of each, then start again at the top.', [
    ['Swing', ['kb-swing', 'dumbbell-rdl', 'glute-bridge'], 3, 12, 15], ['Push-up', ['pushup', 'incline-pushup'], 3, 8, 15], ['Row', ['db-row', 'cable-row', 'band-row', 'prone-w'], 3, 10, 12], ['Climbers', ['mountain-climber'], 3, 20, 40], ['Lunge', ['reverse-lunge'], 3, 8, 12], ['Jumping jacks', ['jumping-jack'], 3, 30, 45]]),
  w('court', 'Court legs and shoulders', 'sport', 2, 90, 'For tennis and padel: quick feet first while you are fresh, then side-to-side strength and shoulder care. Not the day before a match.', [
    ['Side hops', ['side-hop'], 3, 5, 6], ['Side lunge', ['db-lateral-lunge', 'lateral-lunge'], 3, 6, 10], ['Single-leg hinge', ['single-leg-rdl', 'glute-bridge'], 2, 8, 10], ['Pulldown', pull, 3, 8, 12], ['Turning pull', turn, 2, 8, 10], ['Shoulder rotation', cuff, 2, 12, 15], ['Forearm', ['pulley-wrist-extension', 'db-wrist-extension'], 2, 12, 15]]),
  w('golf', 'Golf power and turn', 'sport', 1, 90, 'Leg drive, a strong back and turning both ways. Good two or more days before a round.', [
    ['Jump', ['squat-jump'], 3, 3, 5], ['Hip hinge', ['dumbbell-rdl', 'pull-through', 'barbell-rdl', 'glute-bridge'], 3, 6, 8], ['Low-to-high turn', turn, 3, 8, 10], ['High-to-low chop', ['pulley-chop', 'side-plank'], 2, 8, 10], ['Row', row, 3, 8, 10], ['Shoulder rotation', cuff, 2, 12, 15]]),
  w('runner', 'Runner’s strength', 'sport', 1, 90, 'One leg at a time, plus calves for the push-off.', [
    ['Step-up', ['step-up', 'reverse-lunge'], 3, 8, 10], ['Hip hinge', ['dumbbell-rdl', 'single-leg-rdl', 'glute-bridge'], 3, 8, 10], ['Calves', ['db-calf', 'calf-machine', 'bw-calf'], 3, 12, 15], ['Bent-knee calves', ['seated-calf', 'wall-sit'], 2, 12, 15], ['Side plank', ['side-plank'], 2, 20, 40]]),
  w('rider', 'Rider’s strength', 'sport', 1, 90, 'Leg strength for hard gears, and the back and core that hold you on the bike.', [
    ['Squat', squat, 3, 6, 8], ['Split squat', ['split-squat', 'cable-split-squat', 'reverse-lunge'], 2, 8, 10], ['Leg curl', ['leg-curl', 'glute-bridge'], 2, 8, 12], ['Row', row, 3, 8, 12], ['Bird dog', ['bird-dog'], 2, 20, 30]]),
  w('easy', 'Easy movement day', 'easy', 1, 45, 'Light and slow, for the day after a hard match or a poor night. You should finish fresher than you started.', [
    ['Bodyweight squat', ['bw-squat'], 2, 8, 12], ['Back', ['prone-w'], 2, 8, 12], ['Hips', ['glute-bridge'], 2, 10, 12], ['Dead bug', ['dead-bug'], 2, 6, 8], ['Outer hip', ['side-leg-raise'], 1, 10, 12]]),
];
export const libraryById = new Map(LIBRARY.map((x) => [x.id, x]));
