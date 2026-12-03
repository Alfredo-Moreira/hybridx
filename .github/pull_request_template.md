## Summary

<!-- What this changes and why. -->

## Decisions

<!-- ADRs this implements, changes or adds. "None" if routine. -->

## Test plan

- [ ] `pnpm lint && pnpm typecheck && pnpm test` pass (with `pnpm db:up`)
- [ ] `pnpm e2e` if the web app or API changed
- [ ] Recommender changes: fixture tests that fire and don't fire, rule table updated

## Checklist

- [ ] Docs updated in the same change; docs check passes
- [ ] Works at 375 px wide; tap targets ≥ 44 px
- [ ] MCP writes stay dry-run by default, idempotent, draft-based
- [ ] No secrets and no real health data in fixtures
