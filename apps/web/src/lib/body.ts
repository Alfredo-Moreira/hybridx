import { addDays, daysBetween } from '@hybridx/domain';
import type { WeighIn } from './types.ts';

export const RANGES = [
  { value: '1m', label: '1M', days: 30 },
  { value: '3m', label: '3M', days: 90 },
  { value: '6m', label: '6M', days: 182 },
  { value: '1y', label: '1Y', days: 365 },
  { value: 'all', label: 'All', days: 730 },
] as const;
export type Range = (typeof RANGES)[number]['value'];

export const rangeDays = (r: Range) => RANGES.find((x) => x.value === r)!.days;

/** Midday UTC of a `YYYY-MM-DD`, as epoch ms: a stable x value for a calendar day. */
export const dayMs = (day: string) => Date.parse(`${day}T12:00:00Z`);

/** First day shown for a range. "All" starts at the first weigh-in instead of two years back. */
export function rangeStart(today: string, range: Range, entries: WeighIn[]): string {
  const start = addDays(today, -(rangeDays(range) - 1));
  if (range === 'all' && entries.length) return entries[0]!.day > start ? entries[0]!.day : start;
  return start;
}

export interface RangeStats {
  latest: WeighIn;
  changeKg: number;
  low: WeighIn;
  high: WeighIn;
}

/** Latest value, change from the first to the last weigh-in, and the low and high of the range. */
export function rangeStats(entries: WeighIn[]): RangeStats | null {
  if (!entries.length) return null;
  const first = entries[0]!;
  const latest = entries.at(-1)!;
  let low = first;
  let high = first;
  for (const e of entries) {
    if (e.weightKg < low.weightKg) low = e;
    if (e.weightKg > high.weightKg) high = e;
  }
  return { latest, changeKg: Math.round((latest.weightKg - first.weightKg) * 10) / 10, low, high };
}

/**
 * Bodyweight to show next to a photo: that day's weigh-in, else the nearest earlier one within
 * `maxGapDays`. Entries must be sorted by day.
 */
export function weightOn(entries: WeighIn[], day: string, maxGapDays = 7): WeighIn | null {
  let best: WeighIn | null = null;
  for (const e of entries) {
    if (e.day > day) break;
    best = e;
  }
  return best && daysBetween(best.day, day) <= maxGapDays ? best : null;
}
