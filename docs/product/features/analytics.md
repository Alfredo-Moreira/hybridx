# Feature: progress and analytics

**Status:** Accepted (2026-12-02) · Stories 4, 8, 12, 20 in [MVP](../mvp.md)

## Metrics

| Metric               | Definition                                                                                                                                                | Shown as                               |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| e1RM                 | Epley with RIR: `w × (1 + (reps + RIR)/30)`; reps + RIR ≤ 12 counts as high confidence; best working set of the day                                       | Line per lift                          |
| PRs                  | e1RM; best weight at a given rep count (1, 3, 5, 8, 10); fastest time for distance (1 km, 5 km, 2 k row, 1 k ski); HYROX station best; benchmark workouts | Summary-screen badges, PR list         |
| Session load         | session RPE × minutes (AU)                                                                                                                                | Bar per day                            |
| Acute / chronic      | 7-day sum / 28-day weekly mean                                                                                                                            | Two lines and the ratio                |
| Monotony / strain    | weekly mean ÷ SD of daily load; weekly load × monotony                                                                                                    | Numbers with a hint when monotony > 2  |
| Hard sets per muscle | working sets with RIR ≤ 4 (or RPE ≥ 6), primary muscle = 1, secondary = 0.5                                                                               | Horizontal bars against a 10-set floor |
| Zone minutes         | aerobic minutes split easy vs hard; hard minutes estimated from the session (see [recommender](../../architecture/recommender.md#hard-minutes))           | 80/20 stacked bar                      |
| Modality balance     | strength minutes vs aerobic minutes per week                                                                                                              | Two bars; warns when either is 0       |

Warm-up sets never count toward volume or PRs.

## Export

- `GET /api/export.json`: everything, versioned schema.
- `GET /api/export/sets.csv`: one row per set, with the workout date, block kind and exercise name.

## Population comparison

Story 20 in [MVP](../mvp.md). Decision and sources: [ADR-0012](../../architecture/decisions/0012-population-norms.md).

How the athlete compares with people of the same sex aged their age ±3 years, on the **Progress** tab.

| Metric                   | Athlete's value                                                                                                                                       | Norms                                                     | Better is |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- | --------- |
| VO2max (mL/kg/min)       | Latest of: a value entered from a watch or lab test, or an estimate from the best run ≥ 1.5 km and ≥ 5 min in the last 90 days (Daniels–Gilbert VDOT) | Ingle et al. 2020, UK adults, 5-year bands, CC BY 4.0     | Higher    |
| Resting heart rate (bpm) | Median of readiness check-ins with resting HR in the last 14 days (at least 3)                                                                        | NHANES 1999–2008, US adults, 20-year bands, public domain | Lower     |

- **Window:** the norms are averaged over each whole year from age−3 to age+3 (see ADR-0012). The card names the window, e.g. "men aged 32–38".
- **Chart:** for each metric, the population distribution drawn from the published percentiles (each bar is the share of people between two percentile points), the athlete's value as a marker, and the share they are fitter than shaded. One line underneath: "Fitter than 72% of men aged 32–38".
- **Missing data:** the card says what is missing (sex, birth date, a timed run or watch VO2max, resting HR check-ins) and links to where to add it.
- **Caveats shown in the app:** estimated values against estimated norms; the source populations; and that watch resting HR usually reads lower than the seated clinic pulse used by NHANES.
- **Credits:** the card cites both sources (required by CC BY 4.0).
- Over MCP, the athlete context includes the comparison (percentiles and window), so a review can refer to it.
