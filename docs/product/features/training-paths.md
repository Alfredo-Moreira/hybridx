# Feature: training paths

**Status:** Accepted (2026-12-22) · [ADR-0013](../../architecture/decisions/0013-two-training-paths.md). Rules: [recommender](../../architecture/recommender.md#training-paths).

## What you see

- **First run:** before anything else, a "Choose your path" screen with two cards, **Hybrid** and **Bodybuilding**, then three short steps: training days a week, session length, and either emphasis + HYROX focus (Hybrid) or sets per exercise + easy cardio a week (Bodybuilding). A progress bar shows the steps; Continue stays disabled until a path is picked.
- **Today:** a pill at the top names the active path and links to Settings.
- **Settings → Training path:** both cards, the active one marked. Tapping the other opens a confirmation sheet; Switch makes it active from today. Settings only shows the fields of the active path.

## Rules

| Rule               | Behaviour                                                                                           |
| ------------------ | --------------------------------------------------------------------------------------------------- |
| One path at a time | `path` is a single setting; the recommender follows it                                              |
| Switch any time    | No cooldown. `pathSince` records the day                                                            |
| Plans              | Switching archives the active plan; a plan built for the other path never drives suggestions        |
| History            | Workouts, PRs, e1RMs, readiness and weigh-ins are never touched                                     |
| Loads carry over   | Different rep ranges are translated through your e1RM (`PROG-FROM-E1RM`), capped by `PROG-CAP-JUMP` |
| Logging            | Never blocked: you can log any session on either path                                               |

## Paths

| Path         | Week                                                                                                           | Settings                                                                                   |
| ------------ | -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| Hybrid       | Heavy lifting, intervals, Zone 2, HYROX sessions, with interference and 80/20 guards                           | Days, rest day, long day, emphasis, HYROX focus, session length                            |
| Bodybuilding | Full body (3 days), upper/lower (4) or push/pull/legs (5–6), picked each day by [muscle recovery](recovery.md) | Days, rest day, sets per exercise (2–5), easy cardio a week (0–2), variety, session length |

Both paths share readiness, deloads, progression, the heaviest-dumbbell limit and the "Why this target?" explanations. Over MCP, `get_athlete_context` shows the path, and `suggest_workout` and `propose_plan` follow it; MCP cannot switch the path.
