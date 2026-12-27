import 'leaflet/dist/leaflet.css';
import { useEffect, useMemo, useRef, useState } from 'react';
import { unpackRoute, type Spot } from '../logic/track';
import { update, useStore } from '../logic/store';

/** The route as a line, drawn on the phone. */
export function RouteShape({ parts, size = 64 }: { parts: Spot[][]; size?: number }) {
  const all = parts.flat();
  if (all.length < 2) return null;
  const k = Math.cos((all[0].lat * Math.PI) / 180);
  const xs = all.map((p) => p.lon * k);
  const ys = all.map((p) => -p.lat);
  const [x0, y0] = [Math.min(...xs), Math.min(...ys)];
  const span = Math.max(Math.max(...xs) - x0, Math.max(...ys) - y0) || 1e-5;
  const pad = 8;
  const s = (100 - pad * 2) / span;
  const [ox, oy] = [(100 - (Math.max(...xs) - x0) * s) / 2, (100 - (Math.max(...ys) - y0) * s) / 2];
  const at = (p: Spot) => `${(ox + (p.lon * k - x0) * s).toFixed(1)} ${(oy + (-p.lat - y0) * s).toFixed(1)}`;
  return (
    <svg className="routeshape" viewBox="0 0 100 100" width={size} height={size} aria-hidden="true">
      {parts.map((p, i) => <path key={i} d={`M${p.map(at).join('L')}`} />)}
    </svg>
  );
}

function StreetMap({ parts }: { parts: Spot[][] }) {
  const box = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let gone = false;
    let end = () => {};
    void import('leaflet').then(({ default: L }) => {
      if (gone || !box.current) return;
      const map = L.map(box.current, { scrollWheelZoom: false });
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' })
        .on('tileerror', () => setFailed(true)).on('tileload', () => setFailed(false)).addTo(map);
      const lines = parts.map((p) => p.map((q): [number, number] => [q.lat, q.lon]));
      L.polyline(lines, { color: '#fff', weight: 9, opacity: 0.9 }).addTo(map);
      const line = L.polyline(lines, { color: '#1b57b8', weight: 5 }).addTo(map);
      const mark = (at: [number, number], fillColor: string, text: string) => L.circleMarker(at, { radius: 8, color: '#fff', weight: 3, fillColor, fillOpacity: 1 }).bindTooltip(text).addTo(map);
      mark(lines[0][0], '#14724a', 'Start');
      mark(lines.at(-1)!.at(-1)!, '#c4122d', 'Finish');
      map.fitBounds(line.getBounds(), { padding: [24, 24], maxZoom: 17 });
      end = () => map.remove();
    });
    return () => { gone = true; end(); };
  }, [parts]);
  return (
    <>
      <div ref={box} className="map" role="region" aria-label="Map of the route" />
      <p className="small"><span className="pin start" /> Start <span className="pin finish" /> Finish</p>
      {failed && <p className="small" role="status">Some of the map didn't load. It needs an internet connection.</p>}
    </>
  );
}

