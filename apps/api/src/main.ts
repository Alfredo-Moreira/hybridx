import { fileURLToPath } from 'node:url';
import { connect, runMigrations, seedExercises } from '@hybridx/db';
import { buildApp } from './app.ts';
import { loadConfig } from './config.ts';

const config = loadConfig();
const handle = connect(config.DATABASE_URL, 10);

// Migrations and the exercise seed are idempotent; run them on every start.
const migrations =
  config.MIGRATIONS_DIR ??
  fileURLToPath(new URL('../../../packages/db/migrations', import.meta.url));
await runMigrations(handle.db, migrations);
await seedExercises(handle.db);

const app = await buildApp(config, handle.db);

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, async () => {
    app.log.info({ signal }, 'shutting down');
    await app.close();
    await handle.close();
    process.exit(0);
  });
}

await app.listen({ port: config.PORT, host: config.HOST });
