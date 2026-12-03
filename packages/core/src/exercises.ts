import { exercises } from '@hybridx/db';
import type { ExerciseInfo } from '@hybridx/domain';
import { exerciseInputSchema } from '@hybridx/shared';
import type {
  Exercise,
  ExerciseInput,
  ExerciseSource,
  ExerciseStatus,
  Fatigue,
} from '@hybridx/shared';
import { and, asc, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import type { SQL } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import { AppError } from './context.ts';
import type { Ctx } from './context.ts';

type Row = typeof exercises.$inferSelect;

export function toExercise(r: Row): Exercise {
  return {
    id: r.id,
    slug: r.slug,
    name: r.name,
    modality: r.modality as Exercise['modality'],
    movementPattern: r.movementPattern as Exercise['movementPattern'],
    trackingType: r.trackingType as Exercise['trackingType'],
    equipment: r.equipment as Exercise['equipment'],
    primaryMuscles: r.primaryMuscles,
    secondaryMuscles: r.secondaryMuscles,
    level: r.level as Exercise['level'],
    mechanic: r.mechanic as Exercise['mechanic'],
    impact: r.impact as Exercise['impact'],
    fatigue: r.fatigue,
    defaultRestS: r.defaultRestS,
    instructions: r.instructions,
    source: r.source as ExerciseSource,
    status: r.status as ExerciseStatus,
  };
}

export function toExerciseInfo(e: Exercise): ExerciseInfo {
  return {
    id: e.id,
    slug: e.slug,
    name: e.name,
    modality: e.modality,
    movementPattern: e.movementPattern,
    trackingType: e.trackingType,
    equipment: e.equipment,
    primaryMuscles: e.primaryMuscles,
    secondaryMuscles: e.secondaryMuscles,
    mechanic: e.mechanic,
    fatigue: e.fatigue,
    defaultRestS: e.defaultRestS,
    status: e.status,
  };
}

export interface ExerciseQuery {
  ids?: string[];
  query?: string;
  pattern?: string;
  modality?: string;
  equipment?: string;
  status?: ExerciseStatus | 'any';
  limit?: number;
  offset?: number;
}

export async function searchExercises(ctx: Ctx, q: ExerciseQuery = {}): Promise<Exercise[]> {
  const where: SQL[] = [];
  if (q.ids?.length) where.push(inArray(exercises.id, q.ids));
  else if (q.status !== 'any') where.push(eq(exercises.status, q.status ?? 'active'));
  if (q.pattern) where.push(eq(exercises.movementPattern, q.pattern));
  if (q.modality) where.push(eq(exercises.modality, q.modality));
  if (q.equipment) where.push(sql`${q.equipment} = ANY(${exercises.equipment})`);
  const term = q.query?.trim();
  if (term) {
    where.push(
      or(
        ilike(exercises.name, `%${term.replace(/[%_]/g, '')}%`),
        sql`${exercises.name} % ${term}`,
      )!,
    );
  }
  const order = term
    ? [sql`similarity(${exercises.name}, ${term}) DESC`, asc(exercises.name)]
    : [asc(exercises.name)];
  const rows = await ctx.db
    .select()
    .from(exercises)
    .where(where.length ? and(...where) : undefined)
    .orderBy(...order)
    .limit(Math.min(q.limit ?? 50, 200))
    .offset(q.offset ?? 0);
  return rows.map(toExercise);
}

/** Every active exercise, as the recommender sees it. ~900 rows; cheap enough per request. */
export async function catalog(ctx: Pick<Ctx, 'db'>): Promise<ExerciseInfo[]> {
  const rows = await ctx.db.select().from(exercises).where(eq(exercises.status, 'active'));
  return rows.map((r) => toExerciseInfo(toExercise(r)));
}

export async function exercisesById(
  ctx: Pick<Ctx, 'db'>,
  ids: readonly string[],
): Promise<Map<string, ExerciseInfo>> {
  if (!ids.length) return new Map();
  const rows = await ctx.db
    .select()
    .from(exercises)
    .where(inArray(exercises.id, [...new Set(ids)]));
  return new Map(rows.map((r) => [r.id, toExerciseInfo(toExercise(r))]));
}

/** Find by id, slug or (case-insensitive) exact name. */
export async function findExercise(ctx: Ctx, ref: string): Promise<Exercise | null> {
  const isUuid = /^[0-9a-f-]{36}$/i.test(ref);
  const [row] = await ctx.db
    .select()
    .from(exercises)
    .where(
      isUuid
        ? eq(exercises.id, ref)
        : or(eq(exercises.slug, ref), sql`lower(${exercises.name}) = lower(${ref})`),
    )
    .limit(1);
  return row ? toExercise(row) : null;
}

const LOWER = new Set(['squat', 'hinge', 'lunge']);

/** Fatigue profile for user-created exercises, from pattern and modality. */
export function defaultFatigue(
  input: Pick<ExerciseInput, 'movementPattern' | 'modality' | 'mechanic'>,
): Fatigue {
  const c = input.mechanic === 'isolation' ? 0.4 : 0.9;
  if (input.modality === 'cardio') return { legs: 0.6, upper_push: 0, upper_pull: 0, aerobic: 1 };
  return {
    legs: LOWER.has(input.movementPattern) ? c : 0,
    upper_push: input.movementPattern.startsWith('push') ? c : 0,
    upper_pull: input.movementPattern.startsWith('pull') ? c : 0,
    aerobic: input.modality === 'conditioning' ? 0.6 : 0.1,
  };
}

function slugify(name: string): string {
  return name
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

export async function createExercise(
  ctx: Ctx,
  raw: unknown,
  source: Extract<ExerciseSource, 'user' | 'assistant'>,
): Promise<Exercise> {
  const input = exerciseInputSchema.parse(raw);
  let slug = slugify(input.name);
  const clash = await ctx.db
    .select({ id: exercises.id })
    .from(exercises)
    .where(eq(exercises.slug, slug));
  if (clash.length) slug = `${slug}-${uuidv7().slice(-6)}`;
  const [row] = await ctx.db
    .insert(exercises)
    .values({
      ...input,
      id: uuidv7(),
      slug,
      fatigue: input.fatigue ?? defaultFatigue(input),
      defaultRestS: input.defaultRestS ?? (input.mechanic === 'isolation' ? 75 : 120),
      source,
      // Assistant-created exercises wait for review (docs/architecture/mcp.md).
      status: source === 'assistant' ? 'review' : 'active',
      createdBy: ctx.userId,
    })
    .returning();
  return toExercise(row!);
}

export async function updateExercise(ctx: Ctx, id: string, raw: unknown): Promise<Exercise> {
  const patch = exerciseInputSchema.partial().parse(raw);
  const [row] = await ctx.db
    .update(exercises)
    .set({ ...patch, updatedAt: new Date().toISOString() })
    .where(eq(exercises.id, id))
    .returning();
  if (!row) throw new AppError('not_found', 'Exercise not found');
  return toExercise(row);
}

export async function setExerciseStatus(
  ctx: Ctx,
  id: string,
  status: ExerciseStatus,
): Promise<Exercise> {
  const [row] = await ctx.db
    .update(exercises)
    .set({ status, updatedAt: new Date().toISOString() })
    .where(eq(exercises.id, id))
    .returning();
  if (!row) throw new AppError('not_found', 'Exercise not found');
  return toExercise(row);
}
