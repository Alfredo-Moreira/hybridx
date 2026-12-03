# hybridx

Self-hosted hybrid-training (strength + endurance) workout suggester and tracker, with an MCP server for any LLM. Single user, deployed on the home NAS. Start at [docs/README.md](docs/README.md).

## Where things live

These locations override the defaults in any skill (for example, `domain-modeling` expects a root `GLOSSARY.md` and `docs/adr/`):

| What                              | Where                                                                 | Format                                                                    |
| --------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| Glossary (domain terms)           | [docs/glossary.md](docs/glossary.md)                                  | Table: term, meaning                                                      |
| Architecture decisions            | [docs/architecture/decisions/](docs/architecture/decisions/README.md) | MADR from `template.md`; next free number; add to the index (`adr` skill) |
| Recommender rules                 | [docs/architecture/recommender.md](docs/architecture/recommender.md)  | Rule tables with stable IDs; code in `packages/domain/src/recommender/`   |
| MCP tool catalogue                | [docs/architecture/mcp.md](docs/architecture/mcp.md)                  | Tables; code in `apps/mcp/src/`                                           |
| Data model                        | [docs/architecture/data-model.md](docs/architecture/data-model.md)    | Mermaid ER diagram; source of truth `packages/db/src/schema.ts`           |
| Open questions                    | [docs/README.md](docs/README.md#open-questions)                       | Table                                                                     |
| Brand (logo, colour, type, voice) | [docs/brand/identity.md](docs/brand/identity.md)                      | Tokens in `apps/web/src/styles.css`; chart colours validated for CVD      |

Accepted ADRs are never rewritten in substance; a changed decision gets a new ADR that supersedes the old one.

## Layout

```
apps/web        React 19 PWA (Vite, Tailwind v4)
apps/api        Fastify 5 REST API + serves the built web app
apps/mcp        MCP server (streamable HTTP, bearer auth)
packages/domain Pure TS rules: recommender, progression, load, e1RM, readiness, PRs (no I/O)
packages/core   Use-case services over the DB; used by BOTH api and mcp
packages/db     Drizzle schema, migrations, exercise seed
packages/shared zod schemas + types shared by web, api and mcp
```

## Non-negotiables

- **Docs first:** behaviour changes update the relevant doc (and the ADR when needed) in the same change. `python3 .claude/skills/docs-audit/scripts/check_docs.py` must pass.
- **Domain rules live only in `packages/domain`.** The API and MCP never re-implement them; both go through `packages/core`.
- **Every recommender change** comes with fixture tests and an updated rule table (stable rule IDs).
- **Never block logging:** the log is the truth; the plan is a suggestion.
- **MCP writes are dry-run by default, idempotent, and create drafts or review items.** No delete tools.
- **Units stored in SI** (kg, m, s). IDs are UUIDv7. Postgres 16 features only.
- **Security:** no secrets in git; MCP token compared in constant time; never route MCP through the tunnel; zod at every boundary.
- **Health data:** no real personal training data in tests, fixtures or screenshots.
- **Progress photos** stay behind the API (ADR-0010): never over MCP, never in exports or the service-worker cache, metadata stripped. Test images are synthetic.
- **Android first (ADR-0013):** Samsung Galaxy, Chrome and Samsung Internet. Layouts fit 360 px; e2e runs as a Galaxy S24.
- **Brand:** dark only; use the tokens, never raw hex in components; text on a filled accent is `text-bg`.
- Don't commit or push unless asked.

## Commands

```bash
pnpm install
pnpm db:up          # local Postgres 16 in Docker (docker-compose.dev.yml)
pnpm db:migrate     # apply migrations; pnpm db:seed loads exercises
pnpm dev            # api :3090 + web :5173 (proxy /api)
pnpm dev:mcp        # MCP server :8770
pnpm test           # vitest across workspaces (integration tests need db:up)
pnpm lint && pnpm typecheck
pnpm e2e            # Playwright + axe (mobile viewport)
```
