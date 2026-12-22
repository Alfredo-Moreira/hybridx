import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import {
  activePlan,
  decideSuggestion,
  listDrafts,
  listReviews,
  searchExercises,
} from '@hybridx/core';
import { loadMcpConfig } from '../src/config.ts';
import { buildMcpHttpServer, tokenMatches } from '../src/http.ts';
import { dbAvailable, setupTestDb } from '../../../packages/core/test/helpers.ts';
import type { TestDb } from '../../../packages/core/test/helpers.ts';

const TOKEN = 'a'.repeat(64);
const available = await dbAvailable();
let t: TestDb;
let server: Server;
let base: URL;

async function connectClient(token = TOKEN) {
  const client = new Client({ name: 'test', version: '1.0.0' });
  const transport = new StreamableHTTPClientTransport(new URL('/mcp', base), {
    requestInit: { headers: { authorization: `Bearer ${token}` } },
  });
  await client.connect(transport);
  return client;
}

type ToolResult = { structuredContent?: Record<string, unknown>; isError?: boolean };
async function call(client: Client, name: string, args: Record<string, unknown> = {}) {
  const res = (await client.callTool({ name, arguments: args })) as ToolResult;
  // Tool results are loosely typed JSON; tests poke into them freely.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return res.structuredContent as Record<string, any>;
}

describe('tokenMatches', () => {
  it('accepts only the exact token', () => {
    expect(tokenMatches(TOKEN, TOKEN)).toBe(true);
    expect(tokenMatches(`${TOKEN}x`, TOKEN)).toBe(false);
    expect(tokenMatches('', TOKEN)).toBe(false);
    expect(tokenMatches(undefined, TOKEN)).toBe(false);
  });
});

