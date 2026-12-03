// docs/product/features/analytics.md
import {
  dayNotes,
  exercises,
  personalRecords,
  readinessEntries,
  setLogs,
  workoutBlocks,
  workouts,
} from '@hybridx/db';
import {
  addDays,
  ageOn,
  dailyLoads,
  e1rm,
  hardSetsByMuscle,
  intensitySplit,
  loadSummary,
  startOfWeek,
  toLocalDate,
} from '@hybridx/domain';
import { and, asc, eq, gte } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import { AppError } from './context.ts';
import type { Ctx } from './context.ts';
import { findExercise } from './exercises.ts';
import { listPhotos } from './photos.ts';
import { listReviews } from './reviews.ts';
import { populationComparison } from './comparison.ts';
import { bodyweightTrend, getProfile, weighInRange } from './profile.ts';
import { readinessTrend } from './readiness.ts';
import { activePlan, today } from './recommend.ts';
import { getSettings } from './settings.ts';
import { currentRecords, listWorkouts, workoutSummaries } from './workouts.ts';

async function setsWithMuscles(ctx: Ctx, from: string) {
  return ctx.db
    .select({
      startedAt: workouts.startedAt,
      setType: setLogs.setType,
      rir: setLogs.rir,
      rpe: setLogs.rpe,
      completed: setLogs.completed,
      modality: exercises.modality,
      primaryMuscles: exercises.primaryMuscles,
      secondaryMuscles: exercises.secondaryMuscles,
    })
    .from(setLogs)
    .innerJoin(workoutBlocks, eq(setLogs.blockId, workoutBlocks.id))
    .innerJoin(workouts, eq(workoutBlocks.workoutId, workouts.id))
    .innerJoin(exercises, eq(setLogs.exerciseId, exercises.id))
    .where(and(eq(workouts.userId, ctx.userId), gte(workouts.startedAt, from)));
}

/** Per-week roll-up for the last `weeks` weeks (Monday-based), newest last. */
export async function trainingSummary(ctx: Ctx, weeks = 4) {
  const settings = await getSettings(ctx);
  const day = await today(ctx);
  const first = addDays(startOfWeek(day), -(weeks - 1) * 7);
  const [summaries, sets, prs] = await Promise.all([
    workoutSummaries(ctx, `${first}T00:00:00Z`),
    setsWithMuscles(ctx, `${first}T00:00:00Z`),
    ctx.db
      .select({
        achievedAt: personalRecords.achievedAt,
        kind: personalRecords.kind,
        exercise: exercises.name,
        value: personalRecords.value,
      })
      .from(personalRecords)
      .innerJoin(exercises, eq(personalRecords.exerciseId, exercises.id))
      .where(
        and(
          eq(personalRecords.userId, ctx.userId),
          gte(personalRecords.achievedAt, `${first}T00:00:00Z`),
        ),
      ),
  ]);
  const out = [];
  for (let w = 0; w < weeks; w++) {
    const start = addDays(first, w * 7);
    const end = addDays(start, 6);
    const inWeek = summaries.filter((s) => s.day >= start && s.day <= end);
    const weekSets = sets.filter((s) => {
      const d = toLocalDate(new Date(s.startedAt), settings.timezone);
      return d >= start && d <= end && s.completed && s.modality === 'strength';
    });
    const byType: Record<string, number> = {};
    for (const s of inWeek)
      byType[s.sessionType ?? 'unplanned'] = (byType[s.sessionType ?? 'unplanned'] ?? 0) + 1;
    const split = intensitySplit(summaries, end, 7);
    out.push({
      weekStart: start,
      sessions: inWeek.length,
      byType,
      strengthMin: inWeek.reduce((a, s) => a + s.strengthMin, 0),
      aerobicMin: inWeek.reduce((a, s) => a + s.aerobicMin, 0),
      load: inWeek.reduce((a, s) => a + s.load, 0),
      hardAerobicMin: split.hardMin,
      easyAerobicMin: split.easyMin,
      hardShare: split.hardShare,
      hardSetsByMuscle: hardSetsByMuscle(weekSets),
      prs: prs
        .filter((p) => {
          const d = toLocalDate(new Date(p.achievedAt), settings.timezone);
          return d >= start && d <= end;
        })
        .map((p) => ({ exercise: p.exercise, kind: p.kind, value: p.value })),
    });
  }
  return out;
}

