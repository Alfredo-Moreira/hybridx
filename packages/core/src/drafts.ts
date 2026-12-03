// Assistant proposals wait here until the athlete accepts them (docs/architecture/mcp.md).
import { drafts, idempotencyKeys } from '@hybridx/db';
import type { FiredRule } from '@hybridx/domain';
import { and, desc, eq } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import { z } from 'zod';
import { AppError } from './context.ts';
import type { Ctx } from './context.ts';
import { setExerciseStatus } from './exercises.ts';
import { activatePlan, setPlannedDay } from './recommend.ts';
import type { PlanInput, PlannedDayInput } from './recommend.ts';

export type DraftKind = 'plan' | 'workout';

export async function createDraft(
  ctx: Ctx,
  kind: DraftKind,
  payload: unknown,
  rationale: string | null,
  warnings: FiredRule[] = [],
) {
  const [row] = await ctx.db
    .insert(drafts)
    .values({ id: uuidv7(), userId: ctx.userId, kind, payload, rationale, warnings })
    .returning();
  return row!;
}

export async function listDrafts(
  ctx: Ctx,
  status: 'pending' | 'accepted' | 'rejected' = 'pending',
) {
  return ctx.db
    .select()
    .from(drafts)
    .where(and(eq(drafts.userId, ctx.userId), eq(drafts.status, status)))
    .orderBy(desc(drafts.createdAt));
}

async function pending(ctx: Ctx, id: string) {
  const [d] = await ctx.db
    .select()
    .from(drafts)
    .where(and(eq(drafts.id, id), eq(drafts.userId, ctx.userId)));
  if (!d) throw new AppError('not_found', 'Draft not found');
  if (d.status !== 'pending') throw new AppError('conflict', `Draft already ${d.status}`);
  return d;
}

/** Accepting a plan makes it the active plan; accepting a workout puts it on the plan for its day. */
export async function acceptDraft(ctx: Ctx, id: string) {
  const d = await pending(ctx, id);
  let result: unknown;
  if (d.kind === 'plan')
    result = await activatePlan(ctx, { ...(d.payload as PlanInput), source: 'assistant' });
  else if (d.kind === 'workout') result = await setPlannedDay(ctx, d.payload as PlannedDayInput);
  else throw new AppError('invalid', `Unknown draft kind ${d.kind}`);
  await ctx.db
    .update(drafts)
    .set({ status: 'accepted', decidedAt: new Date().toISOString() })
    .where(eq(drafts.id, id));
  return result;
}

export async function rejectDraft(ctx: Ctx, id: string) {
  await pending(ctx, id);
  await ctx.db
    .update(drafts)
    .set({ status: 'rejected', decidedAt: new Date().toISOString() })
    .where(eq(drafts.id, id));
}

export const acceptExercise = (ctx: Ctx, id: string) => setExerciseStatus(ctx, id, 'active');
export const rejectExercise = (ctx: Ctx, id: string) => setExerciseStatus(ctx, id, 'archived');

export const idempotencyKeySchema = z.string().min(8).max(128);

/**
 * Run `fn` once per (user, key): a repeat call returns the stored response instead of writing
 * again. Keys are scoped per user and tool.
 */
export async function withIdempotency<T>(
  ctx: Ctx,
  key: string,
  tool: string,
  fn: () => Promise<T>,
): Promise<T> {
  const scoped = `${ctx.userId}:${tool}:${key}`;
  const [hit] = await ctx.db.select().from(idempotencyKeys).where(eq(idempotencyKeys.key, scoped));
  if (hit) return hit.response as T;
  const response = await fn();
  await ctx.db
    .insert(idempotencyKeys)
    .values({ key: scoped, userId: ctx.userId, tool, response: response as unknown })
    .onConflictDoNothing();
  return response;
}
