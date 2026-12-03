# Architecture decision records

Each significant technical decision is recorded as an ADR in [MADR](https://adr.github.io/madr/) format. The process is in [CONTRIBUTING.md](../../../CONTRIBUTING.md#architecture-decisions).

| ADR                                                   | Title                                                             | Status   | Date       |
| ----------------------------------------------------- | ----------------------------------------------------------------- | -------- | ---------- |
| [0001](0001-record-architecture-decisions.md)         | Record architecture decisions                                     | Accepted | 2026-12-02 |
| [0002](0002-typescript-monorepo.md)                   | TypeScript pnpm monorepo with a shared domain package             | Accepted | 2026-12-02 |
| [0003](0003-postgres-drizzle.md)                      | PostgreSQL 16 (shared NAS instance) with Drizzle                  | Accepted | 2026-12-02 |
| [0004](0004-mcp-streamable-http-lan-only.md)          | MCP over streamable HTTP, LAN-only, bearer token                  | Accepted | 2026-12-02 |
| [0005](0005-single-user-password-auth.md)             | Single-user password auth with server-side sessions               | Accepted | 2026-12-02 |
| [0006](0006-deterministic-explainable-recommender.md) | Deterministic, explainable rule-based recommender                 | Accepted | 2026-12-02 |
| [0007](0007-nas-deployment.md)                        | Deploy on the home NAS: one image, two containers                 | Accepted | 2026-12-02 |
| [0008](0008-pwa-offline-first-logging.md)             | PWA with an offline-first workout document and an outbox          | Accepted | 2026-12-02 |
| [0009](0009-exercise-seed-dataset.md)                 | Seed exercises from free-exercise-db plus HYROX items             | Accepted | 2026-12-02 |
| [0010](0010-progress-photo-storage.md)                | Store progress photos on a private NAS volume behind the API      | Accepted | 2026-12-02 |
| [0011](0011-assistant-reviews.md)                     | Assistant reviews as stored records with an athlete feedback loop | Accepted | 2026-12-02 |
| [0012](0012-population-norms.md)                      | Population comparison from published norms, by age ±3 years       | Accepted | 2026-12-02 |
| [0013](0013-android-samsung-first.md)                 | Android first: Samsung Galaxy phones, Chrome and Samsung Internet | Accepted | 2026-12-03 |

New ADRs start from the [template](template.md).
