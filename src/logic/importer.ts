import { allExercises, canDo, exerciseById, EXERCISES, type Exercise, type Pattern } from '../data/exercises';
import type { Word } from './shot';
import { FALLBACK, swaps } from './trainer';
import type { Scheme } from './types';

/** Reads a training program that the person pasted, photographed or opened as a PDF. Everything happens on the phone, and the person checks the result. */
export interface ReadItem {
  /** As written in the text. */
  name: string;
  exerciseId?: string;
  sets: number;
  min: number;
  max: number;
  scheme?: Scheme;
  rest?: number;
  /** The text gave no sets or reps for it, so these are ours. */
  guess?: boolean;
}
export interface ReadDay { name: string; items: ReadItem[] }
export interface ReadProgram { days: ReadDay[]; /** Weeks named in the text. Only the first is read. */ weeks: number }

/** Common names, most exact first. `close` marks an exercise that is similar but not the same. */
const NAMES: [RegExp, string, 'close'?][] = [
  [/shrug/, 'db-shrug'], [/overhead.*extension/, 'db-triceps'], [/(cable|rope|bar) .*tri.*extension/, 'triceps-pushdown', 'close'], [/(reverse|rear) .*(fly|flye|delt)/, 'rear-fly'],
  [/side leg raise/, 'side-leg-raise'], [/back leg raise|glute kick ?back|donkey kick/, 'back-leg-raise'], [/bent leg raise/, 'bent-leg-hold'],
  [/wall push/, 'incline-pushup', 'close'], [/(incline|raised|elevated|knee|kneeling) (push|press) ?ups?/, 'incline-pushup', 'close'], [/pike push|handstand/, 'pike-pushup'],
  [/burpee/, 'burpee'], [/(clap|decline|close grip|diamond).*(push|press) ?ups?/, 'pushup', 'close'], [/push ?ups?|press ups?/, 'pushup'], [/push press|thruster/, 'overhead-press', 'close'],
  [/(assist|band).*(pull|chin) ?ups?/, 'band-pulldown'], [/chin ?ups?|(under ?hand|under hand).*pull ?ups?/, 'chin-up'], [/pull ?ups?/, 'pullup'],
  [/straight arm.*(pull|cable)/, 'straight-arm-pulldown'], [/reverse.*tri.*(pull|push) ?downs?/, 'triceps-pushdown', 'close'], [/tri.*pull ?downs?/, 'triceps-pushdown'], [/pull ?downs?/, 'lat-pulldown'], [/pull ?overs?/, 'db-pullover'], [/pull ?throughs?/, 'pull-through'], [/pull ?aparts?/, 'band-pull-apart'],
  [/face ?pulls?/, 'face-pull'], [/leg press.*calf|calf press/, 'calf-machine', 'close'], [/leg press/, 'leg-press'], [/hack squat/, 'hack-squat'], [/front squat/, 'front-squat'], [/sumo squat|plie|wide stance|frog squat/, 'sumo-squat'], [/goblet/, 'goblet-squat'],
  [/bulgarian|rear foot elevated|split squat/, 'split-squat'], [/(jump|power) squat|squat jump|box jump|power jump|tuck jump/, 'squat-jump'], [/smith.*squat/, 'smith-squat'], [/(air|body ?weight|bw|prisoner) squat/, 'bw-squat'], [/(dumbbell|db|kettlebell|kb) (front )?squat/, 'goblet-squat', 'close'], [/skater squat/, 'skater-squat'], [/squat/, 'back-squat'],
  [/(lateral|side) lunge/, 'lateral-lunge'], [/(barbell|bb|weighted) .*lunge/, 'db-lunge', 'close'], [/(dumbbell|db) .*lunge/, 'db-lunge'], [/walking lunge/, 'db-lunge', 'close'], [/lunge/, 'reverse-lunge'], [/step ?ups?/, 'step-up'],
  [/clean/, 'kb-swing', 'close'], [/rack (dead ?lift|pull)|snatch grip/, 'deadlift', 'close'], [/single leg.*(deadlift|dead lift|rdl|hinge)/, 'single-leg-rdl'], [/(dumbbell|db) .*(romanian|rdl|stiff|straight)/, 'dumbbell-rdl'], [/(dumbbell|db) dead ?lift/, 'db-deadlift'], [/romanian|\brdl\b|(stiff|straight) ?leg/, 'barbell-rdl'], [/dead ?lift/, 'deadlift'],
  [/(dumbbell|db) .*hip thrust|hip thrust.*(dumbbell|db)/, 'db-hip-thrust'], [/hip thrust/, 'hip-thrust'], [/glute bridge|hip (raise|bridge)|\bbridge/, 'glute-bridge'], [/swing/, 'kb-swing'], [/reverse hyper/, 'back-extension', 'close'], [/good ?morning/, 'barbell-rdl', 'close'], [/back extension|hyper ?extension/, 'back-extension'],
  [/abduct/, 'hip-abduction', 'close'], [/adduct/, 'hip-adduction', 'close'],
  [/close grip.*(bench|press)/, 'close-grip-bench'], [/incline.*(fly|flye)/, 'db-fly', 'close'], [/incline.*curl/, 'db-curl', 'close'], [/incline.*(dumbbell|db)|(dumbbell|db).*incline/, 'incline-db'], [/incline.*(bench|press)/, 'incline-bench'], [/pec dec|pec (fly|flye)|machine (fly|flye)/, 'pec-deck'], [/low.*cable (fly|flye)/, 'low-cable-fly'], [/(cable|chest).*(fly|flye|crossover)/, 'cable-crossover'], [/(rear|reverse|bent|back).*(fly|flye|raise|delt)/, 'rear-fly'], [/\bfly(e|es|s)?\b|\bflies\b/, 'db-fly'],
  [/floor press/, 'db-floor-press'], [/smith.*bench/, 'smith-bench'], [/bench dip/, 'dips', 'close'], [/(dumbbell|db) .*(bench|chest)|decline (dumbbell|db)/, 'db-bench'], [/machine (bench|chest)|(seated )?chest press machine|(machine|seated) chest press/, 'chest-press-machine'], [/(barbell|bb|bench).*chest press/, 'bench-press'], [/chest press$/, 'chest-press-machine'], [/decline (bench|press)/, 'bench-press', 'close'], [/bench press|flat bench|^bench$/, 'bench-press'], [/\bdips?\b/, 'dips'],
  [/upright row/, 'upright-row'], [/arnold/, 'db-shoulder-press', 'close'], [/(machine|hammer strength) .*(shoulder|overhead|press)/, 'shoulder-press-machine'], [/(barbell|bb) .*(shoulder|overhead|military|press)|behind the neck/, 'overhead-press', 'close'], [/(dumbbell|db) .*(shoulder|overhead|military|press)/, 'db-shoulder-press'], [/overhead press|\bohp\b|military press|strict press/, 'overhead-press'], [/shoulder press/, 'db-shoulder-press'], [/(overhead|over head) arm raise/, 'db-shoulder-press', 'close'],
  [/inverted row|(body ?weight|trx|ring) row/, 'inverted-row'], [/(chest supported|incline).*row/, 'incline-row'], [/cable (one|single|1) arm.*row|(one|single|1) arm cable.*row/, 'cable-row', 'close'], [/(one|single|1) (arm|handed).*row|(dumbbell|db|renegade) .*row/, 'db-row'], [/(cable|seated|low|high|machine) .*row/, 'cable-row'], [/band.*row/, 'band-row'], [/\bt bar/, 'bent-row', 'close'], [/\brows?\b/, 'bent-row'],
  [/rope .*curl|cable hammer|hammer cable/, 'rope-hammer-curl'], [/concentration/, 'concentration-curl'], [/\bdrag curl/, 'drag-curl'], [/hammer|pinwheel/, 'hammer-curl'], [/preacher/, 'preacher-curl'], [/spider/, 'spider-curl'], [/(cable) .*curl/, 'cable-curl'], [/(leg|hamstring|lying|nordic) curl/, 'leg-curl'], [/wrist curl/, 'db-wrist-curl', 'close'], [/wrist extension/, 'db-wrist-extension'], [/\b(ez|barbell|bb|bar|reverse|reverse grip) .*curl/, 'ez-curl'], [/\bcurls?\b/, 'db-curl'],
  [/push ?downs?|press ?downs?/, 'triceps-pushdown'], [/kick ?back/, 'triceps-kickback'], [/skull|(lying|french).*(triceps?|extension|press)/, 'skullcrusher'], [/tri.*extension/, 'db-triceps'], [/leg extension|knee extension/, 'leg-extension'],
  [/(front) raise/, 'front-raise'], [/bent over.*raise/, 'rear-fly'], [/(lateral|side) .*raise/, 'lateral-raise'], [/static hold|farmer/, 'static-hold'],
  [/(leg|knee) raise|leg ups?\b|knee ins?\b|flutter/, 'leg-raise', 'close'], [/seated.*(calf|heel)/, 'seated-calf'], [/calf raise machine|machine calf|smith.*calf/, 'calf-machine'], [/(dumbbell|db) .*calf/, 'db-calf'], [/calf|heel raise|toe (stand|raise)/, 'bw-calf'],
  [/side plank/, 'side-plank'], [/plank/, 'plank'], [/bird ?dog|quadraplex/, 'bird-dog'], [/dead ?bug|hollow|roll ?out/, 'dead-bug', 'close'], [/russian twist|(tuck and|seated) twist|side bend/, 'leg-tuck-twist', 'close'], [/pallof/, 'pulley-hold'], [/wood ?chop/, 'pulley-chop'], [/cable crunch|machine crunch/, 'cable-crunch'], [/(bicycle|reverse|side|oblique|ball) .*crunch|oblique|sit ?ups?|v ?ups?/, 'crunch', 'close'], [/crunch/, 'crunch'],
  [/mountain climber/, 'mountain-climber'], [/jumping jack|star jump/, 'jumping-jack'], [/wall sit/, 'wall-sit'], [/superman|prone w/, 'prone-w', 'close'], [/external rotation/, 'band-external-rotation'],
];
const tidyName = (t: string) => t.toLowerCase().replace(/\([^)]*\)/g, ' ').replace(/['’]/g, '').replace(/[^a-z0-9]+/g, ' ').replace(/\bdumbbells\b/g, 'dumbbell').replace(/\bdumbell\b/g, 'dumbbell').trim();

export function matchExercise(name: string): { id: string; close: boolean } | null {
  const n = tidyName(name);
  if (!n) return null;
  const same = allExercises().find((e) => tidyName(e.name) === n);
  if (same) return { id: same.id, close: false };
  const hit = NAMES.find(([re]) => re.test(n) || re.test(n.replace(/s\b/g, '')));
  return hit ? { id: hit[1], close: !!hit[2] } : null;
}

const HEAD_WORDS = new Set('upper lower body push pull leg legs full total chest back arm arms shoulder shoulders core abs abdominals glute glutes hamstrings quads calves biceps triceps traps forearms conditioning strength power hypertrophy heavy light bench complete rest day workout session routine and a b c d e 1 2 3 4'.split(' '));
const DAY = /^(day|workout|session|training day)\s*[-:#]?\s*([a-g]|\d{1,2}|one|two|three|four|five|six|seven)\b(?!\s*(x|×|sets?|reps?))/i;
const WEEKDAY = /^(mon|tues|wednes|thurs|fri|satur|sun)day\b/i;
const numbered = (t: string) => DAY.test(t) || WEEKDAY.test(t);
const isHeading = (t: string) => {
  if (numbered(t)) return true;
  const w = tidyName(t).split(' ');
  return w.length <= 6 && w.some((x) => x.length > 1) && w.every((x) => HEAD_WORDS.has(x));
};

const RANGE = String.raw`(\d{1,3})(?:\s*(?:-|–|—|to)\s*(\d{1,3}))?`;
const UNIT = String.raw`\s*(seconds?|secs?|s\b|minutes?|mins?|m\b|["”])?`;
interface Dose { sets?: number; min?: number; max?: number; secs?: boolean; scheme?: Scheme; rest?: number; left: string }
const MOST = String.raw`(?:max(?:imum)?|amrap|amqrap|amap|(?:to )?failure|as many as possible)\b`;

const CLOCK = /(\d{1,2}):(\d\d)(?:\s*[-–]\s*(\d{1,2}):(\d\d))?\s*(?:mins?)?/;
const LAST_TIME = /(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?\s*(seconds?|secs?|minutes?|mins?)\.?\s*$/i;
/** Takes the rest between sets off a line. The longer end of a range counts. */
function restOf(line: string, column: boolean): { rest?: number; left: string } {
  const clock = CLOCK.exec(line);
  if (clock) return { rest: Number(clock[3] ?? clock[1]) * 60 + Number(clock[4] ?? clock[2]), left: line.replace(clock[0], ' ') };
  const said = /\brest(?:ing)?\b\D{0,12}(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?\s*(seconds?|secs?|s|minutes?|mins?)\b.*$/i.exec(line);
  const m = said ?? (column ? LAST_TIME.exec(line) : null);
  if (!m) return { left: line.replace(/\brest(ing)?\b.*$/i, ' ') };
  return { rest: Number(m[2] ?? m[1]) * (/^m/i.test(m[3]) ? 60 : 1), left: line.replace(m[0], ' ') };
}

/** Takes the sets and reps out of a line. `left` is what remains. */
function dose(line: string): Dose {
  let left = line.replace(/@.*$/, ' ').replace(/\btempo\b.*$/i, ' ').replace(/\b\d+(\.\d+)?\s*(kg|lbs?|%)(\s*1?rm)?\b/gi, ' ');
  const out: Dose = { left };
  const take = (re: RegExp, use: (m: RegExpExecArray) => void) => { const m = re.exec(left); if (m) { use(m); left = left.replace(m[0], ' '); } return !!m; };
  const range = (a: string, b?: string, unit?: string) => {
    const k = /^m(in|$)/i.test(unit ?? '') ? 60 : 1;
    const [x, y] = [Number(a) * k, Number(b ?? a) * k];
    out.min = Math.min(x, y); out.max = Math.max(x, y); out.secs = !!unit;
  };
  const most = () => { out.min = 5; out.max = 30; out.scheme = { most: true }; };
  const list = /(?<![\d-])(\d{1,2})(?:\s*[,/]\s*\d{1,2}){2,}(?!\d)/.exec(left);
  if (list) {
    const all = list[0].split(/[,/]/).map(Number);
    out.sets = all.length; out.min = Math.min(...all); out.max = Math.max(...all);
    if (out.min !== out.max) out.scheme = { reps: all };
    left = left.replace(list[0], ' ').replace(/\b\d+\s*sets?\b( of)?/i, ' ').replace(/\b\d{1,2}\s*[x×*]?\s*\**\s*$/, ' ');
  } else if (take(/(\d{1,2})\s*(?:minutes?|mins?)\s*\t*\s*burn\b/i, (m) => { out.sets = 1; out.min = 30; out.max = 100; out.scheme = { minutes: Number(m[1]) }; })) {
    // Counted as reps within that time.
  } else {
    take(new RegExp(String.raw`(\d{1,2})\s*(?:sets?)?\s*(?:[x×*]|of|\t|\s{2,})\s*${MOST}`, 'i'), (m) => { out.sets = Number(m[1]); most(); })
      || take(new RegExp(String.raw`(\d{1,3})\s*(seconds?|secs?|s)\s*[x×*]\s*(\d{1,2})\b`, 'i'), (m) => { out.sets = Number(m[3]); range(m[1], undefined, m[2]); })
      || take(new RegExp(String.raw`(\d{1,2})(?:\s*(?:-|–|to)\s*(\d))?\s*(?:sets?)?\s*[x×*]\s*${RANGE}${UNIT}`, 'i'), (m) => { out.sets = Number(m[1]); range(m[3], m[4], m[5]); })
      || take(new RegExp(String.raw`(\d{1,2})(?:\s*(?:-|–|to)\s*(\d))?\s*sets?\s*(?:of|,|-|–|:|;|/)?\s*(?:reps?\s*:?\s*)?${RANGE}${UNIT}`, 'i'), (m) => { out.sets = Number(m[1]); range(m[3], m[4], m[5]); });
    if (out.sets === undefined) take(/\bsets?\s*[:=]?\s*(\d{1,2})\b/i, (m) => { out.sets = Number(m[1]); }) || take(/\b(\d{1,2})\s*sets?\b/i, (m) => { out.sets = Number(m[1]); });
    if (out.min === undefined) take(new RegExp(String.raw`\breps?\s*[:=]?\s*${RANGE}`, 'i'), (m) => range(m[1], m[2]))
      || take(new RegExp(String.raw`${RANGE}\s*(?:reps?|repetitions?)\b`, 'i'), (m) => range(m[1], m[2]))
      || take(new RegExp(String.raw`${RANGE}\s*(seconds?|secs?|minutes?|mins?)\b`, 'i'), (m) => range(m[1], m[2], m[3]));
  }
  out.left = left.replace(/\b(reps?|sets?|repetitions|(each|per) (side|leg|arm)|each|(to )?(failure|amrap)|of)\b/gi, ' ').replace(/[\s,:;|*–—-]+$/g, '').replace(/^[\s,:;|*–—-]+/g, '').replace(/\*/g, '').replace(/\s+/g, ' ');
  return out;
}

type Open = ReadItem & { got: { sets?: boolean; reps?: boolean } };
const NUMBERS = new RegExp(String.raw`^${RANGE}${UNIT}$`, 'i');
const CELL = String.raw`\d{1,3}(?:\s*(?:-|–|to)\s*\d{1,3})?(?:\s*(?:seconds?|secs?|s))?\b`;
/** A table row: the name, then a number for each column. */
const ROW = new RegExp(String.raw`^(.*?)[\s\t]*((?:${CELL}[\s\t*]*){2,7})(?:each|reps?|[a-z() ]{0,14})?\s*$`, 'i');

/** Reads a table row by the order of its columns. Three or more numbers after the sets are reps for each set. */
function cells(line: string, columns: 'sets' | 'reps', total: boolean): Dose | null {
  const m = ROW.exec(line);
  if (!m) return null;
  const all = [...m[2].matchAll(new RegExp(CELL, 'gi'))].map((x) => x[0]);
  const read = (t: string) => { const [a, b] = t.match(/\d+/g)!.map(Number); return { min: a, max: Math.max(a, b ?? a), secs: /s/i.test(t.replace(/to/, '')) }; };
  const left = m[1].replace(/[\s,:;|*–—-]+$/g, '').replace(/\*/g, '').replace(/\s+/g, ' ');
  if (all.length >= 3 && read(all[0]).min === all.length - 1) {
    const each = all.slice(1).map(read);
    const reps = each.map((x) => x.min);
    const [min, max] = [Math.min(...reps), Math.max(...reps)];
    return { left, sets: reps.length, min, max, secs: each[0].secs, ...(min !== max ? { scheme: { reps } } : {}) };
  }
  if (all.length >= 3 && all.length <= 5 && read(all[0]).min > 5) {
    // The number of sets was not read, but there is one number for each of them.
    const reps = all.map((x) => read(x).min);
    const [min, max] = [Math.min(...reps), Math.max(...reps)];
    return { left, sets: reps.length, min, max, secs: read(all[0]).secs, ...(min !== max ? { scheme: { reps } } : {}) };
  }
  const [s, r] = columns === 'sets' ? all : [all[1], all[0]];
  const sets = read(s).min;
  const reps = read(r);
  if (total && reps.min > sets) { const per = Math.ceil(reps.min / sets); return { left, sets, min: per, max: per, scheme: { total: reps.min } }; }
  return { left, sets, ...reps };
}

export function readProgram(text: string): ReadProgram {
  const days: (ReadDay & { fixed?: boolean })[] = [];
  let day = null as (ReadDay & { fixed?: boolean }) | null;
  let weeks = 0;
  let columns = null as 'sets' | 'reps' | null;
  let rests = false;
  let totals = false;
  let open = null as Open | null;
  let rounds: number | undefined;
  const into = () => (day ??= (days.push({ name: 'Day 1', items: [] }), days[days.length - 1]));
  const fill = (i: Open, d: Omit<Dose, 'left'>) => {
    if (d.rest) i.rest = Math.min(600, d.rest);
    if (d.sets) { i.sets = Math.min(10, d.sets); i.got.sets = true; }
    if (d.min) {
      const e = i.exerciseId ? exerciseById.get(i.exerciseId) : undefined;
      i.got.reps = true;
      // A time for an exercise counted in reps, or the other way round, can't be followed as written.
      if (e && !d.scheme?.minutes && (e.load === 'time') !== !!d.secs) { i.guess = true; return; }
      i.min = Math.min(600, d.min); i.max = Math.min(600, d.max ?? d.min);
      if (d.scheme) i.scheme = d.scheme;
    }
  };
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/\|/g, '\t').replace(/^\s*(?:[-•*·▪◦–]+|\d{1,2}[.)]|[A-H]\d?[.):])\s+/, '').trim();
    if (!line) continue;
    const week = /^weeks?\s*(\d{1,2})/i.exec(line);
    if (week) {
      weeks = Math.max(weeks, Number(week[1]));
      if (Number(week[1]) > 1 && days.some((x) => (x.items as Open[]).some((i) => i.got.sets || i.got.reps))) break;
      continue;
    }
    if (/\bsets?\b/i.test(line) && /\breps?\b/i.test(line) && !/\d/.test(line)) {
      columns = /\bsets?\b.*\breps?\b/i.test(line) ? 'sets' : 'reps';
      rests = /\brest\b/i.test(line);
      totals = /\btotal\b/i.test(line);
      open = null;
      if (!numbered(line)) { const own = line.replace(/\b(exercise|sets?|reps?|rest)\b.*$/i, '').trim(); if (!own || !isHeading(own)) continue; }
    }
    // A row such as "Set 1, Set 2, Set 3" heads a table with the reps of each set.
    if (/^(?:exercises?\s*)?set\s*1\b.*\bset\s*2\b/i.test(line) && !/\breps?\b/i.test(line)) { columns = 'sets'; rests = totals = false; open = null; continue; }
    const title = line.replace(/\s*\b(exercise|sets?)\b[\s\t]*\breps?\b.*$/i, '').trim();
    if (isHeading(title)) {
      const name = title.replace(/[:\t]+$/, '').replace(/\s+/g, ' ').slice(0, 40);
      // A muscle group inside a numbered day is a label, not a new day.
      if (day && !numbered(title) && !day.items.length) { if (!day.name.toLowerCase().includes(name.toLowerCase())) day.name = `${day.name}, ${name}`.slice(0, 60); } else if (!(day?.fixed && !numbered(title))) { day = { name, items: [], fixed: numbered(title) }; days.push(day); }
      open = null; rounds = undefined;
      continue;
    }
    const { rest, left: bareLine } = restOf(line.replace(/,?\s*\(?\b(each|per)\s+(leg|side|arm)\b\)?/gi, ' ').replace(/\bn\/a\b/gi, ' '), rests);
    const bare = NUMBERS.exec(bareLine.trim());
    if (bare) {
      if (!open) continue;
      const first: 'sets' | 'reps' = columns ?? 'sets';
      const wants: string | null = !open.got.sets && !open.got.reps ? first : !open.got.sets ? 'sets' : !open.got.reps ? 'reps' : null;
      if (wants === 'sets' && !bare[2] && !bare[3]) fill(open, { sets: Number(bare[1]) });
      else if (wants) fill(open, { min: Number(bare[1]), max: Number(bare[2] ?? bare[1]), secs: !!bare[3] });
      continue;
    }
    const byLine = dose(bareLine);
    const d: Dose = { ...((columns && !byLine.scheme && (byLine.sets === undefined || byLine.min === undefined) && cells(bareLine.trim(), columns, totals)) || byLine), ...(rest ? { rest } : {}) };
    const some = d.sets !== undefined || d.min !== undefined;
    const words = d.left.split(' ').filter(Boolean).length;
    const hit = words && words <= 10 ? matchExercise(d.left) : null;
    if (!hit) {
      const round = /(\d{1,2})\s*(?:rounds|circuits|times through)/i.exec(line);
      if (round) { rounds = Number(round[1]); for (const i of into().items as Open[]) if (!i.got.sets) fill(i, { sets: rounds }); continue; }
      // Sets and reps on the line below the name.
      if (some && open && (!words || words <= 2) && !(open.got.sets && open.got.reps)) { fill(open, d); continue; }
      if (!(some && d.sets !== undefined && words && words <= 6)) { if (words > 3) open = null; continue; }
    }
    if (hit && !some && words > 6) continue;
    const time = hit && exerciseById.get(hit.id)!.load === 'time';
    open = { name: d.left.slice(0, 60), exerciseId: hit?.id, sets: rounds ?? 3, min: time ? 30 : 8, max: time ? 60 : 12, got: { sets: rounds !== undefined } };
    fill(open, d);
    into().items.push(open);
  }
  // A last set with less weight belongs to the sets before it.
  const less = Number(/(\d{1,2})\s*% less weight/i.exec(text)?.[1]);
  if (less) for (const x of days) x.items = x.items.filter((i, n) => {
    const before = x.items[n - 1];
    if (!i.scheme?.most || i.sets !== 1 || !i.exerciseId || before?.exerciseId !== i.exerciseId) return true;
    before.scheme = { ...before.scheme, less };
    return false;
  });
  // Names in running text have no sets. They count only where the whole day is a plain list.
  const plain = !days.some((x) => (x.items as Open[]).some((i) => i.got.sets || i.got.reps));
  const out = days.map((x) => {
    const items = x.items as Open[];
    const kept = plain ? items : items.filter((i) => i.got.sets || i.got.reps);
    return { name: x.name, items: kept.map(({ got, guess, ...i }) => ({ ...i, ...(guess || !got.sets || !got.reps ? { guess: true } : {}) })) };
  }).filter((x) => x.items.length);
  // Days set side by side on a page can come out of order.
  const at = (n: string) => Number(/^day\s*(\d)/i.exec(n)?.[1]);
  if (out.every((x) => at(x.name))) out.sort((a, b) => at(a.name) - at(b.name));
  return { weeks, days: out.slice(0, 7) };
}

const heavy = (e: Exercise) => e.load !== 'body' && e.load !== 'time';
/** The exercise itself when the person can do it, or else the closest one they can do and that isn't taken yet. */
export function fitTo(id: string, owned: Set<string>, level: number, taken: Set<string> = new Set()): string | null {
  const e = exerciseById.get(id);
  if (!e) return null;
  if (canDo(e, owned) && !taken.has(id)) return id;
  const near = (p: Pattern) => EXERCISES.filter((o) => o.pattern === p && canDo(o, owned));
  const score = (o: Exercise) => (o.muscles[0] === e.muscles[0] ? 3 : 0) + (heavy(o) === heavy(e) ? 2 : 0) + (o.level <= level ? 2 : 0) + (o.load === e.load ? 1 : 0);
  for (const list of [swaps(e, owned), ...(FALLBACK[e.pattern] ?? []).map(near)]) {
    const best = list.filter((o) => !taken.has(o.id) && o.id !== id).sort((a, b) => score(b) - score(a))[0];
    if (best) return best.id;
  }
  return null;
}

const wordRows = (words: Word[]): Word[][] => {
  const rows: Word[][] = [];
  for (const w of [...words].sort((a, b) => a.y0 + a.y1 - b.y0 - b.y1)) {
    const mid = (w.y0 + w.y1) / 2;
    const row = rows.at(-1);
    const m = row && row.reduce((n, x) => n + (x.y0 + x.y1) / 2, 0) / row.length;
    if (row && Math.abs(mid - m!) < Math.min(w.y1 - w.y0, row[0].y1 - row[0].y0) * 0.6) row.push(w); else rows.push([w]);
  }
  return rows.map((r) => r.sort((a, b) => a.x0 - b.x0));
};
const joinRow = (r: Word[]) => r.map((w, i) => `${i ? (w.x0 - r[i - 1].x1 > (w.y1 - w.y0) * 1.5 ? '\t' : ' ') : ''}${w.text}`).join('');

/** Where a page with two columns of days splits, or null. Both sides need their own day headings. */
function gutter(words: Word[]): number | null {
  const [x0, x1] = [Math.min(...words.map((w) => w.x0)), Math.max(...words.map((w) => w.x1))];
  // The right-hand column starts where its own "Day 4" headings start.
  const inside = words.filter((w) => w.x0 > x0 + (x1 - x0) * 0.35 && w.x0 < x0 + (x1 - x0) * 0.65);
  const heads = inside.filter((w) => /^(day|workout|session)$/i.test(w.text) && words.some((n) => /^\d/.test(n.text) && n.x0 >= w.x1 && n.x0 - w.x1 < (w.y1 - w.y0) * 1.5 && Math.abs(n.y0 - w.y0) < (w.y1 - w.y0) / 2));
  const start = Math.min(...heads.map((w) => w.x0)) - (x1 - x0) * 0.012;
  const left = words.filter((w) => (w.x0 + w.x1) / 2 < start);
  if (heads.length && wordRows(left).some((r) => numbered(joinRow(r)))) return start;
  let best = null as { x: number; n: number } | null;
  for (let k = 0.38; k <= 0.62; k += 0.01) {
    const x = x0 + (x1 - x0) * k;
    const n = words.filter((w) => w.x0 < x && w.x1 > x).length;
    if (!best || n < best.n) best = { x, n };
  }
  if (!best || best.n > words.length * 0.06) return null;
  const days = (l: Word[]) => wordRows(l).filter((r) => numbered(joinRow(r))).length;
  return days(words.filter((w) => (w.x0 + w.x1) / 2 < best.x)) && days(words.filter((w) => (w.x0 + w.x1) / 2 >= best.x)) ? best.x : null;
}

/** Joins words that sit on the same height into rows, so that tables read across. */
export function rowsOf(lines: Word[][]): string {
  const words = lines.flat().filter((w) => w.text.trim());
  if (!words.length) return '';
  const x = gutter(words);
  const parts = x === null ? [words] : [words.filter((w) => (w.x0 + w.x1) / 2 < x), words.filter((w) => (w.x0 + w.x1) / 2 >= x)];
  return parts.map((p) => wordRows(p).map(joinRow).join('\n')).join('\n');
}
/** One text from the readings of a picture. Words that only one reading found are added to the better one. */
export function bestText(readings: Word[][][]): string {
  const found = (t: string) => readProgram(t).days.reduce((n, d) => n + d.items.filter((i) => i.exerciseId).length * 2 - d.items.filter((i) => i.guess).length, 0);
  const clean = readings.map((r) => r.flat().map((w) => ({ ...w, text: w.text.replace(/^[|[\]_]+|[|[\]_]+$/g, '') })).filter((w) => /[\p{L}\p{N}]/u.test(w.text)));
  const over = (a: Word, b: Word) => Math.min(a.x1, b.x1) > Math.max(a.x0, b.x0) && Math.min(a.y1, b.y1) > Math.max(a.y0, b.y0);
  const joined = clean.map((r, i) => clean.reduce((all, o, j) => (j === i ? all : [...all, ...o.filter((w) => !all.some((x) => over(x, w)))]), r));
  const texts = [...clean, ...joined].map((r) => rowsOf([r]));
  return texts.sort((a, b) => found(b) - found(a))[0] ?? '';
}
