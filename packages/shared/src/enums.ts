// Vocabulary shared by every layer. Keep in sync with docs/glossary.md and
// docs/product/features/exercise-library.md.

export const MODALITIES = ['strength', 'conditioning', 'cardio', 'mobility', 'skill'] as const;
export type Modality = (typeof MODALITIES)[number];

export const MOVEMENT_PATTERNS = [
  'squat',
  'hinge',
  'lunge',
  'push_horizontal',
  'push_vertical',
  'pull_horizontal',
  'pull_vertical',
  'carry',
  'core',
  'rotation',
  'locomotion',
  'isolation',
  'other',
] as const;
export type MovementPattern = (typeof MOVEMENT_PATTERNS)[number];

export const TRACKING_TYPES = [
  'weight_reps',
  'reps',
  'time',
  'distance_time',
  'weight_distance',
  'calories',
] as const;
export type TrackingType = (typeof TRACKING_TYPES)[number];

export const EQUIPMENT = [
  'barbell',
  'dumbbell',
  'kettlebell',
  'machine',
  'cable',
  'bodyweight',
  'band',
  'sled',
  'erg',
  'sandbag',
  'wall_ball',
  'other',
] as const;
export type Equipment = (typeof EQUIPMENT)[number];

export const IMPACT_LEVELS = ['low', 'moderate', 'high'] as const;
export type Impact = (typeof IMPACT_LEVELS)[number];

export const BLOCK_KINDS = [
  'straight',
  'superset',
  'circuit',
  'emom',
  'amrap',
  'for_time',
  'intervals',
  'steady',
] as const;
export type BlockKind = (typeof BLOCK_KINDS)[number];

export const SET_TYPES = ['warmup', 'working', 'drop', 'failure'] as const;
export type SetType = (typeof SET_TYPES)[number];

export const SESSION_TYPES = [
  'lower_heavy',
  'upper_strength',
  'full_body',
  'intervals',
  'hyrox',
  'zone2',
  'long_zone2',
  'easy',
  'rest',
  // Bodybuilding path (ADR-0013): muscle-focused hypertrophy sessions.
  'bb_push',
  'bb_pull',
  'bb_legs',
  'bb_upper',
  'bb_lower',
  'bb_full',
] as const;
export type SessionType = (typeof SESSION_TYPES)[number];

export const EXERCISE_SOURCES = ['free-exercise-db', 'hybridx', 'user', 'assistant'] as const;
export type ExerciseSource = (typeof EXERCISE_SOURCES)[number];

export const EXERCISE_STATUSES = ['active', 'review', 'archived'] as const;
export type ExerciseStatus = (typeof EXERCISE_STATUSES)[number];

export const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'] as const;
export type Weekday = (typeof WEEKDAYS)[number];

export const EMPHASES = ['strength', 'balanced', 'endurance'] as const;
export type Emphasis = (typeof EMPHASES)[number];

export const FATIGUE_BUCKETS = ['legs', 'upper_push', 'upper_pull', 'aerobic'] as const;
export type FatigueBucket = (typeof FATIGUE_BUCKETS)[number];
export type Fatigue = Record<FatigueBucket, number>;

/** Training path (ADR-0013). Exactly one is active; the athlete can switch at any time. */
export const TRAINING_PATHS = ['hybrid', 'bodybuilding'] as const;
export type TrainingPath = (typeof TRAINING_PATHS)[number];

/**
 * Muscle groups for the recovery model and the recovery map. The catalogue's muscle names
 * (free-exercise-db vocabulary) map onto these in packages/domain/src/muscles.ts.
 */
export const MUSCLE_GROUPS = [
  'chest',
  'back',
  'shoulders',
  'biceps',
  'triceps',
  'core',
  'quads',
  'hamstrings',
  'glutes',
  'calves',
] as const;
export type MuscleGroup = (typeof MUSCLE_GROUPS)[number];

/** How often accessory exercises rotate (bodybuilding path). Main lifts never rotate. */
export const VARIETY_LEVELS = ['consistent', 'balanced', 'varied'] as const;
export type VarietyLevel = (typeof VARIETY_LEVELS)[number];

/** One-tap effort answer to "Could you do more?", an alternative to RIR/RPE. */
export const EFFORT_RATINGS = ['easy', 'ideal', 'hard'] as const;
export type EffortRating = (typeof EFFORT_RATINGS)[number];
/** Reps in reserve each effort rating stands for. */
export const EFFORT_RIR: Record<EffortRating, number> = { easy: 3, ideal: 2, hard: 0 };
