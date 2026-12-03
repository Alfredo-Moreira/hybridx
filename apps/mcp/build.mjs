// Bundle the MCP server (and the workspace packages it imports) into one ESM file.
import { build } from 'esbuild';

const shared = {
  bundle: true,
  platform: 'node',
  target: 'node24',
  format: 'esm',
  sourcemap: true,
  external: ['pg-native'],
  // Some CJS deps call require(); give the ESM bundle one.
  banner: {
    js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);",
  },
  logLevel: 'warning',
};

await build({ ...shared, entryPoints: ['src/main.ts'], outfile: 'dist/main.js' });
