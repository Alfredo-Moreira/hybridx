// docs/architecture/recommender.md#muscle-recovery
import { MUSCLE_GROUPS } from '@hybridx/shared';
import type { MuscleGroup } from '@hybridx/shared';
import { hoursBetween } from './dates.ts';
import type { ExerciseInfo, Intensity, WorkoutSummary } from './types.ts';

/** Catalogue muscle names (free-exercise-db vocabulary) → recovery-map groups. */
const GROUP_OF: Record<string, MuscleGroup> = {
  chest: 'chest',
  lats: 'back',
  'middle back': 'back',
  'lower back': 'back',
  traps: 'back',
  shoulders: 'shoulders',
  neck: 'shoulders',
  biceps: 'biceps',
  forearms: 'biceps',
  triceps: 'triceps',
  abdominals: 'core',
  quadriceps: 'quads',
  hamstrings: 'hamstrings',
  glutes: 'glutes',
  adductors: 'glutes',
  abductors: 'glutes',
  calves: 'calves',
};

export const LARGE_MUSCLES: ReadonlySet<MuscleGroup> = new Set([
  'chest',
  'back',
  'quads',
  'hamstrings',
  'glutes',
]);

/** Half-life of fatigue in hours: large groups recover more slowly than small ones. */
export const RECOVERY_HALF_LIFE_H = { large: 36, small: 24 } as const;
/** Set-equivalents of fatigue that take a muscle from 100% to 0% recovered. */
const FATIGUE_SCALE = 10;
/** Below this recovery %, a session that trains the muscle shows "Rest recommended". */
export const RECOVERED_THRESHOLD = 60;

export type MuscleLoad = Partial<Record<MuscleGroup, number>>;
export type Recovery = Record<MuscleGroup, number>;

export function muscleGroupOf(name: string): MuscleGroup | null {
  return GROUP_OF[name.trim().toLowerCase()] ?? null;
}

/** Groups an exercise trains: primary at weight 1, secondary at 0.5 (a group counts once, at its highest weight). */
export function groupWeights(
  ex: Pick<ExerciseInfo, 'primaryMuscles' | 'secondaryMuscles'>,
): MuscleLoad {
  const out: MuscleLoad = {};
  for (const m of ex.secondaryMuscles) {
    const g = muscleGroupOf(m);
    if (g) out[g] = Math.max(out[g] ?? 0, 0.5);
  }
  for (const m of ex.primaryMuscles) {
    const g = muscleGroupOf(m);
    if (g) out[g] = 1;
  }
  return out;
}

export function primaryGroups(ex: Pick<ExerciseInfo, 'primaryMuscles'>): MuscleGroup[] {
  return [...new Set(ex.primaryMuscles.map(muscleGroupOf).filter((g): g is MuscleGroup => !!g))];
}

/** Set-equivalents an aerobic exercise costs per 10 minutes, by session intensity. */
const AEROBIC_COST_PER_10MIN: Record<Intensity, number> = { easy: 0, moderate: 0.5, hard: 1 };

/** Add one working set (strength) to a muscle-load tally. */
export function addSetLoad(load: MuscleLoad, ex: ExerciseInfo): void {
  for (const [g, w] of Object.entries(groupWeights(ex)) as Array<[MuscleGroup, number]>) {
    load[g] = (load[g] ?? 0) + w;
  }
}

/** Add aerobic time: "rate it easy and it costs nothing, rate it hard and it costs the most". */
export function addAerobicLoad(
  load: MuscleLoad,
  ex: ExerciseInfo,
  minutes: number,
  intensity: Intensity,
): void {
  const per10 = AEROBIC_COST_PER_10MIN[intensity];
  if (!per10 || minutes <= 0) return;
  for (const [g, w] of Object.entries(groupWeights(ex)) as Array<[MuscleGroup, number]>) {
    load[g] = (load[g] ?? 0) + w * per10 * (minutes / 10);
  }
}

export function roundLoadMap(load: MuscleLoad): MuscleLoad {
  const out: MuscleLoad = {};
  for (const [g, v] of Object.entries(load) as Array<[MuscleGroup, number]>) {
    if (v > 0) out[g] = Math.round(v * 10) / 10;
  }
  return out;
}

/**
 * Recovery per muscle group at `now`, 0–100. Each workout's set-equivalents decay exponentially
 * from the workout's end (half-life 36 h for large groups, 24 h for small); recovery is
 * 100 × (1 − remaining / 10), floored at 0.
 */
export function muscleRecovery(workouts: readonly WorkoutSummary[], now: string): Recovery {
  const remaining = Object.fromEntries(MUSCLE_GROUPS.map((g) => [g, 0])) as Recovery;
  for (const w of workouts) {
    const h = hoursBetween(w.endedAt, now);
    if (h < 0) continue;
    for (const [g, v] of Object.entries(w.muscleLoad ?? {}) as Array<[MuscleGroup, number]>) {
      const half = LARGE_MUSCLES.has(g) ? RECOVERY_HALF_LIFE_H.large : RECOVERY_HALF_LIFE_H.small;
      remaining[g] += v * 0.5 ** (h / half);
    }
  }
  const out = {} as Recovery;
  for (const g of MUSCLE_GROUPS) {
    out[g] = Math.max(0, Math.min(100, Math.round(100 * (1 - remaining[g] / FATIGUE_SCALE))));
  }
  return out;
}

/** Hours since each group was last trained with at least one set-equivalent; Infinity if never. */
export function hoursSinceTrained(
  workouts: readonly WorkoutSummary[],
  now: string,
): Record<MuscleGroup, number> {
  const out = Object.fromEntries(MUSCLE_GROUPS.map((g) => [g, Infinity])) as Record<
    MuscleGroup,
    number
  >;
  for (const w of workouts) {
    const h = hoursBetween(w.endedAt, now);
    if (h < 0) continue;
    for (const [g, v] of Object.entries(w.muscleLoad ?? {}) as Array<[MuscleGroup, number]>) {
      if (v >= 1 && h < out[g]) out[g] = h;
    }
  }
  return out;
}
