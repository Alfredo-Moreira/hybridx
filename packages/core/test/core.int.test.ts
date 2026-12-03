import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { WorkoutDocument } from '@hybridx/shared';
import { uuidv7 } from 'uuidv7';
import {
  acceptDraft,
  activePlan,
  createDraft,
  createExercise,
  exerciseHistory,
  exportSetsCsv,
  findExercise,
  generatePlan,
  getWorkout,
  recordReadiness,
  saveWorkout,
  searchExercises,
  suggest,
  trainingSummary,
  updateSettings,
  withIdempotency,
} from '../src/index.ts';
import type { Ctx } from '../src/index.ts';
import { dbAvailable, setupTestDb } from './helpers.ts';
import type { TestDb } from './helpers.ts';

const available = await dbAvailable();
let t: TestDb;
let ctx: Ctx;

async function squatWorkout(
  day: string,
  weight: number,
  reps: number[],
  rir = 2,
): Promise<WorkoutDocument> {
  const squat = (await findExercise(ctx, 'barbell-squat'))!;
  return {
    id: uuidv7(),
    title: 'Lower',
    startedAt: `${day}T07:00:00.000Z`,
    endedAt: `${day}T08:00:00.000Z`,
    sessionRpe: 7,
    durationS: 3600,
    notes: null,
    sessionType: 'lower_heavy',
    plannedSessionId: null,
    version: 0,
    blocks: [
      {
        id: uuidv7(),
        position: 0,
        kind: 'straight',
        title: 'Squat',
        prescription: null,
        result: null,
        notes: null,
        sets: reps.map((r, i) => ({
          id: uuidv7(),
          exerciseId: squat.id,
          position: i,
          round: null,
          setType: 'working' as const,
          weightKg: weight,
          reps: r,
          distanceM: null,
          durationS: null,
          calories: null,
          rpe: null,
          rir,
          avgHr: null,
          completed: true,
          completedAt: `${day}T07:30:00.000Z`,
        })),
      },
    ],
  };
}

describe.skipIf(!available)('core services (integration)', () => {
  beforeAll(async () => {
    t = await setupTestDb('core');
  });
  afterAll(async () => t?.handle.close());
  beforeEach(async () => {
    ctx = await t.reset();
    await updateSettings(ctx, { timezone: 'UTC' });
  });

  it('searches the seeded catalogue by fuzzy name and filters', async () => {
    const res = await searchExercises(ctx, { query: 'back squat', limit: 5 });
    expect(res.length).toBeGreaterThan(0);
    expect(res.some((e) => e.slug.includes('squat'))).toBe(true);
    const sleds = await searchExercises(ctx, { equipment: 'sled' });
    expect(sleds.map((e) => e.slug)).toEqual(expect.arrayContaining(['sled-push', 'sled-pull']));
  });

  it('saves a workout idempotently and rejects stale versions', async () => {
    const w = await squatWorkout('2026-11-30', 100, [8, 8, 8]);
    const first = await saveWorkout(ctx, w);
    expect(first.workout.version).toBe(1);
    expect(first.records.map((r) => r.kind)).toContain('e1rm');

    const again = await saveWorkout(ctx, { ...w, version: 1, title: 'Lower (edited)' });
    expect(again.workout.version).toBe(2);
    expect((await getWorkout(ctx, w.id)).title).toBe('Lower (edited)');

    await expect(saveWorkout(ctx, { ...w, version: 0 })).rejects.toMatchObject({
      code: 'conflict',
    });
  });

  it('detects PRs only when they beat earlier workouts', async () => {
    await saveWorkout(ctx, await squatWorkout('2026-11-23', 100, [8, 8, 8]));
    const weaker = await saveWorkout(ctx, await squatWorkout('2026-11-30', 90, [8, 8, 8]));
    expect(weaker.records).toEqual([]);
    const stronger = await saveWorkout(ctx, await squatWorkout('2026-12-02', 110, [5, 5, 5]));
    expect(stronger.records.map((r) => r.kind)).toEqual(
      expect.arrayContaining(['e1rm', 'rep_max_5']),
    );
  });

  it('progression in the suggestion follows logged history', async () => {
    await saveWorkout(ctx, await squatWorkout('2026-11-30', 100, [8, 8, 8]));
    const s = await suggest(ctx, '2026-12-07');
    expect(s.sessionType).toBe('lower_heavy');
    const main = s.blocks[0]!.prescription.items[0]!;
    expect(main.exerciseSlug).toBe('barbell-squat');
    expect(main.rule).toBe('PROG-DOUBLE-UP');
    expect(main.weightKg).toBe(105);
  });

  it('readiness upserts per day and drives the suggestion', async () => {
    await recordReadiness(ctx, { day: '2026-12-07', sleep: 1, soreness: 1, energy: 2 });
    const r = await recordReadiness(ctx, { day: '2026-12-07', sleep: 1, soreness: 1, energy: 1 });
    expect(r.score).toBe(0);
    expect(r.band).toBe('red');
    const s = await suggest(ctx, '2026-12-07');
    expect(s.rules.map((x) => x.id)).toContain('READINESS-RED');
  });

  it('generates and activates a 4-week plan', async () => {
    const res = await generatePlan(ctx, '2026-12-07', 4);
    expect(res.warnings).toEqual([]);
    const plan = await activePlan(ctx);
    expect(plan?.days).toHaveLength(28);
    const s = await suggest(ctx, '2026-12-08');
    expect(s.rules[0]!.id).toBe('PLAN');
  });

  it('assistant exercises wait for review; drafts take effect only when accepted', async () => {
    const ex = await createExercise(
      ctx,
      {
        name: 'Sandbag over shoulder',
        modality: 'conditioning',
        movementPattern: 'hinge',
        trackingType: 'weight_reps',
      },
      'assistant',
    );
    expect(ex.status).toBe('review');
    expect(
      (await searchExercises(ctx, { query: 'Sandbag over shoulder' })).find((e) => e.id === ex.id),
    ).toBeUndefined();

    const draft = await createDraft(
      ctx,
      'plan',
      {
        startDate: '2026-12-07',
        days: [{ day: '2026-12-07', sessionType: 'zone2', title: 'Z2', blocks: [] }],
      },
      'test',
    );
    expect(await activePlan(ctx)).toBeNull();
    await acceptDraft(ctx, draft.id);
    expect((await activePlan(ctx))?.source).toBe('assistant');
    await expect(acceptDraft(ctx, draft.id)).rejects.toMatchObject({ code: 'conflict' });
  });

  it('idempotency keys replay the first response', async () => {
    let calls = 0;
    const run = () => withIdempotency(ctx, 'key-12345678', 'tool', async () => ({ n: ++calls }));
    expect(await run()).toEqual({ n: 1 });
    expect(await run()).toEqual({ n: 1 });
    expect(calls).toBe(1);
  });

  it('summarises weeks, exercise history and CSV export', async () => {
    await saveWorkout(ctx, await squatWorkout('2026-11-30', 100, [8, 8, 8]));
    const hist = await exerciseHistory(ctx, 'barbell-squat');
    expect(hist.exposures[0]!.bestE1rm).toBeCloseTo(133.3, 1);
    const weeks = await trainingSummary(ctx, 4);
    expect(weeks).toHaveLength(4);
    const csv = await exportSetsCsv(ctx);
    expect(csv.split('\n')[0]).toContain('exercise');
    expect(csv.split('\n').filter(Boolean)).toHaveLength(4);
  });
});
