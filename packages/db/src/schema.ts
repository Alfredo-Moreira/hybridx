// Source of truth for storage. Keep docs/architecture/data-model.md in sync.
import { sql } from 'drizzle-orm';
import {
  boolean,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import type {
  BlockResult,
  Fatigue,
  Prescription,
  ReviewTarget,
  UserSettings,
} from '@hybridx/shared';

const tstz = (name: string) => timestamp(name, { withTimezone: true, mode: 'string' });
const created = () => tstz('created_at').notNull().defaultNow();

export const users = pgTable('user', {
  id: uuid('id').primaryKey(),
  username: text('username').notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  createdAt: created(),
});

export const sessions = pgTable(
  'session',
  {
    /** SHA-256 (hex) of the cookie token; the token itself is never stored. */
    id: text('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: tstz('expires_at').notNull(),
    createdAt: created(),
  },
  (t) => [index('session_user_idx').on(t.userId)],
);

export const userSettings = pgTable('user_settings', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  settings: jsonb('settings').$type<UserSettings>().notNull(),
  updatedAt: tstz('updated_at').notNull().defaultNow(),
});

export const exercises = pgTable(
  'exercise',
  {
    id: uuid('id').primaryKey(),
    slug: text('slug').notNull().unique(),
    name: text('name').notNull(),
    modality: text('modality').notNull(),
    movementPattern: text('movement_pattern').notNull(),
    trackingType: text('tracking_type').notNull(),
    equipment: text('equipment')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    primaryMuscles: text('primary_muscles')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    secondaryMuscles: text('secondary_muscles')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    level: text('level').notNull().default('intermediate'),
    mechanic: text('mechanic'),
    impact: text('impact').notNull().default('low'),
    fatigue: jsonb('fatigue').$type<Fatigue>().notNull(),
    defaultRestS: integer('default_rest_s').notNull().default(90),
    instructions: text('instructions')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    source: text('source').notNull(),
    status: text('status').notNull().default('active'),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: created(),
    updatedAt: tstz('updated_at').notNull().defaultNow(),
  },
  (t) => [
    index('exercise_name_trgm_idx').using('gin', sql`${t.name} gin_trgm_ops`),
    index('exercise_pattern_idx').on(t.movementPattern),
  ],
);

export const plans = pgTable('plan', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  startDate: date('start_date', { mode: 'string' }).notNull(),
  weeks: integer('weeks').notNull(),
  deloadEvery: integer('deload_every').notNull().default(4),
  status: text('status').notNull().default('active'),
  source: text('source').notNull().default('rules'),
  meta: jsonb('meta').$type<Record<string, unknown>>().notNull().default({}),
  createdAt: created(),
});

export const plannedSessions = pgTable(
  'planned_session',
  {
    id: uuid('id').primaryKey(),
    planId: uuid('plan_id')
      .notNull()
      .references(() => plans.id, { onDelete: 'cascade' }),
    day: date('day', { mode: 'string' }).notNull(),
    sessionType: text('session_type').notNull(),
    title: text('title').notNull(),
    blocks: jsonb('blocks')
      .$type<Array<{ kind: string; title: string; role: string; prescription: Prescription }>>()
      .notNull()
      .default([]),
    rules: text('rules')
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
  },
  (t) => [uniqueIndex('planned_session_plan_day_idx').on(t.planId, t.day)],
);

export const workouts = pgTable(
  'workout',
  {
    /** UUIDv7 generated on the client, so offline retries are idempotent. */
    id: uuid('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    title: text('title').notNull(),
    startedAt: tstz('started_at').notNull(),
    endedAt: tstz('ended_at'),
    sessionRpe: doublePrecision('session_rpe'),
    durationS: integer('duration_s'),
    notes: text('notes'),
    sessionType: text('session_type'),
    plannedSessionId: uuid('planned_session_id').references(() => plannedSessions.id, {
      onDelete: 'set null',
    }),
    source: text('source').notNull().default('app'),
    version: integer('version').notNull().default(0),
    createdAt: created(),
    updatedAt: tstz('updated_at').notNull().defaultNow(),
  },
  (t) => [index('workout_user_started_idx').on(t.userId, t.startedAt.desc())],
);

export const workoutBlocks = pgTable(
  'workout_block',
  {
    id: uuid('id').primaryKey(),
    workoutId: uuid('workout_id')
      .notNull()
      .references(() => workouts.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    kind: text('kind').notNull(),
    title: text('title'),
    prescription: jsonb('prescription').$type<Prescription | null>(),
    result: jsonb('result').$type<BlockResult | null>(),
    notes: text('notes'),
  },
  (t) => [index('workout_block_workout_idx').on(t.workoutId)],
);

export const setLogs = pgTable(
  'set_log',
  {
    id: uuid('id').primaryKey(),
    blockId: uuid('block_id')
      .notNull()
      .references(() => workoutBlocks.id, { onDelete: 'cascade' }),
    exerciseId: uuid('exercise_id')
      .notNull()
      .references(() => exercises.id),
    position: integer('position').notNull(),
    round: integer('round'),
    setType: text('set_type').notNull().default('working'),
    weightKg: doublePrecision('weight_kg'),
    reps: integer('reps'),
    distanceM: doublePrecision('distance_m'),
    durationS: integer('duration_s'),
    calories: integer('calories'),
    rpe: doublePrecision('rpe'),
    rir: integer('rir'),
    avgHr: integer('avg_hr'),
    completed: boolean('completed').notNull().default(true),
    completedAt: tstz('completed_at'),
  },
  (t) => [
    index('set_log_exercise_completed_idx').on(t.exerciseId, t.completedAt),
    index('set_log_block_idx').on(t.blockId),
  ],
);

export const readinessEntries = pgTable(
  'readiness_entry',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    day: date('day', { mode: 'string' }).notNull(),
    sleep: integer('sleep').notNull(),
    soreness: integer('soreness').notNull(),
    energy: integer('energy').notNull(),
    restingHr: integer('resting_hr'),
    hrvMs: integer('hrv_ms'),
    score: integer('score').notNull(),
    note: text('note'),
    createdAt: created(),
  },
  (t) => [uniqueIndex('readiness_user_day_idx').on(t.userId, t.day)],
);

export const profiles = pgTable('profile', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  displayName: text('display_name').notNull(),
  birthDate: date('birth_date', { mode: 'string' }),
  heightM: doublePrecision('height_m'),
  goal: text('goal'),
  sexForNorms: text('sex_for_norms'),
  createdAt: created(),
  updatedAt: tstz('updated_at').notNull().defaultNow(),
});

