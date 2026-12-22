import { z } from 'zod';
import {
  BLOCK_KINDS,
  EMPHASES,
  EQUIPMENT,
  EXERCISE_SOURCES,
  EXERCISE_STATUSES,
  IMPACT_LEVELS,
  MODALITIES,
  MOVEMENT_PATTERNS,
  SESSION_TYPES,
  SET_TYPES,
  TRACKING_TYPES,
  TRAINING_PATHS,
  VARIETY_LEVELS,
  WEEKDAYS,
} from './enums.ts';

export const uuid = z.uuid();
/** Calendar day in the user's timezone, `YYYY-MM-DD`. */
export const localDate = z.iso.date();
export const isoDateTime = z.iso.datetime({ offset: true });

// ---------------------------------------------------------------- exercises

export const fatigueSchema = z.object({
  legs: z.number().min(0).max(1),
  upper_push: z.number().min(0).max(1),
  upper_pull: z.number().min(0).max(1),
  aerobic: z.number().min(0).max(1),
});

export const exerciseInputSchema = z.object({
  name: z.string().trim().min(2).max(120),
  modality: z.enum(MODALITIES),
  movementPattern: z.enum(MOVEMENT_PATTERNS),
  trackingType: z.enum(TRACKING_TYPES),
  equipment: z.array(z.enum(EQUIPMENT)).max(6).default([]),
  primaryMuscles: z.array(z.string().max(40)).max(8).default([]),
  secondaryMuscles: z.array(z.string().max(40)).max(12).default([]),
  level: z.enum(['beginner', 'intermediate', 'expert']).default('intermediate'),
  mechanic: z.enum(['compound', 'isolation']).nullable().default(null),
  impact: z.enum(IMPACT_LEVELS).default('low'),
  fatigue: fatigueSchema.optional(),
  defaultRestS: z.number().int().min(0).max(600).optional(),
  instructions: z.array(z.string().max(1000)).max(20).default([]),
});
export type ExerciseInput = z.infer<typeof exerciseInputSchema>;

export const exerciseSchema = exerciseInputSchema.extend({
  id: uuid,
  slug: z.string(),
  fatigue: fatigueSchema,
  defaultRestS: z.number().int(),
  source: z.enum(EXERCISE_SOURCES),
  status: z.enum(EXERCISE_STATUSES),
});
export type Exercise = z.infer<typeof exerciseSchema>;

// ---------------------------------------------------------------- workouts

const nonNeg = z.number().min(0);

export const setLogSchema = z.object({
  id: uuid,
  exerciseId: uuid,
  position: z.number().int().min(0),
  round: z.number().int().min(1).nullable().default(null),
  setType: z.enum(SET_TYPES).default('working'),
  weightKg: nonNeg.max(1000).nullable().default(null),
  reps: z.number().int().min(0).max(1000).nullable().default(null),
  distanceM: nonNeg.max(500_000).nullable().default(null),
  durationS: z.number().int().min(0).max(86_400).nullable().default(null),
  calories: z.number().int().min(0).max(5000).nullable().default(null),
  rpe: z.number().min(1).max(10).multipleOf(0.5).nullable().default(null),
  rir: z.number().int().min(0).max(10).nullable().default(null),
  avgHr: z.number().int().min(30).max(250).nullable().default(null),
  completed: z.boolean().default(true),
  completedAt: isoDateTime.nullable().default(null),
});
export type SetLog = z.infer<typeof setLogSchema>;

/** Targets for one exercise inside a block (plan side). All optional. */
export const prescriptionItemSchema = z.object({
  exerciseId: uuid.optional(),
  exerciseSlug: z.string().optional(),
  exerciseName: z.string().optional(),
  sets: z.number().int().min(1).max(20).optional(),
  repsMin: z.number().int().min(1).max(100).optional(),
  repsMax: z.number().int().min(1).max(100).optional(),
  weightKg: nonNeg.optional(),
  rir: z.number().int().min(0).max(5).optional(),
  rpe: z.number().min(1).max(10).optional(),
  durationS: z.number().int().min(1).optional(),
  distanceM: nonNeg.optional(),
  calories: z.number().int().min(1).optional(),
  zone: z.number().int().min(1).max(5).optional(),
  restS: z.number().int().min(0).max(600).optional(),
  note: z.string().max(300).optional(),
  /** Recommender rule that produced the load/rep target, e.g. PROG-DOUBLE-UP. */
  rule: z.string().max(40).optional(),
  /** "Why this load today?": the inputs and adjustments behind the target, one line each. */
  why: z.array(z.string().max(200)).max(8).optional(),
});
export type PrescriptionItem = z.infer<typeof prescriptionItemSchema>;

