import 'leaflet/dist/leaflet.css';
import type * as Leaflet from 'leaflet';
import { useEffect, useRef, useState } from 'react';
import { SOURCES } from '../data/benchmarks';
import { fillIn, forWatch, heightsFor, LOOP_GAP, metresOf, packPlan, walkWay, type Place } from '../logic/planroute';
import { update, useProfile, useStore } from '../logic/store';
import { unpackRoute, writeGpx } from '../logic/track';
import { uid } from '../logic/trainer';
import { Band, ConfirmButton, fmtTime } from '../ui/kit';
import { RouteView } from '../ui/Route';
import { Cite } from '../ui/Scale';
import { RunScreen, runsOf, usualPace } from './Run';

const FIX_MAP = 'https://www.openstreetmap.org/fixthemap';
/** Closer than this, a tap lands on the right street. */
const STREET = 13;
const PREVIEW = import.meta.env.MODE === 'preview';

function Services({ onReady }: { onReady: () => void }) {
  const { settings } = useStore();
  const [paths, setPaths] = useState(true);
  const [heights, setHeights] = useState(true);
  return (
    <section>
      <h2>Before you start</h2>
      <p>Planning needs three free online services. None of them gets your name or your records, but each one sees your internet address and the following:</p>
      <ul className="services">
        <li><b>Street map, OpenStreetMap</b><span>Which area you look at. Needed to draw a route.</span></li>
        <li><label className="tick"><input type="checkbox" checked={paths} onChange={(e) => setPaths(e.target.checked)} /><b>Follow roads and paths, FOSSGIS</b></label><span>The points you tap. Its server keeps them in a log. Without it, points are joined by straight lines.</span></li>
        <li><label className="tick"><input type="checkbox" checked={heights} onChange={(e) => setHeights(e.target.checked)} /><b>Elevation, Terrain Tiles on Amazon</b></label><span>Which map squares of about 5 km or less your route crosses, not the route.</span></li>
      </ul>
      <button className="primary" onClick={() => { update((s) => ({ settings: { ...s.settings, ...settings, map: true, paths, heights } })); onReady(); }}>Agree and open the map</button>
    </section>
  );
}

