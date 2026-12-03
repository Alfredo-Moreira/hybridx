import { execFileSync } from 'node:child_process';

// A fresh owner account for each run (password via env; the CLI never echoes it), plus a review.
export default function globalSetup() {
  const env = {
    ...process.env,
    DATABASE_URL:
      process.env.E2E_DATABASE_URL ??
      'postgresql://hybridx:hybridx-dev@localhost:5433/hybridx_test',
    HYBRIDX_PASSWORD: 'e2e-password-123',
  };
  const run = (cmd: string) =>
    execFileSync('pnpm', ['--filter', '@hybridx/api', 'exec', 'tsx', 'src/cli.ts', cmd, 'e2e'], {
      env,
      stdio: 'pipe',
      input: '',
    });
  try {
    run('user:create');
  } catch {
    run('user:password');
  }
  // A fresh unread review each run (reviews come only from MCP clients in real use).
  execFileSync('pnpm', ['--filter', '@hybridx/api', 'exec', 'tsx', 'test/e2e-seed-review.ts'], {
    env,
    stdio: 'pipe',
  });
}
