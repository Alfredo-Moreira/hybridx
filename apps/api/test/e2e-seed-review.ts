// Test helper for Playwright (apps/web/e2e/global-setup.ts): posts one synthetic review for the
// e2e user, the way an MCP client would. Never shipped; reads DATABASE_URL.
import { findUserByUsername, postReview } from '@hybridx/core';
import { connect } from '@hybridx/db';

const handle = connect(process.env.DATABASE_URL!, 1);
try {
  const user = await findUserByUsername(handle.db, 'e2e');
  if (!user) throw new Error('e2e user missing');
  await postReview(
    { db: handle.db, userId: user.id },
    {
      periodStart: '2026-03-02',
      periodEnd: '2026-03-08',
      title: 'E2E review: add load, add time',
      summary: 'Synthetic review for the end-to-end test.',
      highlights: [
        { kind: 'win', text: 'Squat sets all at the top of the range' },
        { kind: 'watch', text: 'Zone 2 under 90 minutes' },
      ],
      suggestions: [
        {
          category: 'weight',
          title: 'Add 2.5 kg to goblet squat',
          detail: 'Every set reached 10 reps at RIR 2.',
          exercise: 'goblet-squat',
          target: { metric: 'weight', from: 32, to: 34.5, unit: 'kg' },
        },
        {
          category: 'time',
          title: 'Lengthen Zone 2 to 50 min',
          target: { metric: 'duration', from: 40, to: 50, unit: 'min' },
        },
      ],
      author: 'E2E',
    },
  );
} finally {
  await handle.close();
}
