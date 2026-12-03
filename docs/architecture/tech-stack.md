# Tech stack

**Status:** Accepted (2026-12-02). Decision: [ADR-0002](decisions/0002-typescript-monorepo.md).

| Layer                      | Choice                                                                                    | Why                                                                                         |
| -------------------------- | ----------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| Language                   | TypeScript (strict) everywhere                                                            | One language for the web app, API, MCP and domain; matches the other repos                  |
| Runtime                    | Node.js 24 LTS                                                                            | Current LTS; `node:crypto` timingSafeEqual; native fetch                                    |
| Package manager            | pnpm workspaces                                                                           | Same as Ouril and BusGuardian                                                               |
| Web                        | React 19, Vite, Tailwind CSS v4, TanStack Query, React Router                             | Same family as home-lab and Trading                                                         |
| PWA                        | `vite-plugin-pwa` (Workbox), IndexedDB via `idb`                                          | Installable, with offline logging ([ADR-0008](decisions/0008-pwa-offline-first-logging.md)) |
| Charts                     | Recharts                                                                                  | Simple, React-native, enough for line and bar charts                                        |
| API                        | Fastify 5, `@fastify/cookie`, `@fastify/rate-limit`, `@fastify/helmet`, `@fastify/static` | Fast, schema-friendly, used in BusGuardian                                                  |
| Validation                 | zod 4 (`packages/shared`)                                                                 | One schema for forms, API and MCP tool inputs                                               |
| DB                         | PostgreSQL 16 (the NAS's shared container), `pg_trgm`                                     | Analytics in SQL; already running ([ADR-0003](decisions/0003-postgres-drizzle.md))          |
| ORM / migrations           | Drizzle ORM + drizzle-kit                                                                 | Typed SQL, plain migrations                                                                 |
| IDs                        | UUIDv7 (`uuidv7` package)                                                                 | Sortable; generated on the client for offline idempotency                                   |
| Passwords                  | `@node-rs/argon2` (argon2id)                                                              | Current OWASP recommendation; prebuilt binaries for arm64                                   |
| MCP                        | `@modelcontextprotocol/server` + `/node` (TS SDK v2), stateless Streamable HTTP           | Official SDK ([ADR-0004](decisions/0004-mcp-streamable-http-lan-only.md))                   |
| Logging                    | pino (Fastify default) with redaction                                                     | Structured, cheap                                                                           |
| Unit and integration tests | Vitest; Postgres in Docker for integration                                                | Same as the other repos                                                                     |
| E2E                        | Playwright + `@axe-core/playwright`, mobile viewport                                      | Same as home-lab                                                                            |
| Lint / format              | ESLint (typescript-eslint), Prettier                                                      |                                                                                             |
| Hooks                      | husky + lint-staged; a pre-commit check blocks `.env` files                               | Portfolio pattern                                                                           |
| CI                         | GitHub Actions: lint, typecheck, test, build, audit, gitleaks, image boot check           | home-lab and BusGuardian patterns                                                           |
| Container                  | Multi-stage Dockerfile, `node:24-alpine`, non-root, read-only root filesystem             | NAS hardening pattern                                                                       |

## Build pipeline

```mermaid
flowchart LR
    src[pnpm workspace] --> tsc[tsc -b packages] --> vite[vite build apps/web]
    tsc --> api[tsc apps/api + apps/mcp]
    vite & api --> img[Docker multi-stage<br/>node:24-alpine runtime]
    img -- "target homelab<br/>+ .env context" --> reg[(192.168.4.29:5000)]
    img -- "target runtime<br/>(no .env)" --> ci[CI boot check]
```