export async function trainingLoad(ctx: Ctx, days = 42) {
  const day = await today(ctx);
  const summaries = await workoutSummaries(ctx, `${addDays(day, -(days + 28))}T00:00:00Z`);
  const daily = dailyLoads(summaries, day, days).map((load, i) => {
    const d = addDays(day, -(days - 1) + i);
    const s = loadSummary(summaries, d);
    return { day: d, load, acute: s.acute, chronic: s.chronic, acwr: s.acwr };
  });
  return {
    today: day,
    ...loadSummary(summaries, day),
    split7: intensitySplit(summaries, day, 7),
    daily,
  };
}

/** Best set per day for an exercise, with e1RM where it applies. */
export async function exerciseHistory(ctx: Ctx, ref: string, limit = 20) {
  const ex = await findExercise(ctx, ref);
  if (!ex) throw new AppError('not_found', `No exercise matches "${ref}"`);
  const settings = await getSettings(ctx);
  const rows = await ctx.db
    .select({
      workoutId: workouts.id,
      startedAt: workouts.startedAt,
      setType: setLogs.setType,
      weightKg: setLogs.weightKg,
      reps: setLogs.reps,
      rir: setLogs.rir,
      rpe: setLogs.rpe,
      distanceM: setLogs.distanceM,
      durationS: setLogs.durationS,
      calories: setLogs.calories,
      completed: setLogs.completed,
    })
    .from(setLogs)
    .innerJoin(workoutBlocks, eq(setLogs.blockId, workoutBlocks.id))
    .innerJoin(workouts, eq(workoutBlocks.workoutId, workouts.id))
    .where(and(eq(workouts.userId, ctx.userId), eq(setLogs.exerciseId, ex.id)))
    .orderBy(asc(workouts.startedAt), asc(setLogs.position));
  const byWorkout = new Map<string, { day: string; sets: typeof rows; bestE1rm: number | null }>();
  for (const r of rows) {
    if (!r.completed) continue;
    const entry = byWorkout.get(r.workoutId) ?? {
      day: toLocalDate(new Date(r.startedAt), settings.timezone),
      sets: [],
      bestE1rm: null,
    };
    entry.sets.push(r);
    if (r.setType !== 'warmup') {
      const est = e1rm(r.weightKg, r.reps, r.rir);
      if (est?.confident && (entry.bestE1rm == null || est.value > entry.bestE1rm))
        entry.bestE1rm = est.value;
    }
    byWorkout.set(r.workoutId, entry);
  }
  const exposures = [...byWorkout.values()].slice(-limit).map((e) => ({
    day: e.day,
    bestE1rm: e.bestE1rm,
    sets: e.sets.map(({ workoutId: _w, startedAt: _s, completed: _c, ...s }) => s),
  }));
  return {
    exercise: { id: ex.id, slug: ex.slug, name: ex.name, trackingType: ex.trackingType },
    exposures,
  };
}

/** The athlete's current state for an assistant: one compact object. */
export async function athleteContext(ctx: Ctx) {
  const [settings, day] = await Promise.all([getSettings(ctx), today(ctx)]);
  const [load, readiness, records, plan, recent, profile, body, comparison] = await Promise.all([
    trainingLoad(ctx, 7),
    readinessTrend(ctx, day, 14),
    currentRecords(ctx),
    activePlan(ctx),
    workoutSummaries(ctx, `${addDays(day, -14)}T00:00:00Z`),
    getProfile(ctx),
    bodyweightTrend(ctx, 30),
    populationComparison(ctx),
  ]);
  const e1rms = records
    .filter((r) => r.kind === 'e1rm')
    .map((r) => ({ exercise: r.exerciseName, e1rmKg: r.value, date: r.achievedAt }));
  const bests = records
    .filter((r) => r.kind.startsWith('time_'))
    .map((r) => ({
      exercise: r.exerciseName,
      distanceM: Number(r.kind.slice(5)),
      seconds: r.value,
    }));
  return {
    today: day,
    settings,
    profile: profile && {
      displayName: profile.displayName,
      age: profile.birthDate ? ageOn(profile.birthDate, day) : null,
      heightM: profile.heightM,
      goal: profile.goal,
    },
    bodyweight: { latest: body.latest, change30Kg: body.change30Kg },
    // Fitness vs people of the same sex aged ±3 years (ADR-0012); null where data is missing.
    populationComparison: {
      missing: comparison.missing,
      metrics: comparison.metrics.map((m) => ({
        metric: m.id,
        value: m.value?.value ?? null,
        basis: m.value?.basis ?? null,
        ages: m.window ? `${m.window.from}-${m.window.to}` : null,
        percentile: m.result?.percentile ?? null,
        fitterThanPct: m.result?.fitterThan ?? null,
        source: m.source.citation,
      })),
    },
    load: {
      acute7: load.acute,
      chronicWeekly: load.chronic,
      acwr: load.acwr,
      monotony: load.monotony,
      split7: load.split7,
    },
    readiness: {
      mean7: readiness.mean7,
      mean14: readiness.mean,
      latest: readiness.entries.at(-1) ?? null,
    },
    strength: e1rms,
    enduranceBests: bests,
    plan: plan
      ? {
          startDate: plan.startDate,
          weeks: plan.weeks,
          deloadEvery: plan.deloadEvery,
          currentWeek: Math.floor((Date.parse(day) - Date.parse(plan.startDate)) / 604_800_000) + 1,
          source: plan.source,
        }
      : null,
    last14Days: recent
      .sort((a, b) => a.startedAt.localeCompare(b.startedAt))
      .map((w) => ({
        day: w.day,
        type: w.sessionType,
        minutes: w.durationMin,
        rpe: w.sessionRpe,
        intensity: w.intensity,
      })),
  };
}

