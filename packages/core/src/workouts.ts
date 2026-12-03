// docs/product/features/logging.md and ADR-0008 (document + outbox, last write wins by version)
import { exercises, personalRecords, setLogs, workoutBlocks, workouts } from '@hybridx/db';
import { bestRecords, newRecords, summarizeWorkout, toLocalDate } from '@hybridx/domain';
import type { Exposure, PrRecord, PrSet, WorkoutSummary } from '@hybridx/domain';
import { workoutDocumentSchema } from '@hybridx/shared';
import type { SetLog, TrackingType, WorkoutBlock, WorkoutDocument } from '@hybridx/shared';
import { and, asc, desc, eq, gte, inArray, lt, lte, ne } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import { AppError } from './context.ts';
import type { Ctx } from './context.ts';
import { exercisesById } from './exercises.ts';
import { getSettings } from './settings.ts';

type WorkoutRow = typeof workouts.$inferSelect;

async function assemble(ctx: Ctx, rows: WorkoutRow[]): Promise<WorkoutDocument[]> {
  if (!rows.length) return [];
  const blocks = await ctx.db
    .select()
    .from(workoutBlocks)
    .where(
      inArray(
        workoutBlocks.workoutId,
        rows.map((r) => r.id),
      ),
    )
    .orderBy(asc(workoutBlocks.position));
  const sets = blocks.length
    ? await ctx.db
        .select()
        .from(setLogs)
        .where(
          inArray(
            setLogs.blockId,
            blocks.map((b) => b.id),
          ),
        )
        .orderBy(asc(setLogs.position))
    : [];
  const setsByBlock = new Map<string, SetLog[]>();
  for (const s of sets) {
    const list = setsByBlock.get(s.blockId) ?? [];
    list.push({
      id: s.id,
      exerciseId: s.exerciseId,
      position: s.position,
      round: s.round,
      setType: s.setType as SetLog['setType'],
      weightKg: s.weightKg,
      reps: s.reps,
      distanceM: s.distanceM,
      durationS: s.durationS,
      calories: s.calories,
      rpe: s.rpe,
      rir: s.rir,
      avgHr: s.avgHr,
      completed: s.completed,
      completedAt: s.completedAt ? new Date(s.completedAt).toISOString() : null,
    });
    setsByBlock.set(s.blockId, list);
  }
  const blocksByWorkout = new Map<string, WorkoutBlock[]>();
  for (const b of blocks) {
    const list = blocksByWorkout.get(b.workoutId) ?? [];
    list.push({
      id: b.id,
      position: b.position,
      kind: b.kind as WorkoutBlock['kind'],
      title: b.title,
      prescription: b.prescription,
      result: b.result,
      notes: b.notes,
      sets: setsByBlock.get(b.id) ?? [],
    });
    blocksByWorkout.set(b.workoutId, list);
  }
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    startedAt: new Date(r.startedAt).toISOString(),
    endedAt: r.endedAt ? new Date(r.endedAt).toISOString() : null,
    sessionRpe: r.sessionRpe,
    durationS: r.durationS,
    notes: r.notes,
    sessionType: r.sessionType as WorkoutDocument['sessionType'],
    plannedSessionId: r.plannedSessionId,
    version: r.version,
    blocks: blocksByWorkout.get(r.id) ?? [],
  }));
}

export async function getWorkout(ctx: Ctx, id: string): Promise<WorkoutDocument> {
  const rows = await ctx.db
    .select()
    .from(workouts)
    .where(and(eq(workouts.id, id), eq(workouts.userId, ctx.userId)));
  const [doc] = await assemble(ctx, rows);
  if (!doc) throw new AppError('not_found', 'Workout not found');
  return doc;
}

export interface WorkoutRange {
  from?: string;
  to?: string;
  limit?: number;
}

export async function listWorkouts(ctx: Ctx, range: WorkoutRange = {}): Promise<WorkoutDocument[]> {
  const where = [eq(workouts.userId, ctx.userId)];
  if (range.from) where.push(gte(workouts.startedAt, range.from));
  if (range.to) where.push(lte(workouts.startedAt, range.to));
  const rows = await ctx.db
    .select()
    .from(workouts)
    .where(and(...where))
    .orderBy(desc(workouts.startedAt))
    .limit(Math.min(range.limit ?? 50, 500));
  return assemble(ctx, rows);
}

/** Workouts since `from` reduced to summaries (for load, balance and the recommender). */
export async function workoutSummaries(ctx: Ctx, from: string): Promise<WorkoutSummary[]> {
  const [settings, docs] = await Promise.all([
    getSettings(ctx),
    listWorkouts(ctx, { from, limit: 500 }),
  ]);
  const exMap = await exercisesById(
    ctx,
    docs.flatMap((d) => d.blocks.flatMap((b) => b.sets.map((s) => s.exerciseId))),
  );
  return docs.map((d) => summarizeWorkout(d, exMap, settings.timezone));
}

