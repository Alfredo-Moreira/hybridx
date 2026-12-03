// Bundle the API (and the workspace packages it imports) into one ESM file. Native modules stay
// external and are installed in the runtime image. Migrations and the seed are copied alongside.
import { build } from 'esbuild';
import { cp } from 'node:fs/promises';

const shared = {
  bundle: true,
  platform: 'node',
  target: 'node24',
  format: 'esm',
  sourcemap: true,
  external: ['@node-rs/argon2', 'pg-native'],
  // Some CJS deps call require(); give the ESM bundle one.
  banner: {
    js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);",
  },
  logLevel: 'warning',
};

await build({ ...shared, entryPoints: ['src/main.ts'], outfile: 'dist/main.js' });
await build({ ...shared, entryPoints: ['src/cli.ts'], outfile: 'dist/cli.js' });
await cp('../../packages/db/migrations', 'dist/migrations', { recursive: true });
