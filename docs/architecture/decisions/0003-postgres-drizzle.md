# 0003. PostgreSQL 16 (shared NAS instance) with Drizzle

- **Status:** Accepted
- **Date:** 2026-12-02
- **Deciders:** Alfredo Moreira

## Context and problem statement

Training data is relational (workouts → blocks → sets → exercises), and the analytics (volume, e1RM trends, load windows) are aggregate queries. Where should it live?

## Decision drivers

- Analytics in SQL with indexes
- Reuse what already runs on the NAS (the `postgres` container on `nas-bridge`)
- Typed queries and versioned migrations

## Considered options

1. Shared Postgres 16 + Drizzle ORM / drizzle-kit
2. SQLite file in a Docker volume
3. The shared MongoDB

## Decision outcome

Chosen option: **Postgres 16 + Drizzle**, chosen by the owner. The app gets a dedicated role and database (`hybridx`), created with `deploy/homelab/create-db-user.sh` (adapted from Trading). Migrations run automatically when the app container starts.

### Consequences

- **Good:** strong SQL analytics, window functions, `pg_trgm` search; backups ride on the NAS Postgres backups.
- **Bad:** depends on a shared container; version-specific features must be checked against 16.

## More information

Revisit if the app moves off the NAS ([roadmap](../../product/roadmap.md)).
