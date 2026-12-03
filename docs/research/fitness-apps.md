# Fitness app research

**Purpose:** what the best workout apps do well and badly, so hybridx can borrow the good patterns and skip the bad ones.
**Status:** Complete (2026-12-02). Based on about 45 searches and page fetches: vendor pages, App Store and Play listings, review sites, Reddit, forums. Claims about apps come from secondary sources and are directional.

Related: [Hybrid training science](hybrid-training-science.md) · [MVP](../product/mvp.md) · [MCP design](../architecture/mcp.md)

## Feature matrix

| App                                                                  | Core strength                           | Adaptive logic                                                                                                                                                                      | Standout UX                                                                                                    | Top complaints                                                                                     |
| -------------------------------------------------------------------- | --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| **Strong**                                                           | Minimal, fast strength logbook          | None                                                                                                                                                                                | Warm-up calculator, plate calculator, auto rest timer, supersets                                               | No guidance or programming, limited library, weak Watch history                                    |
| **Hevy**                                                             | Free strength logger with a social feed | None in the logger                                                                                                                                                                  | **PREVIOUS column (tap to copy)**, set types (warm-up/normal/failure/drop), no rest timer after drop sets, RPE | Cardio is a bare duration, no intervals, no Garmin, timer bugs, features moving behind the paywall |
| **JEFIT**                                                            | Large library                           | Muscle-recovery chart                                                                                                                                                               | Muscle heatmap, "ready to train" view                                                                          | Ads, clutter, pricing                                                                              |
| **Fitbod**                                                           | Generated workouts                      | Each muscle gets a 0–100% recovery score over about 7 days (<50% means fatigued); picks the freshest muscles; uses the e1RM trend; filters by equipment; imports cardio from Health | One-tap generated session                                                                                      | **Wrong or unsafe weights**, repetitive sessions, poor at cardio                                   |
| **Alpha Progression**                                                | Hypertrophy plans                       | Weight and reps suggested from the last session; RIR and sets rise across the mesocycle                                                                                             | RIR on every set                                                                                               | Engine paywalled                                                                                   |
| **Boostcamp**                                                        | Library of known programs               | Program as written                                                                                                                                                                  | Fork a program, multi-week view                                                                                | Charts paywalled, navigation                                                                       |
| **RP Hypertrophy**                                                   | Mesocycle hypertrophy                   | Weekly adjustment from pump, soreness and workload feedback                                                                                                                         | Short feedback prompts after each muscle                                                                       | Opaque                                                                                             |
| **Juggernaut AI**                                                    | Powerlifting                            | Readiness and soreness cut load **for that session only**; drops a set if RPE 10 comes early                                                                                        | RPE/RIR on every set                                                                                           | Depends on honest RPE, steep learning curve, expensive                                             |
| **Caliber**                                                          | Strength plus coaching                  | Human coach                                                                                                                                                                         | Strength Score against age and sex, **Strength Balance** across muscle groups                                  | Coaching cost                                                                                      |
| **TrainHeroic**                                                      | Coach-to-athlete delivery               | Readiness survey                                                                                                                                                                    | **5 questions → a 1–5 readiness score** before training                                                        | Survey fixed, smaller library                                                                      |
| **TrainingPeaks**                                                    | Endurance planning                      | Performance Management Chart: CTL (about 42 days), ATL (7 days), TSB = CTL − ATL, ramp rate                                                                                         | Planned vs. completed calendar                                                                                 | Price, built for coaches                                                                           |
| **TrainerRoad**                                                      | Cycling                                 | Adaptive Training: a 1–10 progression level per zone; each workout has a difficulty level                                                                                           | "Productive / Stretch / Breakthrough" labels                                                                   | Cycling only                                                                                       |
| **Runna** (owned by Strava)                                          | Running plans                           | Adaptive pace and volume                                                                                                                                                            | Plans pushed to the watch                                                                                      | **Pace and mileage increases too steep**, linked to overuse injuries; sync bugs                    |
| **WHOOP**                                                            | Recovery and strain                     | Strain 0–21 (log scale) = HR-zone load + muscular load; daily target from recovery                                                                                                  | Daily target band                                                                                              | Subscription plus hardware                                                                         |
| **Garmin Connect / Coach**                                           | Watch ecosystem                         | Training Readiness 0–100 (sleep, HRV, recovery, acute load); Coach adapts to Body Battery and HRV                                                                                   | 1,500+ exercises                                                                                               | Set-level strength data can't be written back by third parties                                     |
| **Athlytic**                                                         | Apple Watch recovery                    | Sleeping HRV and RHR → target exertion                                                                                                                                              | Tweak a suggestion and see projected exertion change live                                                      | Watch and phone numbers differ                                                                     |
| **Intervals.icu**                                                    | Free endurance analytics                | Fitness, fatigue, form; wellness log                                                                                                                                                | Deep analysis, open API                                                                                        | Weak on strength                                                                                   |
| **Strava**                                                           | Social feed                             | None                                                                                                                                                                                | Segments                                                                                                       | API terms ban using its data for AI ([below](#integrations-for-later))                             |
| **Ladder / Future**                                                  | Team or 1:1 coaching                    | Human                                                                                                                                                                               | Follow-along video                                                                                             | Future costs $149+/month                                                                           |
| **Nike Training Club / Peloton Strength+**                           | Video classes                           | Peloton has a workout generator                                                                                                                                                     | Content library                                                                                                | Fewer plans, voice over music                                                                      |
| **BTWB / WodUp**                                                     | CrossFit results                        | BTWB gives a 1–100 fitness level                                                                                                                                                    | **Paste workout shorthand** (RFT, AMRAP); every rep, round and load sits behind a score                        | Older UI                                                                                           |
| **HYROX apps** (ROXFIT, TrainRox, HyCrew, RoxReady, RoxHype, Victus) | Race simulation, station work           | Weekly AI adaptation, race-split analysis                                                                                                                                           | Health/Garmin sync, simulation on the watch                                                                    | Few ratings, crashes, **double-tap logs a set with no undo**                                       |
| **Hybrid Performance Method**                                        | Program packs                           | Program as written                                                                                                                                                                  | Set-logging keyboard                                                                                           | Some "hybrid" programs aren't really hybrid                                                        |

I found nothing for "Stoked", "PUSH" or "Compete Training".

## Top 15 patterns for the MVP

1. **PREVIOUS column with tap to copy** (Hevy). Copying last time's numbers is the fastest way to log a set, and having them on screen makes progression obvious.
2. **One exercise model with a `tracking_type`** that decides which fields are logged: weight×reps, reps, time, distance+time, weight+distance (sled, carry), calories. Hevy's cardio gap comes from not having this.
3. **Workouts made of blocks:** straight, superset, circuit, EMOM, AMRAP, For Time, intervals, steady. This lets strength and HYROX sessions share one model.
4. **Set types:** warm-up, working, drop, failure. Warm-ups are excluded from volume and PRs; no rest timer starts after a drop set.
5. **Auto rest timer per exercise,** with a default by category (about 180 s compound, 60–90 s accessory). It has to survive the phone screen locking.
6. **Optional RPE/RIR on each set, plus session RPE** when the workout ends. Set RPE drives load suggestions. Session RPE × minutes gives one load number for every modality.
7. **Double progression with RIR guardrails,** and the app always shows _why_ it suggested a number.
8. **Today's suggestion picks what to train from recent fatigue** (Fitbod), measured per _system_: legs, upper push, upper pull, aerobic. Running counts toward legs.
9. **A 3-question readiness check** (sleep, soreness, energy) that changes **today only** (TrainHeroic, Juggernaut).
10. **Weekly load (7 vs 28 days) and an 80/20 intensity bar** (TrainingPeaks), shown as information, not an alarm.
11. **Automatic PRs:** e1RM, rep PRs, distance times, HYROX station splits, benchmarks.
12. **Balance view** (JEFIT heatmap, Caliber Strength Balance): weekly hard sets per muscle and minutes per zone.
13. **Warm-up generator and plate calculator** (Strong).
14. **HYROX station library and race simulation** with split timing (8 × 1 km run + station).
15. **Offline-first logging, editable logs with undo, JSON/CSV export.**

## Anti-patterns

- **Unexplained suggestions** (Fitbod's "dangerous weights", Fitness AI stuck never increasing load). Always show the rule that fired.
- **Refusing to log more than was prescribed.** The log is the truth; the plan is only a suggestion.
- **Cardio stored as a single duration field.**
- **Steep ramps in volume or intensity** (Runna). Cap weekly increases, and never raise volume and intensity in the same week.
- **One bad day rewriting the block.** Adjust the session, not the plan.
- **Using ACWR as an injury predictor.** The method is mathematically coupled (the acute window is part of the chronic one) and sensitive to window choice. Show it as a trend.
- **Stacking a full strength program on a full endurance program** (Viada).
- **Treating Zone 2 as the answer for metabolic health.** A 2025 review finds higher intensities matter when training time is limited.
- **Bloated dashboards and onboarding** (Juggernaut, JEFIT).

## Data-model lessons

Hevy's API, Health Connect, Apple WorkoutKit and BTWB all converge on the same shape: **session → segments/blocks → sets**, with exercise type deciding which fields are filled in. Session RPE and duration belong to the session. hybridx follows this shape in the [data model](../architecture/data-model.md).

## Exercise datasets

| Dataset                                                                 | Licence                          | Size   | Verdict                                                                                                                           |
| ----------------------------------------------------------------------- | -------------------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------- |
| [yuhonas/free-exercise-db](https://github.com/yuhonas/free-exercise-db) | **Unlicense** (public domain)    | ~870   | **Chosen.** Fields: id, name, force, level, mechanic, equipment, primaryMuscles, secondaryMuscles, instructions, category, images |
| wger                                                                    | AGPL code; CC-BY-SA per exercise | ~850   | Attribution and share-alike make redistribution awkward                                                                           |
| ExerciseDB forks                                                        | MIT code; GIF rights unclear     | 1,300+ | Media rights unclear                                                                                                              |

free-exercise-db is weak on HYROX and conditioning, so about 20 items are added by hand. See [ADR-0009](../architecture/decisions/0009-exercise-seed-dataset.md).

## Fitness MCP servers

| Server                    | Shape                                                                             | Lesson                                                           |
| ------------------------- | --------------------------------------------------------------------------------- | ---------------------------------------------------------------- |
| chrisdoc/hevy-mcp         | 23 tools, including a 1–12 week training summary; write tools marked as mutations | Warns that retried creates duplicate data → **idempotency keys** |
| diecoscai/hevy-mcp        | Writes are **dry-run by default**                                                 | Safe-by-default writes                                           |
| eddmann/intervals-icu-mcp | 48 tools in 9 groups, an always-on `athlete/profile` **resource**, 6 **prompts**  | Expose current state as a resource; ship workflow prompts        |
| Taxuspt/garmin_mcp        | 110+ tools, with a "minimal profile" option                                       | Too many thin tools; keep the set small and task-shaped          |

Design lessons:

- Few tools, each shaped around a task.
- Expose the athlete's state as a resource.
- Ship prompts for common workflows.
- Make writes dry-run and idempotent.
- Return compact summaries by default.
- Return the reasoning with every suggestion.

The tool catalogue is in [MCP](../architecture/mcp.md).

## Integrations for later

- **Apple Health / WorkoutKit:** `HKWorkout` with activity sub-intervals. `CustomWorkout` can push interval sessions to the Watch.
- **Health Connect:** `ExerciseSessionRecord` with segments (type, set index).
- **Garmin:** reading FIT files is fine (FIT SDK licence). Writing set-level strength data back is effectively blocked for third parties. Pattern to copy (ROXFIT): push the planned workout, read the activity afterwards.
- **Strava:** since November 2024 its API terms forbid using its data in AI models, and a 2026 report says written approval is now needed. **Don't use the Strava API**; read FIT/GPX files instead.
- **Intervals.icu:** free, open API with wellness data (HRV, RHR, sleep). A good hub for endurance data.

## Sources

**Apps**

- [Hevy set types](https://www.hevyapp.com/features/workout-set-types/)
- [Hevy exercise tracking](https://www.hevyapp.com/features/track-exercises/)
- [Hevy vs Strong](https://setgraph.app/articles/hevy-vs-strong-app-comparison-2026)
- [Strong vs Hevy](https://repreturn.com/strong-app-vs-hevy/)
- [Strong on the App Store](https://apps.apple.com/app/id464254577)
- [Hevy review](https://dr-muscle.com/hevy-workout-app-review/)
- [Intervals.icu forum: weight lifting](https://forum.intervals.icu/t/weight-lifting-improvements/56656?page=3)
- [Fitbod muscle recovery](https://help.fitbod.me/hc/en-us/articles/360006269014-Muscle-Recovery)
- [Fitbod algorithm](https://fitbod.me/blog/fitbod-algorithm)
- [How Fitbod creates workouts](https://help.fitbod.me/hc/en-us/articles/360004429814-How-Fitbod-Creates-Your-Workout)
- [Fitbod Reddit review](https://dr-muscle.com/fitbod-review-reddit/)
- [Fitbod on Trustpilot](https://www.trustpilot.com/review/fitbod.me)
- [Alpha Progression](https://apps.apple.com/us/app/gym-workout-alpha-progression/id1462277793)
- [RP Hypertrophy](https://apps.apple.com/us/app/rp-hypertrophy/id1555614554)
- [Juggernaut AI review](https://garagegymreviews.com/juggernautai-review)
- [Boostcamp review (GGR)](https://www.garagegymreviews.com/boostcamp-review)
- [Boostcamp review (Fortune)](https://fortune.com/article/boostcamp-review/)
- [Caliber review](https://www.garagegymreviews.com/caliber-app-review)
- [JEFIT](https://play.google.com/store/apps/details?id=je.fit)
- [TrainHeroic readiness](https://support.trainheroic.com/hc/en-us/articles/18156547276557)
- [TrainHeroic reviews](https://www.capterra.com/p/202308/TrainHeroic/reviews/)
- [TrainingPeaks metrics](https://www.trainingpeaks.com/learn/articles/glossary-of-trainingpeaks-metrics/)
- [TrainingPeaks ramp rate](https://www.trainingpeaks.com/blog/understanding-trainingpeaks-ramp-rate-for-better-coaching/)
- [TrainerRoad Adaptive Training](https://www.trainerroad.com/blog/how-to-use-adaptive-training/)
- [TrainerRoad blog](https://www.trainerroad.com/blog/?p=70888)
- [Inside Runna](https://www.wareable.com/running/inside-runna-app-plan-changes-new-features-academic-review-loughborough-stanford-steph-kessell)
- [Runna injury risk](https://www.techradar.com/health-fitness/are-ai-training-apps-like-runna-putting-you-at-risk-of-injury-i-asked-a-real-life-running-coach)
- [Strava buys Runna](https://www.tomsguide.com/wellness/fitness/strava-just-bought-the-ai-run-coaching-app-runna-heres-what-it-means-for-you)
- [WHOOP strain](https://whoop.com/thelocker/how-does-whoop-strain-work-101)
- [WHOOP muscular load](https://www.whoop.com/ca/en/thelocker/how-whoop-measures-muscular-load/)
- [Garmin training features](https://the5krunner.com/garmin-features/training/)
- [Garmin workouts](https://www.garmin.com/en-GB/blog/three-ways-your-garmin-smartwatch-can-help-you-work-out/)
- [Garmin Connect+ strength apps](https://the5krunner.com/2026/03/24/garmin-connect-plus-strength-apps/)
- [Athlytic](https://apps.apple.com/us/app/1543571755)
- [Intervals.icu fitness chart](https://www.intervals.icu/features/fitness-chart/)
- [Ladder review](https://www.garagegymreviews.com/ladder-app-review)
- [Future review](https://www.medicalnewstoday.com/articles/future-review)
- [NTC review](https://tomsguide.com/reviews/nike-training-club-app)
- [Peloton Strength+](https://www.onepeloton.com/blog/peloton-strength-plus-app)
- [BTWB review](https://www.garagegymreviews.com/beyond-the-whiteboard-review)
- [WodUp](https://apps.apple.com/app/wodup/id1407715516)
- [ROXFIT](https://apps.apple.com/us/app/roxfit/id6476465403)
- [HYROX app](https://apps.apple.com/app/id6743495052)
- [RoxHype](https://play.google.com/store/apps/details?id=com.roxhype.app)
- [HYROX app](https://apps.apple.com/us/app/id6762544417)
- [App listing](https://apps.apple.com/us/app/id1532118021)
- [Fitness AI](https://apps.apple.com/us/app/fitness-ai-gym-workout-planner/id1446224156)
- [Fitness AI reviews](https://justuseapp.com/en/app/1446224156/personal-trainer-fitnessai/reviews)

**Data, MCP and integrations**

- [free-exercise-db](https://github.com/yuhonas/free-exercise-db)
- [wger](https://raw.githubusercontent.com/wger-project/wger/master/README.md)
- [exercemus](https://github.com/exercemus/exercises)
- [exercisedb-api fork](https://awesome.ecosyste.ms/projects/github.com%2Fcyberboyanmol%2Fexercisedb-api)
- [ExerciseDB](https://github.com/exercisedb/exercisedb-api)
- [chrisdoc/hevy-mcp](https://raw.githubusercontent.com/chrisdoc/hevy-mcp/HEAD/README.md)
- [diecoscai/hevy-mcp](https://raw.githubusercontent.com/diecoscai/hevy-mcp/HEAD/README.md)
- [intervals-icu-mcp](https://github.com/eddmann/intervals-icu-mcp)
- [intervals-icu-mcp (hhopke)](https://mcpservers.org/servers/hhopke/intervals-icu-mcp)
- [garmin_mcp](https://github.com/Taxuspt/garmin_mcp)
- [strava-mcp (r-huijts)](https://github.com/r-huijts/strava-mcp)
- [strava-mcp (eddmann)](https://raw.githubusercontent.com/eddmann/strava-mcp/HEAD/README.md)
- [Strava API changes](https://dcrainmaker.com/2024/11/stravas-changes-to-kill-off-apps.html)
- [Strava scraping crackdown](https://www.techrepublic.com/article/news-strava-api-scraping-crackdown/)
- [Health Connect ExerciseSessionRecord](https://developer.android.com/reference/kotlin/androidx/health/connect/client/records/ExerciseSessionRecord)
- [Health Connect ExerciseSegment](https://developer.android.com/reference/kotlin/androidx/health/connect/client/records/ExerciseSegment)
- [WorkoutKit CustomWorkout](https://developer.apple.com/documentation/workoutkit/customworkout.md)
- [HealthKit workout activities](https://developer.apple.com/documentation/healthkit/dividing-a-healthkit-workout-into-activities.md)
- [FIT SDK](https://developer.garmin.com/fit/download)
- [FIT workout files](https://developer.garmin.com/fit/articles/file-types/workout.html)
- [FIT strength activities](https://forums.garmin.com/developer/fit-sdk/f/discussion/270009/examples-for-encoding-strength-training-activity-files)
