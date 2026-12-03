# 0009. Seed exercises from free-exercise-db (Unlicense) plus hand-made HYROX items

- **Status:** Accepted
- **Date:** 2026-12-02
- **Deciders:** Alfredo Moreira, Claude

## Context and problem statement

The recommender needs a catalogue of exercises with movement pattern, modality, tracking type and fatigue profile. What do we seed it with?

## Decision drivers

- Permissive licence (the app may become free and public later)
- Broad strength coverage
- Fields we can map to pattern, tracking type and fatigue

## Considered options

1. yuhonas/free-exercise-db (Unlicense, ~870)
2. wger (CC-BY-SA per exercise)
3. ExerciseDB forks (MIT code, unclear media rights)

## Decision outcome

Chosen option: **free-exercise-db**:

- A build-time script (`packages/db/scripts/build-exercise-seed.ts`) maps it to the hybridx schema with deterministic heuristics plus an override table. The result is committed as `packages/db/seed/exercises.json`, so builds don't depend on the network.
- About 20 HYROX and hybrid items are added by hand (`source = hybridx`).
- Images aren't displayed in the MVP.

### Consequences

- **Good:** no attribution or share-alike obligations; reproducible seed.
- **Bad:** heuristic mapping errors; corrected through the override table and the in-app edit.
