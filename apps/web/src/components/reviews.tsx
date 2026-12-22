// Assistant reviews in the app (docs/product/features/reviews.md, ADR-0011).
// Review text comes from an LLM: it is rendered as plain text only (React escaping, no Markdown).
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link } from 'react-router';
import { api } from '../lib/api.ts';
import { fmtDay } from '../lib/format.ts';
import type { Review, ReviewList, ReviewSuggestion } from '../lib/types.ts';
import { Button, Card, ErrorNote, inputClass } from './ui.tsx';

const CATEGORY: Record<ReviewSuggestion['category'], string> = {
  weight: 'Weight',
  reps: 'Reps',
  time: 'Time',
  distance: 'Distance',
  pace: 'Pace',
  volume: 'Volume',
  intensity: 'Intensity',
  frequency: 'Frequency',
  recovery: 'Recovery',
  bodyweight: 'Bodyweight',
  technique: 'Technique',
  other: 'Other',
};

const STATUS: Record<ReviewSuggestion['status'], string> = {
  pending: 'Open',
  accepted: 'Doing it',
  dismissed: 'Not now',
  done: 'Done',
};

export function useReviews(limit = 10) {
  return useQuery({
    queryKey: ['reviews', limit],
    queryFn: () => api<ReviewList>(`/api/reviews?limit=${limit}`),
  });
}

export const openCount = (r: Review) =>
  r.suggestions.filter((s) => s.status === 'pending' || s.status === 'accepted').length;

export const period = (r: Review) =>
  r.periodStart === r.periodEnd
    ? fmtDay(r.periodStart)
    : `${fmtDay(r.periodStart)} – ${fmtDay(r.periodEnd)}`;

/** Today: the newest unread review, if any. */
export function NewReviewCard() {
  const q = useReviews(5);
  const r = q.data?.reviews.find((x) => !x.readAt);
  if (!r) return null;
  return (
    <Link
      to={`/reviews/${r.id}`}
      className="block rounded-card border-l-4 border-blue bg-surface p-4"
      aria-label={`New review: ${r.title}`}
    >
      <p className="text-sm text-ink-2">New review from {r.author}</p>
      <p className="mt-1 font-semibold">{r.title}</p>
      <p className="mt-1 text-sm text-ink-2">
        {r.suggestions.length} {r.suggestions.length === 1 ? 'suggestion' : 'suggestions'} ·{' '}
        {period(r)}
      </p>
    </Link>
  );
}

