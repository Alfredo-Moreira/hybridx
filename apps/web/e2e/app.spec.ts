import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

async function axe(page: Page) {
  const res = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  const serious = res.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(
    serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`),
  ).toEqual([]);
}

async function login(page: Page) {
  await page.goto('/');
  await page.getByLabel('Username').fill('e2e');
  await page.getByLabel('Password').fill('e2e-password-123');
  await page.getByRole('button', { name: 'Sign in' }).click();
  const nav = page.getByRole('navigation', { name: 'Main' });
  const onboarding = page.getByRole('heading', { name: 'Choose your path' });
  await expect(nav.or(onboarding)).toBeVisible();
  if (await onboarding.isVisible()) await completeOnboarding(page, 'Hybrid');
  await expect(nav).toBeVisible();
}

/** First-run setup (ADR-0013): pick a path, keep the defaults, finish. */
async function completeOnboarding(page: Page, path: 'Hybrid' | 'Bodybuilding') {
  await page
    .getByRole('radiogroup', { name: 'Training path' })
    .getByRole('radio', { name: new RegExp(path) })
    .click();
  for (let i = 0; i < 3; i++) await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Start training' }).click();
}

const H = { 'x-requested-with': 'hybridx' };

test('sign-in page is accessible and rejects a wrong password', async ({ page }) => {
  await page.goto('/');
  await axe(page);
  await page.getByLabel('Username').fill('e2e');
  await page.getByLabel('Password').fill('wrong-password');
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('alert')).toContainText('Wrong username or password');
});

test('check in, start the suggested session, log a set, finish and see it in history', async ({
  page,
}) => {
  await login(page);

  // Readiness check-in (edit today's entry if an earlier run already saved one)
  const edit = page.getByRole('button', { name: 'Edit' });
  // Wait until readiness has loaded: either today's entry (Edit) or the empty check-in.
  await expect(edit.or(page.getByRole('radiogroup', { name: 'Sleep' }))).toBeVisible();
  if (await edit.isVisible()) await edit.click();
  for (const group of ['Sleep', 'Soreness (5 = fresh)', 'Energy']) {
    await page.getByRole('radiogroup', { name: group }).getByRole('radio', { name: '4' }).click();
  }
  await page.getByLabel('Resting heart rate (optional)').fill('58');
  await page.getByRole('button', { name: 'Save check-in' }).click();
  await expect(page.getByText('Ready to train')).toBeVisible();

  // Suggestion with its reasons
  const session = page.locator('#today-session');
  await expect(session).toBeVisible();
  await page.getByText('Why this session').click();
  await expect(page.getByText('TEMPLATE', { exact: true })).toBeVisible();
  await axe(page);

  // Log: start, or fall back to an empty workout on rest days
  const start = page.getByRole('button', { name: 'Start session' });
  if (await start.isVisible()) await start.click();
  else await page.getByRole('button', { name: 'Log something else' }).click();
  await expect(page.getByRole('button', { name: 'Finish', exact: true })).toBeVisible();

  await page.getByRole('button', { name: '+ Add exercise' }).click();
  await page.getByLabel('Search exercises').fill('goblet squat');
  await page
    .getByRole('button', { name: /Goblet Squat/ })
    .first()
    .click();
  const weight = page.getByLabel('Weight (kg)').last();
  await weight.fill('24');
  await page.getByLabel('Reps', { exact: true }).last().fill('10');
  await page.getByLabel('Mark set done').last().click();
  await expect(page.getByRole('timer')).toBeVisible();
  await axe(page);

  await page.getByRole('button', { name: 'Finish', exact: true }).click();
  await page
    .getByRole('radiogroup', { name: 'Session RPE' })
    .getByRole('radio', { name: '7' })
    .click();
  await page.getByRole('button', { name: 'Save workout' }).click();

  await expect(page).toHaveURL(/\/history\//);
  await expect(page.getByText('Goblet Squat').first()).toBeVisible();
  await expect(page.getByText('24 kg × 10')).toBeVisible();
  // It reached the server: the history list (server data) shows it.
  await expect(page.getByText(/Saved on this phone/)).toBeHidden({ timeout: 10_000 });
  await page.getByRole('link', { name: '‹ History' }).click();
  await expect(
    page
      .getByRole('link', { name: /Goblet|Lower|Upper|Zone|Intervals|Workout|Full|HYROX|Easy/ })
      .first(),
  ).toBeVisible();
});

test('a workout logged offline is kept and syncs when back online', async ({ page, context }) => {
  await login(page);
  await page.goto('/log?empty=1');
  await expect(page.getByRole('button', { name: 'Finish', exact: true })).toBeVisible();
  await page.getByRole('button', { name: '+ Add exercise' }).click();
  await page.getByLabel('Search exercises').fill('plank');
  await page
    .getByRole('button', { name: /^Plank/ })
    .first()
    .click();
  await context.setOffline(true);
  await page.getByLabel('Time (m:ss)').last().fill('1:30');
  await page.getByLabel('Mark set done').last().click();
  await page.getByRole('button', { name: 'Finish', exact: true }).click();
  await page
    .getByRole('radiogroup', { name: 'Session RPE' })
    .getByRole('radio', { name: '4' })
    .click();
  await page.getByRole('button', { name: 'Save workout' }).click();
  await expect(page.getByText(/Saved on this phone/)).toBeVisible();
  await context.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(page.getByText(/Saved on this phone/)).toBeHidden({ timeout: 10_000 });
});

test('progress and library pages are accessible', async ({ page }) => {
  await login(page);
  await page.getByRole('link', { name: 'Progress' }).click();
  await expect(page.getByRole('heading', { name: 'Progress' })).toBeVisible();
  await axe(page);
  await page.getByRole('link', { name: 'Library' }).click();
  await page.getByLabel('Search exercises').fill('wall ball');
  await expect(page.getByRole('button', { name: /Wall balls/ })).toBeVisible();
  await axe(page);
});

test('the plan tab shows this week and a 4-week block after building one', async ({ page }) => {
  await login(page);
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Plan' }).click();
  await expect(page.getByRole('heading', { name: 'Plan', level: 1 })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'This week' })).toBeVisible();

  const build = page.getByRole('button', { name: /Create 4-week plan|Rebuild plan/ });
  await build.click();
  await expect(page.getByRole('heading', { name: 'Week 4 · deload' })).toBeVisible();
  for (const w of ['Week 1', 'Week 2', 'Week 3']) {
    await expect(page.getByRole('heading', { name: w, exact: true })).toBeVisible();
  }
  await axe(page);
});

test('create the profile, log a weigh-in and see it on Profile and Progress', async ({ page }) => {
  await login(page);
  await page.goto('/profile/edit?setup=1');
  await expect(
    page.getByRole('heading', { name: /Create your profile|Edit profile/ }),
  ).toBeVisible();
  await page.getByLabel('Name').fill('Test Athlete');
  await page.getByLabel('Height (cm)').fill('180');
  await page.getByLabel(/^Goal/).fill('Sub-90 HYROX Open');
  await axe(page);
  await page.getByRole('button', { name: /Create profile|Save profile/ }).click();
  await expect(page.locator('#today-session')).toBeVisible();

  // Weigh-in from the Log tab (one per day; saving again replaces it)
  await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Log' }).click();
  await expect(page.getByRole('heading', { name: 'Weigh-in' })).toBeVisible();
  await page.getByRole('textbox', { name: 'Bodyweight in kg' }).fill('81.4');
  await page.getByRole('button', { name: /^(Save|Update)$/ }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Saved for today.' })).toBeVisible();
  await axe(page);

  // Profile is reached from the avatar on Today.
  await page.goto('/');
  await page.getByRole('link', { name: 'Profile' }).click();
  await expect(page.getByRole('heading', { name: 'Test Athlete' })).toBeVisible();
  await expect(page.getByText('180 cm')).toBeVisible();
  await expect(page.getByText('81.4 kg')).toBeVisible();
  await axe(page);

  await page.goto('/progress');
  await expect(page.getByRole('heading', { name: 'Bodyweight' })).toBeVisible();
  const bodyweight = page
    .locator('section')
    .filter({ has: page.getByRole('heading', { name: 'Bodyweight', exact: true }) });
  await expect(bodyweight.locator('.font-display').first()).toHaveText('81.4');
  await axe(page);
});

test('before photos for the plan: take, view privately, delete', async ({ page }) => {
  await login(page);
  await page.goto('/plan');
  const build = page.getByRole('button', { name: /Create 4-week plan|Rebuild plan/ });
  await build.click();
  await expect(page.getByRole('heading', { name: 'Photos' })).toBeVisible();
  await page
    .getByRole('radiogroup', { name: 'Phase' })
    .getByRole('radio', { name: 'Before' })
    .click();

  // Synthetic image drawn in the page: no real photos in tests.
  const png = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = 120;
    c.height = 160;
    const g = c.getContext('2d')!;
    g.fillStyle = '#556677';
    g.fillRect(0, 0, 120, 160);
    return c.toDataURL('image/png').split(',')[1]!;
  });
  const chooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'Take before front photo' }).click();
  await (
    await chooser
  ).setFiles({
    name: 'front.png',
    mimeType: 'image/png',
    buffer: Buffer.from(png, 'base64'),
  });
  const open = page.getByRole('button', { name: 'Before front photo, open' });
  await expect(open).toBeVisible();
  const img = open.getByRole('img');
  await expect(img).toHaveJSProperty('complete', true);
  expect(await img.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBe(120);
  await axe(page);

  // The Progress timeline shows it under its pose, newest first in view.
  await page.goto('/progress');
  await page.getByRole('radio', { name: /^Front/ }).click();
  await expect(page.getByRole('list', { name: 'front photos, oldest to newest' })).toBeVisible();
  await axe(page);
  await page.goto('/plan');

  await open.click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await page.getByRole('button', { name: 'Delete for good' }).click();
  await expect(page.getByRole('button', { name: 'Take before front photo' })).toBeVisible();
});

test('an assistant review: open from Today, accept with a reply, dismiss, and it persists', async ({
  page,
}) => {
  await login(page);
  await page
    .getByRole('link', { name: /^New review: E2E review/ })
    .first()
    .click();
  await expect(page.getByRole('heading', { name: 'E2E review: add load, add time' })).toBeVisible();
  await expect(page.getByText('Squat sets all at the top of the range')).toBeVisible();
  await expect(page.getByText('weight: 32 → 34.5 kg')).toBeVisible();
  await axe(page);

  const squat = page
    .locator('section section')
    .filter({ has: page.getByRole('heading', { name: 'Add 2.5 kg to goblet squat' }) });
  await squat.getByText('Reply to your assistant').click();
  await squat.getByRole('textbox').fill('Trying it Friday');
  await squat.getByRole('button', { name: "I'll do it" }).click();
  await expect(squat.getByText('Doing it')).toBeVisible();

  const zone2 = page
    .locator('section section')
    .filter({ has: page.getByRole('heading', { name: 'Lengthen Zone 2 to 50 min' }) });
  await zone2.getByRole('button', { name: 'Not now' }).click();
  await expect(zone2.getByRole('button', { name: 'Reconsider' })).toBeVisible();

  await page.reload();
  await expect(squat.getByText('Doing it')).toBeVisible();
  await expect(squat.getByRole('paragraph').filter({ hasText: 'Trying it Friday' })).toBeVisible();
  await squat.getByRole('button', { name: 'Mark done' }).click();
  await expect(squat.getByRole('button', { name: 'Undo done' })).toBeVisible();

  await page.goto('/progress');
  await expect(page.getByRole('heading', { name: 'Reviews' })).toBeVisible();
});

test('weigh-in is reachable during a workout', async ({ page }) => {
  await login(page);
  await page.goto('/log?empty=1');
  await expect(page.getByRole('button', { name: 'Finish', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Weigh-in' })).toBeVisible();
  await page.getByRole('textbox', { name: 'Bodyweight in kg' }).fill('80.9');
  await page.getByRole('button', { name: /^(Save|Update)$/ }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Saved for today.' })).toBeVisible();
});

test('compare with people my age: needs birth date and sex, then shows percentiles', async ({
  page,
}) => {
  await login(page);
  await page.goto('/profile/edit');
  await page.getByLabel('Name').fill('Test Athlete');
  await page.getByLabel('Birth date').fill('1991-06-15');
  await page
    .getByRole('radiogroup', { name: /^Sex/ })
    .getByRole('radio', { name: 'Male', exact: true })
    .click();
  await page.getByRole('button', { name: /Create profile|Save profile/ }).click();
  await expect(page.getByRole('heading', { name: 'Test Athlete' })).toBeVisible();

  await page.goto('/progress');
  const card = page
    .locator('section')
    .filter({ has: page.getByRole('heading', { name: 'You vs people your age' }) });
  await expect(card.getByText(/^Men aged \d+–\d+/)).toBeVisible();
  const watch = card.getByRole('textbox', { name: /VO2max from your watch/ }).first();
  if (await watch.isVisible()) {
    await watch.fill('45');
    await card.getByRole('button', { name: 'Save' }).first().click();
  }
  await expect(card.getByText(/of men aged \d+–\d+ have a lower VO2max than you/)).toBeVisible();
  await card.getByText('Sources and caveats').click();
  await expect(card.getByRole('link', { name: /Ingle L/ })).toBeVisible();
  await axe(page);
});

// Runs last: it changes the training path, then puts hybrid back for the next run.
test('onboarding picks a path; Settings switches it; recovery is accessible', async ({ page }) => {
  await login(page);
  // Back to "no path chosen" so the first-run screen shows again.
  const reset = await page.request.put('/api/settings', {
    headers: H,
    data: { training: { path: null } },
  });
  expect(reset.ok()).toBe(true);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Choose your path' })).toBeVisible();
  await axe(page);
  await expect(page.getByRole('button', { name: 'Continue' })).toBeDisabled();
  await page
    .getByRole('radiogroup', { name: 'Training path' })
    .getByRole('radio', { name: /Bodybuilding/ })
    .click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page
    .getByRole('radiogroup', { name: 'Training days per week' })
    .getByRole('radio', { name: '4' })
    .click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('button', { name: 'Continue' }).click();
  await expect(page.getByRole('radiogroup', { name: 'Easy cardio sessions a week' })).toBeVisible();
  await axe(page);
  await page.getByRole('button', { name: 'Start training' }).click();

  const pathLink = page.getByRole('link', { name: /Training path: Bodybuilding/ });
  await expect(pathLink).toBeVisible();
  await expect(page.locator('#today-session')).toBeVisible();
  await axe(page);

  await page.getByRole('link', { name: /Muscle recovery/ }).click();
  await expect(page.getByRole('heading', { name: 'Muscle recovery' })).toBeVisible();
  await axe(page);

  await page.goto('/settings');
  await expect(page.getByRole('heading', { name: 'Training path' })).toBeVisible();
  await page
    .getByRole('radiogroup', { name: 'Training path' })
    .getByRole('radio', { name: /Hybrid/ })
    .click();
  await expect(page.getByRole('heading', { name: 'Switch to Hybrid?' })).toBeVisible();
  await page.getByRole('button', { name: 'Switch', exact: true }).click();
  await page.goto('/');
  await expect(page.getByRole('link', { name: /Training path: Hybrid/ })).toBeVisible();
});
