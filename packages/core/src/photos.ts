import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { plans, progressPhotos } from '@hybridx/db';
import { photoMetaSchema } from '@hybridx/shared';
import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import { AppError } from './context.ts';
import type { Ctx } from './context.ts';
import { InvalidImageError, sanitizeJpeg } from './jpeg.ts';

/** Where photo bytes live (ADR-0010). Keys are server-generated; never pass user input. */
export interface PhotoStore {
  put(key: string, bytes: Buffer): Promise<void>;
  get(key: string): Promise<Buffer | null>;
  remove(key: string): Promise<void>;
}

const KEY = /^[0-9a-f-]{36}\/[0-9a-f-]{36}\.jpg$/;

export class FsPhotoStore implements PhotoStore {
  constructor(private readonly root: string) {}

  private path(key: string) {
    if (!KEY.test(key)) throw new Error('Invalid photo key');
    return join(this.root, key);
  }

  async put(key: string, bytes: Buffer) {
    const file = this.path(key);
    await mkdir(dirname(file), { recursive: true, mode: 0o700 });
    // Write then rename, so a crash never leaves half a photo under the real name.
    const tmp = `${file}.${process.pid}.tmp`;
    await writeFile(tmp, bytes, { mode: 0o600 });
    await rename(tmp, file);
  }

  async get(key: string) {
    try {
      return await readFile(this.path(key));
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw e;
    }
  }

  async remove(key: string) {
    await rm(this.path(key), { force: true });
  }
}

export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

export type PhotoRow = typeof progressPhotos.$inferSelect;

const publicPhoto = (p: PhotoRow) => ({
  id: p.id,
  planId: p.planId,
  phase: p.phase as 'before' | 'after',
  pose: p.pose as 'front' | 'side' | 'back',
  takenOn: p.takenOn,
  width: p.width,
  height: p.height,
  bytes: p.bytes,
  createdAt: p.createdAt,
});
export type ProgressPhoto = ReturnType<typeof publicPhoto>;

/** Save a photo into its plan/phase/pose slot, replacing what was there. */
export async function uploadPhoto(
  ctx: Ctx,
  store: PhotoStore,
  rawMeta: unknown,
  body: Buffer,
): Promise<ProgressPhoto> {
  const meta = photoMetaSchema.parse(rawMeta);
  if (body.length > MAX_PHOTO_BYTES) throw new AppError('invalid', 'Photo is larger than 5 MB');
  const [plan] = await ctx.db
    .select({ id: plans.id })
    .from(plans)
    .where(and(eq(plans.id, meta.planId), eq(plans.userId, ctx.userId)));
  if (!plan) throw new AppError('not_found', 'No such plan');

  let clean;
  try {
    clean = sanitizeJpeg(body);
  } catch (e) {
    if (e instanceof InvalidImageError) throw new AppError('invalid', e.message);
    throw e;
  }

  const id = uuidv7();
  const storageKey = `${ctx.userId}/${id}.jpg`;
  await store.put(storageKey, clean.bytes);

  const [previous] = await ctx.db
    .select()
    .from(progressPhotos)
    .where(
      and(
        eq(progressPhotos.planId, meta.planId),
        eq(progressPhotos.phase, meta.phase),
        eq(progressPhotos.pose, meta.pose),
      ),
    );
  let row: PhotoRow;
  try {
    row = await ctx.db.transaction(async (tx) => {
      if (previous) await tx.delete(progressPhotos).where(eq(progressPhotos.id, previous.id));
      const [inserted] = await tx
        .insert(progressPhotos)
        .values({
          id,
          userId: ctx.userId,
          ...meta,
          storageKey,
          bytes: clean.bytes.length,
          width: clean.width,
          height: clean.height,
        })
        .returning();
      return inserted!;
    });
  } catch (e) {
    await store.remove(storageKey);
    throw e;
  }
  if (previous) await store.remove(previous.storageKey);
  return publicPhoto(row);
}

/** Photos for one plan, or for every plan the athlete has (newest plan first). */
export async function listPhotos(ctx: Ctx, planId?: string) {
  const rows = await ctx.db
    .select()
    .from(progressPhotos)
    .where(
      and(
        eq(progressPhotos.userId, ctx.userId),
        planId ? eq(progressPhotos.planId, planId) : undefined,
      ),
    )
    .orderBy(asc(progressPhotos.takenOn));
  return rows.map(publicPhoto);
}

/** Plans that have photos, with their dates, for the profile gallery. */
export async function photoPlans(ctx: Ctx) {
  const photos = await listPhotos(ctx);
  const ids = [...new Set(photos.map((p) => p.planId).filter((x): x is string => !!x))];
  if (!ids.length) return [];
  const rows = await ctx.db
    .select({ id: plans.id, startDate: plans.startDate, weeks: plans.weeks, status: plans.status })
    .from(plans)
    .where(and(eq(plans.userId, ctx.userId), inArray(plans.id, ids)))
    .orderBy(desc(plans.startDate));
  return rows.map((p) => ({ ...p, photos: photos.filter((x) => x.planId === p.id) }));
}

export async function readPhoto(ctx: Ctx, store: PhotoStore, id: string) {
  const [row] = await ctx.db
    .select()
    .from(progressPhotos)
    .where(and(eq(progressPhotos.id, id), eq(progressPhotos.userId, ctx.userId)));
  if (!row) throw new AppError('not_found', 'No such photo');
  const bytes = await store.get(row.storageKey);
  if (!bytes) throw new AppError('not_found', 'Photo file is missing');
  return bytes;
}

export async function deletePhoto(ctx: Ctx, store: PhotoStore, id: string) {
  const [row] = await ctx.db
    .delete(progressPhotos)
    .where(and(eq(progressPhotos.id, id), eq(progressPhotos.userId, ctx.userId)))
    .returning();
  if (!row) throw new AppError('not_found', 'No such photo');
  await store.remove(row.storageKey);
}