export const weighIns = pgTable(
  'weigh_in',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    day: date('day', { mode: 'string' }).notNull(),
    weightKg: doublePrecision('weight_kg').notNull(),
    source: text('source').notNull().default('app'),
    createdAt: created(),
  },
  (t) => [uniqueIndex('weigh_in_user_day_idx').on(t.userId, t.day)],
);

export const fitnessTests = pgTable(
  'fitness_test',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    day: date('day', { mode: 'string' }).notNull(),
    kind: text('kind').notNull(),
    value: doublePrecision('value').notNull(),
    source: text('source').notNull(),
    createdAt: created(),
  },
  (t) => [uniqueIndex('fitness_test_user_kind_day_idx').on(t.userId, t.kind, t.day)],
);

export const progressPhotos = pgTable(
  'progress_photo',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    planId: uuid('plan_id').references(() => plans.id, { onDelete: 'set null' }),
    phase: text('phase').notNull(),
    pose: text('pose').notNull(),
    takenOn: date('taken_on', { mode: 'string' }).notNull(),
    storageKey: text('storage_key').notNull(),
    bytes: integer('bytes').notNull(),
    width: integer('width').notNull(),
    height: integer('height').notNull(),
    createdAt: created(),
  },
  (t) => [uniqueIndex('progress_photo_slot_idx').on(t.planId, t.phase, t.pose)],
);

export const drafts = pgTable(
  'draft',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    payload: jsonb('payload').$type<unknown>().notNull(),
    rationale: text('rationale'),
    warnings: jsonb('warnings')
      .$type<Array<{ id: string; message: string }>>()
      .notNull()
      .default([]),
    status: text('status').notNull().default('pending'),
    source: text('source').notNull().default('assistant'),
    createdAt: created(),
    decidedAt: tstz('decided_at'),
  },
  (t) => [index('draft_user_status_idx').on(t.userId, t.status)],
);

export const personalRecords = pgTable(
  'personal_record',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    exerciseId: uuid('exercise_id')
      .notNull()
      .references(() => exercises.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull(),
    value: doublePrecision('value').notNull(),
    setId: uuid('set_id').references(() => setLogs.id, { onDelete: 'set null' }),
    workoutId: uuid('workout_id').references(() => workouts.id, { onDelete: 'cascade' }),
    achievedAt: tstz('achieved_at').notNull(),
  },
  (t) => [index('pr_user_exercise_idx').on(t.userId, t.exerciseId)],
);

export const idempotencyKeys = pgTable('idempotency_key', {
  key: text('key').primaryKey(),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  tool: text('tool').notNull(),
  response: jsonb('response').$type<unknown>().notNull(),
  createdAt: created(),
});

export const dayNotes = pgTable('day_note', {
  id: uuid('id').primaryKey(),
  userId: uuid('user_id')
    .notNull()
    .references(() => users.id, { onDelete: 'cascade' }),
  day: date('day', { mode: 'string' }).notNull(),
  note: text('note').notNull(),
  source: text('source').notNull().default('app'),
  createdAt: created(),
});

// Assistant reviews (ADR-0011)
export const reviews = pgTable(
  'review',
  {
    id: uuid('id').primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    periodStart: date('period_start', { mode: 'string' }).notNull(),
    periodEnd: date('period_end', { mode: 'string' }).notNull(),
    title: text('title').notNull(),
    summary: text('summary').notNull(),
    highlights: jsonb('highlights')
      .$type<Array<{ kind: 'win' | 'watch'; text: string }>>()
      .notNull()
      .default([]),
    author: text('author').notNull(),
    createdAt: created(),
    readAt: tstz('read_at'),
  },
  (t) => [index('review_user_created_idx').on(t.userId, t.createdAt)],
);

export const reviewSuggestions = pgTable(
  'review_suggestion',
  {
    id: uuid('id').primaryKey(),
    reviewId: uuid('review_id')
      .notNull()
      .references(() => reviews.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    category: text('category').notNull(),
    title: text('title').notNull(),
    detail: text('detail').notNull().default(''),
    exerciseId: uuid('exercise_id').references(() => exercises.id, { onDelete: 'set null' }),
    target: jsonb('target').$type<ReviewTarget>(),
    draftId: uuid('draft_id').references(() => drafts.id, { onDelete: 'set null' }),
    status: text('status').notNull().default('pending'),
    athleteNote: text('athlete_note'),
    decidedAt: tstz('decided_at'),
  },
  (t) => [index('review_suggestion_review_idx').on(t.reviewId)],
);
