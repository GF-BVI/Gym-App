import type { Sport, TestKind } from '../logic/types';

export interface FitTest { name: string; unit: string; how: string; max: number; lowerIsBetter?: boolean; sport?: Sport }

export const TESTS: Record<TestKind, FitTest> = {
  longjump: { name: 'Standing long jump', unit: 'cm', max: 400, how: 'Stand with your toes on a line and jump forward with both feet. Measure from the line to your nearest heel. Take the best of three.' },
  shuttle: { name: 'Side-to-side shuttle', unit: 's', max: 120, lowerIsBetter: true, how: 'Put two markers 5 m apart. Time ten lengths, touching the line each time. Use the same surface and shoes every time.' },
  pushup: { name: 'Push-ups in one go', unit: 'reps', max: 300, how: 'Full push-ups with a straight body, until your form breaks.' },
  plank: { name: 'Plank hold', unit: 's', max: 1800, how: 'Stop the clock when your hips sag or lift.' },
  vo2max: { name: 'VO2 max from your watch', unit: 'ml/kg/min', max: 100, how: 'If your watch shows a VO2 max after an outdoor run, type it here. It is an estimate, so follow the trend.' },
  run12: { name: '12-minute run', unit: 'm', max: 5000, how: 'Warm up, then cover as much distance as you can in 12 minutes at an even pace. Your running coach can time it and set your level from it.' },
  serve: { name: 'Serve speed', unit: 'km/h', max: 280, sport: 'tennis', how: 'Use a radar or a phone app, always the same one. Take the best of ten first serves that land in.' },
  carry: { name: 'Driver carry', unit: 'm', max: 400, sport: 'golf', how: 'Use a launch monitor or a range with distance tracking. Take the average of your five best of ten.' },
};
export const TEST_KINDS = Object.keys(TESTS) as TestKind[];
/** Our coaching rule: repeat the tests after six weeks. */
export const TEST_EVERY_DAYS = 42;
