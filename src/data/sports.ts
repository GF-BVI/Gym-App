import { SOURCES, type Source } from './benchmarks';
import type { Step } from './running';
import type { Court, GolfMode, Sport, StatId } from '../logic/types';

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

const CALF = ['db-calf', 'bw-calf'];
const SHUFFLE = ['side-shuffle'];
const PLANK = ['side-plank'];

/** Fast work for each sport. With several sports, each day takes the next one. */
const POWER: Record<Sport, Part[]> = {
  golf: [part(3, 3, 5, JUMP)],
  tennis: [part(3, 4, 5, HOP), part(3, 3, 5, JUMP)],
  padel: [part(3, 10, 15, SHUFFLE), part(3, 4, 5, HOP)],
};
/** Small muscles and trunk work that one sport needs more than the others. */
const CARE: Record<Sport, Part[]> = {
  golf: [part(2, 20, 30, PLANK)],
  tennis: [part(2, 12, 15, CUFF), part(2, 12, 15, CALF)],
  padel: [part(2, 12, 15, CUFF), part(2, 12, 15, WRIST)],
};
const LEGS: [string[], string[]][] = [[SPLIT, HINGE], [SQUAT, SIDE], [HINGE, SPLIT], [SIDE, SQUAT]];

const turns = <T,>(lists: T[][]): T[] => Array.from({ length: Math.max(0, ...lists.map((l) => l.length)) }, (_, i) => lists.flatMap((l) => l.slice(i, i + 1))).flat();
const unique = (parts: Part[]) => parts.filter((p, i) => parts.findIndex((o) => o.pick === p.pick) === i);

/**
 * One day of the merged program. Every day has fast work, legs, a push, a pull
 * and rotation, which golf, tennis and padel share. Then come two smaller parts
 * that take turns over the week, so each sport gets its own.
 */
export function sportParts(sports: Sport[], day: number, level: number, extra: { run: boolean; ride: boolean }): Part[] {
  const power = unique(turns(sports.map((x) => POWER[x])));
  const care = unique([...turns(sports.map((x) => CARE[x])), ...(extra.run ? [part(2, 12, 15, CALF)] : []), ...(extra.run || extra.ride ? [part(2, 20, 30, PLANK)] : [])]);
  const [first, second] = LEGS[day % LEGS.length];
  return [
    power[day % power.length], part(3, 8, 10, first), part(3, 8, 10, PUSH), part(3, 8, 10, day % 2 ? PULLDOWN : ROW), part(3, 8, 10, day % 2 ? CHOP : LIFT),
    ...(level > 1 ? [part(3, 8, 10, second)] : []),
    ...unique([care[(day * 2) % care.length], care[(day * 2 + 1) % care.length]]),
  ];
}

/** What the parts of a merged program are for, in words. */
export function partsFor(sports: Sport[]): string[] {
  const has = (x: Sport) => sports.includes(x);
  const list = (l: Sport[]) => new Intl.ListFormat('en').format(l.filter(has));
  return [
    `Fast work, legs, push, pull and rotation: ${list(['golf', 'tennis', 'padel'])}.`,
    ...(has('tennis') || has('padel') ? [`Outward shoulder rotation: ${list(['tennis', 'padel'])}.`] : []),
    ...(has('padel') ? ['Forearms: padel.'] : []), ...(has('tennis') ? ['Calves: tennis.'] : []), ...(has('golf') ? ['Side planks: golf.'] : []),
  ];
}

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

const side = (label: string, secs = 40): Step[] => [s(`${label}, left side`, secs), s(`${label}, right side`, secs)];
/** Guided routines that suit everyone. */
export const ROUTINES: Record<string, { name: string; text: string; steps: Step[] }> = {
  lift: { name: 'Warm-up before strength work', text: 'General movement first. Then do the lighter warm-up sets shown in your workout.', steps: [
    s('Brisk march, or an easy spin or jog', 120), s('Arm circles, both ways', 40), s('Cat and cow on hands and knees', 40), s('Slow hip hinges', 40),
    s('Slow bodyweight squats', 40), s('Lunge and turn towards the front leg', 60), s('Push-ups against a wall or bench', 40),
  ] },
  mobility: { name: 'Mobility, 10 minutes', text: 'For hips, ankles, back and shoulders. Good after training or on a rest day.', steps: [
    s('Cat and cow, slowly', 60), ...side('Upper back rotation on hands and knees'), ...side('Kneeling hip stretch, squeeze the back glute', 45), ...side('Figure four, ankle over the other knee', 45),
    s('Deep squat hold, use support if you need it', 45), ...side('Knee over toes at a wall, heel down'), ...side('Lying hamstring stretch, towel around the foot', 40), s('Arms along a wall, slide up and down', 45), s('Lie on your back and breathe slowly', 45),
  ] },
};

export interface Stat { id: StatId; name: string; max: number; unit?: string }
export const STATS: Record<Sport, Stat[]> = {
  tennis: [{ id: 'firstServe', name: 'First serves in', max: 100, unit: '%' }, { id: 'doubleFaults', name: 'Double faults', max: 99 }],
  padel: [{ id: 'unforced', name: 'Unforced errors', max: 199 }, { id: 'netPoints', name: 'Points won at the net', max: 199 }],
  golf: [{ id: 'greens', name: 'Greens in regulation', max: 18 }, { id: 'putts', name: 'Putts', max: 99 }, { id: 'fairways', name: 'Fairways hit', max: 18 }],
};
export const PAINS = ['Elbow', 'Shoulder', 'Back', 'Knee', 'Ankle or foot', 'Other'];
export const GOLF_MODES: [GolfMode, string][] = [['walk', 'Walked'], ['cart', 'Used a cart'], ['indoor', 'Indoor session']];

/** Everything logged for a match or round after its length, in words. */
export function courtDetails(c: Court): string[] {
  return [
    c.mode && GOLF_MODES.find(([m]) => m === c.mode)?.[1].toLowerCase(), c.result, c.effort !== undefined && `effort ${c.effort}`,
    c.hr && `average ${c.hr} bpm`, c.peakHr && `max ${c.peakHr} bpm`, c.steps && `${c.steps.toLocaleString('en')} steps`,
    c.handicap !== undefined && `handicap ${c.handicap}`,
    ...STATS[c.sport].map((x) => c.stats?.[x.id] !== undefined && `${x.name.toLowerCase()} ${c.stats[x.id]}${x.unit ?? ''}`),
    c.pain && `pain: ${c.pain.toLowerCase()}`,
  ].filter((x): x is string => !!x);
}
