import { userSettings, users } from '@hybridx/db';
import type { Db } from '@hybridx/db';
import { userSettingsSchema } from '@hybridx/shared';
import type { UserSettings } from '@hybridx/shared';
import { eq } from 'drizzle-orm';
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
  await ctx.db
    .insert(userSettings)
    .values({ userId: ctx.userId, settings: next })
    .onConflictDoUpdate({
      target: userSettings.userId,
      set: { settings: next, updatedAt: new Date().toISOString() },
    });
  return next;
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