/** Progress: the latest reviews and how much is still open. */
export function ReviewsCard() {
  const q = useReviews(3);
  const list = q.data?.reviews ?? [];
  return (
    <Card>
      <div className="flex items-baseline justify-between">
        <h2 className="font-semibold">Reviews</h2>
        {list.length > 0 && (
          <Link to="/reviews" className="inline-flex min-h-10 items-center text-sm text-blue">
            All reviews
          </Link>
        )}
      </div>
      {list.length === 0 ? (
        <p className="mt-1 text-sm text-ink-2">
          No reviews yet. Connect an assistant over MCP and run the weekly-review prompt.
        </p>
      ) : (
        <ul className="mt-2 divide-y divide-line">
          {list.map((r) => (
            <li key={r.id}>
              <ReviewRow r={r} />
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function ReviewRow({ r }: { r: Review }) {
  const open = openCount(r);
  return (
    <Link to={`/reviews/${r.id}`} className="flex min-h-14 items-center justify-between gap-3 py-2">
      <span>
        <span className="block font-medium">
          {!r.readAt && (
            <span className="mr-2 inline-block h-2 w-2 rounded-full bg-blue" aria-label="Unread" />
          )}
          {r.title}
        </span>
        <span className="text-sm text-ink-2">{period(r)}</span>
      </span>
      <span className="shrink-0 text-sm text-ink-2">{open ? `${open} open` : 'All handled'}</span>
    </Link>
  );
}

function fmtTarget(t: NonNullable<ReviewSuggestion['target']>) {
  const unit = t.unit ? ` ${t.unit}` : '';
  return t.from == null ? `${t.metric}: ${t.to}${unit}` : `${t.metric}: ${t.from} → ${t.to}${unit}`;
}

/** One suggestion with its actions and the athlete's reply. */
export function SuggestionCard({ s, reviewId }: { s: ReviewSuggestion; reviewId: string }) {
  const qc = useQueryClient();
  const [note, setNote] = useState<string | null>(null);
  const decide = useMutation({
    mutationFn: (body: { status: ReviewSuggestion['status']; note?: string | null }) =>
      api<Review>(`/api/review-suggestions/${s.id}`, { method: 'POST', body }),
    onSuccess: (r) => {
      qc.setQueryData(['review', reviewId], r);
      setNote(null);
      void qc.invalidateQueries({ queryKey: ['reviews'] });
      // An accepted draft changes the plan and today's suggestion.
      if (s.draftId) void qc.invalidateQueries();
    },
  });
  const act = (status: ReviewSuggestion['status']) =>
    decide.mutate(note !== null ? { status, note } : { status });
  const draftPending = s.draftId && s.draftStatus === 'pending';

  return (
    <Card className={s.status === 'dismissed' ? 'opacity-90' : ''}>
      <div className="flex items-center justify-between gap-2">
        <span className="rounded-full bg-surface-2 px-2.5 py-0.5 text-xs font-semibold text-ink-2">
          {CATEGORY[s.category]}
        </span>
        <span
          className={`text-xs font-semibold ${s.status === 'done' ? 'text-green' : 'text-ink-2'}`}
        >
          {s.status === 'done' && <span aria-hidden>✓ </span>}
          {STATUS[s.status]}
        </span>
      </div>
      <h3 className="mt-2 text-lg leading-snug font-semibold">{s.title}</h3>
      {(s.exerciseName || s.target) && (
        <p className="num mt-1 text-sm">
          {s.exerciseName && <span className="text-ink">{s.exerciseName}</span>}
          {s.exerciseName && s.target && <span className="text-ink-3"> · </span>}
          {s.target && <span className="font-semibold text-ink">{fmtTarget(s.target)}</span>}
        </p>
      )}
      {s.detail && <p className="mt-2 text-sm whitespace-pre-line text-ink-2">{s.detail}</p>}
      {draftPending && (
        <p className="mt-2 text-sm text-ink-2">Accepting adds the proposed session to your plan.</p>
      )}
      {s.draftId && s.draftStatus === 'accepted' && (
        <p className="mt-2 text-sm text-ink-2">Added to your plan.</p>
      )}

      <div className="mt-3 flex flex-wrap gap-2">
        {s.status === 'pending' && (
          <>
            <Button onClick={() => act('accepted')} disabled={decide.isPending}>
              I'll do it
            </Button>
            <Button
              variant="secondary"
              onClick={() => act('dismissed')}
              disabled={decide.isPending}
            >
              Not now
            </Button>
          </>
        )}
        {s.status === 'accepted' && (
          <>
            <Button onClick={() => act('done')} disabled={decide.isPending}>
              Mark done
            </Button>
            <Button
              variant="secondary"
              onClick={() => act('dismissed')}
              disabled={decide.isPending}
            >
              Not now
            </Button>
          </>
        )}
        {s.status === 'dismissed' && (
          <Button variant="secondary" onClick={() => act('pending')} disabled={decide.isPending}>
            Reconsider
          </Button>
        )}
        {s.status === 'done' && (
          <Button variant="ghost" onClick={() => act('accepted')} disabled={decide.isPending}>
            Undo done
          </Button>
        )}
      </div>

      {s.athleteNote && (
        <p className="mt-3 rounded-cell bg-surface-2 p-3 text-sm whitespace-pre-line">
          <span className="block text-xs text-ink-2">Your reply</span>
          {s.athleteNote}
        </p>
      )}
      <details className="mt-2">
        <summary className="min-h-10 cursor-pointer text-sm text-ink-2">
          {s.athleteNote ? 'Edit reply' : 'Reply to your assistant'}
        </summary>
        <label className="mt-2 block">
          <span className="sr-only">Reply about “{s.title}”</span>
          <textarea
            className={`${inputClass} min-h-20 py-2`}
            maxLength={500}
            placeholder="e.g. Knee felt off, keep it for next week"
            value={note ?? s.athleteNote ?? ''}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
        <Button
          variant="secondary"
          className="mt-2"
          disabled={note === null || decide.isPending}
          onClick={() => decide.mutate({ status: s.status, note })}
        >
          Save reply
        </Button>
      </details>
      <ErrorNote error={decide.error} />
    </Card>
  );
}
