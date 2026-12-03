// HTTP front for the MCP handler: bearer token (constant-time), Origin allow-list, rate limit,
// body limit. Everything is rejected before the MCP layer sees it. ADR-0004.
import { createHash, timingSafeEqual } from 'node:crypto';
import { createServer as createHttpServer } from 'node:http';
import type { IncomingMessage, Server, ServerResponse } from 'node:http';
import type { Ctx } from '@hybridx/core';
import { toNodeHandler } from '@modelcontextprotocol/node';
import { createMcpHandler } from '@modelcontextprotocol/server';
import type { McpConfig } from './config.ts';
import { createServer } from './tools.ts';

const MAX_BODY = 1_048_576;

const digest = (s: string) => createHash('sha256').update(s).digest();

/** Compare digests so neither the token's content nor its length leaks through timing. */
export function tokenMatches(presented: string | undefined, expected: string): boolean {
  if (!presented) return false;
  return timingSafeEqual(digest(presented), digest(expected));
}

function send(
  res: ServerResponse,
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
) {
  res.writeHead(status, { 'content-type': 'application/json', ...headers });
  res.end(JSON.stringify(body));
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += (chunk as Buffer).length;
    if (size > MAX_BODY) throw Object.assign(new Error('Body too large'), { status: 413 });
    chunks.push(chunk as Buffer);
  }
  if (!size) return undefined;
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw Object.assign(new Error('Invalid JSON'), { status: 400 });
  }
}

/** Fixed-window per-IP limiter; in memory is fine for one process on the LAN. */
function rateLimiter(perMinute: number) {
  const hits = new Map<string, { n: number; reset: number }>();
  return (ip: string): boolean => {
    const now = Date.now();
    const cur = hits.get(ip);
    if (!cur || cur.reset < now) {
      hits.set(ip, { n: 1, reset: now + 60_000 });
      if (hits.size > 10_000) hits.clear();
      return true;
    }
    cur.n += 1;
    return cur.n <= perMinute;
  };
}

export function buildMcpHttpServer(config: McpConfig, ctx: Ctx): Server {
  const handler = createMcpHandler(() => createServer(ctx, config.APP_VERSION));
  const node = toNodeHandler(handler);
  const allow = rateLimiter(config.MCP_RATE_LIMIT_PER_MIN);

  return createHttpServer(async (req, res) => {
    try {
      const url = new URL(req.url ?? '/', 'http://localhost');
      if (url.pathname === '/healthz' && req.method === 'GET') return send(res, 200, { ok: true });
      if (url.pathname !== '/mcp') return send(res, 404, { error: 'not found' });

      const ip = req.socket.remoteAddress ?? 'unknown';
      if (!allow(ip)) return send(res, 429, { error: 'rate limited' }, { 'retry-after': '60' });

      // DNS rebinding: a browser page can't forge Origin. Requests without one (CLI/desktop
      // clients) are fine; anything else must be listed.
      const origin = req.headers.origin;
      if (origin && !config.MCP_ALLOWED_ORIGINS.includes(origin))
        return send(res, 403, { error: 'origin not allowed' });

      const auth = req.headers.authorization;
      const token = auth?.startsWith('Bearer ') ? auth.slice(7) : undefined;
      if (!tokenMatches(token, config.MCP_AUTH_TOKEN)) {
        return send(res, 401, { error: 'unauthorized' }, { 'www-authenticate': 'Bearer' });
      }

      const body = req.method === 'POST' ? await readJson(req) : undefined;
      await node(req, res, body);
    } catch (e) {
      const status = (e as { status?: number }).status ?? 500;
      if (status === 500) console.error('[mcp] request failed', e);
      if (!res.headersSent)
        send(res, status, { error: status === 500 ? 'internal error' : (e as Error).message });
    }
  });
}
