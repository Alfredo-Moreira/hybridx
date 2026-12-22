# Feature: muscle recovery

**Status:** Accepted (2026-12-22) · [ADR-0013](../../architecture/decisions/0013-two-training-paths.md). Model: [recommender](../../architecture/recommender.md#muscle-recovery).

## What you see

- **Today:** a card with an overall recovery ring and the three least-recovered muscles. It opens the recovery screen.
- **Recovery screen:** a large ring with the average recovery, then one row per muscle group (chest, back, shoulders, biceps, triceps, core, quads, hamstrings, glutes, calves), least recovered first, each with its ring and when it was last trained.
- **Colours:** mint at 60% and above, amber from 34%, danger below. The number is always shown, so colour is never the only signal. Under 60% the row says "Rest recommended".

## Behaviour

- Computed from your log every time: hard sets (primary muscles count fully, secondary half) and moderate or hard cardio. Easy cardio costs nothing.
- Fatigue fades by half every 36 h for large muscles and every 24 h for small ones.
- On the bodybuilding path it picks the day's split; on both paths it is information only and never blocks logging.
- MCP: `get_muscle_recovery` returns the same numbers.

## Not yet

- Manual overrides ("my legs feel fresh"). When added, they are stored as events, not overwrites.
