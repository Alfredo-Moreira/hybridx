import { findUserByUsername } from '@hybridx/core';
import { connect } from '@hybridx/db';
import { loadMcpConfig } from './config.ts';
import { buildMcpHttpServer } from './http.ts';

const config = loadMcpConfig();
const handle = connect(config.DATABASE_URL, 5);

// The MCP server acts as the single owner account (MCP_USER). The app container owns migrations.
const user = await findUserByUsername(handle.db, config.MCP_USER);
if (!user) {
  console.error(
    `MCP_USER "${config.MCP_USER}" does not exist. Create it with the api CLI (user:create) first.`,
  );
  process.exit(1);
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
