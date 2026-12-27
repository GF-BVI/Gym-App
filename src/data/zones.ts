export type ZoneId = 'z2' | 'z3' | 'vo2';

export interface Zone {
  name: string;
  /** Share of maximum heart rate, in the five-zone system. */
  hr: [number, number];
  /** Share of FTP, in the cycling power system. */
  power: string;
  feel: string;
  why: string;
  how: string;
}

/** Heart rate shares follow the Cleveland Clinic zones; the VO2 max interval range follows Helgerud et al. 2007. */
export const ZONES: Record<ZoneId, Zone> = {
  z2: {
    name: 'Zone 2', hr: [0.6, 0.7], power: '56 to 75%', feel: 'You can talk, with a pause for breath now and then.',
    why: 'Easy enough to repeat often, so it lets you add training time without wearing you out.',
    how: 'Hold it steady for 30 to 60 minutes. Slow down or walk when your heart rate drifts above the range.',
  },
  z3: {
    name: 'Zone 3', hr: [0.7, 0.8], power: '76 to 90%', feel: 'You can say a few words. Breathing is clearly deeper.',
    why: 'Builds the strong, steady effort that long runs, rides and matches ask for.',
    how: 'Use blocks of 8 to 20 minutes with easy breaks. It should feel controlled, never like a race.',
  },
  vo2: {
    name: 'VO2 max', hr: [0.9, 0.95], power: '106 to 120%', feel: 'You are breathing too hard to talk.',
    why: 'In an eight-week study of 40 men, four-minute intervals at this effort raised VO2 max by about 7%, more than steady running did.',
    how: 'Four times four minutes hard with three minutes easy. Once a week is plenty, and not the day before a match.',
  },
};

export const ZONE_IDS = Object.keys(ZONES) as ZoneId[];
