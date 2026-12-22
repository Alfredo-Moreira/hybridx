# Gravl research

**Purpose:** what Gravl (an AI strength-training app) does, how its engine works, and what hybridx takes from it. Basis for [ADR-0013](../architecture/decisions/0013-two-training-paths.md) and the [visual refresh](../brand/identity.md).
**Status:** Complete (2026-12-22). Deep research over Gravl's help centre, App Store history, reviews and competitor write-ups; claims are cited inline. Several sources are written by competing apps and are marked as such.

Gravl ("Gravl: AI Personal Trainer") is a fast-growing, mostly bootstrapped Australian strength-training app. Its "AI" is, on every piece of public evidence, a deterministic rules engine. It estimates a one-rep max (e1RM) for each exercise from your logged sets. It prescribes the next session by double progression, rounded to the equipment you actually own. It nudges the result with a three-option "could you do more?" rating, and it picks muscles with a per-muscle recovery percentage driven by set counts. Around that core it has built a fast-moving product: Garmin, Wear OS and Apple Watch apps, AI form check, injury-aware plans, a large social layer, a wearable Readiness score, a read-only REST API, and a hosted MCP server that can log _and delete_ workouts. Users love it: **4.9/5 from about 7.2K US App Store ratings** and a reported **4.8 from about 16.8K Google Play reviews**. The complaints are about over-aggressive weight jumps, bugs, wearable sync and price, not about the concept. For a hybrid athlete Gravl is the wrong tool. It says plainly that it "is not a running or cycling coach" and treats cardio only as a drain on muscle recovery. For hybridx, Gravl is the best published reference for a strength engine that explains its own prescriptions. hybridx already matches or beats it on safe MCP writes, readiness that actually changes the plan, and cross-modality rules. The concrete wins to copy are equipment-aware load rounding, an exercise-position fatigue discount, a capped and decaying e1RM, per-muscle fatigue with manual override, and deload sessions that never move PRs or e1RM.

## A bootstrapped Sydney studio with a million claimed users

