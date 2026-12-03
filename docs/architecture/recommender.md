# Recommender

**Status:** Accepted (2026-12-02). Code: `packages/domain/src/recommender/`. Evidence: [hybrid-training-science](../research/hybrid-training-science.md). Why rules and not an LLM: [ADR-0006](decisions/0006-deterministic-explainable-recommender.md).

The recommender is a **pure, deterministic function**. It takes a snapshot of recent training and settings and returns a suggestion plus the list of rules that fired. It does no I/O; `packages/core` builds the snapshot.

```ts
suggestToday(snapshot: TrainingSnapshot, date: LocalDate): Suggestion
planWeek(snapshot: TrainingSnapshot, weekStart: LocalDate): WeekPlan
progressExercise(history: ExerciseHistory, target: RepTarget): ProgressionHint
```

## Pipeline

```mermaid
flowchart TD
    A[Snapshot: settings, last 28 days of workouts,<br/>readiness today + last 5, active plan, exercise history] --> B{Active plan has<br/>a session today?}
    B -- yes --> C[Start from planned session]
    B -- no --> D[Start from weekly template slot<br/>for today's weekday]
    C --> E[Guards: interference & distribution]
    D --> E
    E --> F[Deload check]
    F --> G[Readiness adjustment<br/>today only]
    G --> H[Build blocks from session type:<br/>pick exercises, apply progression]
    H --> I[Fit to time budget]
    I --> J[Suggestion + fired rules]
```

## Session types

| Type             | Intensity | Loads legs hard?      | Content                                                                                                                  |
| ---------------- | --------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `lower_heavy`    | hard      | yes                   | Squat pattern 3×5–8, hinge 3×6–10, lunge 2×8–12, core                                                                    |
| `upper_strength` | moderate  | no                    | Horizontal push 3×6–10, horizontal pull 3×8–12, vertical push 3×8–12, vertical pull 3×6–10, optional sled/carry finisher |
| `full_body`      | moderate  | moderate              | Hinge or squat variant 3×6–10, push 3×8–12, pull 3×8–12, carry                                                           |
| `intervals`      | hard      | yes if run, no if erg | Warm-up 10′, 4×4′ at Z4 with 3′ easy, cool-down 5′                                                                       |
| `hyrox`          | hard      | yes                   | Warm-up, then 4 rounds for time of 1 km run + rotating station, cool-down                                                |
| `zone2`          | easy      | no                    | 45′ steady at Z2 (run, row, bike or ski)                                                                                 |
| `long_zone2`     | easy      | no                    | 75′ steady at Z2                                                                                                         |
| `easy`           | easy      | no                    | 30′ easy aerobic + 10′ mobility                                                                                          |
| `rest`           | —         | no                    | Walk, mobility (optional)                                                                                                |

## Weekly templates

The first entry is the first training day after the rest day; `long` is placed on the configured long day.

| Days        | Template (Mon → Sun with rest = Sun, long = Sat)                                                |
| ----------- | ----------------------------------------------------------------------------------------------- |
| 3           | lower_heavy · rest · upper_strength + zone2 finisher · rest · rest · hyrox or long_zone2 · rest |
| 4           | lower_heavy · intervals · rest · upper_strength · rest · long_zone2 (or hyrox) · rest           |
| 5 (default) | lower_heavy · intervals · zone2 · upper_strength · rest · hyrox or long_zone2 · rest            |
| 6           | lower_heavy · intervals · zone2 · upper_strength · easy · hyrox or long_zone2 · rest            |

- **Emphasis:**
  - `strength` turns the long day into `full_body` (4+ days only; a 3-day week keeps its long aerobic day).
  - `endurance` turns the zone2 day into `long_zone2`, and the upper day gets a Z2 finisher.
- **HYROX focus** on: the long day becomes `hyrox`. With focus off it stays `long_zone2`, but `hyrox` replaces it every other week for variety.

Templates satisfy `WEEK-HARD-LEGS-MAX2` and `WEEK-NO-B2B-HARD-LEGS` by construction. Unit tests check every template.

