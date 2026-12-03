import { fileURLToPath } from 'node:url';
import { connect, runMigrations, seedExercises, users } from '@hybridx/db';
import type { DbHandle } from '@hybridx/db';
import { sql } from 'drizzle-orm';
import { uuidv7 } from 'uuidv7';
import type { Ctx } from '../src/index.ts';

const URL_ =
  process.env.TEST_DATABASE_URL ?? 'postgresql://hybridx:hybridx-dev@localhost:5433/hybridx_test';
const MIGRATIONS = fileURLToPath(new URL('../../db/migrations', import.meta.url));

/** True when the test database answers; integration suites skip otherwise (`pnpm db:up`). */
export async function dbAvailable(): Promise<boolean> {
  const h = connect(URL_, 1);
  try {
    await h.pool.query('select 1');
    return true;
  } catch {
    return false;
  } finally {
    await h.close();
  }
}

export interface TestDb {
  handle: DbHandle;
  ctx: Ctx;
  reset(): Promise<Ctx>;
}

/**
 * A database per suite (`<test db>_<name>`), so suites in different workspace projects can run
 * in parallel. Migrate once, then each `reset()` wipes user data and creates a fresh user.
 */
export async function setupTestDb(name: string): Promise<TestDb> {
  const dbName = `${new URL(URL_).pathname.slice(1)}_${name}`;
  const admin = connect(URL_, 1);
  const exists = await admin.pool.query('select 1 from pg_database where datname = $1', [dbName]);
  if (!exists.rowCount) await admin.pool.query(`CREATE DATABASE "${dbName.replace(/"/g, '')}"`);
  await admin.close();
  const url = new URL(URL_);
  url.pathname = `/${dbName}`;
  const handle = connect(url.toString(), 3);
  await runMigrations(handle.db, MIGRATIONS);
  await seedExercises(handle.db);
  const t: TestDb = {
    handle,
    ctx: { db: handle.db, userId: '' },
    async reset() {
      // TRUNCATE ... CASCADE would also empty the exercise catalogue (it references users).
      await handle.db.execute(sql`DELETE FROM exercise WHERE source IN ('user', 'assistant')`);
      await handle.db.execute(sql`DELETE FROM "user"`);
      const id = uuidv7();
      await handle.db.insert(users).values({ id, username: `u${id.slice(-6)}`, passwordHash: 'x' });
      t.ctx = { db: handle.db, userId: id };
      return t.ctx;
    },
  };
  return t;
}
