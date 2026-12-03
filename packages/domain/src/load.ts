// docs/product/features/analytics.md and docs/research/hybrid-training-science.md §6
import { addDays, daysBetween } from './dates.ts';
import type { LocalDate } from './dates.ts';
import type { WorkoutSummary } from './types.ts';

export function sessionLoad(rpe: number | null, minutes: number): number {
  return rpe == null ? 0 : Math.round(rpe * minutes);
}

/** Daily load for the `days` days ending on `end` (oldest first). */
export function dailyLoads(
  workouts: readonly WorkoutSummary[],
  end: LocalDate,
  days: number,
): number[] {
  const out = new Array<number>(days).fill(0);
  for (const w of workouts) {
    const idx = days - 1 - daysBetween(w.day, end);
    if (idx >= 0 && idx < days) out[idx]! += w.load;
  }
  return out;
}

function mean(xs: number[]): number {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
}

function sd(xs: number[]): number {
  const m = mean(xs);
  return Math.sqrt(mean(xs.map((x) => (x - m) ** 2)));
}

export interface LoadSummary {
  /** Total load over the last 7 days. */
  acute: number;
  /** Mean weekly load over the last 28 days. */
  chronic: number;
  /** acute / chronic; null without chronic load. A trend, not an injury predictor. */
  acwr: number | null;
  /** Mean ÷ SD of the last 7 daily loads; null when every day is identical. */
  monotony: number | null;
  strain: number | null;
}

export function loadSummary(workouts: readonly WorkoutSummary[], today: LocalDate): LoadSummary {
  const days28 = dailyLoads(workouts, today, 28);
  const last7 = days28.slice(21);
  const acute = last7.reduce((a, b) => a + b, 0);
  const chronic = Math.round(days28.reduce((a, b) => a + b, 0) / 4);
  const s = sd(last7);
  const monotony = s > 0 ? Math.round((mean(last7) / s) * 100) / 100 : null;
  return {
    acute,
    chronic,
    acwr: chronic > 0 ? Math.round((acute / chronic) * 100) / 100 : null,
    monotony,
    strain: monotony != null ? Math.round(acute * monotony) : null,
  };
}

export interface IntensitySplit {
  easyMin: number;
  hardMin: number;
  /** hard ÷ total aerobic minutes; null with no aerobic minutes. */
  hardShare: number | null;
}

/** Aerobic minutes split into easy and hard over the `days` days ending on `end`. */
export function intensitySplit(
  workouts: readonly WorkoutSummary[],
  end: LocalDate,
  days = 7,
): IntensitySplit {
  const from = addDays(end, -(days - 1));
  let total = 0;
  let hard = 0;
  for (const w of workouts) {
    if (w.day < from || w.day > end) continue;
    total += w.aerobicMin;
    hard += w.hardAerobicMin;
  }
  return {
    easyMin: total - hard,
    hardMin: hard,
    hardShare: total > 0 ? Math.round((hard / total) * 100) / 100 : null,
  };
}

export interface HardSetInput {
  setType: string;
  rir: number | null;
  rpe: number | null;
  primaryMuscles: readonly string[];
  secondaryMuscles: readonly string[];
}

/** A working set close enough to failure to count as volume (RIR ≤ 4). Unknown effort counts. */
export function isHardSet(s: Pick<HardSetInput, 'setType' | 'rir' | 'rpe'>): boolean {
  if (s.setType === 'warmup') return false;
  if (s.rir != null) return s.rir <= 4;
  if (s.rpe != null) return s.rpe >= 6;
  return true;
}

/** Hard sets per muscle: primary muscles count 1, secondary 0.5. */
export function hardSetsByMuscle(sets: readonly HardSetInput[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const s of sets) {
    if (!isHardSet(s)) continue;
    for (const m of s.primaryMuscles) out[m] = (out[m] ?? 0) + 1;
    for (const m of s.secondaryMuscles) out[m] = (out[m] ?? 0) + 0.5;
  }
  return out;
}
