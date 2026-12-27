import type { Ftp, LevelReading, State } from './types';

export const BIKE_LEVELS = 32;
/** Common convention: FTP is 95% of the best 20-minute average. */
export const ftpFrom20 = (watts: number) => Math.round(watts * 0.95);

export function currentFtp(state: State, profileId: string): Ftp | null {
  return state.ftps.filter((f) => f.profileId === profileId).sort((a, b) => b.at.localeCompare(a.at))[0] ?? null;
}

const ZONES = [
  { name: 'Recovery', from: 0 }, { name: 'Endurance', from: 0.56 }, { name: 'Tempo', from: 0.76 },
  { name: 'Threshold', from: 0.91 }, { name: 'VO2 max', from: 1.06 }, { name: 'Anaerobic', from: 1.21 },
];

export function zones(ftp: number) {
  return ZONES.map((z, i) => ({
    name: z.name,
    from: Math.round(z.from * ftp),
    to: ZONES[i + 1] ? Math.round(ZONES[i + 1].from * ftp) - 1 : null,
  }));
}

/**
 * Effort out of 10 next to power, for riding without a test and for videos that call out an effort.
 * The zones and their ratings come from TrainerRoad. Where its two pages differ, the split is our own.
 */
export const EFFORT_POWER: { effort: [number, number]; to: number; feel: string }[] = [
  { effort: [1, 3], to: 0.55, feel: 'Very light, you could sing' },
  { effort: [4, 5], to: 0.75, feel: 'Easy to moderate, you can talk in full sentences' },
  { effort: [6, 6], to: 0.87, feel: 'Moderate, you can say a few words' },
  { effort: [7, 7], to: 0.94, feel: 'Strong but controlled, short phrases' },
  { effort: [8, 8], to: 1.05, feel: 'Hard, only a word or two' },
  { effort: [9, 9], to: 1.2, feel: 'Very hard, no talking' },
  { effort: [10, 10], to: Infinity, feel: 'All-out' },
];
export const effortFor = (share: number) => EFFORT_POWER.find((e) => share <= e.to + 0.001)!;
export const effortWords = ([a, b]: [number, number]) => (a === b ? `${a}` : `${a} to ${b}`);
/** Watts for each effort, from the person's FTP. */
export const effortWatts = (ftp: number) => EFFORT_POWER.map((e, i) => {
  const from = i ? Math.round(EFFORT_POWER[i - 1].to * ftp) + 1 : 0;
  return { ...e, watts: !i ? `up to ${Math.round(e.to * ftp)}` : e.to === Infinity ? `${from} and up` : `${from} to ${Math.round(e.to * ftp)}` };
});

/**
 * Resistance level for a target, read off the person's own bike readings.
 * At one level, watts are taken as proportional to cadence, which only holds
 * near the cadence of the reading, so far-off readings are ignored.
 */
export function levelFor(readings: LevelReading[], watts: number, rpm: number): number | null {
  const byLevel = new Map<number, number[]>();
  for (const r of readings) {
    if (r.rpm <= 0 || Math.abs(r.rpm - rpm) > 15) continue;
    byLevel.set(r.level, [...(byLevel.get(r.level) ?? []), (r.watts * rpm) / r.rpm]);
  }
  const points = [...byLevel].map(([level, w]) => ({ level, watts: w.reduce((a, b) => a + b, 0) / w.length })).sort((a, b) => a.level - b.level);
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]];
    if (a.watts <= watts && watts <= b.watts && b.watts > a.watts)
      return Math.round(a.level + ((watts - a.watts) / (b.watts - a.watts)) * (b.level - a.level));
  }
  return null;
}
