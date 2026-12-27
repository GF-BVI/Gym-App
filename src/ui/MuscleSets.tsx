import { SOURCES } from '../data/benchmarks';
import { tidy } from '../logic/strength';
import { GROUP_NAMES, MUSCLES, setTarget, type Volume } from '../logic/volume';
import type { Profile } from '../logic/types';
import { Cite } from './Scale';

/** Weekly sets for each muscle. Targets show only for people who want to build muscle. */
export function MuscleTable({ volume, level, targets }: { volume: Volume; level: Profile['level']; targets: boolean }) {
  return (
    <table className="muscles">
      <thead><tr><th scope="col">Muscle</th><th scope="col">Sets a week</th></tr></thead>
      <tbody>
        {MUSCLES.map((m) => {
          const goal = setTarget(m, level);
          return (
            <tr key={m}>
              <th scope="row">{GROUP_NAMES[m]}</th>
              <td><div>{targets && <span className="meter" aria-hidden="true"><i style={{ width: `${Math.min(100, (volume[m] / goal) * 100)}%` }} /></span>}<span><b>{tidy(volume[m])}</b>{targets && ` of ${goal}`}</span></div></td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function MuscleWhy() {
  return (
    <details>
      <summary>How sets are counted</summary>
      <p>A set counts as 1 for the main muscle and as a half for each muscle that helps. A bench press set gives 1 to the chest and a half to the triceps and shoulders. Counting this way fitted the results best in a review that has not been through peer review as far as we could confirm. <Cite s={SOURCES.halfSets} /></p>
      <p>Around 10 sets a week for each muscle is the advice for building muscle. <Cite s={SOURCES.weeklySets} /></p>
      <p className="small">The lower targets for beginners (8), calves and core (6) are our own choice, and so is the limit of 20 to 24 sets that your trainer plans in one session. Jumps, shoulder care and warm-ups are not counted. More sets only help if you recover well, so sleep and food matter too.</p>
    </details>
  );
}