const H = 170;
const PAD = { l: 40, r: 12, t: 24, b: 26 };
/** Height along the run, measured from its lowest point. */
function HeightChart({ spots }: { spots: Spot[] }) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(320);
  const [sel, setSel] = useState<number | null>(null);
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setW(Math.max(200, e.contentRect.width)));
    ro.observe(box.current!);
    return () => ro.disconnect();
  }, []);
  const low = Math.min(...spots.map((p) => p.ele!));
  const top = Math.max(...spots.map((p) => p.ele! - low));
  const step = [5, 10, 20, 25, 50, 100, 200, 250, 500, 1000].find((n) => n * 4 >= top) ?? 2000;
  const hi = Math.max(step * 2, Math.ceil(top / step) * step);
  const far = spots.at(-1)!.km || 1;
  const px = (km: number) => PAD.l + (km / far) * (w - PAD.l - PAD.r);
  const py = (m: number) => PAD.t + (1 - m / hi) * (H - PAD.t - PAD.b);
  const line = spots.map((p) => `${px(p.km).toFixed(1)} ${py(p.ele! - low).toFixed(1)}`).join('L');
  const i = sel ?? spots.reduce((b, p, j) => (p.ele! > spots[b].ele! ? j : b), 0);
  const p = spots[i];
  const tip = `${Math.round(p.ele! - low)} m at ${p.km.toFixed(1)} km`;
  const near = (x: number) => {
    const km = ((x - box.current!.getBoundingClientRect().left - PAD.l) / (w - PAD.l - PAD.r)) * far;
    setSel(spots.reduce((b, q, j) => (Math.abs(q.km - km) < Math.abs(spots[b].km - km) ? j : b), 0));
  };
  return (
    <figure className="chart">
      <figcaption>Height above the lowest point</figcaption>
      <div ref={box}>
        <svg width={w} height={H} role="img" tabIndex={0} aria-label={`Height along the run. Highest point ${Math.round(top)} metres above the lowest. Selected: ${tip}.`}
          onPointerDown={(e) => near(e.clientX)} onPointerMove={(e) => near(e.clientX)}
          onKeyDown={(e) => { if (e.key === 'ArrowLeft') setSel(Math.max(0, i - 1)); if (e.key === 'ArrowRight') setSel(Math.min(spots.length - 1, i + 1)); }}>
          {Array.from({ length: Math.round(hi / step) + 1 }, (_, n) => n * step).map((m) => (
            <g key={m}><line className="grid" x1={PAD.l} x2={w - PAD.r} y1={py(m)} y2={py(m)} /><text x={PAD.l - 8} y={py(m) + 4} textAnchor="end">{m} m</text></g>
          ))}
          <path className="hill" d={`M${px(0)} ${py(0)}L${line}L${px(far)} ${py(0)}Z`} />
          <path className="series" d={`M${line}`} />
          <text x={PAD.l} y={H - 6}>Start</text><text x={w - PAD.r} y={H - 6} textAnchor="end">{far.toFixed(1)} km</text>
          <line className="cross" x1={px(p.km)} x2={px(p.km)} y1={PAD.t} y2={H - PAD.b} />
          <circle className="dot on" cx={px(p.km)} cy={py(p.ele! - low)} r={6} />
          <text className="tip" x={Math.max(60, Math.min(px(p.km), w - 60))} y={14} textAnchor="middle">{tip}</text>
        </svg>
      </div>
    </figure>
  );
}

export function RouteView({ route, planned }: { route: string; planned?: boolean }) {
  const { settings } = useStore();
  const parts = useMemo(() => unpackRoute(route), [route]);
  const show = (map: boolean) => update((s) => ({ settings: { ...s.settings, map } }));
  const heights = parts.flat().filter((p) => p.ele !== null);
  return (
    <>
      <section>
        <h2>Route</h2>
        {settings.map ? (
          <><StreetMap parts={parts} /><button className="link left" onClick={() => show(false)}>Turn street maps off</button></>
        ) : (
          <>
            <div className="routebox"><RouteShape parts={parts} size={260} /></div>
            <p className="small">Your route is stored on this phone. Street maps are pictures from OpenStreetMap, so its servers would see your internet address and which area you look at, but not your {planned ? 'route' : 'run'}.</p>
            <button onClick={() => show(true)}>Show street map</button>
          </>
        )}
      </section>
      <section>
        <h2>Elevation</h2>
        {heights.length > 4 ? <><HeightChart spots={heights} />{planned ? <p className="small">Heights come from open height maps, so bridges, tunnels and small bumps can be off. Data: <a href="https://github.com/tilezen/joerd/blob/master/docs/attribution.md" target="_blank" rel="noreferrer">Terrain Tiles and its sources</a></p> : <p className="small">Height from GPS is rough, so read small bumps with care.</p>}</> : <p>This {planned ? 'route' : 'run'} has no height data.</p>}
      </section>
    </>
  );
}
