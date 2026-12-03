import type { Weekday } from '@hybridx/shared';
import { WEEKDAYS } from '@hybridx/shared';

/** A calendar day, `YYYY-MM-DD`, in the user's timezone. */
export type LocalDate = string;

const DAY_MS = 86_400_000;

function toUtcMs(d: LocalDate): number {
  const [y, m, day] = d.split('-').map(Number) as [number, number, number];
  return Date.UTC(y, m - 1, day);
}

function fromUtcMs(ms: number): LocalDate {
  return new Date(ms).toISOString().slice(0, 10);
}

export function addDays(d: LocalDate, n: number): LocalDate {
  return fromUtcMs(toUtcMs(d) + n * DAY_MS);
}

/** Whole days from `a` to `b` (positive when b is later). */
export function daysBetween(a: LocalDate, b: LocalDate): number {
  return Math.round((toUtcMs(b) - toUtcMs(a)) / DAY_MS);
}

export function weekdayOf(d: LocalDate): Weekday {
  // getUTCDay: 0 = Sunday. WEEKDAYS starts on Monday.
  const js = new Date(toUtcMs(d)).getUTCDay();
  return WEEKDAYS[(js + 6) % 7]!;
}

/** Monday of the week containing `d`. */
export function startOfWeek(d: LocalDate): LocalDate {
  return addDays(d, -WEEKDAYS.indexOf(weekdayOf(d)));
}

/** The calendar day of an instant in a timezone (IANA name). */
export function toLocalDate(instant: string | Date, timezone: string): LocalDate {
  const date = typeof instant === 'string' ? new Date(instant) : instant;
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function hoursBetween(a: string, b: string): number {
  return (Date.parse(b) - Date.parse(a)) / 3_600_000;
}

/** Whole years between a birth date and `day` (both `YYYY-MM-DD`). */
export function ageOn(birthDate: LocalDate, day: LocalDate): number {
  const [by, bm, bd] = birthDate.split('-').map(Number) as [number, number, number];
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return y - by - (m < bm || (m === bm && d < bd) ? 1 : 0);
}