export function PlannerScreen() {
  const { settings } = useStore();
  const [ready, setReady] = useState(settings.map && (settings.paths || settings.heights));
  return (
    <>
      <Band tone="run" title="Plan my run" back="#run"><p>{ready && !PREVIEW ? 'Tap the map where you want to start, then tap along the way.' : 'Draw a route, see its distance and climb, and save it as a GPX file for your watch.'}</p></Band>
      <main className="tone-run">{PREVIEW ? <p className="note">The map can't load in this preview, which blocks outside map services. Draw your route in the installed app.</p> : ready ? <Planner onServices={() => setReady(false)} /> : <Services onReady={() => setReady(true)} />}</main>
    </>
  );
}

function Planner({ onServices }: { onServices: () => void }) {
  const s = useStore();
  const me = useProfile();
  const [start, setStart] = useState<Place | null>(null);
  const [legs, setLegs] = useState<Place[][]>([]);
  const [saving, setBusy] = useState(false);
  /** Parts that still wait for their path. */
  const [waiting, setWaiting] = useState(0);
  const busy = saving || waiting > 0;
  const [note, setNote] = useState('');
  const [name, setName] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<{ L: typeof Leaflet; map: Leaflet.Map; layer: Leaflet.LayerGroup } | null>(null);
  const [open, setOpen] = useState(false);
  const line = legs.length ? legs.flatMap((l, i) => (i ? l.slice(1) : l)) : start ? [start] : [];
  const metres = metresOf(line);
  const usual = usualPace(runsOf(s, me.id));

  // The map outlives renders, so it always calls the latest version of this.
  const add = useRef<(p: Place) => void>(() => {});
  const lead = async (to: Place) => {
    const from = line.at(-1);
    if (!from) return setStart(to);
    if (metresOf([from, to]) < 3) return;
    setNote('');
    // A straight line shows at once, and the path takes its place when it is known.
    const leg = [from, to];
    const first = !legs.length;
    setLegs((l) => [...l, leg]);
    if (!s.settings.paths) return;
    setWaiting((n) => n + 1);
    const way = await walkWay(from, to);
    setWaiting((n) => n - 1);
    if (!way) return setNote('No path found for one part, or no connection. That part stays a straight line.');
    // The first part begins where the path does. Later parts join on to the line.
    setLegs((l) => l.map((x) => (x === leg ? (first ? way : [from, ...way]) : x)));
  };
  add.current = (p) => void lead(p);

  useEffect(() => {
    let gone = false;
    void import('leaflet').then(({ default: L }) => {
      if (gone || !box.current) return;
      const m = L.map(box.current);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' })
        .on('tileerror', () => setNote("Some of the map didn't load. Check your internet connection, then move the map a little to try again.")).addTo(m);
      const known = s.runs.filter((r) => r.profileId === me.id && r.route).sort((a, b) => b.at.localeCompare(a.at))[0]?.route ?? s.routes.at(-1)?.route;
      const first = known ? unpackRoute(known)[0]?.[0] : undefined;
      m.setView(first ? [first.lat, first.lon] : [20, 10], first ? 15 : 2);
      m.on('click', (e) => {
        if (m.getZoom() >= STREET) return add.current({ lat: e.latlng.lat, lon: e.latlng.wrap().lng });
        m.setView(e.latlng, Math.min(STREET + 2, m.getZoom() + 4));
        setNote('Zoomed in, so that your points land on the right street. Tap again when you see your street.');
      });
      map.current = { L, map: m, layer: L.layerGroup().addTo(m) };
      setOpen(true);
      if (!first) find();
    });
    return () => { gone = true; map.current?.map.remove(); map.current = null; };
  }, []);

  useEffect(() => {
    const m = map.current;
    if (!m) return;
    m.layer.clearLayers();
    const pts = line.map((p): [number, number] => [p.lat, p.lon]);
    if (pts.length > 1) {
      m.L.polyline(pts, { color: '#fff', weight: 9, opacity: 0.9, interactive: false }).addTo(m.layer);
      m.L.polyline(pts, { color: '#1b57b8', weight: 5, interactive: false }).addTo(m.layer);
    }
    const dot = (p: [number, number], fillColor: string) => m.L.circleMarker(p, { radius: 8, color: '#fff', weight: 3, fillColor, fillOpacity: 1, interactive: false }).addTo(m.layer);
    if (pts.length > 1) dot(pts.at(-1)!, '#c4122d');
    if (pts.length) dot(pts[0], '#14724a');
  }, [legs, start, open]);

  const find = () => {
    const lost = 'Your position is not available. Tap the map near your home to zoom in.';
    if (!navigator.geolocation) return setNote(lost);
    setNote('Finding you.');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => { setNote(''); map.current?.map.setView([coords.latitude, coords.longitude], 16); },
      () => setNote(lost), { enableHighAccuracy: true, timeout: 15000 });
  };
  const save = async () => {
    setBusy(true);
    const full = fillIn(line);
    const heights = s.settings.heights ? await heightsFor(full) : null;
    setBusy(false);
    const id = uid();
    const plan = packPlan(full, heights);
    update((x) => ({ routes: [...x.routes, { id, profileId: me.id, at: new Date().toISOString(), name: name.trim() || `Route ${plan.km} km`, ...plan }] }));
    location.hash = `#route-${id}`;
  };
  return (
    <>
      <div className="planbar"><span><b>{(metres / 1000).toFixed(2)}</b> km</span><span>{usual && metres > 200 ? `about ${fmtTime((metres / 1000) * usual)} at your usual pace` : ''}</span></div>
      <div className="mapwrap"><div ref={box} className="map tall" role="application" aria-label="Map. Tap to add points to your route." /><button className="find" onClick={find}>Find me</button></div>
      <p className="small" role="status">{saving ? 'Working on it.' : waiting ? 'Finding the path. You can keep tapping.' : note || (!start ? 'Tap the map to set your start.' : !legs.length ? 'Now tap the next point.' : 'Keep tapping, or finish the route.')}</p>
      <div className="actions">
        <button disabled={saving || !start} onClick={() => { if (legs.length) setLegs(legs.slice(0, -1)); else setStart(null); }}>Undo</button>
        <button disabled={busy || !legs.length} onClick={() => void lead(line[0])}>Loop to start</button>
        <button disabled={busy || !legs.length} onClick={() => setLegs([...legs, [...line].reverse()])}>Same way back</button>
        <ConfirmButton ask="Tap again to clear" onConfirm={() => { setLegs([]); setStart(null); setNote(''); }}>Clear</ConfirmButton>
      </div>
      <form className="stack gap" onSubmit={(e) => { e.preventDefault(); if (metres > 50 && !busy) void save(); }}>
        <label className="field"><span>Name</span><span className="input"><input maxLength={60} placeholder={`Route ${(metres / 1000).toFixed(1)} km`} value={name} onChange={(e) => setName(e.target.value)} /></span></label>
        <button className="primary" disabled={busy || metres < 50}>{s.settings.heights ? 'Save and see elevation' : 'Save route'}</button>
      </form>
      <p className="small gap">Check on the ground that paths are open and safe. {s.settings.paths && <>Paths: <a href="https://routing.openstreetmap.de/about.html" target="_blank" rel="noreferrer">FOSSGIS routing</a> with OpenStreetMap data. </>}Wrong or missing path? <a href={FIX_MAP} target="_blank" rel="noreferrer">Fix the map</a>. <button className="link" onClick={onServices}>Change online services</button></p>
    </>
  );
}