The app is published by **GAINS AI, seller GAINS COACH PTY LTD**, an Australian proprietary company (App Store ID 6450921637, Android package `com.liteup.getgains`) ([App Store US](https://apps.apple.com/us/app/id6450921637)). Dealroom places it in **Bondi, founded 2021**, with a seed round whose amount and investors are blank ([Dealroom](https://app.dealroom.co/companies/gains_ai)). The company publishes almost nothing about itself. Its About page reads only "We're heads-down building the app" and claims "over 1 million users around the world" ([gravl.ai/about](https://gravl.ai/about)). Who founded it is not settled. A Starter Story / BetterLaunch episode features a co-founder and developer called Julian ([BetterLaunch](https://www.betterlaunch.co/playbooks/episodes/julian-gravl)). A low-reliability, AI-generated startup profile names a different CEO, Gabor Bethlendy ([startup-seeker](https://startup-seeker.com/company/gravl~ai)). The founder interview is undated and self-reported, but it is the best view of the business. Revenue is quoted at **about $400K–$440K a month**. The first users came from a Reddit build-story thread. Paid Meta and TikTok ads cost about a third of revenue. Spanish-language ads into South America run at under $50 a day, and user-generated ad videos cost about $50 each. The MVP took 2–3 months ([BetterLaunch](https://www.betterlaunch.co/playbooks/episodes/julian-gravl)). Localised store titles such as "Rutinas Gym: Gravl" ([App Store ES](https://apps.apple.com/es/app/rutinas-gym-gravl/id6450921637)) and a more generous free tier in South America fit that story.

2026 was a year of very fast releases. The app added:

| When              | What shipped                                                                                |
| ----------------- | ------------------------------------------------------------------------------------------- |
| February          | AI form check                                                                               |
| June              | Apple Health import with heart rate and routes                                              |
| July              | Garmin watch support and XP Levels                                                          |
| August            | Algorithm and 1RM refinements, injury-aware workouts, per-gym records and a plate inventory |
| September–October | App blocking during workouts ("Workout Focus"), a rebuilt Watch app and creator plans       |
| November          | Readiness score, friend groups, a feed, and Garmin Connect sync                             |
| December          | A "fully native rebuild" with iPad support, offline training and Wrapped 2026               |

Source for the table: ([App Store US](https://apps.apple.com/us/app/id6450921637); [SensAI review](https://www.sensai.fit/blog/gravl-app-review-2026)). The direction is clear: from a solo auto-progression planner towards a social, gamified, wearable-first platform with a developer surface and a nutrition upsell (the separate Gravl Macros app).

### Price and paywall

Pricing is mid-market with a tight paywall. US prices are **$14.99 a month, $34.99 for three months, and $59.99, $79.99 or $89.99 a year** (probably price tests). A Workouts + Macros bundle costs $89.99 a year and is sold only on the web. Lifetime plans are also web-only and their price is shown only after sign-in ([App Store US](https://apps.apple.com/us/app/id6450921637); [Help: Bundle](https://gravl.ai/help/gravl-workouts-macros-bundle); [Help: Lifetime](https://gravl.ai/help/gravl-lifetime-plan)). Free users get **3 logged workouts (5 in South America)** before they must subscribe ([SensAI](https://www.sensai.fit/blog/gravl-app-review-2026)). Full plans, the Watch app, analytics and form analysis are Premium.

## The engine is e1RM double progression snapped to your equipment

Gravl publishes no formulas, papers or patents. Its help centre and one July 2026 blog post ([Inside the Gravl algorithm](https://gravl.ai/blog/how-gravl-algorithm-works)) still describe the behaviour well enough to rebuild it. Every documented behaviour can be explained by deterministic rules. The "AI" label is branding: there is no evidence of an LLM or a learned model making prescriptions.

### Calibration and e1RM

New users get starting weights from **biological sex, bodyweight and experience level**, mapped through "standard values from scientific research and a vast database". Experienced users can optionally enter known 1RMs ([Gravl Science: Recommended Weights](https://gravl.ai/help/gravl-science-understand-your-recommended-weights)).

Each logged set then becomes an e1RM. Gravl's own examples are 8 × 100 kg ≈ 124 kg and 5 × 80 kg ≈ 90 kg, and sets above 15 reps count as 15 ([SensAI summary of the algorithm post](https://www.sensai.fit/blog/gravl-app-review-2026); [Strength Score](https://gravl.ai/help/en/articles/9953877-gravl-strength-score-how-does-it-work)). Both examples match the **Brzycki formula exactly** (100 × 36/29 = 124.1; 80 × 36/32 = 90.0) and not Epley (126.7 and 93.3). This is an inference, but a strong one. hybridx currently uses Epley with RIR folded in, so Gravl is the more conservative of the two at moderate reps.

### Progression

The prescription is a **rep ladder**: 8-7-6 → 8-8-6 → 8-8-7 → 8-8-8, then the weight goes up one equipment step. Each step adds roughly 1–2% of work. The e1RM can rise by **at most about 10% per session**. After **two weeks off**, suggestions ease by about **1% per week** ([SensAI](https://www.sensai.fit/blog/gravl-app-review-2026)).

**Exercise order matters.** The working max for the **second exercise on the same muscle drops about 7%** ([SensAI](https://www.sensai.fit/blog/gravl-app-review-2026)). Gravl confirms that position is one of three per-workout inputs, alongside recent performance and the exertion rating ([Gravl Science](https://gravl.ai/help/gravl-science-understand-your-recommended-weights)).

**Effort input is deliberately coarse.** After each exercise the app asks "Could you do more?" with three options. "0" means "absolute failure, so our AI won't challenge you more next time" ([Gravl Science](https://gravl.ai/help/gravl-science-understand-your-recommended-weights)). Competitor summaries label the options Easy, Ideal and Hard. There is no RPE or RIR scale.

**Loads round to what the user owns.** Weights snap to the gym profile's actual plates, dumbbells or machine stack. When home dumbbells top out at 30 kg, Gravl prescribes more reps instead of more weight. Machines keep a separate 1RM per gym, while free weights share one across gyms ([Gravl Science](https://gravl.ai/help/gravl-science-understand-your-recommended-weights)).

**The user, not the engine, sets volume.** The set count stays inside the user's configured range ([Level 3 – Progression](https://gravl.ai/help/level-3-progression)).

**Deloads are manual.** The user enters date ranges with an intensity percentage. Deload sessions "don't update your recommended weights and they don't move your Strength Score" ([Deload Weeks](https://gravl.ai/help/deload-weeks-everything-you-need-to-know)). A one-way "adjust all recommended weights" slider can cut every 1RM by up to 60% after a long break.

**Every target weight explains itself.** Tap one and a "Why 40 kg today?" sheet shows the last session, the rating and the exercise position, with a set-by-set analysis ([Gravl Science](https://gravl.ai/help/gravl-science-understand-your-recommended-weights)).

### Exercise selection and the recovery model

The default **Recovery Split** is a dynamic scheduler, not a fixed split. It "keeps coming back to the muscles you have trained least recently and that are recovered enough to train". At 2 sessions a week it builds near-full-body workouts. At 4–5 sessions it targets one large and two smaller muscle groups per session. Legs are split into sub-groups. Muscles skipped in a shortened session are made up later ([Recovery Split](https://gravl.ai/help/gravl-ai-the-magic-behind-the-recovery-split)). A three-step **Variety Level** (Consistent, Balanced, Varied) controls how often exercises repeat ([Variety Level](https://gravl.ai/help/exercise-variety-level-set-your-preference)). Gravl admits that "Varied" makes it harder to track progress on a single lift.

Fatigue is a **per-muscle percentage that drops in proportion to sets performed**. Cardio and imported activities cost recovery according to their effort rating: "Rate one easy and it costs you nothing, rate it hard and it costs the most". Users can drag each muscle's slider by hand or reset it. When the next workout's muscles fall below **60%**, the workout shows "Rest recommended" ([Fatigue and Recovery](https://gravl.ai/help/gravl-muscle-fatigue-and-recovery)). Decay curves and per-set costs are not published.

### Readiness and Strength Score

The November **Readiness score** is a 0–100 score built from HRV (weighted most), resting heart rate, sleep against need, and breathing rate, skin temperature and SpO2, each compared with a 30-night baseline. Its bands are 67–100, 34–66 and 0–33, the same cut-points hybridx uses. Gravl states outright that "Readiness doesn't change your workouts" ([Readiness](https://gravl.ai/help/readiness-know-when-to-push-and-when-to-recover)).

The **Strength Score** is the best-documented piece. Each barbell or dumbbell exercise is scored from its best e1RM in the last 3 months, against sex- and bodyweight-adjusted standards. Women's standards are 65% of men's for the upper body and 90% for legs. Exercise scores are averaged per muscle group and then into a total, and machines are excluded because they "vary too much between brands" ([Strength Score](https://gravl.ai/help/en/articles/9953877-gravl-strength-score-how-does-it-work)).

### Where Gravl sits among adaptive strength apps

| App            | Load autoregulation                        | Volume autoregulation                                     | Recovery / readiness                                                        |
| -------------- | ------------------------------------------ | --------------------------------------------------------- | --------------------------------------------------------------------------- |
| Gravl          | e1RM + 3-option rating + exercise position | User-fixed set range                                      | Per-muscle set-count fatigue; HRV readiness is advisory only                |
| Fitbod         | e1RM, adjusted each session                | Algorithmic                                               | Per-muscle 0–100% from sets, reps and load; full recovery in about 6–7 days |
| RP Hypertrophy | Small weekly load increases                | Sets per muscle adjusted from pump, soreness and workload | Subjective feedback                                                         |
| JuggernautAI   | RPE/RIR per set                            | Adjusted at session, week and block level                 | Daily readiness check-in                                                    |

Sources: ([Fitbod help via search excerpt](https://help.fitbod.me/hc/en-us/articles/360006269014-Muscle-Recovery); [SensAI comparison](https://www.sensai.fit/blog/juggernaut-ai-vs-rp-hypertrophy-vs-alpha-progression-2026)). Gravl's distinctive choices are a coarse rating instead of RPE, user-bounded volume, advisory readiness, and the most explicit per-weight explanations of the group.

## Users praise "set and forget" but fight over-aggressive jumps

Visible reviews mostly praise how little thinking the app requires. Examples: "The way it adapts each workout based on your performance is incredible" ([App Store US](https://apps.apple.com/us/app/id6450921637)); "I can basically set it and forget it" ([App Store US reviews](https://apps.apple.com/us/app/gravl-ai-personal-trainer/id6450921637?see-all=reviews&platform=iphone)). Users also praise injury handling, custom equipment and form-check video ([App Store CA reviews](https://apps.apple.com/ca/app/6450921637?see-all=reviews&platform=iphone)). Switchers from Fitbod say the planning is "built from the ground up with strength training in mind" ([App Store US](https://apps.apple.com/us/app/id6450921637)).

The main algorithmic complaint is **over-aggressive or impractical load suggestions**. One user reports "I just have to constantly lower down the weights" ([App Store IL](https://apps.apple.com/il/app/gravl-ai-personal-trainer/id6450921637)). Another says the app "tried to up my weights sometimes by 20-30 pounds" ([Google Play](https://play.google.com/store/apps/details?id=com.liteup.getgains&hl=en-AU)). A third had a 135 lb lunge built from a pile of small plates instead of a 45 lb plate. Both quotes reach us only through search excerpts. Gravl's own release notes read like the fix: v1.52 promises that "missed sets keep your proven reps" and "weight jumps stay close to what you've lifted" ([App Store US](https://apps.apple.com/us/app/id6450921637)). The lesson is that a single high e1RM set should not drive the next prescription unchecked.

Other recurring complaints:

| Complaint                     | Evidence                                                                                                                                                                                                                       |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Crashes and timer bugs        | Store reviews, via search excerpts                                                                                                                                                                                             |
| Weak wearable and Health sync | Store reviews and blogs ([Your Meal Mentor](https://www.yourmealmentor.com/post/an-honest-review-of-the-gravl-strength-training-app))                                                                                          |
| Price                         | "Way too expensive for what you get" ([Google Play](https://play.google.com/store/apps/details?id=com.liteup.getgains))                                                                                                        |
| Data loss in an outage        | A 3-hour server outage in August 2026 made saved workouts appear erased, and the user cancelled ([App Store US reviews](https://apps.apple.com/us/app/gravl-ai-personal-trainer/id6450921637?see-all=reviews&platform=iphone)) |
| No "light day"                | A user asked for a light-day mode, which matches the gap left by readiness not changing workouts                                                                                                                               |
| Ad tracking                   | The privacy label discloses an identifier used for tracking and a device ID used for third-party advertising ([App Store US](https://apps.apple.com/us/app/id6450921637))                                                      |

Treat this evidence with caution. Reddit could not be accessed. App Store "most helpful" pages skew positive. Many "reviews" (SensAI, Fitbod, Alpha Progression) are written by competitors.

## An open, write-capable MCP that can delete your log

Gravl's integrations are broad for a strength app:

| Integration                     | What it does                                                      |
| ------------------------------- | ----------------------------------------------------------------- |
| Apple Health and Health Connect | Two-way sync of workouts and active energy                        |
| Strava                          | One-way push of finished Gravl workouts                           |
| Garmin                          | Connect IQ watch app on about 70 models, plus Garmin Connect sync |
| Watches and earbuds             | Apple Watch, Wear OS, and AirPods Pro 3 heart rate                |

Source: ([Help: Connected Apps](https://gravl.ai/help/connected-apps-apple-health-health-connect-and-strava); [SensAI](https://www.sensai.fit/blog/gravl-app-review-2026)).

There is no documented CSV export. The new **public REST API** at `api.gravl.ai` is the de facto export. It is open to every account and uses personal access tokens or OAuth 2.0. Scopes are fine-grained read scopes (`workouts:read`, `records:read`, `stats:read` and so on). Errors follow RFC 9457 problem+json, and an OpenAPI spec is published. Every endpoint is GET-only ([Gravl Developers](https://gravl.ai/developers)), and Gravl says write scopes "will be introduced deliberately".

The **MCP server** at `mcp.gravl.ai/mcp` is far more permissive ([Gravl MCP docs](https://gravl.ai/developers/mcp)):

- **Setup and discovery.** It uses OAuth through WorkOS. `initialize` and `tools/list` work without a login so clients can discover the tools.
- **Workout tools.** It can log, read and **delete** workouts. It can also create and edit templates and splits, change training settings, and update gym and equipment profiles.
- **Food tools.** Macros accounts get food tools, and food deletes need confirmation.
- **Same pipeline as the app.** Workouts logged over MCP get the same volume, calorie, PR and trophy calculations as in-app workouts.
- **Access control.** Scopes are enforced on every call, and access can be revoked.
- **Not covered.** The page does not mention cardio or running data.

Gravl is not alone in shipping a Claude connector, and the write policies differ a lot:

| App     | What its Claude connector can do              |
| ------- | --------------------------------------------- |
| Hevy    | Edits routines; cannot log or delete workouts |
| Liftin' | Writes need the user's approval               |
| Strava  | Read-only                                     |
| Caliber | Read-only                                     |
| JEFIT   | Deletes are permanent                         |

Sources: ([JEFIT comparison](https://www.jefit.com/blog/workout-apps-that-work-with-claude); [Strava support](https://support.strava.com/hc/en-us/articles/15401531)). Gravl's connector is among the most write-capable official strength connectors, which also makes it the riskiest.

## Strength apps still treat endurance as a recovery tax

None of the AI strength apps programs endurance. Gravl counts imported cardio against lower-body recovery. That is the only link between the two modalities, and it runs one way: a hard run delays leg day, but leg day never shapes a run ([Fatigue and Recovery](https://gravl.ai/help/gravl-muscle-fatigue-and-recovery)). Alpha Progression, RP Hypertrophy and JuggernautAI have no cardio at all ([SensAI comparison](https://www.sensai.fit/blog/juggernaut-ai-vs-rp-hypertrophy-vs-alpha-progression-2026)). Fitbod offers basic cardio prescriptions without managing fatigue across both ([Edge hybrid list](https://www.findyouredge.app/news/best-hybrid-training-apps-2026)).

The products that do claim real hybrid planning are Edge and Caliber:

- **Edge** keeps heavy lower-body sessions away from long runs and manages "total training stress" ([findyouredge.app](https://www.findyouredge.app/news/best-hybrid-training-apps-2026)).
- **Caliber** uses a human coach who accounts for fatigue across both disciplines.

Neither publishes its rules. Most athletes still combine two unsynced apps, such as Runna + Strong or Strava + Hevy, and manage interference themselves. The big endurance platforms are adding strength, but as logging or add-on content:

- **Strava** overhauled its strength log with muscle maps in May 2026 ([WHOOP press centre](https://www.whoop.com/us/en/press-center/strava-overhauls-strength-experience-with-expanded-partner-ecosystem-new-workout-log-and-muscle-maps/)).
- **Runna's** strength content is basic, and its watch sync sends only runs ([the5krunner](https://the5krunner.com/runna/)).
- **Garmin Coach** strength plans are spreading across watch lines ([TechRadar](https://techradar.com/health-fitness/smartwatches/garmin-forerunner-smartwatches-are-getting-a-big-upgrade-with-new-strength-coach-rollout)).

Self-hosted options have no intelligence for this. wger has progression rules and a REST API but no endurance-load model, no interference model and no MCP ([wger README](https://raw.githubusercontent.com/wger-project/wger/master/README.md)).

The open gap is a transparent, rule-based engine that combines strength volume per muscle with endurance load and readiness, and exposes all of it safely to an LLM. That is hybridx's stated design.

## What hybridx should take from Gravl, and what it should refuse

hybridx already has what Gravl lacks:

- **Readiness changes the plan.** `READINESS-AMBER` and `READINESS-RED` act on the session, where Gravl's readiness is only advisory.
- **Interference rules.** `SEP-HARD-LEGS`, `PREFER-ERG-ON-LEG-DAY` and `POLARIZE-80-20` manage the overlap between strength and endurance, which Gravl does not attempt.
- **Safe MCP writes.** Writes are dry-run drafts or review items and there are no deletes, where Gravl writes straight to the log and allows deletes.
- **A "Why" panel tied to stable rule IDs.** This is the same explainability users and competitors credit Gravl for, made auditable.

What Gravl offers is a set of field-tested refinements to the strength half. Each idea below fits hybridx's rule-table format. The IDs are proposals and would need fixture tests and recommender.md entries like any other rule.

| Proposed rule / change   | Gravl precedent                                                                                                                       | Concrete hybridx shape                                                                                                                                                                                                                                                                                                               |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `PROG-CAP-JUMP`          | e1RM rises at most about 10% per session; v1.52 "weight jumps stay close to what you've lifted" after complaints about 20–30 lb jumps | Cap the next prescribed load at the best load actually lifted for at least the bottom of the rep range + one increment. Cap the e1RM used for prescription at +10% over the trailing best. PRs still record the raw value.                                                                                                           |
| `E1RM-REP-CAP`           | Sets over 15 reps count as 15; examples fit Brzycki                                                                                   | Already flagged `confident: false` above 12 reps-to-failure. Also exclude unconfident sets from prescription and `DELOAD-STALL`. Consider documenting Brzycki vs Epley in an ADR, since Epley gives about 2–4% higher e1RMs at 5–8 reps.                                                                                             |
| `PROG-POSITION-DISCOUNT` | Working max about 7% lower for the 2nd exercise on the same muscle                                                                    | When a session has two exercises sharing a primary muscle, start the later one from e1RM × 0.93 before rounding.                                                                                                                                                                                                                     |
| `DETRAIN-EASE`           | After 2 weeks off, ease about 1% a week; manual slider of up to −60%                                                                  | If an exercise's last exposure is more than 14 days old, reduce its prescription by 1% for each extra week (with a floor), and say so in the Why panel. Never rewrite stored history. Gravl's slider cannot be undone, so it is the wrong model.                                                                                     |
| `LOAD-EQUIPMENT-CAP`     | When dumbbells max out at 30 kg, add reps instead of load; per-gym machine 1RMs                                                       | Replace the fixed 2 kg / 2.5 kg increments with an equipment inventory (plates, dumbbell set, machine stack) per location. When the next increment is not available, convert `PROG-DOUBLE-UP` into a rep-range extension. `plates.ts` already loads heaviest plates first, which avoids the "pile of small plates" complaint.        |
| `DELOAD-NO-PR`           | Deload sessions don't update weights or Strength Score                                                                                | Sets logged in a deload week or under `DELOAD-READINESS` are excluded from e1RM trend and stall detection. PRs still record (never block logging) but are flagged.                                                                                                                                                                   |
| Per-muscle fatigue state | Set-count recovery %, cardio cost by effort, manual sliders, below 60% = "Rest recommended"                                           | Generalise the existing "legs fatigue > 0.6" input into a per-muscle-group accumulator (hard sets × primary 1.0 / secondary 0.5, exponential recovery). Charge it from aerobic sessions by modality and intensity: running loads legs, rowing loads back and legs. Add a user override that is stored as an event, not an overwrite. |
| `CARRY-OVER-MISSED`      | Muscles skipped in a cut-short session are compensated later                                                                          | When `FIT-TIME-BUDGET` removed an accessory, or a logged session skipped a planned block, prefer that pattern in the next eligible slot.                                                                                                                                                                                             |
| Effort input fallback    | 3-option "Could you do more?", where "0" freezes the next increase                                                                    | Keep RIR/RPE, but accept a one-tap Easy/Ideal/Hard (mapped to RIR 3/2/0) so logging is never blocked by RPE literacy.                                                                                                                                                                                                                |
| Variety setting          | Consistent / Balanced / Varied                                                                                                        | Add a setting that controls how far down the preferred-slug list selection may rotate. Default to consistent for main lifts, because rotation obscures progress.                                                                                                                                                                     |
| Explainability payload   | "Why 40 kg today?" shows last session, rating and position                                                                            | Return the same three inputs, plus the fired rule IDs, from `get_progression_suggestion` and in the UI.                                                                                                                                                                                                                              |

### MCP lessons

Gravl confirms several choices hybridx has already made, and suggests a few small additions:

- **One pipeline for every write.** Gravl runs MCP-logged workouts through the same PR and volume pipeline as the app. hybridx's rule that both the API and MCP go through `packages/core` gives the same property.
- **Unauthenticated discovery** (`tools/list` without a token) is convenient. It does not fit a bearer-token server that must never be reachable through the tunnel, so it is not worth copying.
- **Scopes per capability.** Gravl's per-call scopes are a reasonable next step if hybridx ever issues more than one token, for example a read-only token for a second LLM client.
- **A read-only Gravl importer.** Gravl's GET-only REST API with an OpenAPI spec makes one cheap to build. It would map Gravl workouts and records through the same core logging path, as `log_workout` drafts, so a user who logs strength in Gravl can still get hybridx's hybrid suggestions.
- **Data durability.** The August outage is a reminder that a self-hosted log with backups is a feature in its own right.

## Conclusion

Gravl shows that a consumer audience will pay roughly $60–$180 a year for what is, underneath, a tidy deterministic rules engine. People pay for it because it explains itself, rounds weights to the plates they own, and removes decisions. Users did not reject it over "dumb AI". They rejected individual prescriptions that ignored what they had actually lifted, and Gravl's 2026 fixes all moved towards conservatism: capped jumps, proven reps, rounding to real equipment. That validates hybridx's choice of documented rules with stable IDs over opaque models. It also argues for adding progression guards before adding more features.

The more important finding is what Gravl, after a year of very fast development, still does not attempt. Its readiness score cannot change a workout. Cardio only ever costs recovery and never gets planned. Its MCP server trusts the LLM enough to delete the log. Those are exactly the three places where hybridx's design already differs. Gravl's evolution suggests they are hard problems for a commercial app chasing scale, not oversights it will close soon. That leaves room for a single-user tool that treats strength and endurance as one load budget.
