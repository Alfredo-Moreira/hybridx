# Feature: exercise library

**Status:** Accepted (2026-12-02) · Story 9 in [MVP](../mvp.md). Data source: [ADR-0009](../../architecture/decisions/0009-exercise-seed-dataset.md).

## Fields

| Field                               | Values                                                                                                                                               | Source                             |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| name, slug                          | text                                                                                                                                                 | dataset                            |
| modality                            | strength · conditioning · cardio · mobility · skill                                                                                                  | derived                            |
| movement_pattern                    | squat · hinge · lunge · push_horizontal · push_vertical · pull_horizontal · pull_vertical · carry · core · rotation · locomotion · isolation · other | derived (heuristics + overrides)   |
| tracking_type                       | weight_reps · reps · time · distance_time · weight_distance · calories                                                                               | derived                            |
| equipment                           | barbell, dumbbell, kettlebell, machine, cable, bodyweight, band, sled, erg, sandbag, wall_ball, other                                                | dataset + mapped                   |
| primary_muscles / secondary_muscles | dataset vocabulary (quadriceps, hamstrings…)                                                                                                         | dataset                            |
| level                               | beginner · intermediate · expert                                                                                                                     | dataset                            |
| mechanic                            | compound · isolation                                                                                                                                 | dataset                            |
| impact                              | low · moderate · high                                                                                                                                | derived                            |
| fatigue                             | `{legs, upper_push, upper_pull, aerobic}`, each 0–1                                                                                                  | derived from pattern and muscles   |
| default_rest_s                      | integer                                                                                                                                              | derived from mechanic and modality |
| instructions                        | text[]                                                                                                                                               | dataset                            |
| source                              | `free-exercise-db` · `hybridx` · `user` · `assistant`                                                                                                |                                    |

## HYROX and hybrid additions (source `hybridx`)

Run, SkiErg, Row erg, BikeErg, Assault/Echo bike, Sled pull, Burpee broad jump, Sandbag lunges, Wall balls, Sandbag carry, Kettlebell swing (two-arm), Burpee, Box jump-over, Dead hang, Thruster (wall-ball weight). The dataset's own Sled push, Farmer's walk, stationary rower and bike are corrected through an override table (`packages/db/scripts/hybrid-exercises.ts`). Intensity (easy, tempo, intervals) belongs to the block, not to the exercise, so there is one Run.

## Rules

- Seeded exercises can be edited, but they're never deleted; they're archived instead. User exercises can be deleted when they aren't referenced by any sets.
- Exercises created over MCP have `source = assistant` and appear in a **Review** list until accepted.
