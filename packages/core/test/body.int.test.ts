import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { uuidv7 } from 'uuidv7';
import {
  AppError,
  FsPhotoStore,
  athleteContext,
  bodyweightTrend,
  deletePhoto,
  exportAll,
  generatePlan,
  getProfile,
  listPhotos,
  photoPlans,
  profileSummary,
  readPhoto,
  recordWeighIn,
  saveProfile,
  today,
  uploadPhoto,
} from '../src/index.ts';
import type { Ctx } from '../src/index.ts';
import { users } from '@hybridx/db';
import { addDays } from '@hybridx/domain';
import { dbAvailable, setupTestDb } from './helpers.ts';
import type { TestDb } from './helpers.ts';

const available = await dbAvailable();
const GREY = readFileSync(new URL('./fixtures/grey-8x6.jpg', import.meta.url));
let t: TestDb;
let ctx: Ctx;
let dir: string;
let store: FsPhotoStore;

describe.skipIf(!available)('profile, bodyweight and photos (integration)', () => {
  beforeAll(async () => {
    t = await setupTestDb('body');
    dir = await mkdtemp(join(tmpdir(), 'hybridx-photos-'));
    store = new FsPhotoStore(dir);
  });
  afterAll(async () => {
    await t?.handle.close();
    await rm(dir, { recursive: true, force: true });
  });
  beforeEach(async () => {
    ctx = await t.reset();
  });

  it('creates, reads and replaces the profile', async () => {
    expect(await getProfile(ctx)).toBeNull();
    await saveProfile(ctx, { displayName: '  Test Athlete ', heightM: 1.8, goal: 'Sub-90 HYROX' });
    expect(await getProfile(ctx)).toEqual({
      displayName: 'Test Athlete',
      birthDate: null,
      heightM: 1.8,
      goal: 'Sub-90 HYROX',
      sexForNorms: null,
    });
    await saveProfile(ctx, { displayName: 'T', birthDate: '1990-06-15' });
    expect((await getProfile(ctx))?.heightM).toBeNull();
    await expect(saveProfile(ctx, { displayName: '' })).rejects.toThrow();
  });

  it('keeps one weigh-in per day and reports the trend', async () => {
    const day = await today(ctx);
    await recordWeighIn(ctx, { day: addDays(day, -40), weightKg: 84 });
    await recordWeighIn(ctx, { day: addDays(day, -2), weightKg: 82 });
    await recordWeighIn(ctx, { day, weightKg: 81.5 });
    await recordWeighIn(ctx, { day, weightKg: 81 }); // replaces today's
    const trend = await bodyweightTrend(ctx, 90);
    expect(trend.entries.map((e) => e.weightKg)).toEqual([84, 82, 81]);
    expect(trend.latest).toEqual({ day, weightKg: 81 });
    expect(trend.change30Kg).toBe(-3);
    expect(trend.entries.at(-1)?.avg7).toBe(81.5);
    await expect(recordWeighIn(ctx, { day, weightKg: 12 })).rejects.toThrow();
  });

  it('profile summary and athlete context include bodyweight; age comes from birth date', async () => {
    const day = await today(ctx);
    await saveProfile(ctx, { displayName: 'T', birthDate: '1991-01-01' });
    await recordWeighIn(ctx, { day, weightKg: 80 });
    const s = await profileSummary(ctx);
    expect(s.bodyweight.latest?.weightKg).toBe(80);
    expect(s.totals.workouts).toBe(0);
    const c = await athleteContext(ctx);
    expect(c.bodyweight.latest?.weightKg).toBe(80);
    expect(c.profile?.age).toBeGreaterThanOrEqual(35);
  });

  it('stores photos per plan slot, strips metadata, replaces a retaken slot', async () => {
    const plan = await generatePlan(ctx, '2026-01-05', 4);
    const meta = { planId: plan.id, phase: 'before', pose: 'front', takenOn: '2026-01-05' };
    const first = await uploadPhoto(ctx, store, meta, GREY);
    expect([first.width, first.height]).toEqual([8, 6]);
    const bytes = await readPhoto(ctx, store, first.id);
    expect(bytes.includes('ICC_PROFILE')).toBe(false);

    const again = await uploadPhoto(ctx, store, meta, GREY);
    expect(await listPhotos(ctx, plan.id)).toHaveLength(1);
    await expect(readPhoto(ctx, store, first.id)).rejects.toBeInstanceOf(AppError);
    expect(await readdir(join(dir, ctx.userId))).toEqual([`${again.id}.jpg`]);

    await uploadPhoto(ctx, store, { ...meta, phase: 'after', takenOn: '2026-02-01' }, GREY);
    const plans = await photoPlans(ctx);
    expect(plans).toHaveLength(1);
    expect(plans[0]!.photos.map((p) => p.phase)).toEqual(['before', 'after']);

    // Exports list photo metadata only.
    const exp = await exportAll(ctx);
    expect(exp.progressPhotos).toHaveLength(2);
    expect(JSON.stringify(exp.progressPhotos)).not.toContain('storageKey');

    await deletePhoto(ctx, store, again.id);
    expect(await listPhotos(ctx, plan.id)).toHaveLength(1);
    expect(await readdir(join(dir, ctx.userId))).toHaveLength(1);
  });

  it('rejects non-JPEG bodies and plans or photos of other users', async () => {
    const plan = await generatePlan(ctx, '2026-01-05', 4);
    const meta = { planId: plan.id, phase: 'before', pose: 'side', takenOn: '2026-01-05' };
    await expect(uploadPhoto(ctx, store, meta, Buffer.from('<svg/>'))).rejects.toMatchObject({
      code: 'invalid',
    });
    await expect(
      uploadPhoto(ctx, store, { ...meta, planId: uuidv7() }, GREY),
    ).rejects.toMatchObject({ code: 'not_found' });
    const mine = await uploadPhoto(ctx, store, meta, GREY);
    const otherId = uuidv7();
    await t.handle.db.insert(users).values({ id: otherId, username: 'other', passwordHash: 'x' });
    const other = { db: t.handle.db, userId: otherId };
    await expect(uploadPhoto(other, store, meta, GREY)).rejects.toMatchObject({
      code: 'not_found',
    });
    await expect(readPhoto(other, store, mine.id)).rejects.toMatchObject({ code: 'not_found' });
    await expect(deletePhoto(other, store, mine.id)).rejects.toMatchObject({ code: 'not_found' });
    expect(await readPhoto(ctx, store, mine.id)).toBeInstanceOf(Buffer);
  });
});
