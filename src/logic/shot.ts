/** Finds workout numbers in the words read from a Samsung Health screenshot. The person checks them before saving. */
export interface Word { text: string; x0: number; y0: number; x1: number; y1: number }
export type ShotKind = 'run' | 'tennis' | 'padel' | 'golf';
export interface ShotLap { n: number; secs: number; km: number; hr?: number }
export interface Shot { kind?: ShotKind; at?: string; secs?: number; km?: number; hr?: number; peakHr?: number; steps?: number; climb?: number; cadence?: number; vo2?: number; laps?: ShotLap[] }

interface Seg extends Word { h: number }

/** Joins the words of a line, and splits it where a wide gap separates two columns. */
export function segments(lines: Word[][]): Seg[] {
  return lines.flatMap((line) => {
    const out: Seg[] = [];
    for (const w of [...line].sort((a, b) => a.x0 - b.x0)) {
      const h = w.y1 - w.y0;
      const last = out.at(-1);
      if (last && w.x0 - last.x1 < Math.max(last.h, h) * 1.3) Object.assign(last, { text: `${last.text} ${w.text}`, x1: Math.max(last.x1, w.x1), y0: Math.min(last.y0, w.y0), y1: Math.max(last.y1, w.y1), h: Math.max(last.h, h) });
      else out.push({ ...w, h });
    }
    return out;
  });
}

const clock = (t: string) => {
  const m = /(?:^|[^\d:])(\d{1,2}):(\d{2})(?::(\d{2}))?(?![\d:])/.exec(` ${t}`);
  if (!m || Number(m[2]) > 59 || Number(m[3] ?? 0) > 59) return undefined;
  return m[3] ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : Number(m[1]) * 60 + Number(m[2]);
};
const amount = (unit: RegExp, min: number, max: number) => (t: string) => {
  const m = new RegExp(`(\\d+(?:[.,]\\d+)?)\\s*(?:${unit.source})(?![a-z/])`, 'i').exec(t);
  const n = m ? Number(m[1].replace(',', '.')) : NaN;
  return n >= min && n <= max ? n : undefined;
};
const beats = (t: string) => {
  // The small unit is often misread, as "bom" or "vom". Units of other values start with k or s.
  const m = /^\D{0,2}(\d{2,3})(?:\s*(?!k|s)[a-z]{1,4})?\W*$/i.exec(t.trim());
  const n = Number(m?.[1]);
  return n >= 40 && n <= 230 ? n : undefined;
};
const whole = (t: string) => {
  const m = /^(\d{1,3}(?:[ ,.]\d{3})+|\d{2,6})\s*(?:steps)?$/i.exec(t.trim());
  const n = m ? Number(m[1].replace(/\D/g, '')) : NaN;
  return n >= 10 && n <= 99999 ? n : undefined;
};
const metresUp = (t: string) => {
  const m = /^(\d{1,4})(?:\s*(?:m|\W))?\W*$/i.exec(t.trim());
  return m ? Number(m[1]) : undefined;
};
const perMinute = (t: string) => {
  const m = /^(\d{2,3})\s*(?:s[a-z]{0,3})?\W*$/i.exec(t.trim());
  const n = Number(m?.[1]);
  return n >= 60 && n <= 240 ? n : undefined;
};
const distance = amount(/km/, 0.05, 300);

type Field = 'secs' | 'km' | 'hr' | 'peakHr' | 'steps' | 'climb' | 'cadence';
/** The first label that finds a value wins, so workout time comes before total time. */
const FIELDS: [Field, RegExp, (t: string) => number | undefined][] = [
  ['secs', /\b(workout|exercise|moving|active|playing) (time|duration)\b/i, clock], ['secs', /\b(total time|duration)\b/i, clock],
  ['km', /\bdistance\b/i, distance],
  ['hr', /\b(avg|average|mean)\b.*\b(heart|hr)\b/i, beats], ['peakHr', /\b(max|maximum|peak)\b.*\b(heart|hr)\b/i, beats],
  ['steps', /\bsteps\b/i, whole], ['climb', /\b(elevation gain|ascent)\b/i, metresUp], ['cadence', /\b(avg|average)\b.*\bcadence\b/i, perMinute],
];

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
/** Reads "Sat, 26 December 17:03" or "Dec 26, 5:03 PM". Without a year it takes the latest one that isn't in the future. */
export function shotDate(text: string, now: Date): string | undefined {
  const mon = `(${MONTHS.join('|')})[a-z]*\\.?`;
  const a = new RegExp(`\\b(\\d{1,2})\\.?\\s+${mon}(?:,?\\s+(20\\d{2}))?`, 'i').exec(text);
  const b = a ? null : new RegExp(`\\b${mon}\\s+(\\d{1,2})(?:,?\\s+(20\\d{2}))?`, 'i').exec(text);
  const m = a ?? b;
  if (!m) return undefined;
  const day = Number(a ? m[1] : m[2]);
  const month = MONTHS.indexOf((a ? m[2] : m[1]).slice(0, 3).toLowerCase());
  const t = /(\d{1,2}):(\d{2})\s*([ap])?/i.exec(text.slice(m.index + m[0].length));
  let hour = t ? Number(t[1]) : 12;
  if (t?.[3]) hour = (hour % 12) + (t[3].toLowerCase() === 'p' ? 12 : 0);
  const at = (y: number) => new Date(y, month, day, hour, t ? Number(t[2]) : 0);
  let d = at(m[3] ? Number(m[3]) : now.getFullYear());
  if (!m[3] && d.getTime() > now.getTime() + 86400000) d = at(now.getFullYear() - 1);
  return day >= 1 && day <= 31 && d.getDate() === day && d.getTime() <= now.getTime() + 86400000 ? d.toISOString() : undefined;
}

