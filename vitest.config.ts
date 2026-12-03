import { defineConfig } from 'vitest/config';

// One run across the workspace. Integration tests (*.int.test.ts) need Postgres
// (`pnpm db:up`); they skip themselves when TEST_DATABASE_URL is unreachable.
export default defineConfig({
  test: {
    projects: ['packages/*', 'apps/api', 'apps/mcp', 'apps/web'],
  },
});
