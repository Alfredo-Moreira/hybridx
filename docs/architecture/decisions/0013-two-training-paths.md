# 0013. Two training paths, hybrid and bodybuilding, one active at a time

- **Status:** Accepted
- **Date:** 2026-12-22
- **Deciders:** Owner, Claude

## Context and problem statement

hybridx was built for one way of training: strength and endurance in one week ([vision](../../product/vision.md)). The owner also wants a bodybuilding way of training, inspired by Gravl's recovery-driven split ([Gravl research](../../research/gravl.md)). Both are chosen at first run, only one is active at a time, and the athlete can switch whenever they want. How is the path stored, how does it change the recommender, and what happens to plans and history on a switch?

## Decision drivers

- The log is the truth: switching must never touch logged workouts, PRs or e1RMs.
- The recommender stays deterministic and explainable with stable rule IDs ([ADR-0006](0006-deterministic-explainable-recommender.md)).
- API and MCP go through `packages/core`; MCP stays read-only or draft-only.
- No schema migration for a setting; single user.
- Loads must carry over between paths, whose rep ranges differ.

## Considered options

1. **A `path` setting** (`hybrid` | `bodybuilding`, null until onboarding) that the recommender dispatches on; switching archives a plan built for the other path.
2. **Two profiles**, each with its own settings and plans, sharing the log.
3. **Bodybuilding as a fourth "emphasis"** of the hybrid templates.

## Decision outcome

Chosen option: **1**, because one field in the existing `user_settings` JSON is enough to keep exactly one path active, needs no migration, and lets the recommender keep both rule sets side by side with their own IDs.

- `settings.training.path` and `pathSince`, plus bodybuilding settings (`bbSets`, `bbCardio`, `variety`) and equipment limits (`dumbbellMaxKg`, `kettlebellMaxKg`). The web app shows onboarding while `path` is null; the recommender treats null as hybrid.
- `PUT /api/settings/path` switches. Switching stamps `pathSince` and archives the active plan; new plans record their path in `plan.meta.path`, and a plan from the other path never drives suggestions.
- New session types `bb_push`, `bb_pull`, `bb_legs`, `bb_upper`, `bb_lower`, `bb_full` (stored as text, so no migration).
- A per-muscle recovery model (set-equivalents with exponential decay, ready at ≥ 60%) feeds the bodybuilding split (`BB-RECOVERY-SPLIT`), the recovery screen and a new read-only MCP tool, `get_muscle_recovery`. It is computed from the log, never stored.
- Progression guards that both paths share: `PROG-FROM-E1RM` (carries loads across rep ranges, so a switch keeps your loads), `PROG-CAP-JUMP`, `PROG-POSITION-DISCOUNT`, `DETRAIN-EASE`, `LOAD-EQUIPMENT-CAP` and `E1RM-REP-CAP`. Rules and numbers: [recommender](../recommender.md).

### Consequences

- **Good:** one source of truth for "which path"; the switch is a single settings write plus a plan archive, and history is untouched.
- **Good:** the hybrid rules are unchanged when `path` is hybrid; every existing fixture test still passes.
- **Bad:** bodybuilding settings live next to hybrid ones in one JSON object, so Settings has to hide the fields of the inactive path.
- **Bad:** the recovery model's half-lives (36 h large, 24 h small muscles) and the 60% threshold are conservative defaults, not measured values. They are documented and tested, and can be tuned later.

## Pros and cons of the options

### A path setting

- Good, because there is no migration, and "one active at a time" holds by construction.
- Bad, because settings for both paths share one form.

### Two profiles

- Good, because each path keeps its own settings and plan untouched on a switch.
- Bad, because it adds a table and a "current profile" concept for a single user, and the log, PRs and readiness would still have to be shared.

### A fourth emphasis

- Good, because it is the smallest change.
- Bad, because bodybuilding has no weekly template of fixed hybrid session types: its split is recovery-driven, with hypertrophy rep ranges and optional cardio. As an emphasis, the hybrid guards (missing aerobic, interference) would fight it.

## More information

- Recommender: [bodybuilding path](../recommender.md#bodybuilding-path), [muscle recovery](../recommender.md#muscle-recovery), [progression](../recommender.md#progression). Product: [training paths](../../product/features/training-paths.md).
- Revisit if per-path settings start to diverge a lot (then option 2), or when recovery overrides (a manual "I feel fresh") are added; those would be stored as events, not overwrites.
