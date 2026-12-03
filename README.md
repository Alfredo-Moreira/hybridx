# hybridx

A self-hosted **hybrid-training** coach: it suggests and tracks strength and endurance workouts (HYROX-style conditioning included), explains every suggestion, and lets any LLM analyse your training over **MCP**.

No nutrition, no marketplace. Built for one athlete on a home NAS.

**Status:** MVP in development. Documentation: [docs/README.md](docs/README.md).

## Features

- **Fast logging** for strength (sets, reps, load, RPE/RIR, a PREVIOUS column you tap to copy, rest timer, plate calculator) and conditioning (EMOM, AMRAP, For Time, intervals, steady cardio, HYROX stations).
- **Daily readiness check** (sleep, soreness, energy) that adjusts _today's_ session only.
- **Explainable recommender:** interference-aware weekly templates, 80/20 intensity, double progression, deloads. Every suggestion lists the rules that fired.
- **Analytics:** e1RM, automatic PRs, session load (RPE × minutes), 7/28-day load, hard sets per muscle, 80/20 split.
- **MCP server:** Claude Desktop or any MCP client can read your training, run the recommender, and propose plans as drafts you accept.
- **PWA:** installable, logs offline, exports to JSON/CSV.

## Tech stack

| Part  | Tech                                                         |
| ----- | ------------------------------------------------------------ |
| Web   | React 19, Vite, Tailwind v4, TanStack Query, vite-plugin-pwa |
| API   | Node 24, Fastify 5, zod                                      |
| Data  | PostgreSQL 16, Drizzle ORM                                   |
| MCP   | `@modelcontextprotocol/server` (SDK v2), streamable HTTP     |
| Tests | Vitest, Playwright + axe                                     |

Details: [tech stack](docs/architecture/tech-stack.md).

## Project structure

```
apps/{web,api,mcp}           runtimes
packages/{domain,core,db,shared}
deploy/homelab/              NAS compose, build-and-push, DB user script
docs/                        research, product, architecture, ADRs, security, operations
```

## Getting started

```bash
pnpm install
pnpm db:up && pnpm db:migrate && pnpm db:seed
pnpm --filter @hybridx/api user:create <your-username>   # prompts for a password
pnpm dev            # http://localhost:5173
```

More: [getting started](docs/development/getting-started.md).

## Deploying to the NAS

```bash
cp deploy/homelab/.env.example deploy/homelab/.env   # fill it in
NAS_SSH=<user>@192.168.4.29 deploy/homelab/create-db-user.sh
deploy/homelab/build-and-push.sh
```

Then paste `deploy/homelab/docker-compose.homelab.yml` into the UGOS Docker UI. Full steps: [deployment](docs/operations/deployment.md).

## Connecting an LLM (MCP)

```bash
claude mcp add hybridx --transport http http://192.168.4.29:8770/mcp \
  --header "Authorization: Bearer <MCP_AUTH_TOKEN>"
```

Claude Desktop setup and the tool catalogue: [MCP](docs/architecture/mcp.md).
