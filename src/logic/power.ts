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
