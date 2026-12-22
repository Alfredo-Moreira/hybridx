// docs/architecture/recommender.md#weekly-templates
import type { SessionType, TrainingSettings, Weekday } from '@hybridx/shared';
import { WEEKDAYS } from '@hybridx/shared';
import type { Intensity } from '../types.ts';

export const SESSION_INFO: Record<
  SessionType,
  { title: string; intensity: Intensity | 'rest'; strength: boolean; aerobic: boolean }
> = {
  lower_heavy: { title: 'Lower body: heavy', intensity: 'hard', strength: true, aerobic: false },
  upper_strength: {
    title: 'Upper body strength',
    intensity: 'moderate',
    strength: true,
    aerobic: false,
  },
  full_body: { title: 'Full body strength', intensity: 'moderate', strength: true, aerobic: false },
  intervals: { title: 'Intervals: VO₂max 4×4', intensity: 'hard', strength: false, aerobic: true },
  hyrox: { title: 'HYROX session', intensity: 'hard', strength: false, aerobic: true },
  zone2: { title: 'Zone 2', intensity: 'easy', strength: false, aerobic: true },
  long_zone2: { title: 'Long Zone 2', intensity: 'easy', strength: false, aerobic: true },
  easy: { title: 'Easy aerobic + mobility', intensity: 'easy', strength: false, aerobic: true },
  rest: { title: 'Rest day', intensity: 'rest', strength: false, aerobic: false },
  bb_push: {
    title: 'Push: chest, shoulders, triceps',
    intensity: 'moderate',
    strength: true,
    aerobic: false,
  },
  bb_pull: { title: 'Pull: back, biceps', intensity: 'moderate', strength: true, aerobic: false },
  bb_legs: {
    title: 'Legs: quads, hamstrings, glutes, calves',
    intensity: 'hard',
    strength: true,
    aerobic: false,
  },
  bb_upper: {
    title: 'Upper body hypertrophy',
    intensity: 'moderate',
    strength: true,
    aerobic: false,
  },
  bb_lower: { title: 'Lower body hypertrophy', intensity: 'hard', strength: true, aerobic: false },
  bb_full: {
    title: 'Full body hypertrophy',
    intensity: 'moderate',
    strength: true,
    aerobic: false,
  },
};

/** Bodybuilding session types (ADR-0013). */
export const BB_TYPES: ReadonlySet<SessionType> = new Set([
  'bb_push',
  'bb_pull',
  'bb_legs',
  'bb_upper',
  'bb_lower',
  'bb_full',
]);

export const HARD_AEROBIC: ReadonlySet<SessionType> = new Set(['intervals', 'hyrox']);

const LONG = 'LONG' as const;
type Slot = SessionType | typeof LONG;

/** Index 0 is the day after the rest day; index 6 is the rest day; LONG goes on the long day. */
const BASE: Record<number, Slot[]> = {
  3: ['lower_heavy', 'rest', 'upper_strength', 'rest', 'rest', LONG, 'rest'],
  4: ['lower_heavy', 'intervals', 'rest', 'upper_strength', 'rest', LONG, 'rest'],
  5: ['lower_heavy', 'intervals', 'zone2', 'upper_strength', 'rest', LONG, 'rest'],
  6: ['lower_heavy', 'intervals', 'zone2', 'upper_strength', 'easy', LONG, 'rest'],
};

/**
 * Does a session load the legs hard? Intervals the day after a hard-legs day are done on an erg
 * (PREFER-ERG-ON-LEG-DAY), so they don't count.
 */
export function loadsLegsHard(type: SessionType, previousDayHardLegs: boolean): boolean {
  if (type === 'lower_heavy' || type === 'hyrox' || type === 'bb_legs' || type === 'bb_lower')
    return true;
  if (type === 'intervals') return !previousDayHardLegs;
  return false;
}

function longSession(s: TrainingSettings, weekIndex: number): SessionType {
  // A 3-day week needs its long day for aerobic work, whatever the emphasis.
  if (s.emphasis === 'strength' && s.daysPerWeek >= 4) return 'full_body';
  if (s.hyroxFocus) return 'hyrox';
  // Without HYROX focus, alternate for variety: long Z2 on even weeks, HYROX-style on odd.
  return weekIndex % 2 === 1 ? 'hyrox' : 'long_zone2';
}

/** Session type for each weekday. `weekIndex` is the week number inside the plan (0-based). */
export function weekTemplate(s: TrainingSettings, weekIndex = 0): Record<Weekday, SessionType> {
  const base = BASE[s.daysPerWeek] ?? BASE[5]!;
  const restIdx = WEEKDAYS.indexOf(s.restDay);
  const byDay = {} as Record<Weekday, SessionType>;
  const order: Weekday[] = [];
  for (let i = 0; i < 7; i++) order.push(WEEKDAYS[(restIdx + 1 + i) % 7]!);

  const slots = [...base];
  // Move LONG to the configured long day when it isn't the rest day.
  const wantIdx = order.indexOf(s.longDay);
  const longIdx = slots.indexOf(LONG);
  if (wantIdx >= 0 && wantIdx !== 6 && wantIdx !== longIdx) {
    const swapped = [...slots];
    [swapped[wantIdx], swapped[longIdx]] = [swapped[longIdx]!, swapped[wantIdx]!];
    if (respectsLegSpacing(resolve(swapped, s, weekIndex))) slots.splice(0, 7, ...swapped);
  }

  const resolved = resolve(slots, s, weekIndex);
  order.forEach((d, i) => (byDay[d] = resolved[i]!));
  return byDay;
}

function resolve(slots: Slot[], s: TrainingSettings, weekIndex: number): SessionType[] {
  return slots.map((x) => {
    if (x === LONG) return longSession(s, weekIndex);
    if (x === 'zone2' && s.emphasis === 'endurance') return 'long_zone2';
    return x;
  });
}

/** No two hard-legs days in a row, including across the week boundary. */
export function respectsLegSpacing(days: SessionType[]): boolean {
  const hard = days.map((t, i) => loadsLegsHard(t, i > 0 && loadsLegsHard(days[i - 1]!, false)));
  for (let i = 0; i < days.length; i++) {
    if (hard[i] && hard[(i + 1) % days.length]) return false;
  }
  return true;
}
