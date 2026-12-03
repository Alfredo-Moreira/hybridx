# Contributing to hybridx

**Status:** Accepted (2026-12-02)

## Workflow

1. **Docs first.** For anything beyond a small fix, update the relevant doc in [`docs/`](docs/README.md) first. If the change alters a decision, write an ADR (see below).
2. **Branch** from `main`: `feat/<name>`, `fix/<name>`, `docs/<name>`, `chore/<name>`.
3. **Commit** with [Conventional Commits](https://www.conventionalcommits.org/). Scopes: `web`, `api`, `mcp`, `domain`, `core`, `db`, `shared`, `docs`, `ci`, `deploy`.
4. **PR into `main`.** CI must pass.

## Architecture decisions

Write an ADR when a change:

- adds or replaces a language, framework, database or external service;
- changes a public contract: REST API, MCP tools, export format;
- changes how training or health data is stored, exposed or retained;
- changes network exposure (ports, tunnel, auth).

Use the `adr` skill, or copy [the template](docs/architecture/decisions/template.md), take the next free number, and add it to the [index](docs/architecture/decisions/README.md).

## Definition of done

- [ ] Tests added or updated. Recommender rules have fixture tests that fire and don't fire.
- [ ] Docs updated in the same change; the docs check passes.
- [ ] Works on a 375 px wide screen; tap targets ≥ 44 px; axe has no serious violations.
- [ ] Logging still works offline.
- [ ] No secrets; no real health data in fixtures.

## Local setup

See [docs/development/getting-started.md](docs/development/getting-started.md).

## Claude Code skills

Third-party skills are pinned in `skills-lock.json` and gitignored. Restore them after cloning:

```bash
npx skills install
```

Add one with `npx skills add <owner/repo> -s <skill> -a claude-code --copy -y`, then add its folder to the skills section of `.gitignore`. Project-owned skills (`adr`, `docs-audit`) are committed.
