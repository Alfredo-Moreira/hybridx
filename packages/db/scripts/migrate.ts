import { fileURLToPath } from 'node:url';
import { connect, runMigrations } from '../src/index.ts';

const url = process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL is not set');
const h = connect(url, 1);
await runMigrations(h.db, fileURLToPath(new URL('../migrations', import.meta.url)));
await h.close();
console.log('migrations applied');
