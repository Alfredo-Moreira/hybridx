// Population comparison (docs/product/features/analytics.md#population-comparison, ADR-0012).
import {
  exercises,
  fitnessTests,
  readinessEntries,
  setLogs,
  workoutBlocks,
  workouts,
} from '@hybridx/db';
import {
  NORM_TABLES,
  VDOT_MIN_DISTANCE_M,
  VDOT_MIN_DURATION_S,
  addDays,
  ageOn,
  densityBins,
  percentileOf,
  vdot,
  windowNorms,
} from '@hybridx/domain';
import type { NormTable } from '@hybridx/domain';
import { fitnessTestInputSchema } from '@hybridx/shared';
import { and, desc, eq, gte, inArray, isNotNull, lte } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import type { Ctx } from './context.ts';
import { getProfile } from './profile.ts';
import { today } from './recommend.ts';

/** Exercises whose timed efforts count for a VDOT estimate (continuous running only). */
export const VDOT_EXERCISES = ['run', 'running-treadmill'];
const RUN_LOOKBACK_DAYS = 90;
const TEST_LOOKBACK_DAYS = 365;
const RHR_LOOKBACK_DAYS = 14;
const RHR_MIN_ENTRIES = 3;

/** One VO2max value per day; saving again replaces it. */
export async function recordFitnessTest(ctx: Ctx, raw: unknown) {
  const t = fitnessTestInputSchema.parse(raw);
  const [row] = await ctx.db
    .insert(fitnessTests)
    .values({ id: uuidv7(), userId: ctx.userId, ...t })
    .onConflictDoUpdate({
      target: [fitnessTests.userId, fitnessTests.kind, fitnessTests.day],
      set: { value: t.value, source: t.source },
    })
    .returning({ day: fitnessTests.day, value: fitnessTests.value, source: fitnessTests.source });
  return row!;
}

export interface MetricValue {
  value: number;
  day: string;
  /** Where the value came from, for the UI. */
  basis: 'watch' | 'lab' | 'other' | 'run' | 'check_ins';
  detail: string | null;
}

async function bestRun(ctx: Ctx, day: string): Promise<MetricValue | null> {
  const rows = await ctx.db
    .select({
      distanceM: setLogs.distanceM,
      durationS: setLogs.durationS,
      startedAt: workouts.startedAt,
    })
    .from(setLogs)
    .innerJoin(workoutBlocks, eq(setLogs.blockId, workoutBlocks.id))
    .innerJoin(workouts, eq(workoutBlocks.workoutId, workouts.id))
    .innerJoin(exercises, eq(setLogs.exerciseId, exercises.id))
    .where(
      and(
        eq(workouts.userId, ctx.userId),
        inArray(exercises.slug, VDOT_EXERCISES),
        eq(setLogs.completed, true),
        gte(setLogs.distanceM, VDOT_MIN_DISTANCE_M),
        gte(setLogs.durationS, VDOT_MIN_DURATION_S),
        gte(workouts.startedAt, `${addDays(day, -RUN_LOOKBACK_DAYS)}T00:00:00Z`),
      ),
    );
  let best: MetricValue | null = null;
  for (const r of rows) {
    const v = vdot(r.distanceM!, r.durationS!);
    if (!best || v > best.value) {
      const km = Math.round(r.distanceM! / 100) / 10;
      const mins = Math.floor(r.durationS! / 60);
      const secs = String(r.durationS! % 60).padStart(2, '0');
      best = {
        value: v,
        day: r.startedAt.slice(0, 10),
        basis: 'run',
        detail: `${km} km in ${mins}:${secs}`,
      };
    }
  }
  return best;
}

async function latestTest(ctx: Ctx, day: string): Promise<MetricValue | null> {
  const [t] = await ctx.db
    .select()
    .from(fitnessTests)
    .where(
      and(
        eq(fitnessTests.userId, ctx.userId),
        eq(fitnessTests.kind, 'vo2max'),
        gte(fitnessTests.day, addDays(day, -TEST_LOOKBACK_DAYS)),
        lte(fitnessTests.day, day),
      ),
    )
    .orderBy(desc(fitnessTests.day))
    .limit(1);
  return t
    ? { value: t.value, day: t.day, basis: t.source as MetricValue['basis'], detail: null }
    : null;
}

async function restingHr(ctx: Ctx, day: string): Promise<MetricValue | null> {
  const rows = await ctx.db
    .select({ hr: readinessEntries.restingHr })
    .from(readinessEntries)
    .where(
      and(
        eq(readinessEntries.userId, ctx.userId),
        isNotNull(readinessEntries.restingHr),
        gte(readinessEntries.day, addDays(day, -(RHR_LOOKBACK_DAYS - 1))),
        lte(readinessEntries.day, day),
      ),
    );
  const hrs = rows.map((r) => r.hr!).sort((a, b) => a - b);
  if (hrs.length < RHR_MIN_ENTRIES) return null;
  const mid = Math.floor(hrs.length / 2);
  const median = hrs.length % 2 ? hrs[mid]! : (hrs[mid - 1]! + hrs[mid]!) / 2;
  return {
    value: median,
    day,
    basis: 'check_ins',
    detail: `median of ${hrs.length} check-ins in ${RHR_LOOKBACK_DAYS} days`,
  };
}

export type ComparisonMissing = 'sex' | 'birth_date' | 'vo2max' | 'resting_hr';

/** How the athlete compares with people of the same sex aged ±3 years (ADR-0012). */
export async function populationComparison(ctx: Ctx) {
  const [profile, day] = await Promise.all([getProfile(ctx), today(ctx)]);
  const missing: ComparisonMissing[] = [];
  if (!profile?.sexForNorms) missing.push('sex');
  if (!profile?.birthDate) missing.push('birth_date');

  const [run, test, rhr] = await Promise.all([
    bestRun(ctx, day),
    latestTest(ctx, day),
    restingHr(ctx, day),
  ]);
  // The newer of a watch/lab value and a run estimate wins; on the same day the test wins.
  const vo2 = test && (!run || test.day >= run.day) ? test : run;
  if (!vo2) missing.push('vo2max');
  if (!rhr) missing.push('resting_hr');

  const sex = profile?.sexForNorms ?? null;
  const age = profile?.birthDate ? ageOn(profile.birthDate, day) : null;
  const values: Record<NormTable['id'], MetricValue | null> = { vo2max: vo2, resting_hr: rhr };

  const metrics = NORM_TABLES.map((table) => {
    const own = values[table.id];
    const base = {
      id: table.id,
      label: table.label,
      unit: table.unit,
      higherIsBetter: table.higherIsBetter,
      source: table.source,
      value: own,
    };
    if (!sex || age == null) return { ...base, window: null, result: null, norms: null, bins: [] };
    const norms = windowNorms(table, sex, age);
    return {
      ...base,
      window: { from: norms.from, to: norms.to, clamped: norms.clamped },
      norms: { percentiles: norms.percentiles, values: norms.values },
      bins: densityBins(norms),
      result: own ? percentileOf(norms, own.value, table.higherIsBetter) : null,
    };
  });
  return { today: day, sex, age, missing, metrics };
}

export type PopulationComparison = Awaited<ReturnType<typeof populationComparison>>;
