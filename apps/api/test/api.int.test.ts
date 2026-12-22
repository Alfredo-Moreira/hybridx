import { readFileSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { uuidv7 } from 'uuidv7';
import { postReview } from '@hybridx/core';
import { buildApp } from '../src/app.ts';
import { createUser } from '../src/auth.ts';
import { loadConfig } from '../src/config.ts';
import { dbAvailable, setupTestDb } from '../../../packages/core/test/helpers.ts';
import type { TestDb } from '../../../packages/core/test/helpers.ts';

const available = await dbAvailable();
let t: TestDb;
let app: FastifyInstance;
let cookie = '';
let setCookie = '';
const PASSWORD = 'correct horse battery staple';
const GREY = readFileSync(
  new URL('../../../packages/core/test/fixtures/grey-8x6.jpg', import.meta.url),
);
let photosDir = '';
const H = { 'x-requested-with': 'hybridx', 'content-type': 'application/json' };

async function login(username = 'athlete', password = PASSWORD) {
  return app.inject({
    method: 'POST',
    url: '/api/auth/login',
    headers: H,
    payload: { username, password },
  });
}

describe.skipIf(!available)('API (integration)', () => {
  beforeAll(async () => {
    t = await setupTestDb('api');
    photosDir = await mkdtemp(join(tmpdir(), 'hybridx-api-photos-'));
    const config = loadConfig({
      PHOTOS_DIR: photosDir,
      DATABASE_URL: 'postgresql://unused',
      PUBLIC_ORIGIN: 'https://hybridx.example.test',
      LOG_LEVEL: 'silent',
      LOGIN_MAX_ATTEMPTS: '1000',
    });
    app = await buildApp(config, t.handle.db);
  });
  afterAll(async () => {
    await app?.close();
    await t?.handle.close();
    await rm(photosDir, { recursive: true, force: true });
  });
  beforeEach(async () => {
    await t.reset();
    await createUser(t.handle.db, 'athlete', PASSWORD);
    const res = await login();
    setCookie = res.headers['set-cookie'] as string;
    cookie = setCookie.split(';')[0]!;
  });

  it('health endpoints answer without auth', async () => {
    expect((await app.inject('/healthz')).json()).toEqual({ ok: true });
    expect((await app.inject('/api/health')).statusCode).toBe(200);
  });

  it('sets a secure, httpOnly, SameSite=Strict __Host- cookie', () => {
    expect(setCookie).toMatch(/^__Host-hx_session=/);
    expect(setCookie).toMatch(/HttpOnly/);
    expect(setCookie).toMatch(/Secure/);
    expect(setCookie).toMatch(/SameSite=Strict/);
  });

  it('rejects wrong passwords and unknown users identically', async () => {
    const wrong = await login('athlete', 'nope-nope-nope');
    const ghost = await login('ghost', 'nope-nope-nope');
    expect(wrong.statusCode).toBe(401);
    expect(ghost.statusCode).toBe(401);
    expect(wrong.json().title).toBe(ghost.json().title);
  });

  it('rate-limits login attempts', async () => {
    const strict = await buildApp(
      loadConfig({
        DATABASE_URL: 'postgresql://unused',
        PUBLIC_ORIGIN: 'https://x.test',
        LOG_LEVEL: 'silent',
        LOGIN_MAX_ATTEMPTS: '2',
      }),
      t.handle.db,
    );
    const attempt = () =>
      strict.inject({
        method: 'POST',
        url: '/api/auth/login',
        headers: H,
        payload: { username: 'athlete', password: 'wrong-wrong-wrong' },
      });
    expect((await attempt()).statusCode).toBe(401);
    expect((await attempt()).statusCode).toBe(401);
    expect((await attempt()).statusCode).toBe(429);
    await strict.close();
  });

  it('requires a session for API data', async () => {
    const res = await app.inject('/api/settings');
    expect(res.statusCode).toBe(401);
    expect(res.headers['content-type']).toContain('application/problem+json');
  });

  it('blocks mutating requests without the CSRF header', async () => {
    const res = await app.inject({
      method: 'PUT',
      url: '/api/settings',
      headers: { cookie, 'content-type': 'application/json' },
      payload: { unitSystem: 'imperial' },
    });
    expect(res.statusCode).toBe(403);
  });

  it('sends security headers', async () => {
    const res = await app.inject('/healthz');
    expect(res.headers['content-security-policy']).toContain("default-src 'self'");
    expect(res.headers['x-frame-options']).toBeDefined();
    expect(res.headers['referrer-policy']).toBe('no-referrer');
    expect(res.headers['strict-transport-security']).toBeDefined();
  });

  it('logs a workout end to end: suggestion → save → PR → previous → export', async () => {
    const auth = { ...H, cookie };
    const suggestion = (
      await app.inject({ url: '/api/suggestions/today?date=2026-12-07', headers: { cookie } })
    ).json();
    expect(suggestion.sessionType).toBe('lower_heavy');
    const squatId = suggestion.blocks[0].prescription.items[0].exerciseId;

    const id = uuidv7();
    const doc = {
      id,
      title: suggestion.title,
      startedAt: '2026-12-07T07:00:00.000Z',
      endedAt: '2026-12-07T08:00:00.000Z',
      sessionRpe: 7,
      durationS: 3600,
      sessionType: 'lower_heavy',
      blocks: [
        {
          id: uuidv7(),
          position: 0,
          kind: 'straight',
          sets: [
            { id: uuidv7(), exerciseId: squatId, position: 0, weightKg: 100, reps: 8, rir: 2 },
          ],
        },
      ],
    };
    const saved = await app.inject({
      method: 'PUT',
      url: `/api/workouts/${id}`,
      headers: auth,
      payload: doc,
    });
    expect(saved.statusCode).toBe(200);
    expect(saved.json().records.length).toBeGreaterThan(0);

    const stale = await app.inject({
      method: 'PUT',
      url: `/api/workouts/${id}`,
      headers: auth,
      payload: { ...doc, version: 0 },
    });
    expect(stale.statusCode).toBe(409);

    const prev = (
      await app.inject({ url: `/api/exercises/${squatId}/previous`, headers: { cookie } })
    ).json();
    expect(prev.sets[0]).toMatchObject({ weightKg: 100, reps: 8 });

    const csv = await app.inject({ url: '/api/export/sets.csv', headers: { cookie } });
    expect(csv.headers['content-type']).toContain('text/csv');
    expect(csv.body.split('\n')[1]).toContain('100');
  });

  it('validates input with problem details', async () => {
    const res = await app.inject({
      method: 'PUT',
      url: '/api/readiness',
      headers: { ...H, cookie },
      payload: { day: '2026-12-07', sleep: 9 },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json().detail.length).toBeGreaterThan(0);
  });

  it('logout ends the session server-side', async () => {
    await app.inject({
      method: 'POST',
      url: '/api/auth/logout',
      headers: { 'x-requested-with': 'hybridx', cookie },
    });
    expect((await app.inject({ url: '/api/auth/me', headers: { cookie } })).statusCode).toBe(401);
  });

  it('chooses and switches the training path; the old plan stops being active (ADR-0013)', async () => {
    const before = (await app.inject({ url: '/api/settings', headers: { cookie } })).json();
    expect(before.training.path).toBeNull();
    const choose = await app.inject({
      method: 'PUT',
      url: '/api/settings/path',
      headers: { ...H, cookie },
      payload: { path: 'hybrid' },
    });
    expect(choose.json().training).toMatchObject({ path: 'hybrid' });
    expect(choose.json().training.pathSince).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    const gen = await app.inject({
      method: 'POST',
      url: '/api/plans/generate',
      headers: { ...H, cookie },
      payload: { startDate: '2026-12-07', weeks: 1 },
    });
    expect(gen.statusCode).toBe(200);
    expect(
      (await app.inject({ url: '/api/plans/active', headers: { cookie } })).json(),
    ).not.toBeNull();

    const sw = await app.inject({
      method: 'PUT',
      url: '/api/settings/path',
      headers: { ...H, cookie },
      payload: { path: 'bodybuilding' },
    });
    expect(sw.json().training.path).toBe('bodybuilding');
    const active = await app.inject({ url: '/api/plans/active', headers: { cookie } });
    expect(active.body === '' || active.json() === null).toBe(true);
    const today = await app.inject({
      url: '/api/suggestions/today?date=2026-12-07',
      headers: { cookie },
    });
    expect(today.json().rules.map((r: { id: string }) => r.id)).toContain('BB-RECOVERY-SPLIT');
    const bad = await app.inject({
      method: 'PUT',
      url: '/api/settings/path',
      headers: { ...H, cookie },
      payload: { path: 'powerlifting' },
    });
    expect(bad.statusCode).toBe(400);
  });

  it('reports muscle recovery', async () => {
    const res = await app.inject({ url: '/api/recovery', headers: { cookie } });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.threshold).toBe(60);
    expect(body.muscles).toHaveLength(10);
    expect(body.muscles[0]).toMatchObject({ group: 'chest', recovery: 100, ready: true });
  });

  it('profile and weigh-ins round-trip', async () => {
    const put = await app.inject({
      method: 'PUT',
      url: '/api/profile',
      headers: { ...H, cookie },
      payload: { displayName: 'Test Athlete', heightM: 1.78 },
    });
    expect(put.statusCode).toBe(200);
    const day = '2026-03-02';
    for (const weightKg of [80.4, 80.1]) {
      const w = await app.inject({
        method: 'PUT',
        url: '/api/weigh-ins',
        headers: { ...H, cookie },
        payload: { day, weightKg },
      });
      expect(w.statusCode).toBe(200);
    }
    const prof = (await app.inject({ url: '/api/profile', headers: { cookie } })).json();
    expect(prof.profile.displayName).toBe('Test Athlete');
    const bad = await app.inject({
      method: 'PUT',
      url: '/api/weigh-ins',
      headers: { ...H, cookie },
      payload: { day, weightKg: 999 },
    });
    expect(bad.statusCode).toBe(400);
  });

  it('uploads a JPEG photo privately; rejects other types and missing CSRF header', async () => {
    const plan = (
      await app.inject({
        method: 'POST',
        url: '/api/plans/generate',
        headers: { ...H, cookie },
        payload: { startDate: '2026-03-02', weeks: 4 },
      })
    ).json();
    const url = `/api/photos?planId=${plan.id}&phase=before&pose=front&takenOn=2026-03-02`;
    const jpeg = { 'x-requested-with': 'hybridx', 'content-type': 'image/jpeg', cookie };

    const noCsrf = await app.inject({
      method: 'POST',
      url,
      headers: { 'content-type': 'image/jpeg', cookie },
      payload: GREY,
    });
    expect(noCsrf.statusCode).toBe(403);
    const png = await app.inject({
      method: 'POST',
      url,
      headers: { ...jpeg, 'content-type': 'image/png' },
      payload: GREY,
    });
    expect(png.statusCode).toBe(415);
    const fake = await app.inject({
      method: 'POST',
      url,
      headers: jpeg,
      payload: Buffer.from('<svg/>'),
    });
    expect(fake.statusCode).toBe(400);
    const anon = await app.inject({
      method: 'POST',
      url,
      headers: { 'x-requested-with': 'hybridx', 'content-type': 'image/jpeg' },
      payload: GREY,
    });
    expect(anon.statusCode).toBe(401);

    const up = await app.inject({ method: 'POST', url, headers: jpeg, payload: GREY });
    expect(up.statusCode).toBe(201);
    const { id } = up.json();
    const got = await app.inject({ url: `/api/photos/${id}`, headers: { cookie } });
    expect(got.statusCode).toBe(200);
    expect(got.headers['content-type']).toBe('image/jpeg');
    expect(got.headers['cache-control']).toBe('private, no-store');
    expect((await app.inject(`/api/photos/${id}`)).statusCode).toBe(401);

    const del = await app.inject({
      method: 'DELETE',
      url: `/api/photos/${id}`,
      headers: { 'x-requested-with': 'hybridx', cookie },
    });
    expect(del.statusCode).toBe(200);
    expect((await app.inject({ url: `/api/photos/${id}`, headers: { cookie } })).statusCode).toBe(
      404,
    );
  });

  it('lists reviews, marks them read, and records reactions with a reply', async () => {
    const me = (await app.inject({ url: '/api/auth/me', headers: { cookie } })).json();
    const posted = await postReview(
      { db: t.handle.db, userId: me.userId },
      {
        periodStart: '2026-03-02',
        periodEnd: '2026-03-08',
        title: 'Week 10',
        summary: '<b>not html</b>',
        suggestions: [{ category: 'reps', title: 'Add a rep to pull-ups' }],
      },
    );
    const list = (await app.inject({ url: '/api/reviews', headers: { cookie } })).json();
    expect(list.unread).toBe(1);
    const one = (
      await app.inject({ url: `/api/reviews/${posted.id}`, headers: { cookie } })
    ).json();
    expect(one.summary).toBe('<b>not html</b>');
    expect((await app.inject({ url: '/api/reviews', headers: { cookie } })).json().unread).toBe(0);

    const sid = one.suggestions[0].id;
    const decided = await app.inject({
      method: 'POST',
      url: `/api/review-suggestions/${sid}`,
      headers: { ...H, cookie },
      payload: { status: 'accepted', note: 'Will try Friday' },
    });
    expect(decided.statusCode).toBe(200);
    expect(decided.json().suggestions[0]).toMatchObject({
      status: 'accepted',
      athleteNote: 'Will try Friday',
    });
    const bad = await app.inject({
      method: 'POST',
      url: `/api/review-suggestions/${sid}`,
      headers: { ...H, cookie },
      payload: { status: 'maybe' },
    });
    expect(bad.statusCode).toBe(400);
  });
});
