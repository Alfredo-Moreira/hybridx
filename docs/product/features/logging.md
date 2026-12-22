# Feature: workout logging

**Status:** Accepted (2026-12-02) · Stories 2, 3, 4, 11 in [MVP](../mvp.md)

## Model in one picture

```mermaid
flowchart LR
    W[Workout<br/>started_at, ended_at,<br/>session RPE, notes] --> B1[Block: straight<br/>Back squat]
    W --> B2[Block: superset<br/>Pull-up + Dip]
    W --> B3[Block: EMOM 12'<br/>Row cal + Wall ball]
    B1 --> S1[Set: warmup 60kg×5]
    B1 --> S2[Set: working 100kg×6 @RIR2]
    B3 --> S3[Set: round 1 row 15 cal]
    B3 --> R[Block result:<br/>rounds / time / score]
```

A **workout** holds ordered **blocks**. A block holds one or more exercises (two or more makes it a superset or circuit) and their **sets**. Which fields a set needs depends on the exercise's `tracking_type`:

| tracking_type     | Fields                       | Examples                 |
| ----------------- | ---------------------------- | ------------------------ |
| `weight_reps`     | weight_kg, reps              | Back squat, DB row       |
| `reps`            | reps (optional added weight) | Pull-up, burpee          |
| `time`            | duration_s                   | Plank, dead hang         |
| `distance_time`   | distance_m, duration_s       | Run, row, SkiErg         |
| `weight_distance` | weight_kg, distance_m        | Sled push, farmers carry |
| `calories`        | calories, duration_s         | Assault bike             |

Every set can also have: `set_type` (warmup | working | drop | failure), `rpe` (1–10, step 0.5), `rir` (0–5), `avg_hr`, `completed_at`, `note`.

## Block kinds

| Kind                   | Prescription                                      | Result                  |
| ---------------------- | ------------------------------------------------- | ----------------------- |
| `straight`             | sets × reps/load                                  | sets                    |
| `superset` / `circuit` | rounds over 2+ exercises                          | sets                    |
| `emom`                 | minutes, work per minute                          | rounds completed        |
| `amrap`                | time cap                                          | rounds + reps           |
| `for_time`             | work, optional cap                                | time (or capped + reps) |
| `intervals`            | work/rest × rounds, with a target pace or HR zone | per-interval sets       |
| `steady`               | duration or distance, with a target zone          | one set (distance_time) |

## UX rules

- **PREVIOUS column:** shows the matching set from the last workout with this exercise. Tapping it copies the values into the current set.
- **Rest timer:** starts when a working set is ticked off; not after warm-ups or drop sets. Duration defaults per exercise (compound lifts 180 s, accessories 90 s, conditioning 0) and can be changed. It's based on the wall clock (a stored end timestamp), so it survives the phone locking. It vibrates at zero if the device supports it.
- **Plate calculator:** for barbell exercises (bar 20 kg by default, configurable; plates 25/20/15/10/5/2.5/1.25).
- **Warm-up generator:** for the first heavy compound lift, 40/60/80% × 5/3/1 of the working weight.
- **Undo:** a snackbar for 5 s after deleting a set or block.
- **Effort in one tap:** once a working set of an exercise is ticked off, "Could you do more?" offers **Easy / Ideal / Hard**. Easy sets RIR 3 and Ideal RIR 2 on every completed working set; Hard sets RIR 0 on the last one (it went to failure) and RIR 1 on the rest. Tapping again replaces the rating; sets with an RPE keep it. Typing RIR per set still works.
- **Over-logging is allowed:** extra sets or reps beyond the plan are never blocked.
- **Block timer:** counts down for EMOM/AMRAP/intervals and up for For Time, with a round counter.

## Offline

- The workout in progress lives in IndexedDB and is the source of truth while it's open. It stays on the phone until **Finish**, so unfinished or abandoned sessions never show up in history or analytics.
- A finished workout is queued and sent as `PUT /api/workouts/:id` (the full document, idempotent by its client-generated UUIDv7). Sending retries every 30 s and on the `online` event; a failed request, not `navigator.onLine`, decides whether it's offline.
- Edits to a finished workout (from History) are queued the same way.
- The server keeps the last write. With a single user this is safe enough; see [ADR-0008](../../architecture/decisions/0008-pwa-offline-first-logging.md).

## Finishing

- **Finish** asks for session RPE (0–10, CR-10 scale with labels) and an optional note, then stores `ended_at`.
- Session load = RPE × duration in minutes.
- PRs are worked out on the server and shown on the summary screen.
