import type { Step } from '../data/running';
import { TAPER_SHARE } from './events';

/**
 * A shorter version of a session. Repeats keep their speed and lose some rounds, and a
 * steady session gets shorter. Warm-up and cool-down stay as they are.
 */
export function shorten(steps: Step[], share = TAPER_SHARE): Step[] {
  const work = steps.flatMap((x, i) => (x.kind === 'work' ? [i] : []));
  if (!work.length || steps.some((x) => x.test)) return steps;
  if (work.length < 3) return steps.map((x) => (x.kind === 'work' ? { ...x, secs: Math.max(Math.min(x.secs, 300), Math.round((x.secs * share) / 30) * 30) } : x));
  const n = Math.ceil(work.length * share);
  const [last, end] = [work[n - 1], work[work.length - 1]];
  return [...steps.slice(0, last + 1), ...steps.slice(end + 1).filter((x) => x.kind !== 'rest')]
    .map((x) => (x.kind === 'work' ? { ...x, label: x.label.replace(/ of (\d+)$/, (all, k) => (Number(k) === work.length ? ` of ${n}` : all)) } : x));
}
