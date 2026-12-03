import { personalRecords, profiles, weighIns, workouts } from '@hybridx/db';
import { addDays } from '@hybridx/domain';
import { profileSchema, weighInInputSchema } from '@hybridx/shared';
import type { Profile } from '@hybridx/shared';
import { and, asc, count, desc, eq, gte, lte, sql } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import type { Ctx } from './context.ts';
import { today } from './recommend.ts';

export async function getProfile(ctx: Ctx): Promise<Profile | null> {
  const [row] = await ctx.db.select().from(profiles).where(eq(profiles.userId, ctx.userId));
  if (!row) return null;
  return {
    displayName: row.displayName,
    birthDate: row.birthDate,
    heightM: row.heightM,
    goal: row.goal,
    sexForNorms: (row.sexForNorms as Profile['sexForNorms']) ?? null,
  };
}

/** Create or replace the profile (the whole object; missing optional fields become null). */
export async function saveProfile(ctx: Ctx, raw: unknown): Promise<Profile> {
  const p = profileSchema.parse(raw);
  await ctx.db
    .insert(profiles)
    .values({ userId: ctx.userId, ...p })
    .onConflictDoUpdate({
      target: profiles.userId,
      set: { ...p, updatedAt: new Date().toISOString() },
    });
  return p;
}

/** One weigh-in per day: saving again on the same day replaces it. */
export async function recordWeighIn(ctx: Ctx, raw: unknown, source: 'app' | 'assistant' = 'app') {
  const input = weighInInputSchema.parse(raw);
  const [row] = await ctx.db
    .insert(weighIns)
    .values({ id: uuidv7(), userId: ctx.userId, ...input, source })
    .onConflictDoUpdate({
      target: [weighIns.userId, weighIns.day],
      set: { weightKg: input.weightKg, source },
    })
    .returning({ day: weighIns.day, weightKg: weighIns.weightKg });
  return row!;
}

export async function weighInRange(ctx: Ctx, from: string, to: string) {
  return ctx.db
    .select({ day: weighIns.day, weightKg: weighIns.weightKg })
    .from(weighIns)
    .where(and(eq(weighIns.userId, ctx.userId), gte(weighIns.day, from), lte(weighIns.day, to)))
    .orderBy(asc(weighIns.day));
}

export async function latestWeighIn(ctx: Ctx, onOrBefore?: string) {
  const [row] = await ctx.db
    .select({ day: weighIns.day, weightKg: weighIns.weightKg })
    .from(weighIns)
    .where(
      and(eq(weighIns.userId, ctx.userId), onOrBefore ? lte(weighIns.day, onOrBefore) : undefined),
    )
    .orderBy(desc(weighIns.day))
    .limit(1);
  return row ?? null;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/**
 * Bodyweight over `days` days: the entries, a trailing 7-day mean per entry, the latest value
 * and the change against the latest weigh-in on or before 30 days ago.
 */
export async function bodyweightTrend(ctx: Ctx, days = 90) {
  const day = await today(ctx);
  const entries = await weighInRange(ctx, addDays(day, -(days - 1)), day);
  const points = entries.map((e) => {
    const window = entries.filter((x) => x.day > addDays(e.day, -7) && x.day <= e.day);
    return { ...e, avg7: round1(window.reduce((a, x) => a + x.weightKg, 0) / window.length) };
  });
  const latest = entries.at(-1) ?? null;
  const base = await latestWeighIn(ctx, addDays(day, -30));
  return {
    today: day,
    entries: points,
    latest,
    change30Kg: latest && base ? round1(latest.weightKg - base.weightKg) : null,
  };
}

/** Profile page: who, plus a few lifetime totals. */
export async function profileSummary(ctx: Ctx) {
  const [profile, body, totals, prs] = await Promise.all([
    getProfile(ctx),
    bodyweightTrend(ctx, 30),
    ctx.db
      .select({
        workouts: count(),
        weeks: sql<number>`count(distinct date_trunc('week', ${workouts.startedAt}))::int`,
        first: sql<string | null>`min(${workouts.startedAt})`,
      })
      .from(workouts)
      .where(eq(workouts.userId, ctx.userId)),
    ctx.db
      .select({ n: count() })
      .from(personalRecords)
      .where(eq(personalRecords.userId, ctx.userId)),
  ]);
  return {
    profile,
    bodyweight: { latest: body.latest, change30Kg: body.change30Kg },
    totals: {
      workouts: totals[0]?.workouts ?? 0,
      weeksTrained: totals[0]?.weeks ?? 0,
      since: totals[0]?.first ?? null,
      prs: prs[0]?.n ?? 0,
    },
  };
}
