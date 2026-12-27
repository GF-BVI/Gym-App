import type { ReactNode } from 'react';
import { COURTS, eightPath, linesOn, type CourtId, type Drill, type Spot } from '../data/field';

const calm = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const d = (pts: Spot[]) => 'M' + pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L');

function Runner({ path, secs }: { path: Spot[]; secs: number }) {
  if (calm()) return null;
  return <circle className="g-runner" r={7}><animateMotion dur={`${secs}s`} repeatCount="indefinite" path={d(path)} /></circle>;
}
const Flat = ({ w, h, label, children }: { w: number; h: number; label: string; children: ReactNode }) => (
  <svg className="ground" viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label}><rect className="g-turf" width={w} height={h} rx={8} />{children}</svg>
);

/** Half a court from above, with the net at the top. */
export function CourtGround({ court, drill, plain }: { court: CourtId; drill: Drill; /** Without sizes. */ plain?: boolean }) {
  const c = COURTS[court];
  const k = 20;
  const left = 34;
  const top = 34;
  const at = ([x, y]: Spot): Spot => [left + x * k, top + (c.d - y) * k];
  const line = (a: Spot, b: Spot) => d([at(a), at(b)]);
  const path = drill.path?.(c).map(at);
  const start = drill.start(c);
  const [w, h] = [left * 2 + c.w * k, top + c.d * k + 40];
  return (
    <Flat w={w} h={h} label={`${drill.name} on a ${c.name.toLowerCase()} court seen from above, with the net at the top. ${drill.how}`}>
      <path className="g-line" d={`${d([[0, 0], [c.w, 0], [c.w, c.d], [0, c.d]].map((p) => at(p as Spot)))}Z${line([0, c.s], [c.w, c.s])}${line([c.w / 2, c.s], [c.w / 2, c.d])}`} />
      <path className="g-net" d={line([-0.6, c.d], [c.w + 0.6, c.d])} />
      <text className="g-text g-big" x={w / 2} y={18}>Net</text>
      {path && <path className="g-path" d={d(path)} />}
      {!drill.cones(c).some(([x, y]) => x === start[0] && y === start[1]) && <circle className="g-start" cx={at(start)[0]} cy={at(start)[1]} r={8} />}
      {drill.cones(c).map((p, i) => { const [x, y] = at(p); return <g key={i}><circle className="g-cone" cx={x} cy={y} r={15} /><text className="g-num g-big" x={x} y={y + 7}>{i + 1}</text></g>; })}
      {path && <Runner path={path} secs={Math.max(3, path.length * 1.1)} />}
      {!plain && <text className="g-text" x={w / 2} y={h - 8}>{c.w} m wide, {c.d} m deep</text>}
    </Flat>
  );
}

function Rugby({ length, width, label, names, children }: { length: number; width: number; label: string; names?: boolean; children: (at: (p: Spot) => Spot) => ReactNode }) {
  const k = 3;
  const left = 14;
  const at = ([x, y]: Spot): Spot => [left + x * k, 14 + (length - y) * k];
  const across = (y: number) => d([at([0, y]), at([width, y])]);
  const lines = linesOn(length);
  const w = left + width * k + (names ? 96 : 14);
  return (
    <Flat w={w} h={length * k + 28} label={label}>
      <path className="g-line" d={`${d([[0, 0], [width, 0], [width, length], [0, length]].map((p) => at(p as Spot)))}Z${[0, 2, 4].map((i) => across(lines[i][1])).join('')}`} />
      <path className="g-line g-dash" d={across(lines[1][1]) + across(lines[3][1])} />
      {names && [['Start', 0] as [string, number], ...lines].map(([name, m]) => <text key={name} className="g-text g-side" x={left + width * k + 8} y={at([0, m])[1] + 5}>{m ? `${m} m` : 'Start'}</text>)}
      {children(at)}
    </Flat>
  );
}
export function LinesGround({ length, width }: { length: number; width: number }) {
  const lines = linesOn(length);
  const x = (i: number) => (width * (i + 1)) / (lines.length + 1);
  const run = lines.flatMap(([, m], i): Spot[] => [[x(i), 0], [x(i), m], [x(i), 0]]);
  return (
    <Rugby length={length} width={width} names label={`Rugby field seen from above. Sprints from the goal line of ${lines.map(([, m]) => m).join(', ')} m, each with a walk back.`}>
      {(at) => <>{lines.map(([, m], i) => { const [cx, cy] = at([x(i), m]); return <g key={m}><path className="g-path" d={d([at([x(i), 0]), [cx, cy]])} /><circle className="g-cone" cx={cx} cy={cy} r={9} /><text className="g-num" x={cx} y={cy + 5}>{i + 1}</text></g>; })}<Runner path={run.map(at)} secs={16} /></>}
    </Rugby>
  );
}
export function EightGround({ length, width }: { length: number; width: number }) {
  const path = eightPath(length, width);
  return (
    <Rugby length={length} width={width} label="Rugby field seen from above. Run corner to corner, along the goal line, corner to corner again, and along the other goal line.">
      {(at) => <><path className="g-path" d={d(path.map(at))} />{path.slice(0, 4).map((p, i) => { const [x, y] = at(p); return <g key={i}><circle className="g-cone" cx={x} cy={y} r={11} /><text className="g-num" x={x} y={y + 5}>{i + 1}</text></g>; })}<Runner path={path.map(at)} secs={9} /></>}
    </Rugby>
  );
}
