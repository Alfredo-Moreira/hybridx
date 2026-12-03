import { findOwner } from '@hybridx/core';
import { connect } from '@hybridx/db';
import { loadMcpConfig } from './config.ts';
import { buildMcpHttpServer } from './http.ts';

const config = loadMcpConfig();
const handle = connect(config.DATABASE_URL, 5);

// The MCP server has its own credential (the bearer token), never the owner's username or
// password. It acts on the single owner account, whatever its name. On a first deploy the
// account may not exist yet, so wait for it rather than crash-loop. The app owns migrations.
let user = await findOwner(handle.db).catch(() => null);
while (!user) {
  console.error(
    'Waiting for the owner account: create it with the api CLI (user:create <username>). Exactly one account must exist.',
  );
  await new Promise((r) => setTimeout(r, 15_000));
  user = await findOwner(handle.db).catch(() => null);
}

const server = buildMcpHttpServer(config, { db: handle.db, userId: user.id });
server.listen(config.MCP_PORT, config.MCP_HOST, () => {
  console.error(`hybridx MCP listening on http://${config.MCP_HOST}:${config.MCP_PORT}/mcp`);
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    server.close();
    void handle.close().then(() => process.exit(0));
  });
}
