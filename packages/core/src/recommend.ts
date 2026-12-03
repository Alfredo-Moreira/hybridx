import { plannedSessions, plans } from '@hybridx/db';
import {
  addDays,
  planWeek,
  progressExercise,
  startOfWeek,
  suggestToday,
  toLocalDate,
  validatePlan,
} from '@hybridx/domain';
import type {
  FiredRule,
  PlannedDay,
  Suggestion,
  TrainingSnapshot,
  WeekPlan,
} from '@hybridx/domain';
import type { Equipment, SessionType, TrainingSettings } from '@hybridx/shared';
import { and, asc, eq, gte, lte } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import { AppError } from './context.ts';
import type { Ctx } from './context.ts';
import { catalog, findExercise } from './exercises.ts';
import { readinessRange } from './readiness.ts';
import { getSettings } from './settings.ts';
import { exposures, workoutSummaries } from './workouts.ts';

/** Today's calendar date in the user's timezone. */
export async function today(ctx: Ctx, now = new Date()): Promise<string> {
  const s = await getSettings(ctx);
  return toLocalDate(now, s.timezone);
}

export async function activePlan(ctx: Ctx) {
  const [plan] = await ctx.db
    .select()
    .from(plans)
    .where(and(eq(plans.userId, ctx.userId), eq(plans.status, 'active')))
    .limit(1);
  if (!plan) return null;
  const days = await ctx.db
    .select()
    .from(plannedSessions)
    .where(eq(plannedSessions.planId, plan.id))
    .orderBy(asc(plannedSessions.day));
  return { ...plan, days };
}

export interface SnapshotOverrides {
  equipment?: Equipment[];
  sessionMinutes?: number;
}

/** Gather everything the recommender needs for `date`. */
export async function buildSnapshot(
  ctx: Ctx,
  date: string,
  overrides: SnapshotOverrides = {},
  now = new Date(),
): Promise<TrainingSnapshot> {
  const settings = await getSettings(ctx);
  const training: TrainingSettings = {
    ...settings.training,
    ...(overrides.equipment ? { equipment: overrides.equipment } : {}),
    ...(overrides.sessionMinutes ? { sessionMinutes: overrides.sessionMinutes } : {}),
  };
  const from = `${addDays(date, -35)}T00:00:00Z`;
  const [workouts, readiness, exercises, plan] = await Promise.all([
    workoutSummaries(ctx, from),
    readinessRange(ctx, addDays(date, -7), date),
    catalog(ctx),
    activePlan(ctx),
  ]);
  const history = await exposures(
    ctx,
    exercises.filter((e) => e.modality === 'strength').map((e) => e.id),
    { limit: 3 },
  );
  return {
    settings: training,
    now: now.toISOString(),
    workouts,
    readiness: readiness.map((r) => ({ day: r.day, score: r.score })),
    exercises,
    history,
    plan: plan
      ? {
          startDate: plan.startDate,
          deloadEvery: plan.deloadEvery,
          days: plan.days.map((d) => ({ day: d.day, sessionType: d.sessionType as SessionType })),
        }
      : null,
  };
}

export async function suggest(
  ctx: Ctx,
  date?: string,
  overrides: SnapshotOverrides = {},
): Promise<Suggestion> {
  const day = date ?? (await today(ctx));
  return suggestToday(await buildSnapshot(ctx, day, overrides), day);
}

export async function suggestWeek(ctx: Ctx, weekStart?: string, weekIndex = 0): Promise<WeekPlan> {
  const start = weekStart ?? startOfWeek(await today(ctx));
  return planWeek(await buildSnapshot(ctx, start), start, weekIndex);
}