export const prescriptionSchema = z.object({
  items: z.array(prescriptionItemSchema).max(20).default([]),
  rounds: z.number().int().min(1).max(100).optional(),
  timeCapS: z.number().int().min(1).max(14_400).optional(),
  workS: z.number().int().min(1).optional(),
  restS: z.number().int().min(0).optional(),
  minutes: z.number().int().min(1).max(240).optional(),
});
export type Prescription = z.infer<typeof prescriptionSchema>;

export const blockResultSchema = z.object({
  rounds: z.number().int().min(0).optional(),
  reps: z.number().int().min(0).optional(),
  timeS: z.number().int().min(0).optional(),
  capped: z.boolean().optional(),
  score: z.string().max(60).optional(),
});
export type BlockResult = z.infer<typeof blockResultSchema>;

export const workoutBlockSchema = z.object({
  id: uuid,
  position: z.number().int().min(0),
  kind: z.enum(BLOCK_KINDS),
  title: z.string().max(120).nullable().default(null),
  prescription: prescriptionSchema.nullable().default(null),
  result: blockResultSchema.nullable().default(null),
  notes: z.string().max(2000).nullable().default(null),
  sets: z.array(setLogSchema).max(500),
});
export type WorkoutBlock = z.infer<typeof workoutBlockSchema>;

export const workoutDocumentSchema = z
  .object({
    id: uuid,
    title: z.string().trim().min(1).max(120),
    startedAt: isoDateTime,
    endedAt: isoDateTime.nullable().default(null),
    sessionRpe: z.number().min(0).max(10).nullable().default(null),
    durationS: z.number().int().min(0).max(86_400).nullable().default(null),
    notes: z.string().max(4000).nullable().default(null),
    sessionType: z.enum(SESSION_TYPES).nullable().default(null),
    plannedSessionId: uuid.nullable().default(null),
    version: z.number().int().min(0).default(0),
    blocks: z.array(workoutBlockSchema).max(100),
  })
  .refine((w) => w.blocks.reduce((n, b) => n + b.sets.length, 0) <= 2000, {
    message: 'A workout can hold at most 2000 sets',
  });
export type WorkoutDocument = z.infer<typeof workoutDocumentSchema>;

// ---------------------------------------------------------------- readiness

const scale5 = z.number().int().min(1).max(5);
export const readinessInputSchema = z.object({
  day: localDate,
  sleep: scale5,
  soreness: scale5,
  energy: scale5,
  restingHr: z.number().int().min(25).max(150).nullable().default(null),
  hrvMs: z.number().int().min(1).max(400).nullable().default(null),
  note: z.string().max(1000).nullable().default(null),
});
export type ReadinessInput = z.infer<typeof readinessInputSchema>;

// ---------------------------------------------------------------- settings

export const trainingSettingsSchema = z.object({
  /** Active training path (ADR-0013). Null until the athlete picks one at onboarding. */
  path: z.enum(TRAINING_PATHS).nullable().default(null),
  /** Day the current path became active. */
  pathSince: localDate.nullable().default(null),
  daysPerWeek: z.number().int().min(3).max(6).default(5),
  restDay: z.enum(WEEKDAYS).default('sun'),
  longDay: z.enum(WEEKDAYS).default('sat'),
  emphasis: z.enum(EMPHASES).default('balanced'),
  hyroxFocus: z.boolean().default(false),
  equipment: z.array(z.enum(EQUIPMENT)).default([...EQUIPMENT]),
  sessionMinutes: z.number().int().min(20).max(180).default(60),
  barKg: z.number().min(5).max(30).default(20),
  deloadEvery: z.number().int().min(3).max(8).default(4),
  /** Bodybuilding path: working sets per exercise (Gravl-style: the athlete owns volume). */
  bbSets: z.number().int().min(2).max(5).default(3),
  /** Bodybuilding path: easy Zone 2 sessions a week for heart health (0 turns them off). */
  bbCardio: z.number().int().min(0).max(2).default(2),
  /** Bodybuilding path: how often accessory exercises rotate. */
  variety: z.enum(VARIETY_LEVELS).default('balanced'),
  /** Heaviest dumbbell / kettlebell available (per hand); null = no limit (LOAD-EQUIPMENT-CAP). */
  dumbbellMaxKg: z.number().min(1).max(100).nullable().default(null),
  kettlebellMaxKg: z.number().min(1).max(100).nullable().default(null),
});
export type TrainingSettings = z.infer<typeof trainingSettingsSchema>;