export function RouteDetail({ id }: { id: string }) {
  const s = useStore();
  const [note, setNote] = useState('');
  const r = s.routes.find((x) => x.id === id);
  if (!r) return <RunScreen />;
  const { parts, cut } = forWatch(unpackRoute(r.route));
  const gpx = () => {
    const file = `${r.name.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'route'}.gpx`;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([writeGpx(r.name, parts)], { type: 'application/gpx+xml' }));
    a.download = file;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    setNote(`Saved ${file} to your downloads.`);
  };
  const usual = usualPace(runsOf(s, r.profileId));
  return (
    <>
      <Band tone="run" title={r.name} back="#run"><p>{r.km} km{r.climb !== undefined ? `, about ${r.climb} m up` : ''}{usual ? `, about ${fmtTime(r.km * usual)} at your usual pace` : ''}</p></Band>
      <main className="tone-run">
        <section>
          {PREVIEW ? <p className="note">Saving GPX files works in the installed app, not in this preview.</p> : <button className="primary" onClick={gpx}>Save GPX file for my watch</button>}
          {note && <p role="status" className="gap">{note}</p>}
          {cut && <p className="small gap">Samsung asks for some distance between start and finish, or the watch may mix them up. This route ends where it began, so the file stops about {LOOP_GAP} m early.</p>}
        </section>
        <details className="block" open>
          <summary>Put it on your Galaxy Watch</summary>
          <p className="note">Samsung lists routes for the Galaxy Watch5 Pro and Watch Ultra only. On the Watch5 Pro they work for <b>Hiking</b> and Cycling, not Running, so start it as a hike. The Galaxy Watch6 can't follow a GPX route.</p>
          <ol className="cues">
            <li>On your phone, open Samsung Health, go to Exercise, open More and choose Hiking.</li>
            <li>Tap Route target, then Select route, then Import GPX files. Pick the file from your downloads and tap Done.</li>
            <li>Choose Hiking as the type and save.</li>
            <li>On the watch, open Hiking, go to Settings, turn on Target, choose Route and pick this one. Then start.</li>
          </ol>
          <p className="small">Menu names can differ a little between versions. The watch counts it as a hike. Add it here as a run from a screenshot. Source: <Cite s={SOURCES.samsungRoutes} /></p>
        </details>
        <RouteView route={r.route} planned />
        {!!r.climb && r.km >= 0.03 && r.km <= 5 && <section><h2>Is this a hill you train on?</h2><p>If you drew it from bottom to top, save it for hill sprints: {Math.round(r.km * 1000)} m long, about {r.climb} m up.</p><button onClick={() => { const hill = uid(); update((x) => ({ hills: [...x.hills, { id: hill, name: r.name, metres: Math.round(r.km * 1000), climb: r.climb! }] })); location.hash = `#hill-${hill}`; }}>Use as a hill</button></section>}
        <ConfirmButton ask="Tap again to delete" onConfirm={() => { update((x) => ({ routes: x.routes.filter((o) => o.id !== id) })); location.hash = '#run'; }}>Delete route</ConfirmButton>
      </main>
    </>
  );
}
