# 0001. Record architecture decisions

- **Status:** Accepted
- **Date:** 2026-12-02
- **Deciders:** Alfredo Moreira, Claude

## Context and problem statement

hybridx is built documentation-first, mostly by an AI coding agent working across many sessions. We need a durable record of _why_ each significant choice was made, so later sessions (human or AI) don't re-argue settled questions or quietly undo them.

## Decision drivers

- Decisions have to survive between AI sessions
- Same convention as the owner's other repos (nos_raiz, Ouril, BusGuardian)
- Lightweight: one Markdown file per decision

## Considered options

1. ADRs in MADR format under `docs/architecture/decisions/`
2. Decisions recorded only in commit messages and PRs
3. A single design document that gets edited

## Decision outcome

Chosen option: **MADR ADRs**, because they're discoverable, diffable and already familiar from the other repos.

### Consequences

- **Good:** settled questions have a link; superseding is explicit.
- **Bad:** a little overhead per decision.

## More information

New ADRs start from [template.md](template.md) and use the next free number. Accepted ADRs are never rewritten in substance; a change of decision gets a new ADR that supersedes the old one. The `adr` skill in `.claude/skills/` automates this.
