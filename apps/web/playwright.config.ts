import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig, devices } from '@playwright/test';

// Runs the real API (serving the built web app) against the e2e database.
// Needs `pnpm db:up` and `pnpm --filter @hybridx/web build`.
const DB =
  process.env.E2E_DATABASE_URL ?? 'postgresql://hybridx:hybridx-dev@localhost:5433/hybridx_test';

export default defineConfig({
  testDir: './e2e',
  timeout: 30_000,
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  globalSetup: './e2e/global-setup.ts',
  use: { baseURL: 'http://127.0.0.1:3091', trace: 'retain-on-failure' },
  // Samsung Galaxy S24: Chromium at 360 px, the narrowest current Galaxy width (ADR-0013).
  projects: [{ name: 'mobile', use: { ...devices['Galaxy S24'] } }],
  webServer: {
    command: 'pnpm --filter @hybridx/api exec tsx src/main.ts',
    url: 'http://127.0.0.1:3091/api/health',
    reuseExistingServer: false,
    env: {
      DATABASE_URL: DB,
      PORT: '3091',
      HOST: '127.0.0.1',
      PUBLIC_ORIGIN: 'http://127.0.0.1:3091',
      COOKIE_SECURE: 'false',
      LOGIN_MAX_ATTEMPTS: '100',
      // One client runs the whole suite; the production default (300/min) would throttle it.
      API_RATE_LIMIT: '5000',
      WEB_DIST: new URL('./dist', import.meta.url).pathname,
      LOG_LEVEL: 'warn',
      PHOTOS_DIR: join(tmpdir(), 'hybridx-e2e-photos'),
    },
  },
});
