import { plans, userSettings, users } from '@hybridx/db';
import type { Db } from '@hybridx/db';
import { toLocalDate } from '@hybridx/domain';
import { userSettingsSchema } from '@hybridx/shared';
import type { TrainingPath, UserSettings } from '@hybridx/shared';
import { and, eq } from 'drizzle-orm';
import type { Ctx } from './context.ts';

export async function getSettings(ctx: Ctx): Promise<UserSettings> {
  const [row] = await ctx.db.select().from(userSettings).where(eq(userSettings.userId, ctx.userId));
  return userSettingsSchema.parse(row?.settings ?? {});
}

export async function updateSettings(
  ctx: Ctx,
  patch: Partial<UserSettings>,
): Promise<UserSettings> {
  const current = await getSettings(ctx);
  const next = userSettingsSchema.parse({
    ...current,
    ...patch,
    training: { ...current.training, ...(patch.training ?? {}) },
  });
  const switched = next.training.path !== current.training.path;
  if (switched) next.training.pathSince = toLocalDate(new Date(), next.timezone);
  await ctx.db.transaction(async (tx) => {
    await tx
      .insert(userSettings)
      .values({ userId: ctx.userId, settings: next })
      .onConflictDoUpdate({
        target: userSettings.userId,
        set: { settings: next, updatedAt: new Date().toISOString() },
      });
    // ADR-0013: one path at a time. A plan built for the other path stops being active; the
    // log is untouched.
    if (switched && current.training.path != null) {
      await tx
        .update(plans)
        .set({ status: 'archived' })
        .where(and(eq(plans.userId, ctx.userId), eq(plans.status, 'active')));
    }
  });
  return next;
}

/** Choose or switch the training path (ADR-0013). Archives a plan from the other path. */
export async function setTrainingPath(ctx: Ctx, path: TrainingPath): Promise<UserSettings> {
  const current = await getSettings(ctx);
  return updateSettings(ctx, { training: { ...current.training, path } });
}

/** The path the recommender follows: the chosen one, or hybrid before onboarding. */
export function effectivePath(s: UserSettings): TrainingPath {
  return s.training.path ?? 'hybrid';
}

export async function findUserByUsername(db: Db, username: string) {
  const [row] = await db.select().from(users).where(eq(users.username, username));
  return row ?? null;
}

/** The owner account (ADR-0005): the only row in `users`. Null when there are none or several. */
export async function findOwner(db: Db) {
  const rows = await db.select().from(users).limit(2);
  return rows.length === 1 ? rows[0]! : null;
}