export async function progressionFor(ctx: Ctx, ref: string, repsMin = 6, repsMax = 10, sets = 3) {
  const ex = await findExercise(ctx, ref);
  if (!ex) throw new AppError('not_found', `No exercise matches "${ref}"`);
  const hist = await exposures(ctx, [ex.id], { limit: 3 });
  return {
    exercise: { id: ex.id, slug: ex.slug, name: ex.name },
    ...progressExercise(ex, hist[ex.id] ?? [], { sets, repsMin, repsMax }),
  };
}

export interface PlanInput {
  startDate: string;
  deloadEvery?: number;
  source?: 'rules' | 'assistant' | 'manual';
  days: Array<
    Pick<Suggestion, 'sessionType' | 'title' | 'blocks'> & { day: string; rules?: FiredRule[] }
  >;
}

export type PlannedDayInput = PlanInput['days'][number];

/**
 * Put one session on the active plan (replacing that day), or start a one-day plan when none is
 * active. Used when the athlete accepts a single proposed workout.
 */
export async function setPlannedDay(ctx: Ctx, d: PlannedDayInput) {
  const plan = await activePlan(ctx);
  if (!plan) return activatePlan(ctx, { startDate: d.day, source: 'assistant', days: [d] });
  const values = {
    sessionType: d.sessionType,
    title: d.title,
    blocks: d.blocks,
    rules: (d.rules ?? []).map((r) => r.id),
  };
  await ctx.db
    .insert(plannedSessions)
    .values({ id: uuidv7(), planId: plan.id, day: d.day, ...values })
    .onConflictDoUpdate({ target: [plannedSessions.planId, plannedSessions.day], set: values });
  return { id: plan.id, warnings: [] };
}

export function planWarnings(days: PlannedDay[]): FiredRule[] {
  return validatePlan(days);
}

/** Make a plan active (archiving the previous one). */
export async function activatePlan(ctx: Ctx, input: PlanInput) {
  const days = [...input.days].sort((a, b) => a.day.localeCompare(b.day));
  if (!days.length) throw new AppError('invalid', 'A plan needs at least one day');
  const weeks = Math.ceil((days.length || 1) / 7);
  const id = uuidv7();
  await ctx.db.transaction(async (tx) => {
    await tx
      .update(plans)
      .set({ status: 'archived' })
      .where(and(eq(plans.userId, ctx.userId), eq(plans.status, 'active')));
    await tx.insert(plans).values({
      id,
      userId: ctx.userId,
      startDate: input.startDate,
      weeks,
      deloadEvery: input.deloadEvery ?? 4,
      source: input.source ?? 'rules',
    });
    await tx.insert(plannedSessions).values(
      days.map((d) => ({
        id: uuidv7(),
        planId: id,
        day: d.day,
        sessionType: d.sessionType,
        title: d.title,
        blocks: d.blocks,
        rules: (d.rules ?? []).map((r) => r.id),
      })),
    );
  });
  return {
    id,
    warnings: validatePlan(days.map((d) => ({ day: d.day, sessionType: d.sessionType }))),
  };
}

/** Generate `weeks` weeks from the template and activate them as the plan. */
export async function generatePlan(ctx: Ctx, startDate: string, weeks = 4) {
  const settings = await getSettings(ctx);
  const snap = await buildSnapshot(ctx, startDate);
  const days = [];
  for (let w = 0; w < weeks; w++) {
    const wk = planWeek(snap, addDays(startDate, w * 7), w);
    days.push(...wk.days.map((d) => ({ ...d, day: d.date })));
  }
  return activatePlan(ctx, {
    startDate,
    deloadEvery: settings.training.deloadEvery,
    source: 'rules',
    days,
  });
}

export async function plannedRange(ctx: Ctx, from: string, to: string) {
  const plan = await activePlan(ctx);
  if (!plan) return [];
  return ctx.db
    .select()
    .from(plannedSessions)
    .where(
      and(
        eq(plannedSessions.planId, plan.id),
        gte(plannedSessions.day, from),
        lte(plannedSessions.day, to),
      ),
    )
    .orderBy(asc(plannedSessions.day));
}
