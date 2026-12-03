# Getting started (development)

**Status:** Accepted (2026-12-02)

## Prerequisites

| Tool        | Version                                                  |
| ----------- | -------------------------------------------------------- |
| Node.js     | 24 (see `.nvmrc`)                                        |
| pnpm        | via `corepack enable` (version pinned in `package.json`) |
| Docker      | Desktop or OrbStack, for Postgres and image builds       |
| python3, jq | for the docs check and the Claude hook                   |

## First run

```bash
pnpm install
cp .env.example .env               # local dev settings (safe defaults)
pnpm db:up                         # Postgres 16 on localhost:5433
pnpm db:migrate
pnpm db:seed                       # ~890 exercises
pnpm --filter @hybridx/api user:create <your-username>   # prompts for a password
pnpm dev                           # api :3090, web :5173 (proxies /api)
pnpm dev:mcp                       # MCP :8770 (token from .env)
```

## Workflow

```mermaid
flowchart LR
    d[Update docs / ADR] --> t[Write failing test] --> c[Code] --> v[pnpm lint, typecheck, test] --> docs[docs check] --> pr[PR]
```

| Task                               | Command                                                                                                                                  |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Unit tests (domain, shared)        | `pnpm test`                                                                                                                              |
| Integration tests (api, core, mcp) | `pnpm db:up && pnpm test`                                                                                                                |
| E2E (Playwright + axe)             | `pnpm db:up && pnpm --filter @hybridx/web build && pnpm e2e` (first time: `pnpm --filter @hybridx/web exec playwright install chromium`) |
| New migration                      | edit `packages/db/src/schema.ts`, then `pnpm db:generate`                                                                                |
| Regenerate the exercise seed       | `pnpm --filter @hybridx/db seed:build` (downloads free-exercise-db)                                                                      |
| Inspect MCP                        | `npx @modelcontextprotocol/inspector`, then connect to `http://localhost:8770/mcp` with the bearer header                                |
| Docs check                         | `python3 .claude/skills/docs-audit/scripts/check_docs.py`                                                                                |
| Image boot check                   | `pnpm docker:check`                                                                                                                      |