A plan block can start on any weekday ([Plan tab](../product/features/recommender.md#plan-tab)). Each day takes its weekday's session, and each block week runs from the start weekday. `planWeek` takes the leg load of the day before the week from the template (the previous week's, with its deload applied), so `PREFER-ERG-ON-LEG-DAY` still fires when heavy legs fall on the last day of the previous block week.

## Rules

Each rule has a stable ID, which shows up in the UI "Why" panel and in MCP responses.

### Interference and distribution guards

| ID                      | Condition                                                                                                         | Effect                                                                                | Evidence |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | -------- |
| `SEP-HARD-LEGS`         | Today loads legs hard and a hard-legs session ended < 48 h ago                                                    | Swap to `upper_strength` if no upper session in the last 48 h, else `zone2` on an erg | §1, §8   |
| `SEP-6H`                | A hard-legs session already today, < 6 h ago                                                                      | Suggest `rest` until 6 h have passed, then only `zone2`                               | §1       |
| `PREFER-ERG-ON-LEG-DAY` | `intervals` today and legs fatigue in the last 72 h > 0.6                                                         | Intervals done on row/ski/bike instead of running                                     | §1       |
| `HARD-CAP-WEEK`         | Already ≥ 2 hard aerobic sessions (hard, ≥ 10 aerobic min) in the last 7 days and today is `intervals` or `hyrox` | Downgrade to `zone2`                                                                  | §2       |
| `POLARIZE-80-20`        | Hard minutes > 40% of aerobic minutes over the last 7 days                                                        | Downgrade hard aerobic to `zone2`                                                     | §2       |
| `MISSING-STRENGTH`      | No strength session in the last 6 days                                                                            | Today becomes `full_body` (unless readiness is red)                                   | §8       |
| `MISSING-AEROBIC`       | No aerobic session ≥ 20′ in the last 6 days                                                                       | Add a 20′ Z2 finisher, or make today `zone2` if today was `rest`                      | §8       |
| `ACWR-HIGH`             | 7-day load > 1.3 × 28-day weekly mean                                                                             | Flag; hard becomes moderate (intervals → zone2, lower_heavy → full_body)              | §6       |
| `ORDER-STRENGTH-FIRST`  | A session has both strength and conditioning blocks                                                               | Strength blocks come first                                                            | §1       |

### Deload

| ID                 | Condition                                                          | Effect                                                                                     |
| ------------------ | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ |
| `DELOAD-SCHEDULED` | Active plan week = deload week (default every 4th)                 | Strength sets × 0.6 (rounded, min 1), same load; hard aerobic → zone2; long sessions × 0.7 |
| `DELOAD-READINESS` | ≥ 3 of the last 5 readiness entries ≤ 66                           | Same as scheduled deload, today only, with a suggestion to start a deload week             |
| `DELOAD-STALL`     | Two or more main lifts with no e1RM gain over the last 3 exposures | Flag only: "consider a deload"                                                             |

### Readiness (today only)

| ID                  | Band           | Effect                                                                                          |
| ------------------- | -------------- | ----------------------------------------------------------------------------------------------- |
| `READINESS-AMBER`   | 34–66          | RPE cap 7; −1 working set per strength exercise (min 2); intervals → 3 reps instead of 4        |
| `READINESS-RED`     | ≤ 33           | Hard or moderate → 30′ `zone2` on low impact (bike/row); easy sessions stay easy, on low impact |
| `READINESS-MISSING` | no entry today | No change; prompt to check in                                                                   |

### Progression

| ID                  | Condition                                                                    | Effect                                                                                                       |
| ------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `PROG-DOUBLE-UP`    | Last exposure: every working set ≥ top of rep range and RIR ≥ 2 (or RPE ≤ 8) | Load + increment (2.5 kg upper / 5 kg lower barbell / 2 kg dumbbell per hand); reps reset to bottom of range |
| `PROG-DOUBLE-REPS`  | Within range, not all sets at the top                                        | Same load; aim for +1 rep on the sets below the top                                                          |
| `PROG-HOLD-HARD`    | Any working set RIR 0 or RPE ≥ 9.5 with reps below the range                 | Same load, same reps                                                                                         |
| `PROG-BACKOFF`      | Reps below the bottom of the range on 2 consecutive exposures                | Load −10% (rounded to the increment)                                                                         |
| `PROG-FIRST-TIME`   | No history                                                                   | No load target; "find a weight at RIR 3"                                                                     |
| `ENDURANCE-RAMP-10` | Weekly aerobic minutes would rise > 10% vs the 28-day weekly mean            | Cap steady durations so the week rises ≤ 10%                                                                 |

Load increments are rounded to what the equipment can actually do: plates on 2.5 kg steps for barbells, 2 kg for dumbbells.

### Time budget

`FIT-TIME-BUDGET`: if the estimated duration is longer than the user's session time budget, remove accessory blocks from last to first, then shorten finishers. Main lifts and the main aerobic block are never removed.

## Exercise selection

Each block slot declares a **movement pattern** and a preferred list of slugs (e.g. squat: `barbell-back-squat` → `barbell-front-squat` → `goblet-squat`). The first exercise in the list that is active and matches the available equipment wins.

The user can pin an exercise per slot in settings (phase 2). The MCP `adjust_week` drafts can also pick specific exercises.

## Estimated duration

- Strength: per set, (reps × 4 s + rest) plus 2′ setup per exercise.
- Conditioning and steady blocks: their prescribed time.
- Warm-up: +8′ for sessions with heavy compound lifts.

## Testing

Every rule has at least one fixture test where it fires and one where it doesn't (`packages/domain/test/recommender.test.ts`). Every template combination (3–6 days × emphasis × HYROX focus) is checked against the week invariants. A golden test simulates four weeks of following the suggestions: never two hard-legs days in a row, and hard time ≤ 40% of aerobic time.

## Hard minutes

Logged sessions carry no per-zone data, so hard aerobic minutes are estimated from the session: `intervals` 45%, `hyrox` 60%, other hard sessions 50% of their aerobic minutes. Easy and moderate sessions count as easy. The 40% ceiling (not 20%) reflects the low-volume reality of a hybrid week: with about 2–3 h of aerobic work, two quality sessions are worth more than strict polarization ([science §2](../research/hybrid-training-science.md#2-intensity-distribution)).

## Plan validation

`validatePlan` checks proposed plans (from MCP or manual edits) and returns warnings, without blocking:

| ID                      | Check                                                                            |
| ----------------------- | -------------------------------------------------------------------------------- |
| `WEEK-NO-B2B-HARD-LEGS` | No two consecutive hard-legs days (intervals after a hard-legs day count as erg) |
| `WEEK-HARD-LEGS-MAX2`   | At most 2 hard-legs days per week                                                |
| `WEEK-REST-DAY`         | At least one rest day per full week                                              |
| `WEEK-BOTH-MODALITIES`  | At least one strength and one aerobic session per week                           |
| `HARD-CAP-WEEK`         | At most 2 hard aerobic sessions per week                                         |
