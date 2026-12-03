import { readinessEntries } from '@hybridx/db';
import { addDays, baselineOf, readinessBand, readinessScore } from '@hybridx/domain';
import { readinessInputSchema } from '@hybridx/shared';
import { and, asc, eq, gte, lt, lte } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import type { Ctx } from './context.ts';

export async function recordReadiness(ctx: Ctx, raw: unknown) {
  const input = readinessInputSchema.parse(raw);
  const prior = await ctx.db
    .select({ restingHr: readinessEntries.restingHr, hrvMs: readinessEntries.hrvMs })
    .from(readinessEntries)
    .where(
      and(
        eq(readinessEntries.userId, ctx.userId),
        gte(readinessEntries.day, addDays(input.day, -14)),
        lt(readinessEntries.day, input.day),
      ),
    );
  const score = readinessScore(input, {
    restingHr: baselineOf(prior.map((p) => p.restingHr)),
    hrvMs: baselineOf(prior.map((p) => p.hrvMs)),
  });
  const values = { ...input, score };
  const [row] = await ctx.db
    .insert(readinessEntries)
    .values({ ...values, id: uuidv7(), userId: ctx.userId })
    .onConflictDoUpdate({ target: [readinessEntries.userId, readinessEntries.day], set: values })
    .returning();
  return { ...row!, band: readinessBand(score) };
}

export async function readinessRange(ctx: Ctx, from: string, to: string) {
  const rows = await ctx.db
    .select()
    .from(readinessEntries)
    .where(
      and(
        eq(readinessEntries.userId, ctx.userId),
        gte(readinessEntries.day, from),
        lte(readinessEntries.day, to),
      ),
    )
    .orderBy(asc(readinessEntries.day));
  return rows.map((r) => ({ ...r, band: readinessBand(r.score) }));
}

export async function readinessTrend(ctx: Ctx, today: string, days: number) {
  const entries = await readinessRange(ctx, addDays(today, -(days - 1)), today);
  const scores = entries.map((e) => e.score);
  const mean = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null;
  const last7 = entries.filter((e) => e.day > addDays(today, -7)).map((e) => e.score);
  const mean7 = last7.length ? Math.round(last7.reduce((a, b) => a + b, 0) / last7.length) : null;
  return { entries, mean, mean7 };
}
