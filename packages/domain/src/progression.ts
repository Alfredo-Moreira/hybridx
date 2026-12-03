// docs/architecture/recommender.md#progression
import { rirFromRpe } from './e1rm.ts';
import type { ExerciseInfo, Exposure } from './types.ts';

export interface RepTarget {
  sets: number;
  repsMin: number;
  repsMax: number;
}

export type ProgressionRule =
  'PROG-DOUBLE-UP' | 'PROG-DOUBLE-REPS' | 'PROG-HOLD-HARD' | 'PROG-BACKOFF' | 'PROG-FIRST-TIME';

export interface ProgressionHint {
  rule: ProgressionRule;
  /** Target load; null when there's no history to base it on. */
  weightKg: number | null;
  reps: number;
  message: string;
}

const LOWER_PATTERNS = new Set(['squat', 'hinge', 'lunge']);

/** The smallest sensible load jump for an exercise. */
export function loadIncrement(ex: Pick<ExerciseInfo, 'equipment' | 'movementPattern'>): number {
  const eq = ex.equipment;
  if (eq.includes('barbell')) return LOWER_PATTERNS.has(ex.movementPattern) ? 5 : 2.5;
  if (eq.includes('dumbbell')) return 2;
  if (eq.includes('kettlebell')) return 4;
  return 2.5;
}

/** Round to the nearest achievable load (never below one increment). */
export function roundLoad(kg: number, increment: number): number {
  return Math.max(increment, Math.round(kg / increment) * increment);
}

function working(e: Exposure) {
  return e.sets
    .filter((s) => s.setType !== 'warmup' && s.reps != null)
    .map((s) => ({ ...s, rir: s.rir ?? rirFromRpe(s.rpe) }));
}

function topWeight(e: Exposure): number | null {
  const ws = working(e)
    .map((s) => s.weightKg)
    .filter((w): w is number => w != null);
  return ws.length ? Math.max(...ws) : null;
}

/**
 * Double progression with RIR guardrails. `history` is newest first.
 */
export function progressExercise(
  ex: Pick<ExerciseInfo, 'equipment' | 'movementPattern' | 'name'>,
  history: readonly Exposure[],
  target: RepTarget,
): ProgressionHint {
  const last = history[0];
  const sets = last ? working(last) : [];
  const weight = last ? topWeight(last) : null;
  if (!last || sets.length === 0 || weight == null) {
    return {
      rule: 'PROG-FIRST-TIME',
      weightKg: null,
      reps: target.repsMin,
      message: `No history for ${ex.name}: find a weight you could lift ${target.repsMin + 3} times (RIR 3).`,
    };
  }

  const inc = loadIncrement(ex);
  const atWeight = sets.filter((s) => s.weightKg === weight);
  const reps = atWeight.map((s) => s.reps ?? 0);
  const minReps = Math.min(...reps);
  const easyEnough = atWeight.every((s) => s.rir == null || s.rir >= 2);

  const prev = history[1];
  const prevSets = prev ? working(prev).filter((s) => s.weightKg === topWeight(prev)) : [];
  const prevBelow =
    prevSets.length > 0 && Math.min(...prevSets.map((s) => s.reps ?? 0)) < target.repsMin;
  if (minReps < target.repsMin && prevBelow) {
    const next = roundLoad(weight * 0.9, inc);
    return {
      rule: 'PROG-BACKOFF',
      weightKg: next,
      reps: target.repsMin,
      message: `Below ${target.repsMin} reps twice in a row → back off to ${next} kg.`,
    };
  }

  const ground = atWeight.some(
    (s) => (s.rir != null && s.rir === 0) || (s.rpe != null && s.rpe >= 9.5),
  );
  if (ground && minReps < target.repsMin) {
    return {
      rule: 'PROG-HOLD-HARD',
      weightKg: weight,
      reps: target.repsMin,
      message: `Last time was a grind at ${weight} kg → hold the load, aim for ${target.repsMin} clean reps.`,
    };
  }

  if (
    atWeight.length >= Math.min(target.sets, sets.length) &&
    minReps >= target.repsMax &&
    easyEnough
  ) {
    const next = weight + inc;
    return {
      rule: 'PROG-DOUBLE-UP',
      weightKg: next,
      reps: target.repsMin,
      message: `All sets hit ${target.repsMax} at RIR ≥ 2 → +${inc} kg (${next} kg × ${target.repsMin}).`,
    };
  }

  const aim = Math.min(target.repsMax, Math.max(target.repsMin, minReps + 1));
  return {
    rule: 'PROG-DOUBLE-REPS',
    weightKg: weight,
    reps: aim,
    message: `Same load (${weight} kg); add a rep: aim for ${aim}.`,
  };
}
