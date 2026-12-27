import { useEffect, useRef, useState } from 'react';
import { ANIMATIONS, type Anim, type AnimId, type P, type Pose, type Prop } from '../data/animations';

const THIGH = 26;
const SHIN = 26;
const UPPER = 17;
const FORE = 17;

const mix = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** Joint position between two points for two limb lengths. */
function joint(a: P, b: P, l1: number, l2: number, side: number): P {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const d = Math.max(0.01, Math.hypot(dx, dy));
  if (d >= l1 + l2) return mix(a, b, l1 / (l1 + l2));
  const along = (l1 ** 2 - l2 ** 2 + d ** 2) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 ** 2 - along ** 2)) * side;
  return [a[0] + (dx * along) / d + (dy * h) / d, a[1] + (dy * along) / d - (dx * h) / d];
}

function blend(anim: Anim, t: number): Pose {
  const { a, b } = anim;
  const opt = (k: 'hand2' | 'foot2', main: 'hand' | 'foot') => (a[k] || b[k] ? mix(a[k] ?? a[main], b[k] ?? b[main], t) : undefined);
  return {
    hip: mix(a.hip, b.hip, t), sh: mix(a.sh, b.sh, t), hand: mix(a.hand, b.hand, t), foot: mix(a.foot, b.foot, t),
    hand2: opt('hand2', 'hand'), foot2: opt('foot2', 'foot'),
  };
}

const path = (...pts: P[]) => 'M' + pts.map((p) => p.map((n) => n.toFixed(1)).join(' ')).join('L');
const mirror = (p: P): P => [200 - p[0], p[1]];

function Held({ prop, p }: { prop: Prop; p: P }) {
  if (prop.t === 'plate') return <><circle className="fig-weight" cx={p[0]} cy={p[1]} r={11} /><circle className="fig-hole" cx={p[0]} cy={p[1]} r={2.5} /></>;
  if (prop.t === 'bell') return <circle className="fig-weight" cx={p[0]} cy={p[1] + 6} r={7} />;
  return <rect className="fig-weight" x={p[0] - 8} y={p[1] - 4} width={16} height={8} rx={2} />;
}

export function FigureFrame({ id, t, props = true }: { id: AnimId; t: number; props?: boolean }) {
  const anim: Anim = ANIMATIONS[id];
  const pose = blend(anim, t);
  const knee = anim.knee ?? 1;
  const elbow = anim.elbow ?? 1;
  const len = Math.hypot(pose.sh[0] - pose.hip[0], pose.sh[1] - pose.hip[1]) || 1;
  const head: P = [pose.sh[0] + ((pose.sh[0] - pose.hip[0]) / len) * 15, pose.sh[1] + ((pose.sh[1] - pose.hip[1]) / len) * 15];
  const list = props ? anim.props ?? [] : [];
  const arm = (s: P, h: P, side: number) => path(s, joint(s, h, UPPER, FORE, side), h);
  const leg = (h: P, f: P, side: number) => path(h, joint(h, f, THIGH, SHIN, side), f);

  let limbs;
  if (anim.front) {
    const s: P = [pose.sh[0] + 9, pose.sh[1] + 2];
    const h: P = [pose.hip[0] + 5, pose.hip[1]];
    limbs = (
      <>
        <path className="fig-limb" d={path(s, mirror(s), mirror(h), h, s)} />
        {[false, true].map((m) => (
          <g key={String(m)} transform={m ? 'translate(200 0) scale(-1 1)' : undefined}>
            <path className="fig-limb" d={leg(h, (m && pose.foot2) || pose.foot, 1)} />
            <path className="fig-limb" d={arm(s, (m && pose.hand2) || pose.hand, 1)} />
          </g>
        ))}
      </>
    );
  } else {
    limbs = (
      <>
        {pose.foot2 && <path className="fig-limb fig-far" d={leg(pose.hip, pose.foot2, knee)} />}
        {pose.hand2 && <path className="fig-limb fig-far" d={arm(pose.sh, pose.hand2, elbow)} />}
        <path className="fig-limb fig-torso" d={path(pose.hip, pose.sh)} />
        <path className="fig-limb" d={leg(pose.hip, pose.foot, knee)} />
      </>
    );
  }

  return (
    <>
      <line className="fig-floor" x1={20} x2={180} y1={141} y2={141} />
      {list.map((p, i) => {
        if (p.t === 'box') return <rect key={i} className="fig-kit" x={p.x} y={p.y} width={p.w} height={p.h} rx={2} />;
        if (p.t === 'line') return <path key={i} className="fig-frame" d={path(p.a, p.b)} />;
        if (p.t === 'cable') return <path key={i} className="fig-cable" d={path(p.from, pose.hand)} />;
        return null;
      })}
      {limbs}
      <circle className="fig-head" cx={head[0]} cy={head[1]} r={8.5} />
      {list.map((p, i) => {
        if (p.t === 'pad') return <circle key={i} className="fig-weight" cx={pose.foot[0]} cy={pose.foot[1]} r={5} />;
        if (!('at' in p)) return null;
        const at = pose[p.at];
        return <g key={i}><Held prop={p} p={at} />{anim.front && p.at === 'hand' && !pose.hand2 && <Held prop={p} p={mirror(at)} />}</g>;
      })}
      {!anim.front && <path className="fig-limb fig-arm" d={arm(pose.sh, pose.hand, elbow)} />}
    </>
  );
}

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Looping demonstration with a pause control. */
export function Figure({ id, name, body = false }: { id: AnimId; name: string; body?: boolean }) {
  const [playing, setPlaying] = useState(() => !reduced());
  const [t, setT] = useState(0);
  const clock = useRef(0);
  const secs = (ANIMATIONS[id] as Anim).secs ?? 3;

  useEffect(() => {
    if (!playing) return;
    let last = performance.now();
    let raf = requestAnimationFrame(function step(now) {
      clock.current += (now - last) / 1000;
      last = now;
      setT((1 - Math.cos((clock.current / secs) * Math.PI * 2)) / 2);
      raf = requestAnimationFrame(step);
    });
    return () => cancelAnimationFrame(raf);
  }, [playing, secs]);

  return (
    <div className="figure">
      <svg viewBox="10 0 180 148" role="img" aria-label={`${name}, animated demonstration`}>
        <FigureFrame id={id} t={t} props={!(body && id === 'openArms')} />
      </svg>
      <button className="chip" onClick={() => setPlaying((p) => !p)}>{playing ? 'Pause' : 'Play'}</button>
    </div>
  );
}

export function Still({ id, t, label }: { id: AnimId; t: number; label?: string }) {
  return (
    <svg className="still" viewBox="10 0 180 148" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <FigureFrame id={id} t={t} />
    </svg>
  );
}