export interface SaveResult {
  workout: WorkoutDocument;
  records: PrRecord[];
}

/**
 * Create or replace a whole workout (idempotent by id). The client's `version` must be at least
 * the stored one; otherwise 409 with the server copy so the client can keep the newer data.
 */
export async function saveWorkout(
  ctx: Ctx,
  raw: unknown,
  source: 'app' | 'assistant' = 'app',
): Promise<SaveResult> {
  const doc = workoutDocumentSchema.parse(raw);
  const exIds = [...new Set(doc.blocks.flatMap((b) => b.sets.map((s) => s.exerciseId)))];
  const known = await exercisesById(ctx, exIds);
  const unknown = exIds.filter((id) => !known.has(id));
  if (unknown.length) throw new AppError('invalid', `Unknown exercise ids: ${unknown.join(', ')}`);

  await ctx.db.transaction(async (tx) => {
    const [existing] = await tx
      .select()
      .from(workouts)
      .where(eq(workouts.id, doc.id))
      .for('update');
    if (existing && existing.userId !== ctx.userId)
      throw new AppError('not_found', 'Workout not found');
    if (existing && existing.version > doc.version) {
      throw new AppError('conflict', 'A newer copy of this workout exists', {
        serverVersion: existing.version,
      });
    }
    const values = {
      title: doc.title,
      startedAt: doc.startedAt,
      endedAt: doc.endedAt,
      sessionRpe: doc.sessionRpe,
      durationS: doc.durationS,
      notes: doc.notes,
      sessionType: doc.sessionType,
      plannedSessionId: doc.plannedSessionId,
      version: (existing?.version ?? doc.version) + 1,
      updatedAt: new Date().toISOString(),
    };
    if (existing) {
      await tx.update(workouts).set(values).where(eq(workouts.id, doc.id));
      await tx.delete(workoutBlocks).where(eq(workoutBlocks.workoutId, doc.id));
    } else {
      await tx.insert(workouts).values({ ...values, id: doc.id, userId: ctx.userId, source });
    }
    if (doc.blocks.length) {
      await tx.insert(workoutBlocks).values(
        doc.blocks.map((b, i) => ({
          id: b.id,
          workoutId: doc.id,
          position: i,
          kind: b.kind,
          title: b.title,
          prescription: b.prescription,
          result: b.result,
          notes: b.notes,
        })),
      );
      const sets = doc.blocks.flatMap((b) =>
        b.sets.map((s, i) => ({ ...s, blockId: b.id, position: i })),
      );
      if (sets.length) await tx.insert(setLogs).values(sets);
    }
  });

  const workout = await getWorkout(ctx, doc.id);
  const records = workout.endedAt ? await refreshRecords(ctx, workout) : [];
  return { workout, records };
}

export async function deleteWorkout(ctx: Ctx, id: string): Promise<void> {
  const res = await ctx.db
    .delete(workouts)
    .where(and(eq(workouts.id, id), eq(workouts.userId, ctx.userId)))
    .returning({ id: workouts.id });
  if (!res.length) throw new AppError('not_found', 'Workout not found');
}

interface PrSetRow extends PrSet {
  workoutId: string;
}

async function prSets(
  ctx: Ctx,
  exerciseIds: string[],
  where: 'other' | 'this',
  workoutId: string,
): Promise<PrSetRow[]> {
  if (!exerciseIds.length) return [];
  const rows = await ctx.db
    .select({
      setId: setLogs.id,
      exerciseId: setLogs.exerciseId,
      trackingType: exercises.trackingType,
      setType: setLogs.setType,
      weightKg: setLogs.weightKg,
      reps: setLogs.reps,
      distanceM: setLogs.distanceM,
      durationS: setLogs.durationS,
      rir: setLogs.rir,
      completed: setLogs.completed,
      at: workouts.startedAt,
      workoutId: workouts.id,
    })
    .from(setLogs)
    .innerJoin(workoutBlocks, eq(setLogs.blockId, workoutBlocks.id))
    .innerJoin(workouts, eq(workoutBlocks.workoutId, workouts.id))
    .innerJoin(exercises, eq(setLogs.exerciseId, exercises.id))
    .where(
      and(
        eq(workouts.userId, ctx.userId),
        inArray(setLogs.exerciseId, exerciseIds),
        where === 'this' ? eq(workouts.id, workoutId) : ne(workouts.id, workoutId),
      ),
    );
  return rows
    .filter((r) => r.completed)
    .map((r) => ({
      ...r,
      trackingType: r.trackingType as TrackingType,
      at: new Date(r.at).toISOString(),
    }));
}

