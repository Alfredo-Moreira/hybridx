# Feature: daily readiness

**Status:** Accepted (2026-12-02) · Story 5 in [MVP](../mvp.md)

## Inputs

| Field         | Scale                     | Required |
| ------------- | ------------------------- | -------- |
| Sleep quality | 1 (awful) – 5 (great)     | yes      |
| Soreness      | 1 (very sore) – 5 (fresh) | yes      |
| Energy        | 1 (drained) – 5 (great)   | yes      |
| Resting HR    | bpm                       | no       |
| HRV (rMSSD)   | ms                        | no       |
| Note          | text                      | no       |

There's one entry per calendar day (in the user's timezone), and saving the same day again overwrites it.

## Score

```
base = mean(sleep, soreness, energy)            # 1..5
score = round((base - 1) / 4 * 100)              # 0..100
if resting_hr and a 14-day baseline exists:
    score -= 10 if resting_hr > baseline + 5 bpm
if hrv and a 14-day baseline exists:
    score -= 10 if hrv < baseline × 0.85
score = clamp(score, 0, 100)
```

| Band  | Score | Recommender effect (today only)                                      |
| ----- | ----- | -------------------------------------------------------------------- |
| Green | ≥ 67  | Plan as written                                                      |
| Amber | 34–66 | Cap RPE at 7; drop 1 working set from each strength block            |
| Red   | ≤ 33  | Hard or moderate sessions become 30′ low-impact Zone 2 (bike or row) |

No check-in means amber is _not_ assumed: the plan stays as written, and the Today screen asks for a check-in (`READINESS-MISSING` flag).

## Trends

If 3 of the last 5 check-ins are red or amber, an early deload is suggested ([recommender](recommender.md), rule `DELOAD-READINESS`).