export async function addNote(
  ctx: Ctx,
  day: string,
  note: string,
  source: 'app' | 'assistant' = 'app',
) {
  const [row] = await ctx.db
    .insert(dayNotes)
    .values({ id: uuidv7(), userId: ctx.userId, day, note, source })
    .returning();
  return row!;
}

/** Everything, versioned, for the JSON export. */
export async function exportAll(ctx: Ctx) {
  const [settings, allWorkouts, readiness, custom, profile, weighIns, photos, reviewList] =
    await Promise.all([
      getSettings(ctx),
      listWorkouts(ctx, { limit: 100_000 }),
      ctx.db.select().from(readinessEntries).where(eq(readinessEntries.userId, ctx.userId)),
      ctx.db.select().from(exercises).where(eq(exercises.createdBy, ctx.userId)),
      getProfile(ctx),
      weighInRange(ctx, '1900-01-01', '9999-12-31'),
      listPhotos(ctx),
      listReviews(ctx, 10_000),
    ]);
  return {
    format: 'hybridx-export',
    version: 2,
    exportedAt: new Date().toISOString(),
    settings,
    profile,
    weighIns,
    // Metadata only: images never leave the app through exports (ADR-0010).
    progressPhotos: photos.map(({ id, planId, phase, pose, takenOn }) => ({
      id,
      planId,
      phase,
      pose,
      takenOn,
    })),
    reviews: reviewList.reviews,
    workouts: allWorkouts,
    readiness,
    customExercises: custom,
  };
}

/** One row per set, for spreadsheets. */
export async function exportSetsCsv(ctx: Ctx): Promise<string> {
  const rows = await ctx.db
    .select({
      startedAt: workouts.startedAt,
      workout: workouts.title,
      block: workoutBlocks.kind,
      exercise: exercises.name,
      setType: setLogs.setType,
      weightKg: setLogs.weightKg,
      reps: setLogs.reps,
      distanceM: setLogs.distanceM,
      durationS: setLogs.durationS,
      calories: setLogs.calories,
      rpe: setLogs.rpe,
      rir: setLogs.rir,
      avgHr: setLogs.avgHr,
    })
    .from(setLogs)
    .innerJoin(workoutBlocks, eq(setLogs.blockId, workoutBlocks.id))
    .innerJoin(workouts, eq(workoutBlocks.workoutId, workouts.id))
    .innerJoin(exercises, eq(setLogs.exerciseId, exercises.id))
    .where(eq(workouts.userId, ctx.userId))
    .orderBy(asc(workouts.startedAt), asc(workoutBlocks.position), asc(setLogs.position));
  const header = [
    'started_at',
    'workout',
    'block',
    'exercise',
    'set_type',
    'weight_kg',
    'reps',
    'distance_m',
    'duration_s',
    'calories',
    'rpe',
    'rir',
    'avg_hr',
  ];
  const cell = (v: unknown) => {
    if (v == null) return '';
    const s = String(v);
    // Quote, and defuse spreadsheet formulas (CSV injection).
    const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
    return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  const lines = rows.map((r) =>
    [
      new Date(r.startedAt).toISOString(),
      r.workout,
      r.block,
      r.exercise,
      r.setType,
      r.weightKg,
      r.reps,
      r.distanceM,
      r.durationS,
      r.calories,
      r.rpe,
      r.rir,
      r.avgHr,
    ]
      .map(cell)
      .join(','),
  );
  return [header.join(','), ...lines].join('\n') + '\n';
}
