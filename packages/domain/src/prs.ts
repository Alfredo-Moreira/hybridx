// docs/product/features/analytics.md: PRs
import type { TrackingType } from '@hybridx/shared';
import { e1rm } from './e1rm.ts';

export interface PrSet {
  setId: string;
  exerciseId: string;
  trackingType: TrackingType;
  setType: string;
  weightKg: number | null;
  reps: number | null;
  distanceM: number | null;
  durationS: number | null;
  rir: number | null;
  at: string;
}

export interface PrRecord {
  exerciseId: string;
  /** e1rm · rep_max_N · time_<metres> · weight_<metres> · max_reps · max_time */
  kind: string;
  value: number;
  setId: string;
  at: string;
}

const REP_MAXES = [1, 3, 5, 8, 10];
const STANDARD_DISTANCES = [400, 500, 1000, 2000, 5000, 10_000, 21_097, 42_195];

/** Kinds where a smaller value is better. */
export function lowerIsBetter(kind: string): boolean {
  return kind.startsWith('time_');
}

function candidates(s: PrSet): Array<{ kind: string; value: number }> {
  if (s.setType === 'warmup') return [];
  const out: Array<{ kind: string; value: number }> = [];
  switch (s.trackingType) {
    case 'weight_reps': {
      const est = e1rm(s.weightKg, s.reps, s.rir);
      if (est?.confident) out.push({ kind: 'e1rm', value: est.value });
      if (s.weightKg && s.reps) {
        for (const n of REP_MAXES)
          if (s.reps >= n) out.push({ kind: `rep_max_${n}`, value: s.weightKg });
      }
      break;
    }
    case 'reps':
      if (s.reps) out.push({ kind: 'max_reps', value: s.reps });
      break;
    case 'time':
      if (s.durationS) out.push({ kind: 'max_time', value: s.durationS });
      break;
    case 'distance_time':
      if (s.distanceM && s.durationS && STANDARD_DISTANCES.includes(s.distanceM)) {
        out.push({ kind: `time_${s.distanceM}`, value: s.durationS });
      }
      break;
    case 'weight_distance':
      if (s.weightKg && s.distanceM) out.push({ kind: `weight_${s.distanceM}`, value: s.weightKg });
      break;
    case 'calories':
      break;
  }
  return out;
}

function better(kind: string, a: number, b: number): boolean {
  return lowerIsBetter(kind) ? a < b : a > b;
}

/** Best value per (exercise, kind) over the given sets. */
export function bestRecords(sets: readonly PrSet[]): Map<string, PrRecord> {
  const best = new Map<string, PrRecord>();
  for (const s of sets) {
    for (const c of candidates(s)) {
      const key = `${s.exerciseId}:${c.kind}`;
      const cur = best.get(key);
      if (!cur || better(c.kind, c.value, cur.value)) {
        best.set(key, {
          exerciseId: s.exerciseId,
          kind: c.kind,
          value: c.value,
          setId: s.setId,
          at: s.at,
        });
      }
    }
  }
  return best;
}

/** Records set by `newSets` that beat everything in `previous`. */
export function newRecords(
  previous: ReadonlyMap<string, PrRecord>,
  newSets: readonly PrSet[],
): PrRecord[] {
  const out: PrRecord[] = [];
  for (const [key, rec] of bestRecords(newSets)) {
    const prior = previous.get(key);
    if (!prior || better(rec.kind, rec.value, prior.value)) out.push(rec);
  }
  return out;
}
