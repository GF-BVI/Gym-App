import { climbOf, metresBetween, packRoute, type Fix, type Spot } from './track';

export interface Place { lat: number; lon: number }

export const metresOf = (line: Place[]) => line.reduce((n, p, i) => (i ? n + metresBetween(line[i - 1], p) : 0), 0);

/** Puts extra points on long straights, so that heights are read often enough. The original points stay. */
export function fillIn(line: Place[], most = 1000): Place[] {
  const step = Math.max(20, metresOf(line) / most);
  return line.flatMap((p, i) => {
    if (!i) return [p];
    const from = line[i - 1];
    const n = Math.ceil(metresBetween(from, p) / step) || 1;
    return Array.from({ length: n }, (_, j) => ({ lat: from.lat + ((p.lat - from.lat) * (j + 1)) / n, lon: from.lon + ((p.lon - from.lon) * (j + 1)) / n }));
  });
}

/** Cuts the end off a line, by metres. */
export function cutEnd<T extends Place>(line: T[], metres: number): T[] {
  let left = metres;
  for (let i = line.length - 1; i > 0; i--) {
    const d = metresBetween(line[i - 1], line[i]);
    if (d > left) {
      const k = 1 - left / d;
      return [...line.slice(0, i), { ...line[i], lat: line[i - 1].lat + (line[i].lat - line[i - 1].lat) * k, lon: line[i - 1].lon + (line[i].lon - line[i - 1].lon) * k }];
    }
    left -= d;
  }
  return line;
}

/** Samsung asks for some distance between start and finish. It gives no number, so 100 m is our own choice. */
export const LOOP_GAP = 100;
export function forWatch(parts: Spot[][]): { parts: Spot[][]; cut: boolean } {
  const all = parts.flat();
  if (all.length < 3 || metresBetween(all[0], all.at(-1)!) >= LOOP_GAP || metresOf(all) < 600) return { parts, cut: false };
  let line = all;
  for (let i = 0; i < 5 && metresBetween(line[0], line.at(-1)!) < LOOP_GAP; i++) line = cutEnd(line, LOOP_GAP);
  return { parts: [line], cut: true };
}

const PATHS = 'https://routing.openstreetmap.de/routed-foot/route/v1/driving/';
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
let last = 0;

/** The way on foot between two places. The service allows one question a second. Returns null when it has no answer. */
export async function walkWay(from: Place, to: Place): Promise<Place[] | null> {
  // Each question takes the next free second, also when several wait.
  const turn = Math.max(Date.now(), last + 1100);
  last = turn;
  await wait(turn - Date.now());
  try {
    const at = (p: Place) => `${p.lon.toFixed(5)},${p.lat.toFixed(5)}`;
    const r = await fetch(`${PATHS}${at(from)};${at(to)}?overview=full&geometries=geojson`, { signal: AbortSignal.timeout(12000) });
    const data = await r.json() as { code?: string; routes?: { geometry: { coordinates: [number, number][] } }[] };
    const line = data.code === 'Ok' ? data.routes?.[0]?.geometry.coordinates.map(([lon, lat]) => ({ lat, lon })) : undefined;
    return line && line.length > 1 ? line : null;
  } catch { return null; }
}

const ZOOM = 13;
/** Where a place falls on the height map, in pixels of the whole world. */
export function pixelOf({ lat, lon }: Place, zoom = ZOOM) {
  const size = 256 * 2 ** zoom;
  const s = Math.sin((lat * Math.PI) / 180);
  return { x: ((lon + 180) / 360) * size, y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * size };
}
export const heightOf = (r: number, g: number, b: number) => r * 256 + g + b / 256 - 32768;

const tiles = new Map<string, Promise<Uint8ClampedArray | null>>();
function tile(x: number, y: number) {
  const key = `${ZOOM}/${x}/${y}`;
  let t = tiles.get(key);
  if (!t) {
    t = fetch(`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/${key}.png`, { signal: AbortSignal.timeout(20000) })
      .then((r) => { if (!r.ok) throw new Error(); return r.blob(); })
      .then((b) => createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }))
      .then((pic) => {
        const c = document.createElement('canvas');
        c.width = c.height = 256;
        const g = c.getContext('2d', { willReadFrequently: true })!;
        g.drawImage(pic, 0, 0);
        return g.getImageData(0, 0, 256, 256).data;
      })
      .catch(() => { tiles.delete(key); return null; });
    tiles.set(key, t);
  }
  return t;
}

/** Heights in metres from open height maps. Only the map squares are asked for, never the route itself. */
export async function heightsFor(line: Place[]): Promise<number[] | null> {
  const corner = async (x: number, y: number) => {
    const data = await tile(Math.floor(x / 256), Math.floor(y / 256));
    if (!data) return null;
    const i = ((y % 256) * 256 + (x % 256)) * 4;
    return heightOf(data[i], data[i + 1], data[i + 2]);
  };
  const out = await Promise.all(line.map(async (p) => {
    const { x, y } = pixelOf(p);
    const [x0, y0] = [Math.floor(x - 0.5), Math.floor(y - 0.5)];
    const [fx, fy] = [x - 0.5 - x0, y - 0.5 - y0];
    const c = await Promise.all([corner(x0, y0), corner(x0 + 1, y0), corner(x0, y0 + 1), corner(x0 + 1, y0 + 1)]);
    if (c.some((v) => v === null)) return null;
    const [a, b, d, e] = c as number[];
    return (a * (1 - fx) + b * fx) * (1 - fy) + (d * (1 - fx) + e * fx) * fy;
  }));
  return out.some((v) => v === null) ? null : out as number[];
}

/** What is saved for a planned route. */
export function packPlan(line: Place[], heights: number[] | null) {
  const fixes: Fix[] = line.map((p, i) => ({ ...p, ele: heights?.[i] ?? null, t: 0 }));
  return { km: Math.round(metresOf(line) / 10) / 100, route: packRoute([fixes])!, climb: climbOf([fixes]) };
}
