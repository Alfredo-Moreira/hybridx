import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// The recommender's rule tables (docs/architecture/recommender.md), served as an MCP resource.
// The image copies the doc to METHODOLOGY_PATH; in development it's read from the repo.
function load(): string {
  const candidates = [
    process.env.METHODOLOGY_PATH,
    fileURLToPath(new URL('../../../docs/architecture/recommender.md', import.meta.url)),
  ].filter((p): p is string => Boolean(p));
  for (const p of candidates) {
    try {
      return readFileSync(p, 'utf8');
    } catch {
      // try the next location
    }
  }
  return 'Methodology document not bundled. See docs/architecture/recommender.md in the hybridx repository.';
}

export const METHODOLOGY = load();
