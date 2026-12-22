import type {
  Equipment,
  ExerciseStatus,
  Fatigue,
  Modality,
  MovementPattern,
  MuscleGroup,
  SessionType,
  SetType,
  TrackingType,
} from '@hybridx/shared';
import type { LocalDate } from './dates.ts';

/** The fields of an exercise the domain rules need. */
export interface ExerciseInfo {
  id: string;
  slug: string;
  name: string;
  modality: Modality;
  movementPattern: MovementPattern;
  trackingType: TrackingType;
  equipment: Equipment[];
  primaryMuscles: string[];
  secondaryMuscles: string[];
  mechanic: 'compound' | 'isolation' | null;
  fatigue: Fatigue;
  defaultRestS: number;
  status: ExerciseStatus;
}

export type Intensity = 'easy' | 'moderate' | 'hard';

/** A logged workout reduced to what load, balance and the recommender need. */
export interface WorkoutSummary {
  id: string;
  day: LocalDate;
  startedAt: string;
  endedAt: string;
  sessionType: SessionType | null;
  durationMin: number;
  sessionRpe: number | null;
  /** session RPE × minutes (Foster). 0 when RPE is unknown. */
  load: number;
  intensity: Intensity;
  strengthMin: number;
  aerobicMin: number;
  /** Aerobic minutes spent hard (estimated; see docs/product/features/analytics.md). */
  hardAerobicMin: number;
  /** Hard or moderate session that loaded the legs heavily (squats, lunges, running, sleds). */
  hardLegs: boolean;
  /** 0..1 per bucket, scaled by session intensity. */
  fatigue: Fatigue;
  /** Set-equivalents per muscle group (recovery model, docs/architecture/recommender.md#muscle-recovery). */
  muscleLoad?: Partial<Record<MuscleGroup, number>>;
}

/** One past session of a single exercise, for progression. */
export interface Exposure {
  day: LocalDate;
  sets: Array<{
    setType: SetType;
    weightKg: number | null;
    reps: number | null;
    rir: number | null;
    rpe: number | null;
    distanceM?: number | null;
    durationS?: number | null;
  }>;
}

export interface ReadinessPoint {
  day: LocalDate;
  score: number;
}