describe.skipIf(!available)('MCP server (integration)', () => {
  beforeAll(async () => {
    t = await setupTestDb('mcp');
  });
  afterAll(async () => {
    server?.close();
    await t?.handle.close();
  });
  beforeEach(async () => {
    server?.close();
    const ctx = await t.reset();
    const config = loadMcpConfig({
      DATABASE_URL: 'postgresql://unused',
      MCP_AUTH_TOKEN: TOKEN,
      MCP_ALLOWED_ORIGINS: 'http://allowed.test',
    });
    server = buildMcpHttpServer(config, ctx);
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    base = new URL(`http://127.0.0.1:${(server.address() as AddressInfo).port}`);
  });

  it('rejects missing or wrong tokens before MCP handling', async () => {
    const body = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' });
    const headers = {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
    };
    expect((await fetch(new URL('/mcp', base), { method: 'POST', headers, body })).status).toBe(
      401,
    );
    const wrong = await fetch(new URL('/mcp', base), {
      method: 'POST',
      headers: { ...headers, authorization: 'Bearer nope' },
      body,
    });
    expect(wrong.status).toBe(401);
  });

  it('rejects unknown browser origins (DNS rebinding)', async () => {
    const res = await fetch(new URL('/mcp', base), {
      method: 'POST',
      headers: {
        authorization: `Bearer ${TOKEN}`,
        origin: 'http://evil.test',
        'content-type': 'application/json',
      },
      body: '{}',
    });
    expect(res.status).toBe(403);
  });

  it('lists the documented tools, resources and prompts', async () => {
    const client = await connectClient();
    const tools = (await client.listTools()).tools.map((x) => x.name).sort();
    expect(tools).toEqual(
      [
        'add_note',
        'create_exercise',
        'export_data',
        'get_athlete_context',
        'get_bodyweight_trend',
        'get_muscle_recovery',
        'get_exercise_history',
        'get_personal_records',
        'get_progression_suggestion',
        'get_reviews',
        'get_readiness_trend',
        'get_training_load',
        'get_training_summary',
        'get_workouts',
        'log_workout',
        'post_review',
        'propose_plan',
        'propose_workout',
        'record_readiness',
        'record_weigh_in',
        'search_exercises',
        'suggest_workout',
      ].sort(),
    );
    expect(tools.some((n) => n.startsWith('delete'))).toBe(false);
    // Progress photos never go through MCP (ADR-0010).
    expect(tools.some((n) => n.includes('photo'))).toBe(false);
    const resources = (await client.listResources()).resources.map((r) => r.uri);
    expect(resources).toEqual(
      expect.arrayContaining([
        'hybridx://athlete/context',
        'hybridx://methodology',
        'hybridx://exercises/catalog',
      ]),
    );
    const prompts = (await client.listPrompts()).prompts.map((p) => p.name);
    expect(prompts).toEqual(
      expect.arrayContaining([
        'weekly-review',
        'pre-workout-check',
        'plan-hyrox-block',
        'deload-check',
      ]),
    );
    await client.close();
  });

  it('read tools return data with rule explanations', async () => {
    const client = await connectClient();
    const ctx = await call(client, 'get_athlete_context');
    expect(ctx.ok).toBe(true);
    expect(ctx.settings).toBeDefined();
    const s = await call(client, 'suggest_workout', { date: '2026-12-07' });
    expect(s.sessionType).toBe('lower_heavy');
    expect(s.rules.map((r: { id: string }) => r.id)).toContain('TEMPLATE');
    const found = await call(client, 'search_exercises', { query: 'wall ball' });
    expect(found.exercises[0].slug).toBe('wall-balls');
    await client.close();
  });

  it('errors come back as values', async () => {
    const client = await connectClient();
    const res = await call(client, 'get_exercise_history', { exercise: 'no-such-exercise' });
    expect(res).toMatchObject({ ok: false });
    expect(res.error).toContain('not_found');
    await client.close();
  });

  it('writes are dry-run by default, idempotent, and land as drafts/review items', async () => {
    const client = await connectClient();
    const input = {
      name: 'Sandbag to shoulder',
      modality: 'conditioning',
      movementPattern: 'hinge',
      trackingType: 'weight_reps',
      idempotency_key: 'create-sbts-001',
    };

    const dry = await call(client, 'create_exercise', input);
    expect(dry).toMatchObject({ ok: true, dry_run: true });
    const exact = async () =>
      (await searchExercises(t.ctx, { query: 'Sandbag to shoulder', status: 'any' })).filter(
        (e) => e.name === 'Sandbag to shoulder',
      );
    expect(await exact()).toHaveLength(0);

    const real = await call(client, 'create_exercise', { ...input, dry_run: false });
    const again = await call(client, 'create_exercise', { ...input, dry_run: false });
    expect(again.exercise.id).toBe(real.exercise.id);
    expect(real.exercise.status).toBe('review');
    expect(await exact()).toHaveLength(1);

    const days = [
      'lower_heavy',
      'intervals',
      'zone2',
      'upper_strength',
      'rest',
      'long_zone2',
      'rest',
    ].map((session_type, i) => ({
      day: `2026-12-${String(7 + i).padStart(2, '0')}`,
      session_type,
    }));
    const plan = await call(client, 'propose_plan', {
      start_date: '2026-12-07',
      rationale: 'test',
      days,
      dry_run: false,
      idempotency_key: 'plan-0000001',
    });
    expect(plan.warnings).toEqual([]);
    expect(await activePlan(t.ctx)).toBeNull();
    expect((await listDrafts(t.ctx)).map((d) => d.id)).toContain(plan.draft_id);
    await client.close();
  });

  it('post_review previews, posts once per key, and get_reviews returns the athlete reactions', async () => {
    const client = await connectClient();
    const input = {
      periodStart: '2026-03-02',
      periodEnd: '2026-03-08',
      title: 'Week 10 review',
      summary: 'Good strength week; aerobic time is short.',
      highlights: [{ kind: 'watch', text: 'Zone 2 under 90 min' }],
      suggestions: [
        {
          category: 'time',
          title: 'Lengthen Zone 2 to 50 min',
          target: { metric: 'duration', from: 40, to: 50, unit: 'min' },
        },
      ],
      author: 'Claude',
      idempotency_key: 'review-week-10',
    };
    const dry = await call(client, 'post_review', input);
    expect(dry).toMatchObject({ ok: true, dry_run: true });
    expect((await listReviews(t.ctx)).reviews).toHaveLength(0);

    const real = await call(client, 'post_review', { ...input, dry_run: false });
    const again = await call(client, 'post_review', { ...input, dry_run: false });
    expect(again.review_id).toBe(real.review_id);
    const [posted] = (await listReviews(t.ctx)).reviews;
    await decideSuggestion(t.ctx, posted!.suggestions[0]!.id, {
      status: 'dismissed',
      note: 'Short on time this month',
    });

    const back = await call(client, 'get_reviews', {});
    expect(back.result[0].suggestions[0]).toMatchObject({
      status: 'dismissed',
      athleteNote: 'Short on time this month',
    });
    // An empty suggestion list fails the SDK's input-schema check before the tool runs.
    const bad = await client.callTool({
      name: 'post_review',
      arguments: { ...input, suggestions: [] },
    });
    expect(bad.isError).toBe(true);
    expect((await listReviews(t.ctx)).reviews).toHaveLength(1);
    await client.close();
  });

  it('propose_plan reports invariant violations as warnings', async () => {
    const client = await connectClient();
    const days = ['lower_heavy', 'hyrox'].map((session_type, i) => ({
      day: `2026-12-0${7 + i}`,
      session_type,
    }));
    const res = await call(client, 'propose_plan', {
      start_date: '2026-12-07',
      rationale: 'x',
      days,
      idempotency_key: 'plan-0000002',
    });
    expect(res.dry_run).toBe(true);
    expect(res.warnings.map((w: { id: string }) => w.id)).toContain('WEEK-NO-B2B-HARD-LEGS');
    await client.close();
  });
});
