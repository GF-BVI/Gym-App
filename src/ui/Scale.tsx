import type { Comparison, Source } from '../data/benchmarks';

export const Cite = ({ s }: { s: Source }) => <a href={s.url} target="_blank" rel="noreferrer">{s.name}</a>;

/** Bars on one shared scale: the person, their goal, and published figures. */
export function Compare({ now, target, comparison, show, lower }: {
  now: number | null; target?: number; comparison: Comparison; show: (n: number) => string; lower?: boolean;
}) {
  const rows = [
    ...(now !== null ? [{ label: 'You now', value: now, kind: 'you' }] : []),
    ...(target !== undefined ? [{ label: 'Your goal', value: target, kind: 'goal' }] : []),
    ...comparison.rows.map((r) => ({ ...r, kind: 'norm' })),
  ];
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <div className="compare">
      {comparison.rows.length > 0 && rows.map((r) => (
        <div key={r.label} className={r.kind}>
          <span>{r.label}</span><b>{show(r.value)}</b>
          <i><u style={{ width: `${(r.value / max) * 100}%` }} /></i>
        </div>
      ))}
      <p className="small">{lower && comparison.rows.length > 0 ? 'Shorter bars are better. ' : ''}{comparison.note}</p>
      {comparison.sources.length > 0 && <p className="small">Source: {comparison.sources.map((s, i) => <span key={s.url}>{i > 0 && ', '}<Cite s={s} /></span>)}</p>}
    </div>
  );
}
