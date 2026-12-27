/** Distance, climb and route maths for runs. Everything here works on the phone, with no online service. */

export interface Fix { lat: number; lon: number; ele: number | null; /** Milliseconds. */ t: number; /** Metres. */ acc?: number }
export interface Track {
  id: string;
  /** A new part starts after each pause. */
  parts: Fix[][];
  metres: number;
  /** Seconds without GPS while the run went on, bridged with a straight line. */
  gap: number;
  /** Set by a pause, so that the next fix starts a new part. */
  cut?: boolean;
}

export const newTrack = (id: string): Track => ({ id, parts: [], metres: 0, gap: 0 });

export function metresBetween(a: Pick<Fix, 'lat' | 'lon'>, b: Pick<Fix, 'lat' | 'lon'>) {
  const rad = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  return 2 * 6371008.8 * Math.asin(Math.min(1, Math.sqrt(h)));
}

const MAX_SPEED = 12; // metres a second, faster than any runner
const POOR = 30; // metres

/** Adds a GPS fix. Rough fixes, jumps and jitter while standing still are left out. */
export function addFix(track: Track, fix: Fix): Track {
  if ((fix.acc ?? 0) > POOR) return track;
  const part = track.parts.at(-1);
  const last = part?.at(-1);
  if (!part || !last || track.cut) return { ...track, cut: false, parts: [...track.parts, [fix]] };
  const secs = (fix.t - last.t) / 1000;
  const d = metresBetween(last, fix);
  if (secs <= 0 || d / secs > MAX_SPEED || d < Math.max(5, (fix.acc ?? 0) / 2)) return track;
  const blind = secs > 20 && d > 30 ? secs : 0;
  return { ...track, metres: track.metres + d, gap: track.gap + blind, parts: [...track.parts.slice(0, -1), [...part, fix]] };
}

/** Metres climbed. Heights are smoothed, and changes under 3 m are treated as noise. */
export function climbOf(parts: Fix[][]): number | undefined {
  const all = parts.flatMap((p) => {
    const e = p.filter((f) => f.ele !== null).map((f) => f.ele!);
    return e.length > 4 ? [e.map((_, i) => { const w = e.slice(Math.max(0, i - 3), i + 4); return w.reduce((a, b) => a + b, 0) / w.length; })] : [];
  });
  if (!all.length) return undefined;
  let up = 0;
  for (const part of all) {
    let ref = part[0];
    for (const e of part) if (Math.abs(e - ref) >= 3) { if (e > ref) up += e - ref; ref = e; }
  }
  return Math.round(up);
}

/** Seconds for each full kilometre. */
export function splitsOf(parts: Fix[][]): number[] {
  const out: number[] = [];
  let metres = 0;
  let secs = 0;
  let from = 0;
  for (const part of parts)
    for (let i = 1; i < part.length; i++) {
      const d = metresBetween(part[i - 1], part[i]);
      const dt = (part[i].t - part[i - 1].t) / 1000;
      while (d > 0 && metres + d >= (out.length + 1) * 1000) {
        const at = secs + (((out.length + 1) * 1000 - metres) / d) * dt;
        out.push(Math.round(at - from));
        from = at;
      }
      metres += d;
      secs += dt;
    }
  return out;
}

/** Drops points that lie on a nearly straight line (Douglas-Peucker), in metres. */
function thin(points: Fix[], tolerance: number): Fix[] {
  if (points.length < 3) return points;
  const k = Math.cos((points[0].lat * Math.PI) / 180) * 111195;
  const xy = points.map((p) => [p.lon * k, p.lat * 111195]);
  const keep = new Set([0, points.length - 1]);
  const todo: [number, number][] = [[0, points.length - 1]];
  while (todo.length) {
    const [a, b] = todo.pop()!;
    const [dx, dy] = [xy[b][0] - xy[a][0], xy[b][1] - xy[a][1]];
    const len = dx * dx + dy * dy;
    let far = 0;
    let at = -1;
    for (let i = a + 1; i < b; i++) {
      const u = len ? Math.min(1, Math.max(0, ((xy[i][0] - xy[a][0]) * dx + (xy[i][1] - xy[a][1]) * dy) / len)) : 0;
      const d = Math.hypot(xy[i][0] - xy[a][0] - u * dx, xy[i][1] - xy[a][1] - u * dy);
      if (d > far) { far = d; at = i; }
    }
    if (at > 0 && far > tolerance) { keep.add(at); todo.push([a, at], [at, b]); }
  }
  // Long straights keep a point now and then, for their height.
  const most = Math.max(1, Math.ceil(points.length / 60));
  points.forEach((_, i) => { if (i % most === 0) keep.add(i); });
  return points.filter((_, i) => keep.has(i));
}

const MAX_POINTS = 350;
const put = (n: number) => {
  let v = n < 0 ? ~(n << 1) : n << 1;
  let s = '';
  while (v >= 32) { s += String.fromCharCode((32 | (v & 31)) + 63); v >>>= 5; }
  return s + String.fromCharCode(v + 63);
};

/** Packs a route into a short text, about 2 KB, because phone storage for web apps is small. Heights are in decimetres. */
export function packRoute(parts: Fix[][]): string | undefined {
  const usable = parts.filter((p) => p.length > 1);
  if (!usable.length) return undefined;
  let small = usable;
  for (let t = 3; t < 200; t *= 1.6) {
    small = usable.map((p) => thin(p, t));
    if (small.reduce((n, p) => n + p.length, 0) <= MAX_POINTS) break;
  }
  return small.map((p) => {
    let last = [0, 0, 0];
    const flat = p.some((f) => f.ele === null);
    return (flat ? '-' : '+') + p.map((f) => {
      const now = [Math.round(f.lat * 1e5), Math.round(f.lon * 1e5), flat ? 0 : Math.round(f.ele! * 10)];
      const s = now.map((v, i) => put(v - last[i])).join('');
      last = now;
      return s;
    }).join('');
  }).join(' ');
}

