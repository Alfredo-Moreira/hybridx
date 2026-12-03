import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { WorkoutDocument } from '@hybridx/shared';
import { addDays } from '@hybridx/domain';
import { uuidv7 } from 'uuidv7';
import {
  athleteContext,
  findExercise,
  populationComparison,
  recordFitnessTest,
  recordReadiness,
  saveProfile,
  saveWorkout,
  today,
} from '../src/index.ts';
import type { Ctx } from '../src/index.ts';
import { dbAvailable, setupTestDb } from './helpers.ts';
import type { TestDb } from './helpers.ts';

const available = await dbAvailable();
let t: TestDb;
let ctx: Ctx;

async function run(day: string, distanceM: number, durationS: number): Promise<WorkoutDocument> {
  const ex = (await findExercise(ctx, 'run'))!;
  return {
    id: uuidv7(),
    title: 'Run',
    startedAt: `${day}T07:00:00.000Z`,
    endedAt: `${day}T08:00:00.000Z`,
    sessionRpe: 7,
    durationS: 3600,
    notes: null,
    sessionType: 'zone2',
    plannedSessionId: null,
    version: 0,
    blocks: [
      {
        id: uuidv7(),
        position: 0,
        kind: 'steady',
        title: 'Run',
        prescription: null,
        result: null,
        notes: null,
        sets: [
          {
            id: uuidv7(),
            exerciseId: ex.id,
            position: 0,
            round: null,
            setType: 'working',
            weightKg: null,
            reps: null,
            distanceM,
            durationS,
            calories: null,
            rpe: null,
            rir: null,
            avgHr: null,
            completed: true,
            completedAt: `${day}T07:30:00.000Z`,
          },
        ],
      },
    ],
  } as WorkoutDocument;
}

describe.skipIf(!available)('population comparison (integration)', () => {
  beforeAll(async () => {
    t = await setupTestDb('comparison');
  });
  afterAll(async () => {
    await t?.handle.close();
  });
  beforeEach(async () => {
    ctx = await t.reset();
  });

  it('reports what is missing until sex, birth date, VO2max and resting HR exist', async () => {
    const c = await populationComparison(ctx);
    expect(c.missing).toEqual(['sex', 'birth_date', 'vo2max', 'resting_hr']);
    expect(c.metrics.every((m) => m.result === null)).toBe(true);
  });

  it('estimates VO2max from the best run, prefers a newer watch value, and uses median resting HR', async () => {
    const day = await today(ctx);
    await saveProfile(ctx, {
      displayName: 'T',
      birthDate: addDays(day, -35 * 365 - 9),
      sexForNorms: 'male',
    });
    // VDOT 50 ≈ 5 km in 19:57; a slower 3 km must not win.
    await saveWorkout(ctx, await run(addDays(day, -10), 5000, 19 * 60 + 57));
    await saveWorkout(ctx, await run(addDays(day, -5), 3000, 16 * 60));
    for (const [i, hr] of [58, 60, 61, 64].entries())
      await recordReadiness(ctx, {
        day: addDays(day, -i),
        sleep: 4,
        soreness: 4,
        energy: 4,
        restingHr: hr,
      });

    let c = await populationComparison(ctx);
    expect(c.missing).toEqual([]);
    expect(c.age).toBe(35);
    const vo2 = c.metrics.find((m) => m.id === 'vo2max')!;
    expect(vo2.value).toMatchObject({ basis: 'run', detail: '5 km in 19:57' });
    expect(vo2.value!.value).toBeCloseTo(50, 0);
    expect(vo2.window).toEqual({ from: 32, to: 38, clamped: false });
    expect(vo2.result!.fitterThan).toBeGreaterThan(80);
    const rhr = c.metrics.find((m) => m.id === 'resting_hr')!;
    expect(rhr.value!.value).toBe(60.5);
    expect(rhr.result!.fitterThan).toBeGreaterThan(70);

    await recordFitnessTest(ctx, { day, kind: 'vo2max', value: 44, source: 'watch' });
    c = await populationComparison(ctx);
    expect(c.metrics[0]!.value).toMatchObject({ value: 44, basis: 'watch' });

    const context = await athleteContext(ctx);
    expect(context.populationComparison.metrics[0]).toMatchObject({ metric: 'vo2max', value: 44 });
  });
});
