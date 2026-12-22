import * as core from '@hybridx/core';
import {
  loginSchema,
  localDate,
  readinessInputSchema,
  userSettingsSchema,
  uuid,
} from '@hybridx/shared';
import { EQUIPMENT, EXERCISE_STATUSES, TRAINING_PATHS } from '@hybridx/shared';
import { sql } from 'drizzle-orm';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { createSession, deleteSession, verifyLogin } from '../auth.ts';

const idParam = z.object({ id: uuid });
const int = (min: number, max: number) => z.coerce.number().int().min(min).max(max);

export async function registerRoutes(app: FastifyInstance): Promise<void> {
  const { db, config } = app;

  // ------------------------------------------------------------------ health
  app.get('/api/health', async (_req, reply) => {
    try {
      await db.execute(sql`select 1`);
      return { ok: true, version: config.APP_VERSION };
    } catch {
      return reply.status(503).send({ ok: false });
    }
  });

  // ------------------------------------------------------------------ auth
  app.post(
    '/api/auth/login',
    { config: { rateLimit: { max: config.LOGIN_MAX_ATTEMPTS, timeWindow: '15 minutes' } } },
    async (req, reply) => {
      const { username, password } = loginSchema.parse(req.body);
      const userId = await verifyLogin(db, username, password);
      if (!userId)
        return reply
          .status(401)
          .send({ type: 'about:blank', title: 'Wrong username or password', status: 401 });
      const { token, expiresAt } = await createSession(db, userId, config.SESSION_TTL_DAYS);
      reply.setCookie(app.cookieName, token, {
        httpOnly: true,
        secure: config.COOKIE_SECURE,
        sameSite: 'strict',
        path: '/',
        expires: expiresAt,
      });
      return { ok: true };
    },
  );

  app.post('/api/auth/logout', async (req, reply) => {
    const token = req.cookies[app.cookieName];
    if (token) await deleteSession(db, token);
    reply.clearCookie(app.cookieName, { path: '/' });
    return { ok: true };
  });

  app.get('/api/auth/me', async (req) => {
    const ctx = app.requireUser(req);
    return { userId: ctx.userId };
  });

  // ------------------------------------------------------------------ settings
  app.get('/api/settings', async (req) => core.getSettings(app.requireUser(req)));
  app.put('/api/settings', async (req) =>
    core.updateSettings(app.requireUser(req), userSettingsSchema.partial().parse(req.body)),
  );

  app.put('/api/settings/path', async (req) => {
    const b = z.object({ path: z.enum(TRAINING_PATHS) }).parse(req.body);
    return core.setTrainingPath(app.requireUser(req), b.path);
  });
  app.get('/api/recovery', async (req) => core.muscleRecoveryNow(app.requireUser(req)));

  // ------------------------------------------------------------------ profile and bodyweight
  app.get('/api/profile', async (req) => core.profileSummary(app.requireUser(req)));
  app.put('/api/profile', async (req) => core.saveProfile(app.requireUser(req), req.body));
  app.get('/api/weigh-ins', async (req) => {
    const q = z.object({ days: int(7, 730).default(90) }).parse(req.query);
    return core.bodyweightTrend(app.requireUser(req), q.days);
  });
  app.put('/api/weigh-ins', async (req) => core.recordWeighIn(app.requireUser(req), req.body));

  // ------------------------------------------------------------------ population comparison (ADR-0012)
  app.get('/api/comparison', async (req) => core.populationComparison(app.requireUser(req)));
  app.put('/api/fitness-tests', async (req) =>
    core.recordFitnessTest(app.requireUser(req), req.body),
  );

  // ------------------------------------------------------------------ assistant reviews (ADR-0011)
  app.get('/api/reviews', async (req) => {
    const q = z.object({ limit: int(1, 50).default(10) }).parse(req.query);
    return core.listReviews(app.requireUser(req), q.limit);
  });
  app.get('/api/reviews/:id', async (req) =>
    core.getReview(app.requireUser(req), idParam.parse(req.params).id),
  );
  app.post('/api/review-suggestions/:id', async (req) =>
    core.decideSuggestion(app.requireUser(req), idParam.parse(req.params).id, req.body),
  );

  // ------------------------------------------------------------------ progress photos (ADR-0010)
  app.addContentTypeParser('image/jpeg', { parseAs: 'buffer' }, (_req, body, done) =>
    done(null, body),
  );
  app.get('/api/photos', async (req) => {
    const q = z.object({ planId: uuid.optional() }).parse(req.query);
    return core.listPhotos(app.requireUser(req), q.planId);
  });
  app.get('/api/photos/plans', async (req) => core.photoPlans(app.requireUser(req)));
  app.post(
    '/api/photos',
    {
      bodyLimit: core.MAX_PHOTO_BYTES,
      config: { rateLimit: { max: 30, timeWindow: '1 hour' } },
    },
    async (req, reply) => {
      const ctx = app.requireUser(req);
      if (!Buffer.isBuffer(req.body)) return reply.status(415).send({ title: 'JPEG only' });
      const photo = await core.uploadPhoto(ctx, app.photos, req.query, req.body);
      return reply.status(201).send(photo);
    },
  );
  app.get('/api/photos/:id', async (req, reply) => {
    const bytes = await core.readPhoto(
      app.requireUser(req),
      app.photos,
      idParam.parse(req.params).id,
    );
    return reply
      .type('image/jpeg')
      .header('Cache-Control', 'private, no-store')
      .header('X-Content-Type-Options', 'nosniff')
      .send(bytes);
  });
  app.delete('/api/photos/:id', async (req) => {
    await core.deletePhoto(app.requireUser(req), app.photos, idParam.parse(req.params).id);
    return { ok: true };
  });

  // ------------------------------------------------------------------ exercises
  const exerciseQuery = z.object({
    ids: z
      .string()
      .optional()
      .transform((v) => (v ? v.split(',').filter(Boolean) : undefined))
      .pipe(z.array(uuid).max(200).optional()),
    query: z.string().max(100).optional(),
    pattern: z.string().max(40).optional(),
    modality: z.string().max(40).optional(),
    equipment: z.enum(EQUIPMENT).optional(),
    status: z.enum([...EXERCISE_STATUSES, 'any']).optional(),
    limit: int(1, 200).optional(),
    offset: int(0, 10_000).optional(),
  });
  app.get('/api/exercises', async (req) =>
    core.searchExercises(app.requireUser(req), exerciseQuery.parse(req.query)),
  );
  app.post('/api/exercises', async (req, reply) =>
    reply.status(201).send(await core.createExercise(app.requireUser(req), req.body, 'user')),
  );
  app.patch('/api/exercises/:id', async (req) => {
    const { id } = idParam.parse(req.params);
    return core.updateExercise(app.requireUser(req), id, req.body);
  });
  app.post('/api/exercises/:id/status', async (req) => {
    const { id } = idParam.parse(req.params);
    const { status } = z.object({ status: z.enum(EXERCISE_STATUSES) }).parse(req.body);
    return core.setExerciseStatus(app.requireUser(req), id, status);
  });
  app.get('/api/exercises/:id/previous', async (req) => {
    const { id } = idParam.parse(req.params);
    const { exclude } = z.object({ exclude: uuid.optional() }).parse(req.query);
    const res = await core.exposures(app.requireUser(req), [id], {
      limit: 1,
      excludeWorkoutId: exclude,
    });
    return res[id]?.[0] ?? null;
  });
  app.get('/api/exercises/:id/history', async (req) => {
    const { id } = idParam.parse(req.params);
    return core.exerciseHistory(app.requireUser(req), id);
  });

  // ------------------------------------------------------------------ workouts
  app.get('/api/workouts', async (req) => {
    const q = z
      .object({
        from: z.string().optional(),
        to: z.string().optional(),
        limit: int(1, 200).optional(),
      })
      .parse(req.query);
    return core.listWorkouts(app.requireUser(req), q);
  });
  app.get('/api/workouts/:id', async (req) =>
    core.getWorkout(app.requireUser(req), idParam.parse(req.params).id),
  );
  app.put('/api/workouts/:id', async (req) => {
    const { id } = idParam.parse(req.params);
    const body = z.object({ id: uuid }).loose().parse(req.body);
    if (body.id !== id)
      throw Object.assign(new Error('Body id must match the URL'), { statusCode: 400 });
    return core.saveWorkout(app.requireUser(req), body);
  });
  app.delete('/api/workouts/:id', async (req, reply) => {
    await core.deleteWorkout(app.requireUser(req), idParam.parse(req.params).id);
    return reply.status(204).send();
  });

  // ------------------------------------------------------------------ readiness
  app.get('/api/readiness', async (req) => {
    const ctx = app.requireUser(req);
    const q = z.object({ days: int(1, 365).default(14) }).parse(req.query);
    return core.readinessTrend(ctx, await core.today(ctx), q.days);
  });
  app.put('/api/readiness', async (req) =>
    core.recordReadiness(app.requireUser(req), readinessInputSchema.parse(req.body)),
  );

  // ------------------------------------------------------------------ suggestions and plans
  app.get('/api/suggestions/today', async (req) => {
    const q = z
      .object({ date: localDate.optional(), minutes: int(15, 240).optional() })
      .parse(req.query);
    return core.suggest(app.requireUser(req), q.date, { sessionMinutes: q.minutes });
  });
  app.get('/api/suggestions/week', async (req) => {
    const q = z
      .object({ start: localDate.optional(), week: int(0, 52).default(0) })
      .parse(req.query);
    return core.suggestWeek(app.requireUser(req), q.start, q.week);
  });
  app.post('/api/plans/generate', async (req) => {
    const b = z.object({ startDate: localDate, weeks: int(1, 12).default(4) }).parse(req.body);
    return core.generatePlan(app.requireUser(req), b.startDate, b.weeks);
  });
  app.get('/api/plans/active', async (req) => core.activePlan(app.requireUser(req)));

  // ------------------------------------------------------------------ drafts (assistant proposals)
  app.get('/api/drafts', async (req) => {
    const ctx = app.requireUser(req);
    const [drafts, exercises] = await Promise.all([
      core.listDrafts(ctx),
      core.searchExercises(ctx, { status: 'review' }),
    ]);
    return { drafts, exercises };
  });
  app.post('/api/drafts/:id/accept', async (req) =>
    core.acceptDraft(app.requireUser(req), idParam.parse(req.params).id),
  );
  app.post('/api/drafts/:id/reject', async (req) => {
    await core.rejectDraft(app.requireUser(req), idParam.parse(req.params).id);
    return { ok: true };
  });

  // ------------------------------------------------------------------ analytics and export
  app.get('/api/analytics/summary', async (req) => {
    const q = z.object({ weeks: int(1, 26).default(4) }).parse(req.query);
    return core.trainingSummary(app.requireUser(req), q.weeks);
  });
  app.get('/api/analytics/load', async (req) => {
    const q = z.object({ days: int(7, 365).default(42) }).parse(req.query);
    return core.trainingLoad(app.requireUser(req), q.days);
  });
  app.get('/api/records', async (req) => core.currentRecords(app.requireUser(req)));
  app.get('/api/export.json', async (req, reply) => {
    const data = await core.exportAll(app.requireUser(req));
    return reply
      .header('Content-Disposition', 'attachment; filename="hybridx-export.json"')
      .send(data);
  });
  app.get('/api/export/sets.csv', async (req, reply) => {
    const csv = await core.exportSetsCsv(app.requireUser(req));
    return reply
      .type('text/csv; charset=utf-8')
      .header('Content-Disposition', 'attachment; filename="hybridx-sets.csv"')
      .send(csv);
  });
}
