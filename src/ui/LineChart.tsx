import { useEffect, useRef, useState } from 'react';
import { fmtDate } from './kit';

export interface Point { at: string; value: number; note?: string }

const H = 190;
const PAD = { l: 38, r: 16, t: 22, b: 26 };

function ticks(min: number, max: number) {
  const raw = (max - min) / 3 || 1;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw)!;
  const out: number[] = [];
  for (let v = Math.floor(min / step) * step; v < max + step; v += step) out.push(Math.round(v * 100) / 100);
  return out;
}

/** One series over time. Tap or drag for values; the same numbers are in a table below. */
export function LineChart({ points, unit, title }: { points: Point[]; unit: string; title: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(320);
  const [sel, setSel] = useState<number | null>(null);
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setW(Math.max(200, e.contentRect.width)));
    ro.observe(box.current!);
    return () => ro.disconnect();
  }, []);

  const values = points.map((p) => p.value);
  const span = Math.max(...values) - Math.min(...values) || Math.max(...values) * 0.2 || 1;
  const ys = ticks(Math.max(0, Math.min(...values) - span * 0.15), Math.max(...values) + span * 0.1);
  const [lo, hi] = [ys[0], ys[ys.length - 1]];
  const t0 = Date.parse(points[0].at);
  const t1 = Date.parse(points[points.length - 1].at);
  const px = (p: Point) => (t1 === t0 ? (PAD.l + w - PAD.r) / 2 : PAD.l + ((Date.parse(p.at) - t0) / (t1 - t0)) * (w - PAD.l - PAD.r));
  const py = (v: number) => PAD.t + (1 - (v - lo) / (hi - lo || 1)) * (H - PAD.t - PAD.b);
  const i = Math.min(sel ?? points.length - 1, points.length - 1);
  const p = points[i];
  const tx = px(p);
  const tip = `${p.value} ${unit}, ${fmtDate(p.at)}${p.note ? `, ${p.note}` : ''}`;
  const half = tip.length * 3.8; // rough text width, to keep the label inside the chart
  const near = (clientX: number) => {
    const x = clientX - box.current!.getBoundingClientRect().left;
    let best = 0;
    points.forEach((q, j) => { if (Math.abs(px(q) - x) < Math.abs(px(points[best]) - x)) best = j; });
    setSel(best);
  };

  return (
    <figure className="chart">
      <figcaption>{title}</figcaption>
      <div ref={box}>
        <svg
          width={w} height={H} tabIndex={0} role="img"
          aria-label={`${title}. ${points.length} entries, latest ${values[values.length - 1]} ${unit}. Selected ${fmtDate(p.at)}: ${p.value} ${unit}.`}
          onPointerDown={(e) => near(e.clientX)} onPointerMove={(e) => near(e.clientX)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') setSel(Math.max(0, i - 1));
            if (e.key === 'ArrowRight') setSel(Math.min(points.length - 1, i + 1));
          }}
        >
          {ys.map((y) => (
            <g key={y}>
              <line className="grid" x1={PAD.l} x2={w - PAD.r} y1={py(y)} y2={py(y)} />
              <text x={PAD.l - 8} y={py(y) + 4} textAnchor="end">{y}</text>
            </g>
          ))}
          {t1 !== t0 && <text x={PAD.l} y={H - 6}>{fmtDate(points[0].at)}</text>}
          <text x={t1 === t0 ? tx : w - PAD.r} y={H - 6} textAnchor={t1 === t0 ? 'middle' : 'end'}>{fmtDate(points[points.length - 1].at)}</text>
          <line className="cross" x1={tx} x2={tx} y1={PAD.t} y2={H - PAD.b} />
          <path className="series" d={'M' + points.map((q) => `${px(q)} ${py(q.value)}`).join('L')} />
          {(points.length < 25 ? points : [p]).map((q, j) => <circle key={j} className="dot" cx={px(q)} cy={py(q.value)} r={4} />)}
          <circle className="dot on" cx={tx} cy={py(p.value)} r={6} />
          <text className="tip" x={Math.max(half, Math.min(tx, w - half))} y={13} textAnchor="middle">
            {tip}
          </text>
        </svg>
      </div>
      <details>
        <summary>Show as a table</summary>
        <table>
          <thead><tr><th>Date</th><th>{unit}</th><th>Note</th></tr></thead>
          <tbody>{[...points].reverse().map((q, j) => <tr key={j}><td>{fmtDate(q.at)}</td><td>{q.value}</td><td>{q.note ?? ''}</td></tr>)}</tbody>
        </table>
      </details>
    </figure>
  );
}
