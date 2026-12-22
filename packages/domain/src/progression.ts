// docs/architecture/recommender.md#progression
import { daysBetween } from './dates.ts';
import type { LocalDate } from './dates.ts';
import { e1rm, rirFromRpe } from './e1rm.ts';
import type { ExerciseInfo, Exposure } from './types.ts';

export interface RepTarget {
  sets: number;
  repsMin: number;
  repsMax: number;
  /** Target reps in reserve; used when a load is derived from e1RM. Default 2. */
  rir?: number;
}

export type ProgressionRule =
  | 'PROG-DOUBLE-UP'
  | 'PROG-DOUBLE-REPS'
  | 'PROG-HOLD-HARD'
  | 'PROG-BACKOFF'
  | 'PROG-FIRST-TIME'
  | 'PROG-FROM-E1RM';

export interface ProgressionAdjustment {
  id: 'PROG-CAP-JUMP' | 'PROG-POSITION-DISCOUNT' | 'DETRAIN-EASE' | 'LOAD-EQUIPMENT-CAP';
  message: string;
}

export interface ProgressionHint {
  rule: ProgressionRule;
  /** Target load; null when there's no history to base it on. */
  weightKg: number | null;
  reps: number;
  message: string;
  /** Guards that changed the load after the main rule. */
  adjustments: ProgressionAdjustment[];
  /** "Why this load today?": last session, estimated max and every adjustment, one line each. */
  why: string[];
}

export interface ProgressionOptions {
  /** Today; enables DETRAIN-EASE. */
  today?: LocalDate;
  /**
   * How many earlier exercises in today's session share this one's primary muscle
   * (0 = first). Enables PROG-POSITION-DISCOUNT.
   */
  position?: number;
  /** Heaviest dumbbell / kettlebell available; null = no limit. */
  dumbbellMaxKg?: number | null;
  kettlebellMaxKg?: number | null;
}

const LOWER_PATTERNS = new Set(['squat', 'hinge', 'lunge']);
/** Days without an exposure before loads ease (DETRAIN-EASE). */
const DETRAIN_AFTER_DAYS = 14;
const DETRAIN_PER_WEEK = 0.025;
const DETRAIN_MAX = 0.15;
const POSITION_FACTOR = 0.93;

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

/** Round down to an achievable load (never below one increment). */
export function roundLoadDown(kg: number, increment: number): number {
  return Math.max(increment, Math.floor(kg / increment + 1e-9) * increment);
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

/** Best e1RM over the exposures, from sets Epley handles well (E1RM-REP-CAP: ≤ 12 reps to failure). */
export function bestConfidentE1rm(history: readonly Exposure[]): number | null {
  let best: number | null = null;
  for (const e of history) {
    for (const s of working(e)) {
      const est = e1rm(s.weightKg, s.reps, s.rir);
      if (est?.confident && (best == null || est.value > best)) best = est.value;
    }
  }
  return best;
}

/** Load for `reps` at `rir` reps in reserve, from an e1RM (Epley inverted). */
export function loadForReps(e1rmKg: number, reps: number, rir: number): number {
  const toFailure = reps + rir;
  return toFailure <= 1 ? e1rmKg : e1rmKg / (1 + toFailure / 30);
}

function fmtSets(e: Exposure): string {
  const ws = working(e).filter((s) => s.weightKg != null);
  if (!ws.length) return 'no loaded sets';
  const w = Math.max(...ws.map((s) => s.weightKg!));
  const reps = ws.filter((s) => s.weightKg === w).map((s) => s.reps);
  return `${w} kg × ${reps.join(', ')}`;
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)]!;
}

interface Core {
  rule: ProgressionRule;
  weightKg: number | null;
  reps: number;
  message: string;
}

