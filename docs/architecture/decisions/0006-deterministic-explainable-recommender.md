# 0006. Deterministic, explainable rule-based recommender; LLMs only through MCP drafts

- **Status:** Accepted
- **Date:** 2026-12-02
- **Deciders:** Alfredo Moreira, Claude

## Context and problem statement

hybridx suggests workouts. The most common complaint about competing apps is opaque or unsafe suggestions (see [research](../../research/fitness-apps.md#anti-patterns)). The owner also wants LLMs to help, without tying the app to any one of them.

## Decision drivers

- Suggestions must be explainable and testable
- Works offline and without any LLM
- Evidence-based rules for the interference effect, 80/20, progression and deloads
- LLM creativity welcome, but reviewed by a human

## Considered options

1. Pure TS rule engine with rule IDs; LLMs propose drafts through MCP
2. Call an LLM API from the app to generate workouts
3. ML model trained on the user's history

## Decision outcome

Chosen option: **a rule engine in `packages/domain`**. Each suggestion carries the IDs of the rules that fired ([recommender](../recommender.md)). LLMs use MCP to read context, call the same engine (`suggest_workout`) and propose drafts that the user accepts.

### Consequences

- **Good:** deterministic tests; clear "why"; no API keys or costs; any LLM can add value on top.
- **Bad:** rules need hand-tuning; less "magic" without an LLM.
