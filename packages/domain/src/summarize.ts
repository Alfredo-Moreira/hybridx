import type { Fatigue, SessionType, WorkoutDocument } from '@hybridx/shared';
import { toLocalDate } from './dates.ts';
import { addAerobicLoad, addSetLoad, roundLoadMap } from './muscles.ts';
import type { MuscleLoad } from './muscles.ts';
import type { ExerciseInfo, Intensity, WorkoutSummary } from './types.ts';

const INTENSITY_FACTOR: Record<Intensity, number> = { easy: 0.3, moderate: 0.7, hard: 1 };

/** Session types whose intensity is known without asking for RPE. */
const TYPE_INTENSITY: Partial<Record<SessionType, Intensity>> = {
  lower_heavy: 'hard',
  intervals: 'hard',
  hyrox: 'hard',
  upper_strength: 'moderate',
  full_body: 'moderate',
  bb_push: 'moderate',
  bb_pull: 'moderate',
  bb_legs: 'hard',
  bb_upper: 'moderate',
  bb_lower: 'hard',
  bb_full: 'moderate',
  zone2: 'easy',
  long_zone2: 'easy',
  easy: 'easy',
};

/** Share of aerobic minutes counted as hard, by session type (warm-ups and recoveries are easy). */
const HARD_SHARE: Partial<Record<SessionType, number>> = { intervals: 0.45, hyrox: 0.6 };

function intensityFromRpe(rpe: number | null): Intensity | null {
  if (rpe == null) return null;
  if (rpe >= 7) return 'hard';
  if (rpe >= 5) return 'moderate';
  return 'easy';
}

function isAerobicExercise(ex: ExerciseInfo): boolean {
  return (
    ex.modality === 'cardio' ||
    ex.modality === 'conditioning' ||
    ex.trackingType === 'distance_time' ||
    ex.trackingType === 'calories'
  );
}

/**
 * Reduce a workout document to a summary. Duration comes from the logged duration, then
 * from start/end; aerobic minutes from timed conditioning sets and conditioning blocks.
 */
export function summarizeWorkout(
  w: WorkoutDocument,
  exercises: ReadonlyMap<string, ExerciseInfo>,
  timezone: string,
): WorkoutSummary {
  const endedAt = w.endedAt ?? w.startedAt;
  const fromClock = Math.max(0, (Date.parse(endedAt) - Date.parse(w.startedAt)) / 60_000);
  let aerobicS = 0;
  let strengthSets = 0;
  const fatigue: Fatigue = { legs: 0, upper_push: 0, upper_pull: 0, aerobic: 0 };
  const muscleLoad: MuscleLoad = {};
  const aerobicByEx: Array<{ ex: ExerciseInfo; s: number }> = [];

  for (const block of w.blocks) {
    const conditioningBlock = ['emom', 'amrap', 'for_time', 'intervals', 'steady'].includes(
      block.kind,
    );
    let blockAerobicS = 0;
    for (const set of block.sets) {
      if (!set.completed) continue;
      const ex = exercises.get(set.exerciseId);
      if (!ex) continue;
      if (set.setType !== 'warmup') {
        for (const k of Object.keys(fatigue) as Array<keyof Fatigue>) {
          fatigue[k] = Math.max(fatigue[k], ex.fatigue[k]);
        }
      }
      if (isAerobicExercise(ex)) {
        blockAerobicS += set.durationS ?? 0;
        // An untimed station set (wall balls, sled) counts as about 2 minutes of work.
        if (set.setType !== 'warmup') aerobicByEx.push({ ex, s: set.durationS ?? 120 });
      } else if (set.setType !== 'warmup') {
        strengthSets += 1;
        addSetLoad(muscleLoad, ex);
      }
    }
    // A timed conditioning block counts its whole result time (or cap) as aerobic.
    const blockTime =
      block.result?.timeS ??
      (block.prescription?.minutes ? block.prescription.minutes * 60 : undefined) ??
      block.prescription?.timeCapS;
    // Prescribed time only counts when something in the block was actually done.
    const didWork = block.result != null || block.sets.some((s) => s.completed);
    if (conditioningBlock && blockTime && didWork)
      blockAerobicS = Math.max(blockAerobicS, blockTime);
    aerobicS += blockAerobicS;
  }

  const durationMin = Math.round(
    w.durationS != null ? w.durationS / 60 : Math.max(fromClock, aerobicS / 60),
  );
  const aerobicMin = Math.min(durationMin, Math.round(aerobicS / 60));
  const strengthMin = strengthSets > 0 ? Math.max(0, durationMin - aerobicMin) : 0;

  const intensity: Intensity =
    intensityFromRpe(w.sessionRpe) ??
    (w.sessionType ? TYPE_INTENSITY[w.sessionType] : null) ??
    'moderate';
  const factor = INTENSITY_FACTOR[intensity];
  for (const k of Object.keys(fatigue) as Array<keyof Fatigue>) {
    fatigue[k] = Math.round(fatigue[k] * factor * 100) / 100;
  }

  for (const { ex, s } of aerobicByEx) addAerobicLoad(muscleLoad, ex, s / 60, intensity);

  const hardShare =
    intensity === 'hard' ? (w.sessionType ? (HARD_SHARE[w.sessionType] ?? 0.5) : 0.5) : 0;

  return {
    id: w.id,
    day: toLocalDate(w.startedAt, timezone),
    startedAt: w.startedAt,
    endedAt,
    sessionType: w.sessionType,
    durationMin,
    sessionRpe: w.sessionRpe,
    load: w.sessionRpe != null ? Math.round(w.sessionRpe * durationMin) : 0,
    intensity,
    strengthMin,
    aerobicMin,
    hardAerobicMin: Math.round(aerobicMin * hardShare),
    hardLegs: intensity !== 'easy' && fatigue.legs >= 0.6,
    fatigue,
    muscleLoad: roundLoadMap(muscleLoad),
  };
}