/** Rows of the lap table: number, time, distance, heart rate, pace. */
function readLaps(segs: Seg[]): ShotLap[] {
  if (!segs.some((s) => /\blaps?\b/i.test(s.text))) return [];
  const rows: Seg[][] = [];
  for (const s of [...segs].sort((a, b) => a.y0 - b.y0)) {
    const mid = (s.y0 + s.y1) / 2;
    const row = rows.find((r) => mid > r[0].y0 && mid < r[0].y1);
    if (row) row.push(s); else rows.push([s]);
  }
  return rows.flatMap((r) => {
    const m = /^(\d{1,2}) ((?:\d{1,2}:)?\d{1,2}:\d{2}) (\d{1,2}[.,]\d{1,2})(?: (\d{2,3}))?\b/.exec(r.sort((a, b) => a.x0 - b.x0).map((s) => s.text).join(' '));
    const secs = m && clock(m[2]);
    const km = m ? Number(m[3].replace(',', '.')) : 0;
    const hr = Number(m?.[4]);
    return m && secs && km > 0 ? [{ n: Number(m[1]), secs, km, ...(hr >= 40 && hr <= 230 ? { hr } : {}) }] : [];
  });
}

/** The watch's VO2 max estimate, which stands under its label with a word such as "Good" in between. */
function readVo2(segs: Seg[]): number | undefined {
  const label = segs.find((s) => /^v[o0]\S{0,2}\s*max/i.test(s.text));
  const n = label && segs.filter((s) => s.y0 >= label.y0 && s.y0 - label.y1 < label.h * 9 && s.x0 < label.x1 && /^\d{2}[.,]\d$/.test(s.text)).map((s) => Number(s.text.replace(',', '.')))[0];
  return n && n >= 15 && n <= 90 ? n : undefined;
}

export function readShot(lines: Word[][], now = new Date()): Shot {
  const segs = segments(lines);
  const out: Shot = {};
  const isLabel = (s: Seg) => FIELDS.some(([, label]) => label.test(s.text));
  // Labels sit above their value on some screens and below it on others, but never both on one screen.
  const near = (label: Seg, read: (t: string) => number | undefined, way: 1 | -1) => {
    let best: { v: number; d: number } | undefined;
    for (const s of segs) {
      if (s === label || isLabel(s)) continue;
      const v = read(s.text);
      if (v === undefined) continue;
      const row = Math.min(s.y1, label.y1) - Math.max(s.y0, label.y0) > Math.min(s.h, label.h) * 0.4;
      const over = Math.min(s.x1, label.x1) - Math.max(s.x0, label.x0) > 0;
      const gap = way === 1 ? s.y0 - label.y1 : label.y0 - s.y1;
      const d = row && s.x0 >= label.x1 ? (s.x0 - label.x1) / 20 : over && gap > -label.h * 0.5 && gap < label.h * 4 ? Math.max(0, gap) : null;
      if (d !== null && (!best || d < best.d)) best = { v, d };
    }
    return best;
  };
  const fill = (way: 1 | -1) => {
    const got: Partial<Record<Field, number>> = {};
    let gap = 0;
    for (const [field, label, read] of FIELDS) {
      if (got[field] !== undefined) continue;
      for (const s of segs) {
        const m = label.exec(s.text);
        if (!m) continue;
        const own = read(s.text.slice(m.index + m[0].length).replace(/^[a-z .:]+/i, '')) ?? read(s.text.slice(0, m.index).trim());
        const found = own !== undefined ? { v: own, d: 0 } : near(s, read, way);
        if (found) { got[field] = found.v; gap += found.d; break; }
      }
    }
    return { got, gap, n: Object.keys(got).length };
  };
  const [down, up] = [fill(1), fill(-1)];
  Object.assign(out, (up.n > down.n || (up.n === down.n && up.gap < down.gap) ? up : down).got);

  const laps = readLaps(segs);
  if (laps.length) out.laps = laps;
  out.vo2 = readVo2(segs);

  const all = segs.map((s) => s.text).join('\n');
  const dated = segs.map((s) => ({ s, at: shotDate(s.text, now) })).find((x) => x.at);
  if (dated) out.at = dated.at;
  // The big number at the top often has no label.
  if (out.km === undefined) out.km = segs.map((s) => distance(s.text)).find((v) => v !== undefined);
  if (out.secs === undefined) {
    // Small clocks belong to the status bar or a chart, so the big one has to stand out.
    const clocks = segs.filter((s) => s !== dated?.s && clock(s.text) !== undefined && /^\W*[\d:]+\W*$/.test(s.text)).sort((a, b) => b.h - a.h);
    const top = clocks[0];
    if (top && (/\d:\d{2}:\d{2}/.test(top.text) || (dated && top.h > dated.s.h * 1.4))) out.secs = clock(top.text);
  }
  out.kind = /\btennis\b/i.test(all) && !/\btable tennis\b/i.test(all) ? 'tennis' : /\bpad+el\b/i.test(all) ? 'padel' : /\bgolf\b/i.test(all) ? 'golf' : /\b(running|run|treadmill|jogging|hiking|walking)\b/i.test(all) ? 'run' : undefined;
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== undefined)) as Shot;
}

/** One workout can take two screenshots. The first one that shows a number wins. */
export function mergeShots(shots: Shot[]): Shot {
  const laps = new Map(shots.flatMap((s) => s.laps ?? []).reverse().map((l) => [l.n, l]));
  // Laps count only from the first one on without a hole.
  const list: ShotLap[] = [];
  for (let l = laps.get(1); l; l = laps.get(l.n + 1)) list.push(l);
  const { laps: _, ...rest } = Object.assign({}, ...[...shots].reverse()) as Shot;
  return { ...rest, ...(list.length ? { laps: list } : {}) };
}
