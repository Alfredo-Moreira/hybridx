import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  activePlan,
  createDraft,
  decideSuggestion,
  exportAll,
  getReview,
  listReviews,
  postReview,
  prepareReview,
  suggest,
} from '../src/index.ts';
import type { Ctx } from '../src/index.ts';
import { dbAvailable, setupTestDb } from './helpers.ts';
import type { TestDb } from './helpers.ts';

const available = await dbAvailable();
let t: TestDb;
let ctx: Ctx;

const review = (extra: Record<string, unknown> = {}) => ({
  periodStart: '2026-03-02',
  periodEnd: '2026-03-08',
  title: 'Week 10: strength moving, aerobic short',
  summary: 'Squat moved well. Only 40 min of easy aerobic work.',
  highlights: [
    { kind: 'win', text: 'Back squat top set up 2.5 kg' },
    { kind: 'watch', text: 'Zone 2 below 90 min' },
  ],
  suggestions: [
    {
      category: 'weight',
      title: 'Add 2.5 kg to back squat',
      detail: 'All sets hit 8 reps at RIR 2.',
      exercise: 'barbell-squat',
      target: { metric: 'weight', from: 100, to: 102.5, unit: 'kg' },
    },
    {
      category: 'time',
      title: 'Lengthen Saturday Zone 2 to 50 min',
      target: { metric: 'duration', from: 40, to: 50, unit: 'min' },
    },
  ],
  author: 'Claude',
  ...extra,
});

describe.skipIf(!available)('assistant reviews (integration)', () => {
  beforeAll(async () => {
    t = await setupTestDb('reviews');
  });
  afterAll(async () => {
    await t?.handle.close();
  });
  beforeEach(async () => {
    ctx = await t.reset();
  });

  it('posts a review with resolved exercises, lists it unread, marks it read on open', async () => {
    const r = await postReview(ctx, review());
    expect(r.suggestions.map((s) => s.status)).toEqual(['pending', 'pending']);
    expect(r.suggestions[0]!.exerciseName).toMatch(/Squat/);
    expect(r.suggestions[1]!.target).toEqual({ metric: 'duration', from: 40, to: 50, unit: 'min' });

    const list = await listReviews(ctx);
    expect(list.unread).toBe(1);
    await getReview(ctx, r.id);
    expect((await listReviews(ctx)).unread).toBe(0);
  });

  it('rejects unknown exercises, bad periods, foreign or decided drafts', async () => {
    await expect(
      prepareReview(
        ctx,
        review({ suggestions: [{ category: 'weight', title: 'x', exercise: 'no-such-lift-zz' }] }),
      ),
    ).rejects.toMatchObject({ code: 'invalid' });
    await expect(prepareReview(ctx, review({ periodStart: '2026-03-09' }))).rejects.toThrow();
    await expect(
      prepareReview(
        ctx,
        review({
          suggestions: [
            { category: 'other', title: 'x', draftId: '01900000-0000-7000-8000-000000000000' },
          ],
        }),
      ),
    ).rejects.toMatchObject({ code: 'invalid' });
    expect((await listReviews(ctx)).reviews).toHaveLength(0);
  });

  it('accepting a suggestion with a draft applies the draft; replies are kept for the next review', async () => {
    const today = await suggest(ctx, '2026-03-10');
    const draft = await createDraft(
      ctx,
      'workout',
      {
        day: '2026-03-10',
        sessionType: today.sessionType,
        title: 'Longer Zone 2',
        blocks: today.blocks,
      },
      'More aerobic time',
    );
    const r = await postReview(
      ctx,
      review({
        suggestions: [
          { category: 'time', title: 'Longer Zone 2 on Tuesday', draftId: draft.id },
          { category: 'recovery', title: 'Sleep 30 min more' },
        ],
      }),
    );
    const [withDraft, plain] = r.suggestions;

    const after = await decideSuggestion(ctx, withDraft!.id, { status: 'accepted', note: 'On it' });
    expect(after.suggestions[0]!.status).toBe('accepted');
    expect(after.suggestions[0]!.draftStatus).toBe('accepted');
    expect((await activePlan(ctx))?.days.some((d) => d.title === 'Longer Zone 2')).toBe(true);

    await decideSuggestion(ctx, plain!.id, { status: 'dismissed', note: 'Newborn at home' });
    await expect(decideSuggestion(ctx, plain!.id, { status: 'done' })).rejects.toMatchObject({
      code: 'conflict',
    });
    await decideSuggestion(ctx, withDraft!.id, { status: 'done' });

    const [latest] = (await listReviews(ctx)).reviews;
    expect(latest!.suggestions.map((s) => [s.status, s.athleteNote])).toEqual([
      ['done', 'On it'],
      ['dismissed', 'Newborn at home'],
    ]);
    expect((await exportAll(ctx)).reviews).toHaveLength(1);
  });

  it('dismissing a suggestion rejects its pending draft', async () => {
    const today = await suggest(ctx, '2026-03-10');
    const draft = await createDraft(
      ctx,
      'workout',
      { day: '2026-03-10', sessionType: today.sessionType, title: 'Extra', blocks: today.blocks },
      null,
    );
    const r = await postReview(
      ctx,
      review({ suggestions: [{ category: 'volume', title: 'Extra session', draftId: draft.id }] }),
    );
    const out = await decideSuggestion(ctx, r.suggestions[0]!.id, { status: 'dismissed' });
    expect(out.suggestions[0]!.draftStatus).toBe('rejected');
  });
});
