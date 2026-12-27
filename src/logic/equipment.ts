import { KNOWN_GYMS, type EquipId } from '../data/equipment';

const RULES: [RegExp, EquipId[]][] = [
  [/dumb ?bell?s?|dumbell/, ['dumbbells']],
  [/bar ?bell|olympic bar|weight plates|bumper/, ['barbell']],
  [/\bez\b|e-z|curl bar/, ['ezbar']],
  [/kettle ?bell/, ['kettlebell']],
  [/(adjustable|incline)[\w ]*bench/, ['adjbench']],
  [/(flat|weight|workout|gym|exercise)[\w ]*bench(?! press)|^bench$/, ['flatbench']],
  [/squat (rack|stand)|power (rack|cage)|half rack|squat cage/, ['rack']],
  [/(pull|chin)[ -]?ups?/, ['pullupbar']],
  [/\bdips?\b/, ['dipbars']],
  [/\bbands?\b/, ['bands']],
  [/smith/, ['smith']],
  [/\blats?\b|pull ?-?downs?|high pulley/, ['latpulldown']],
  [/(seated|low|cable)[\w ]*row\b|low pulley/, ['cablerow']],
  [/cable (tower|machine|cross ?over|station)|cross ?over|functional trainer/, ['cabletower']],
  [/leg press/, ['legpress']],
  [/hack squat/, ['hacksquat']],
  [/leg ext(ension)?s?|leg developer/, ['legext']],
  [/leg curls?|hamstring curl|leg developer|leg ext(ension)?s?[ /&+]*(and )?(leg )?curls?/, ['legcurl']],
  [/chest press/, ['chestpress']],
  [/(shoulder|overhead|military) press/, ['shoulderpress']],
  [/pec ?dec?k?|butterfly|(chest|pec) fly/, ['pecdeck']],
  [/calf|calves/, ['calfmachine']],
  [/preacher/, ['preacher']],
  [/back ext(ension)?|hyper ?extension|roman chair/, ['backext']],
  [/spin(ning)?\b|gsb|exercise bike|stationary bike|cycling bike|indoor bike/, ['spinbike']],
  [/tread ?mill/, ['treadmill']],
];

/** Which known equipment a typed line describes. Empty when nothing matches. */
export function recognise(text: string, station = false): EquipId[] {
  const t = text.toLowerCase().replace(/\s+/g, ' ').trim();
  const out = RULES.flatMap(([re, ids]) => (re.test(t) ? ids : []));
  // On a home gym, a bench press station is a guided chest press.
  if (station && /bench press/.test(t)) out.push('chestpress');
  return [...new Set(out)];
}

export const knownGym = (text: string) => KNOWN_GYMS.find((g) => g.match.test(text));
export const isHomeGym = (text: string) => /home ?gym|multi[ -]?gym|multi[ -]?station|head ?start/i.test(text);
export const splitList = (text: string) => text.split(/[\n,;]+/).map((x) => x.trim()).filter(Boolean);
