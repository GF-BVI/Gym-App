import { ZONES, type ZoneId } from '../data/zones';
import type { Profile } from './types';

/** Measured maximum, or 208 - 0.7 x age for adults. */
export function maxHeart(p: Profile, now = new Date()): { bpm: number; measured: boolean } | null {
  if (p.maxHr) return { bpm: p.maxHr, measured: true };
  const age = p.bornYear ? now.getFullYear() - p.bornYear : undefined;
  return age !== undefined && age >= 18 ? { bpm: Math.round(208 - 0.7 * age), measured: false } : null;
}

export function heartRange(p: Profile, zone: ZoneId, now = new Date()): [number, number] | null {
  const max = maxHeart(p, now);
  return max && [Math.round(max.bpm * ZONES[zone].hr[0]), Math.round(max.bpm * ZONES[zone].hr[1])];
}
