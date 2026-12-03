import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Link, useParams } from 'react-router';
import { ReviewRow, SuggestionCard, period, useReviews } from '../components/reviews.tsx';
import { Card, Empty, ErrorNote, PageTitle } from '../components/ui.tsx';
import { api } from '../lib/api.ts';
import { fmtDate } from '../lib/format.ts';
import type { Review } from '../lib/types.ts';

export function Reviews() {
  const q = useReviews(50);
  return (
    <div className="space-y-4">
      <Link to="/progress" className="inline-flex min-h-12 items-center pt-2 text-ink-2">
        ‹ Progress
      </Link>
      <PageTitle sub="Posted by your assistant over MCP. Newest first.">Reviews</PageTitle>
      <ErrorNote error={q.error} />
      {q.data?.reviews.length === 0 && (
        <Empty>No reviews yet. Run the weekly-review prompt from your assistant.</Empty>
      )}
      {!!q.data?.reviews.length && (
        <Card>
          <ul className="divide-y divide-line">
            {q.data.reviews.map((r) => (
              <li key={r.id}>
                <ReviewRow r={r} />
              </li>
            ))}
          </ul>
        </Card>
      )}
    </div>
  );
}

export function ReviewPage() {
  const { id = '' } = useParams();
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ['review', id],
    queryFn: () => api<Review>(`/api/reviews/${id}`),
  });
  // Opening a review marks it read on the server; refresh the lists and the Today card.
  useEffect(() => {
    if (q.data) void qc.invalidateQueries({ queryKey: ['reviews'] });
  }, [q.data?.id, qc]); // eslint-disable-line react-hooks/exhaustive-deps

  const r = q.data;
  const wins = r?.highlights.filter((h) => h.kind === 'win') ?? [];
  const watch = r?.highlights.filter((h) => h.kind === 'watch') ?? [];
  return (
    <div className="space-y-4">
      <Link to="/reviews" className="inline-flex min-h-12 items-center pt-2 text-ink-2">
        ‹ Reviews
      </Link>
      <ErrorNote error={q.error} />
      {r && (
        <>
          <header>
            <p className="text-sm text-ink-2">
              {period(r)} · {r.author} · {fmtDate(r.createdAt)}
            </p>
            <h1 className="mt-1 font-display text-4xl leading-none font-bold tracking-tight">
              {r.title}
            </h1>
          </header>
          <Card>
            <p className="whitespace-pre-line">{r.summary}</p>
          </Card>
          {(wins.length > 0 || watch.length > 0) && (
            <div className="grid gap-2 sm:grid-cols-2">
              {wins.length > 0 && (
                <Card className="border-l-4 border-green">
                  <h2 className="font-semibold">Wins</h2>
                  <ul className="mt-1 space-y-1 text-sm text-ink-2">
                    {wins.map((h, i) => (
                      <li key={i}>{h.text}</li>
                    ))}
                  </ul>
                </Card>
              )}
              {watch.length > 0 && (
                <Card className="border-l-4 border-yellow">
                  <h2 className="font-semibold">Watch</h2>
                  <ul className="mt-1 space-y-1 text-sm text-ink-2">
                    {watch.map((h, i) => (
                      <li key={i}>{h.text}</li>
                    ))}
                  </ul>
                </Card>
              )}
            </div>
          )}
          <section aria-labelledby="sugg-h" className="space-y-2">
            <h2 id="sugg-h" className="pt-2 font-semibold">
              Suggestions
            </h2>
            {r.suggestions.map((s) => (
              <SuggestionCard key={s.id} s={s} reviewId={r.id} />
            ))}
          </section>
        </>
      )}
    </div>
  );
}