/** Recompute the PRs this workout set (vs every other workout) and store them. */
async function refreshRecords(ctx: Ctx, w: WorkoutDocument): Promise<PrRecord[]> {
  const exIds = [...new Set(w.blocks.flatMap((b) => b.sets.map((s) => s.exerciseId)))];
  const [others, mine] = await Promise.all([
    prSets(ctx, exIds, 'other', w.id),
    prSets(ctx, exIds, 'this', w.id),
  ]);
  // Only workouts before this one count as "previous": editing an old workout can't steal a later PR.
  const before = bestRecords(others.filter((s) => s.at <= w.startedAt));
  const records = newRecords(before, mine);
  await ctx.db.transaction(async (tx) => {
    await tx.delete(personalRecords).where(eq(personalRecords.workoutId, w.id));
    if (records.length) {
      await tx.insert(personalRecords).values(
        records.map((r) => ({
          id: uuidv7(),
          userId: ctx.userId,
          exerciseId: r.exerciseId,
          kind: r.kind,
          value: r.value,
          setId: r.setId,
          workoutId: w.id,
          achievedAt: r.at,
        })),
      );
    }
  });
  return records;
}

/** Current best per exercise and kind (the PR board). */
export async function currentRecords(ctx: Ctx, exerciseId?: string) {
  const rows = await ctx.db
    .select({
      exerciseId: personalRecords.exerciseId,
      exerciseName: exercises.name,
      kind: personalRecords.kind,
      value: personalRecords.value,
      achievedAt: personalRecords.achievedAt,
      workoutId: personalRecords.workoutId,
    })
    .from(personalRecords)
    .innerJoin(exercises, eq(personalRecords.exerciseId, exercises.id))
    .where(
      and(
        eq(personalRecords.userId, ctx.userId),
        exerciseId ? eq(personalRecords.exerciseId, exerciseId) : undefined,
      ),
    )
    .orderBy(desc(personalRecords.achievedAt));
  const best = new Map<string, (typeof rows)[number]>();
  for (const r of rows) {
    const key = `${r.exerciseId}:${r.kind}`;
    const cur = best.get(key);
    const lower = r.kind.startsWith('time_');
    if (!cur || (lower ? r.value < cur.value : r.value > cur.value)) best.set(key, r);
  }
  return [...best.values()];
}

/**
 * Past exposures per exercise (newest first): the sets from each of the last `limit` workouts
 * that included it. Feeds progression and the PREVIOUS column.
 */
export async function exposures(
  ctx: Ctx,
  exerciseIds: readonly string[],
  opts: { limit?: number; before?: string; excludeWorkoutId?: string } = {},
): Promise<Record<string, Exposure[]>> {
  if (!exerciseIds.length) return {};
  const settings = await getSettings(ctx);
  const rows = await ctx.db
    .select({
      exerciseId: setLogs.exerciseId,
      workoutId: workouts.id,
      startedAt: workouts.startedAt,
      position: setLogs.position,
      setType: setLogs.setType,
      weightKg: setLogs.weightKg,
      reps: setLogs.reps,
      distanceM: setLogs.distanceM,
      durationS: setLogs.durationS,
      rir: setLogs.rir,
      rpe: setLogs.rpe,
      completed: setLogs.completed,
    })
    .from(setLogs)
    .innerJoin(workoutBlocks, eq(setLogs.blockId, workoutBlocks.id))
    .innerJoin(workouts, eq(workoutBlocks.workoutId, workouts.id))
    .where(
      and(
        eq(workouts.userId, ctx.userId),
        inArray(setLogs.exerciseId, [...exerciseIds]),
        opts.before ? lt(workouts.startedAt, opts.before) : undefined,
        opts.excludeWorkoutId ? ne(workouts.id, opts.excludeWorkoutId) : undefined,
      ),
    )
    .orderBy(desc(workouts.startedAt), asc(workoutBlocks.position), asc(setLogs.position))
    .limit(2000);
  const limit = opts.limit ?? 3;
  const out: Record<string, Exposure[]> = {};
  const seen = new Map<string, string[]>();
  for (const r of rows) {
    if (!r.completed) continue;
    const ws = seen.get(r.exerciseId) ?? [];
    if (!ws.includes(r.workoutId)) {
      if (ws.length >= limit) continue;
      ws.push(r.workoutId);
      seen.set(r.exerciseId, ws);
      (out[r.exerciseId] ??= []).push({
        day: toLocalDate(new Date(r.startedAt), settings.timezone),
        sets: [],
      });
    }
    out[r.exerciseId]![ws.indexOf(r.workoutId)]!.sets.push({
      setType: r.setType as SetLog['setType'],
      weightKg: r.weightKg,
      reps: r.reps,
      rir: r.rir,
      rpe: r.rpe,
      distanceM: r.distanceM,
      durationS: r.durationS,
    });
  }
  return out;
}
