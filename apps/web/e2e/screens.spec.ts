import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

// Manual review aid (not part of CI): SCREENS=1 pnpm e2e screens
// Screenshots land in test-results/screens/. All data is synthetic and belongs to the e2e user.
test.skip(!process.env.SCREENS, 'set SCREENS=1');

const OUT = 'test-results/screens';
const H = { 'x-requested-with': 'hybridx' };

const addDays = (day: string, n: number) =>
  new Date(Date.parse(`${day}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** Made-up weigh-ins: a slow drift down with day-to-day noise, about 5 days a week. */
async function seedWeighIns(page: Page, today: string) {
  for (let i = 120; i >= 0; i--) {
    if (i % 7 === 3 || i % 7 === 5) continue;
    const weightKg = Math.round((86 - (120 - i) * 0.03 + Math.sin(i * 1.7) * 0.6) * 10) / 10;
    await page.request.put('/api/weigh-ins', {
      headers: H,
      data: { day: addDays(today, -i), weightKg },
    });
  }
}

/** Placeholder "photos": flat panels with a label, drawn in the page. Never real images. */
async function seedPhotos(page: Page, planId: string, today: string) {
  const shades = ['#2b3440', '#34404e', '#3e4c5c'];
  for (const [i, pose] of (['front', 'side', 'back'] as const).entries()) {
    for (const [phase, takenOn] of [
      ['before', addDays(today, -84)],
      ['after', today],
    ] as const) {
      const b64 = await page.evaluate(
        ({ label, fill }) => {
          const c = document.createElement('canvas');
          c.width = 600;
          c.height = 800;
          const g = c.getContext('2d')!;
          g.fillStyle = fill;
          g.fillRect(0, 0, 600, 800);
          g.fillStyle = '#8b919c';
          g.font = '600 44px sans-serif';
          g.textAlign = 'center';
          g.fillText(label, 300, 400);
          return c.toDataURL('image/jpeg', 0.8).split(',')[1]!;
        },
        { label: `${phase} · ${pose}`, fill: shades[(i + (phase === 'after' ? 1 : 0)) % 3]! },
      );
      const qs = new URLSearchParams({ planId, phase, pose, takenOn });
      const res = await page.request.post(`/api/photos?${qs}`, {
        headers: { ...H, 'content-type': 'image/jpeg' },
        data: Buffer.from(b64, 'base64'),
      });
      expect(res.ok()).toBe(true);
    }
  }
}

test('screens', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Username').fill('e2e');
  await page.getByLabel('Password').fill('e2e-password-123');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('navigation', { name: 'Main' }).waitFor();
  const today = await page.evaluate(() => new Date().toLocaleDateString('en-CA'));

  await seedWeighIns(page, today);
  const plan = await (
    await page.request.post('/api/plans/generate', {
      headers: H,
      data: { startDate: addDays(today, -84), weeks: 4 },
    })
  ).json();
  await seedPhotos(page, plan.id, today);
  // Synthetic profile, watch VO2max and resting HR check-ins for the comparison card.
  await page.request.put('/api/profile', {
    headers: H,
    data: {
      displayName: 'Test Athlete',
      birthDate: '1991-06-15',
      sexForNorms: 'male',
      heightM: 1.8,
    },
  });
  await page.request.put('/api/fitness-tests', {
    headers: H,
    data: { day: today, kind: 'vo2max', value: 46, source: 'watch' },
  });
  for (const [i, restingHr] of [57, 59, 60, 62].entries())
    await page.request.put('/api/readiness', {
      headers: H,
      data: { day: addDays(today, -i), sleep: 4, soreness: 4, energy: 4, restingHr },
    });

  for (const path of ['/', '/plan', '/log', '/progress', '/profile', '/recovery', '/settings']) {
    await page.goto(path);
    await page.waitForTimeout(800);
    const name = path === '/' ? 'today' : path.slice(1);
    await page.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });
  }
  await page.goto('/progress');
  await page.getByRole('radio', { name: 'All' }).click();
  await page.getByRole('radio', { name: /^Side/ }).click();
  await page.waitForTimeout(600);
  // Element shots first: a full-page shot resizes the viewport, which re-snaps the carousel.
  for (const name of ['Bodyweight', 'Photos', 'You vs people your age']) {
    await page
      .locator('section')
      .filter({ has: page.getByRole('heading', { name, exact: true }) })
      .screenshot({ path: `${OUT}/card-${name.split(' ')[0]!.toLowerCase()}.png` });
  }
  await page.screenshot({ path: `${OUT}/progress-all-side.png`, fullPage: true });
  await page.goto('/reviews');
  await page
    .getByRole('link', { name: /E2E review/ })
    .first()
    .click();
  await page.getByRole('heading', { name: 'Suggestions' }).waitFor();
  await page.screenshot({ path: `${OUT}/review.png`, fullPage: true });

  // Training paths (ADR-0013): first-run picker, then Today and a started session on each path.
  await page.request.put('/api/settings', { headers: H, data: { training: { path: null } } });
  await page.goto('/');
  await page.getByRole('heading', { name: 'Choose your path' }).waitFor();
  await page.getByRole('radio', { name: /Bodybuilding/ }).click();
  await page.screenshot({ path: `${OUT}/onboarding.png`, fullPage: true });
  for (const path of ['bodybuilding', 'hybrid'] as const) {
    await page.request.put('/api/settings/path', { headers: H, data: { path } });
    await page.goto('/');
    await page.locator('#today-session').waitFor();
    await page.waitForTimeout(600);
    await page.screenshot({ path: `${OUT}/today-${path}.png`, fullPage: true });
    const start = page.getByRole('button', { name: 'Start session' });
    if (await start.isVisible()) {
      await start.click();
      await page.getByRole('button', { name: 'Finish', exact: true }).waitFor();
      await page.screenshot({ path: `${OUT}/log-${path}.png`, fullPage: true });
      await page.goto('/');
    }
  }
});