export interface Spot { lat: number; lon: number; ele: number | null; /** Kilometres from the start. */ km: number }

export function unpackRoute(text: string): Spot[][] {
  let metres = 0;
  return text.split(' ').map((part) => {
    const flat = part[0] === '-';
    const nums: number[] = [];
    let v = 0;
    let shift = 0;
    for (let i = 1; i < part.length; i++) {
      const c = part.charCodeAt(i) - 63;
      v |= (c & 31) << shift;
      if (c >= 32) shift += 5;
      else { nums.push(v & 1 ? ~(v >>> 1) : v >>> 1); v = 0; shift = 0; }
    }
    const spots: Spot[] = [];
    let [a, b, e] = [0, 0, 0];
    for (let i = 0; i + 2 < nums.length; i += 3) {
      a += nums[i]; b += nums[i + 1]; e += nums[i + 2];
      const spot = { lat: a / 1e5, lon: b / 1e5, ele: flat ? null : e / 10, km: 0 };
      if (spots.length) metres += metresBetween(spots.at(-1)!, spot);
      spots.push({ ...spot, km: metres / 1000 });
    }
    return spots;
  });
}

const xml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** A GPX 1.1 track without times, which is how a planned route is usually shared. */
export function writeGpx(name: string, parts: Pick<Spot, 'lat' | 'lon' | 'ele'>[][]): string {
  return `<?xml version="1.0" encoding="UTF-8"?>
<gpx version="1.1" creator="Gym App" xmlns="http://www.topografix.com/GPX/1/1">
<metadata><name>${xml(name)}</name></metadata>
<trk><name>${xml(name)}</name>
${parts.map((p) => `<trkseg>\n${p.map((s) => `<trkpt lat="${s.lat.toFixed(6)}" lon="${s.lon.toFixed(6)}">${s.ele === null ? '' : `<ele>${s.ele.toFixed(1)}</ele>`}</trkpt>`).join('\n')}\n</trkseg>`).join('\n')}
</trk>
</gpx>
`;
}

/** Pace over the last half minute or so, in seconds per km. */
export function recentPace(track: Track, now = Date.now()): number | null {
  const part = track.cut ? undefined : track.parts.at(-1);
  const last = part?.at(-1);
  if (!part || !last || now - last.t > 15000) return null;
  let i = part.length - 1;
  let metres = 0;
  while (i > 0 && last.t - part[i].t < 30000) { metres += metresBetween(part[i - 1], part[i]); i--; }
  const secs = (last.t - part[i].t) / 1000;
  return metres >= 20 && secs >= 10 ? secs / (metres / 1000) : null;
}

export interface RunFile { at?: string; secs?: number; km: number; hr?: number; peakHr?: number; parts: Fix[][] }

/** Reads a GPX file, such as one exported from Samsung Health. Returns null when it holds no track. */
export function readGpx(text: string): RunFile | null {
  const parts = text.split(/<trkseg\b/).slice(1).map((seg) => {
    const out: (Fix & { hr?: number })[] = [];
    for (const m of seg.split(/<\/trkseg>/)[0].matchAll(/<trkpt\b([^>]*?)(?:\/>|>([\s\S]*?)<\/trkpt>)/g)) {
      const attr = (n: string) => Number(new RegExp(`\\b${n}\\s*=\\s*["']([^"']+)`).exec(m[1])?.[1] ?? NaN);
      const tag = (n: string) => new RegExp(`<(?:\\w+:)?${n}>\\s*([^<]+?)\\s*<`).exec(m[2] ?? '')?.[1];
      const [lat, lon] = [attr('lat'), attr('lon')];
      if (!(Math.abs(lat) <= 90) || !(Math.abs(lon) <= 180)) continue;
      const ele = Number(tag('ele') ?? NaN);
      out.push({ lat, lon, ele: Number.isFinite(ele) ? ele : null, t: Date.parse(tag('time') ?? ''), hr: Number(tag('hr') ?? NaN) || undefined });
    }
    return out;
  }).filter((p) => p.length > 1);
  if (!parts.length) return null;
  const all = parts.flat();
  const timed = all.every((f) => Number.isFinite(f.t));
  const metres = parts.reduce((n, p) => n + p.reduce((m, f, i) => (i ? m + metresBetween(p[i - 1], f) : 0), 0), 0);
  const secs = timed ? Math.round(parts.reduce((n, p) => n + (p.at(-1)!.t - p[0].t) / 1000, 0)) : 0;
  const hrs = all.flatMap((f) => (f.hr ? [f.hr] : []));
  return {
    parts, km: Math.round(metres / 10) / 100, ...(timed ? { at: new Date(all[0].t).toISOString() } : {}), ...(secs > 0 ? { secs } : {}),
    ...(hrs.length ? { hr: Math.round(hrs.reduce((a, b) => a + b, 0) / hrs.length), peakHr: Math.max(...hrs) } : {}),
  };
}

/** What a saved run keeps from its track. */
export function fromTrack(parts: Fix[][], timed = true) {
  const splits = timed ? splitsOf(parts) : [];
  return { route: packRoute(parts), climb: climbOf(parts), ...(splits.length ? { splits } : {}) };
}
