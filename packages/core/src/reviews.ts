// Assistant reviews (docs/product/features/reviews.md, ADR-0011).
import { drafts, exercises, reviewSuggestions, reviews } from '@hybridx/db';
import { reviewInputSchema, suggestionDecisionSchema } from '@hybridx/shared';
import type { ReviewInput, SuggestionStatus } from '@hybridx/shared';
import { and, asc, count, desc, eq, inArray, isNull } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import { AppError } from './context.ts';
import type { Ctx } from './context.ts';
import { acceptDraft, rejectDraft } from './drafts.ts';
import { findExercise } from './exercises.ts';

/**
 * Validate a review and resolve its references (exercises by slug/name, drafts that must be the
 * athlete's and still pending). Used for MCP dry runs too, so problems show before anything is saved.
 */
export async function prepareReview(ctx: Ctx, raw: unknown) {
  const input: ReviewInput = reviewInputSchema.parse(raw);
  const suggestions = [];
  for (const [i, s] of input.suggestions.entries()) {
    let exercise: { id: string; name: string } | null = null;
    if (s.exercise) {
      const ex = await findExercise(ctx, s.exercise);
      if (!ex)
        throw new AppError('invalid', `Suggestion ${i + 1}: no exercise matches "${s.exercise}"`);
      exercise = { id: ex.id, name: ex.name };
    }
    if (s.draftId) {
      const [d] = await ctx.db
        .select({ status: drafts.status })
        .from(drafts)
        .where(and(eq(drafts.id, s.draftId), eq(drafts.userId, ctx.userId)));
      if (!d) throw new AppError('invalid', `Suggestion ${i + 1}: no such draft`);
      if (d.status !== 'pending')
        throw new AppError('invalid', `Suggestion ${i + 1}: draft is already ${d.status}`);
    }
    suggestions.push({ ...s, exercise });
  }
  return { ...input, suggestions };
}

export async function postReview(ctx: Ctx, raw: unknown) {
  const r = await prepareReview(ctx, raw);
  const id = uuidv7();
  await ctx.db.transaction(async (tx) => {
    await tx.insert(reviews).values({
      id,
      userId: ctx.userId,
      periodStart: r.periodStart,
      periodEnd: r.periodEnd,
      title: r.title,
      summary: r.summary,
      highlights: r.highlights,
      author: r.author,
    });
    await tx.insert(reviewSuggestions).values(
      r.suggestions.map((s, position) => ({
        id: uuidv7(),
        reviewId: id,
        position,
        category: s.category,
        title: s.title,
        detail: s.detail,
        exerciseId: s.exercise?.id ?? null,
        target: s.target ?? null,
        draftId: s.draftId ?? null,
      })),
    );
  });
  return getReview(ctx, id, { markRead: false });
}

async function suggestionsFor(ctx: Ctx, reviewIds: string[]) {
  if (!reviewIds.length) return [];
  return ctx.db
    .select({
      id: reviewSuggestions.id,
      reviewId: reviewSuggestions.reviewId,
      position: reviewSuggestions.position,
      category: reviewSuggestions.category,
      title: reviewSuggestions.title,
      detail: reviewSuggestions.detail,
      exerciseId: reviewSuggestions.exerciseId,
      exerciseName: exercises.name,
      target: reviewSuggestions.target,
      draftId: reviewSuggestions.draftId,
      draftStatus: drafts.status,
      status: reviewSuggestions.status,
      athleteNote: reviewSuggestions.athleteNote,
      decidedAt: reviewSuggestions.decidedAt,
    })
    .from(reviewSuggestions)
    .leftJoin(exercises, eq(reviewSuggestions.exerciseId, exercises.id))
    .leftJoin(drafts, eq(reviewSuggestions.draftId, drafts.id))
    .where(inArray(reviewSuggestions.reviewId, reviewIds))
    .orderBy(asc(reviewSuggestions.position));
}

export type ReviewSuggestion = Awaited<ReturnType<typeof suggestionsFor>>[number];

export async function getReview(ctx: Ctx, id: string, opts: { markRead?: boolean } = {}) {
  const [row] = await ctx.db
    .select()
    .from(reviews)
    .where(and(eq(reviews.id, id), eq(reviews.userId, ctx.userId)));
  if (!row) throw new AppError('not_found', 'No such review');
  if (opts.markRead !== false && !row.readAt) {
    row.readAt = new Date().toISOString();
    await ctx.db.update(reviews).set({ readAt: row.readAt }).where(eq(reviews.id, id));
  }
  const { userId: _user, ...review } = row;
  return { ...review, suggestions: await suggestionsFor(ctx, [id]) };
}

/** Newest first, with suggestions (statuses and the athlete's replies included). */
export async function listReviews(ctx: Ctx, limit = 10) {
  const rows = await ctx.db
    .select()
    .from(reviews)
    .where(eq(reviews.userId, ctx.userId))
    .orderBy(desc(reviews.createdAt))
    .limit(limit);
  const sugg = await suggestionsFor(
    ctx,
    rows.map((r) => r.id),
  );
  const [unread] = await ctx.db
    .select({ n: count() })
    .from(reviews)
    .where(and(eq(reviews.userId, ctx.userId), isNull(reviews.readAt)));
  return {
    unread: unread?.n ?? 0,
    reviews: rows.map(({ userId: _user, ...r }) => ({
      ...r,
      suggestions: sugg.filter((s) => s.reviewId === r.id),
    })),
  };
}

const NEXT: Record<SuggestionStatus, SuggestionStatus[]> = {
  pending: ['accepted', 'dismissed', 'done'],
  accepted: ['pending', 'dismissed', 'done'],
  dismissed: ['pending', 'accepted'],
  done: ['accepted'],
};

/**
 * The athlete reacts to a suggestion. Accepting one that carries a pending draft applies the draft;
 * dismissing it rejects the draft. A reply alone (same status) is allowed.
 */
export async function decideSuggestion(ctx: Ctx, suggestionId: string, raw: unknown) {
  const d = suggestionDecisionSchema.parse(raw);
  const [s] = await ctx.db
    .select({
      id: reviewSuggestions.id,
      status: reviewSuggestions.status,
      draftId: reviewSuggestions.draftId,
      reviewId: reviewSuggestions.reviewId,
    })
    .from(reviewSuggestions)
    .innerJoin(reviews, eq(reviewSuggestions.reviewId, reviews.id))
    .where(and(eq(reviewSuggestions.id, suggestionId), eq(reviews.userId, ctx.userId)));
  if (!s) throw new AppError('not_found', 'No such suggestion');
  const from = s.status as SuggestionStatus;
  if (d.status !== from && !NEXT[from].includes(d.status))
    throw new AppError('conflict', `Cannot go from ${from} to ${d.status}`);

  if (s.draftId && d.status !== from) {
    const [draft] = await ctx.db
      .select({ status: drafts.status })
      .from(drafts)
      .where(eq(drafts.id, s.draftId));
    if (draft?.status === 'pending') {
      if (d.status === 'accepted' || d.status === 'done') await acceptDraft(ctx, s.draftId);
      if (d.status === 'dismissed') await rejectDraft(ctx, s.draftId);
    }
  }
  await ctx.db
    .update(reviewSuggestions)
    .set({
      status: d.status,
      ...(d.note !== undefined ? { athleteNote: d.note || null } : {}),
      decidedAt: new Date().toISOString(),
    })
    .where(eq(reviewSuggestions.id, s.id));
  return getReview(ctx, s.reviewId, { markRead: false });
}