function coreRule(
  ex: Pick<ExerciseInfo, 'equipment' | 'movementPattern' | 'name'>,
  history: readonly Exposure[],
  target: RepTarget,
): Core {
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

  // A different rep range last time (e.g. after switching path): translate through e1RM.
  const med = median(reps);
  if (med > target.repsMax + 2 || med < target.repsMin - 1) {
    const est = bestConfidentE1rm(history);
    if (est != null) {
      const next = roundLoadDown(loadForReps(est, target.repsMin, target.rir ?? 2), inc);
      return {
        rule: 'PROG-FROM-E1RM',
        weightKg: next,
        reps: target.repsMin,
        message: `New rep range (${target.repsMin}–${target.repsMax}); from your e1RM of ${est} kg → ${next} kg × ${target.repsMin}.`,
      };
    }
  }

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

/**
 * Double progression with RIR guardrails, then the load guards (cap jump, position, detraining,
 * equipment). `history` is newest first.
 */
export function progressExercise(
  ex: Pick<ExerciseInfo, 'equipment' | 'movementPattern' | 'name'>,
  history: readonly Exposure[],
  target: RepTarget,
  opts: ProgressionOptions = {},
): ProgressionHint {
  const core = coreRule(ex, history, target);
  const adjustments: ProgressionAdjustment[] = [];
  const why: string[] = [];
  const last = history[0];
  if (last) why.push(`Last time (${last.day}): ${fmtSets(last)}.`);
  const est = bestConfidentE1rm(history);
  if (est != null) why.push(`Estimated 1RM: ${est} kg.`);
  why.push(`${core.rule}: ${core.message}`);

  let weight = core.weightKg;
  let reps = core.reps;
  let message = core.message;
  if (weight == null) return { ...core, adjustments, why };
  const inc = loadIncrement(ex);

  // PROG-CAP-JUMP: never prescribe more than one step above a load you have actually moved for
  // at least the bottom of the range.
  if (core.rule === 'PROG-FROM-E1RM') {
    const proven = history
      .flatMap((e) => working(e))
      .filter((s) => s.weightKg != null && (s.reps ?? 0) >= target.repsMin)
      .map((s) => s.weightKg!);
    const ceiling = proven.length ? Math.max(...proven) + inc : null;
    if (ceiling != null && weight > ceiling) {
      adjustments.push({
        id: 'PROG-CAP-JUMP',
        message: `Capped at ${ceiling} kg: one step above the most you've lifted for ${target.repsMin}+ reps.`,
      });
      weight = ceiling;
    }
    // PROG-POSITION-DISCOUNT: a later exercise for an already-worked muscle starts lighter.
    if ((opts.position ?? 0) > 0) {
      const next = roundLoadDown(weight * POSITION_FACTOR, inc);
      if (next < weight) {
        adjustments.push({
          id: 'PROG-POSITION-DISCOUNT',
          message: `Second exercise for the same muscle today → about 7% lighter (${next} kg).`,
        });
        weight = next;
      }
    }
  }

  // DETRAIN-EASE: ease back in after more than two weeks away from the lift.
  if (opts.today && last) {
    const days = daysBetween(last.day, opts.today);
    if (days > DETRAIN_AFTER_DAYS) {
      const weeks = Math.floor((days - DETRAIN_AFTER_DAYS) / 7) + 1;
      const cut = Math.min(DETRAIN_MAX, weeks * DETRAIN_PER_WEEK);
      const next = roundLoadDown(weight * (1 - cut), inc);
      if (next < weight) {
        adjustments.push({
          id: 'DETRAIN-EASE',
          message: `${days} days since you last did this → ${Math.round(cut * 100)}% lighter (${next} kg).`,
        });
        weight = next;
      }
    }
  }

  // LOAD-EQUIPMENT-CAP: when the next step doesn't exist, add reps instead of load.
  const max = ex.equipment.includes('dumbbell')
    ? opts.dumbbellMaxKg
    : ex.equipment.includes('kettlebell')
      ? opts.kettlebellMaxKg
      : null;
  if (max != null && weight > max) {
    weight = max;
    reps = core.rule === 'PROG-DOUBLE-UP' ? target.repsMax + 2 : Math.max(reps, target.repsMax);
    adjustments.push({
      id: 'LOAD-EQUIPMENT-CAP',
      message: `Heaviest available is ${max} kg → stay at ${max} kg and aim for ${reps} reps.`,
    });
  }

  for (const a of adjustments) why.push(`${a.id}: ${a.message}`);
  if (adjustments.length) message = `${message} ${adjustments.map((a) => a.message).join(' ')}`;
  return { rule: core.rule, weightKg: weight, reps, message, adjustments, why };
}