export const userSettingsSchema = z.object({
  timezone: z.string().min(1).max(64).default('UTC'),
  unitSystem: z.enum(['metric', 'imperial']).default('metric'),
  training: trainingSettingsSchema.default(trainingSettingsSchema.parse({})),
});
export type UserSettings = z.infer<typeof userSettingsSchema>;

// ---------------------------------------------------------------- profile and body

export const profileSchema = z.object({
  displayName: z.string().trim().min(1).max(60),
  birthDate: localDate.nullable().default(null),
  /** Metres (SI). */
  heightM: z.number().min(1).max(2.5).nullable().default(null),
  goal: z.string().trim().max(200).nullable().default(null),
  /** Only used to pick population norms (ADR-0012). */
  sexForNorms: z.enum(['female', 'male']).nullable().default(null),
});
export type Profile = z.infer<typeof profileSchema>;

export const weighInInputSchema = z.object({
  day: localDate,
  weightKg: z.number().min(30).max(300),
});
export type WeighInInput = z.infer<typeof weighInInputSchema>;

export const fitnessTestInputSchema = z.object({
  day: localDate,
  kind: z.literal('vo2max'),
  /** mL/kg/min */
  value: z.number().min(10).max(95),
  source: z.enum(['watch', 'lab', 'other']).default('watch'),
});
export type FitnessTestInput = z.infer<typeof fitnessTestInputSchema>;

export const PHOTO_PHASES = ['before', 'after'] as const;
export const PHOTO_POSES = ['front', 'side', 'back'] as const;
export type PhotoPhase = (typeof PHOTO_PHASES)[number];
export type PhotoPose = (typeof PHOTO_POSES)[number];

export const photoMetaSchema = z.object({
  planId: uuid,
  phase: z.enum(PHOTO_PHASES),
  pose: z.enum(PHOTO_POSES),
  takenOn: localDate,
});
export type PhotoMeta = z.infer<typeof photoMetaSchema>;

// ---------------------------------------------------------------- assistant reviews (ADR-0011)

export const REVIEW_CATEGORIES = [
  'weight',
  'reps',
  'time',
  'distance',
  'pace',
  'volume',
  'intensity',
  'frequency',
  'recovery',
  'bodyweight',
  'technique',
  'other',
] as const;
export type ReviewCategory = (typeof REVIEW_CATEGORIES)[number];

export const SUGGESTION_STATUSES = ['pending', 'accepted', 'dismissed', 'done'] as const;
export type SuggestionStatus = (typeof SUGGESTION_STATUSES)[number];

export const reviewTargetSchema = z.object({
  metric: z.string().trim().min(1).max(40),
  from: z.number().nullable().default(null),
  to: z.number(),
  unit: z.string().trim().max(16).default(''),
});
export type ReviewTarget = z.infer<typeof reviewTargetSchema>;

export const reviewSuggestionInputSchema = z.object({
  category: z.enum(REVIEW_CATEGORIES),
  title: z.string().trim().min(1).max(120),
  detail: z.string().trim().max(1000).default(''),
  /** Exercise slug, name or id; resolved by the server. */
  exercise: z.string().trim().min(1).max(100).optional(),
  target: reviewTargetSchema.optional(),
  /** A pending workout or plan draft that accepting this suggestion applies. */
  draftId: uuid.optional(),
});
export type ReviewSuggestionInput = z.infer<typeof reviewSuggestionInputSchema>;

/** The review fields; MCP extends this with dry_run/idempotency_key. Use `reviewInputSchema` to validate. */
export const reviewObjectSchema = z.object({
  periodStart: localDate,
  periodEnd: localDate,
  title: z.string().trim().min(1).max(120),
  summary: z.string().trim().min(1).max(4000),
  highlights: z
    .array(z.object({ kind: z.enum(['win', 'watch']), text: z.string().trim().min(1).max(200) }))
    .max(6)
    .default([]),
  suggestions: z.array(reviewSuggestionInputSchema).min(1).max(8),
  author: z.string().trim().min(1).max(60).default('Assistant'),
});
export const reviewInputSchema = reviewObjectSchema.refine((r) => r.periodStart <= r.periodEnd, {
  message: 'periodStart must not be after periodEnd',
});
export type ReviewInput = z.infer<typeof reviewInputSchema>;

export const suggestionDecisionSchema = z.object({
  status: z.enum(SUGGESTION_STATUSES),
  note: z.string().trim().max(500).nullable().optional(),
});
export type SuggestionDecision = z.infer<typeof suggestionDecisionSchema>;

// ---------------------------------------------------------------- auth

export const loginSchema = z.object({
  username: z.string().trim().min(1).max(64),
  password: z.string().min(1).max(256),
});
