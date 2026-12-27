import { SOURCES, type Source } from './benchmarks';
import type { Step } from './running';
import type { Sport, StatId } from '../logic/types';

/** One part of a sport session. The first exercise the person can do is used. */
export interface Part { sets: number; min: number; max: number; pick: string[] }

const PUSH = ['chest-press-machine', 'db-bench', 'bench-press', 'db-floor-press', 'pushup', 'incline-pushup'];
const ROW = ['cable-row', 'db-row', 'bent-row', 'band-row', 'inverted-row', 'prone-w'];
const PULLDOWN = ['lat-pulldown', 'pullup', 'band-pulldown', ...ROW];
const HINGE = ['pull-through', 'dumbbell-rdl', 'barbell-rdl', 'kb-swing', 'single-leg-rdl', 'glute-bridge'];
const SPLIT = ['cable-split-squat', 'db-lunge', 'split-squat', 'reverse-lunge'];
const SIDE = ['db-lateral-lunge', 'skater-squat', 'lateral-lunge'];
const SQUAT = ['back-squat', 'cable-squat', 'goblet-squat', 'leg-press', 'bw-squat'];
const LIFT = ['pulley-rotation', 'band-rotation', 'dead-bug'];
const CHOP = ['pulley-chop', 'band-rotation', 'pulley-rotation', 'dead-bug'];
const CUFF = ['pulley-external-rotation', 'band-external-rotation', 'prone-w'];
const WRIST = ['pulley-wrist-extension', 'db-wrist-extension'];
// Beginners get step-ups, because the jumps need some experience.
const JUMP = ['squat-jump', 'step-up'];
const HOP = ['side-hop', 'step-up'];

const part = (sets: number, min: number, max: number, pick: string[]): Part => ({ sets, min, max, pick });

/** Two sessions per sport: the starter session and a second one that varies the legs, pull and rotation. */
export const SPORT_SESSIONS: Record<Sport, [Part[], Part[]]> = {
  golf: [
    [part(3, 3, 5, JUMP), part(3, 8, 10, HINGE), part(3, 8, 10, PUSH), part(3, 8, 10, PULLDOWN), part(3, 8, 10, LIFT), part(2, 20, 30, ['side-plank'])],
    [part(3, 3, 5, JUMP), part(3, 8, 10, SIDE), part(3, 8, 10, SQUAT), part(3, 8, 10, ROW), part(3, 8, 10, CHOP), part(2, 20, 30, ['side-plank'])],
  ],
  tennis: [
    [part(3, 4, 5, HOP), part(3, 8, 10, SPLIT), part(3, 8, 10, PUSH), part(3, 10, 12, ROW), part(3, 8, 10, LIFT), part(2, 12, 15, CUFF), part(2, 12, 15, ['db-calf', 'bw-calf'])],
    [part(3, 3, 5, JUMP), part(3, 8, 10, SIDE), part(3, 8, 10, HINGE), part(3, 8, 10, PULLDOWN), part(3, 8, 10, CHOP), part(2, 12, 15, CUFF), part(2, 12, 15, ['db-calf', 'bw-calf'])],
  ],
  padel: [
    [part(3, 10, 15, ['side-shuffle']), part(3, 8, 10, SIDE), part(3, 10, 12, PUSH), part(3, 10, 12, ROW), part(3, 15, 20, ['pulley-hold', 'side-plank']), part(2, 12, 15, CUFF), part(2, 12, 15, WRIST)],
    [part(3, 4, 5, HOP), part(3, 8, 10, SPLIT), part(3, 8, 10, HINGE), part(3, 10, 12, PULLDOWN), part(3, 8, 10, CHOP), part(2, 12, 15, CUFF), part(2, 12, 15, WRIST)],
  ],
};

/** What the research says and what the sessions borrow from published interviews. */
export const SPORT_WHY: Record<Sport, { text: string; sources: Source[] }> = {
  golf: {
    text: 'Jump power and explosive upper-body strength had some of the strongest links with clubhead speed in a review of 20 studies. That is a link, not proof of cause. Rory McIlroy describes separate strength and power days, with hip hinges, jumps and medicine balls.',
    sources: [SOURCES.golfSpeed, SOURCES.mcilroy],
  },
  tennis: {
    text: 'Jump training improved serve speed, sprinting and agility in a review of 12 studies of players aged 12 to 25, though the certainty was very low to moderate. Elite men with past shoulder pain had weaker outward shoulder rotation. Rafael Nadal has credited daily preventive shoulder and knee exercises.',
    sources: [SOURCES.tennisJumps, SOURCES.tennisShoulder, SOURCES.nadal],
  },
  padel: {
    text: "Padel points last about 10 to 15 seconds, and tennis elbow (epicondylitis) was the most common diagnosis in a review. That is why these sessions train short side-to-side work, shoulders and forearms. Arturo Coello's trainer says amateurs should focus on not getting hurt.",
    sources: [SOURCES.padel, SOURCES.coello],
  },
};

const s = (label: string, secs: number, kind: Step['kind'] = 'easy'): Step => ({ label, secs, kind });
/** General first, then the sport's own movements, then quick ones. */
export const WARMUPS: Record<Sport, Step[]> = {
  golf: [
    s('Brisk march on the spot', 60), s('Arm circles, both ways', 40), s('Hip circles, both ways', 40),
    s('Split stance, turn your chest over the left leg', 40), s('Split stance, turn your chest over the right leg', 40),
    s('Side lunges with a turn', 60), s('Slow hip hinges', 40), s('Half swings, no ball', 60), s('Faster practice swings', 40, 'work'),
  ],
  tennis: [
    s('Easy jog or march', 90), s('Arm circles, both ways', 40), s('Walking lunges with a turn', 60), s('Leg swings, both legs', 40),
    s('Slow shoulder rotations, elbows tucked in', 40), s('Shadow forehands and backhands', 60), s('Shadow serves, getting faster', 40),
    s('Quick side shuffles', 20, 'work'), s('Walk', 20, 'rest'), s('Split steps and short sprints', 20, 'work'),
  ],
  padel: [
    s('Easy jog or march', 90), s('Arm circles, both ways', 40), s('Side lunges', 50), s('Walking lunges with a turn', 50),
    s('Wrist circles, both ways', 30), s('Shadow volleys and overheads', 60), s('Backwards steps, then forward', 40),
    s('Quick side shuffles', 20, 'work'), s('Walk', 20, 'rest'), s('Split steps with a change of direction', 20, 'work'),
  ],
};

export interface Stat { id: StatId; name: string; max: number; unit?: string }
export const STATS: Record<Sport, Stat[]> = {
  tennis: [{ id: 'firstServe', name: 'First serves in', max: 100, unit: '%' }, { id: 'doubleFaults', name: 'Double faults', max: 99 }],
  padel: [{ id: 'unforced', name: 'Unforced errors', max: 199 }, { id: 'netPoints', name: 'Points won at the net', max: 199 }],
  golf: [{ id: 'greens', name: 'Greens in regulation', max: 18 }, { id: 'putts', name: 'Putts', max: 99 }, { id: 'fairways', name: 'Fairways hit', max: 18 }],
};
export const PAINS = ['Elbow', 'Shoulder', 'Back', 'Knee', 'Ankle or foot', 'Other'];
