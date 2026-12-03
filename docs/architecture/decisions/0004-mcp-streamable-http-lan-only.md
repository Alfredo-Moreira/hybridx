# 0004. MCP over streamable HTTP, LAN-only, bearer token

- **Status:** Accepted
- **Date:** 2026-12-02
- **Deciders:** Alfredo Moreira, Claude

## Context and problem statement

The owner wants to use Claude Desktop, or any LLM, to analyse training and propose plans. It has to work without tying the app to one LLM vendor. How is the app exposed to LLMs?

## Decision drivers

- Works with any MCP client
- Can't be reached from the internet: the server holds personal health data and has write tools
- Same pattern as Trading's MCP server (proven on this NAS)
- AI-originated changes need human review

## Considered options

1. MCP server (official TS SDK), streamable HTTP on a LAN-only port, bearer token
2. MCP over stdio launched locally by the client, talking to the API
3. MCP exposed through Cloudflare Tunnel with OAuth

## Decision outcome

Chosen option: **streamable HTTP, LAN-only, bearer token**, with:

- **constant-time** token comparison (fixes Trading's plain `!=`);
- an Origin allow-list and a rate limit;
- write tools that are dry-run by default and idempotent;
- plans, workouts and exercises from the assistant stored as **drafts** or **review** items that a human accepts in the UI.

The MCP process uses `packages/core` directly, not the HTTP API.

### Consequences

- **Good:** any MCP client on the LAN works; there's no internet attack surface; the same image is reused.
- **Bad:** it doesn't work away from home without a VPN (accepted for the MVP); Claude Desktop needs the `mcp-remote` bridge for HTTP servers with headers.

## Pros and cons of the options

### stdio

- Good, because nothing listens on the network.
- Bad, because each client machine needs the code and DB or API credentials; harder with Claude Desktop on other machines.

### Through the tunnel with OAuth

- Good, because it works anywhere.
- Bad, because it puts health data and write tools on the internet and needs an OAuth authorization server. Phase 3+ at the earliest.
