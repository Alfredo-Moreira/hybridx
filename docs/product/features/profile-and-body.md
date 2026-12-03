# Feature: profile, bodyweight and progress photos

**Status:** Accepted (2026-12-02) · Stories 14–17 in [MVP](../mvp.md)

## Profile

The profile is who the athlete is. Settings are how they train.

| Field        | Required | Notes                                                                                                                                       |
| ------------ | -------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Display name | yes      | 1–60 characters. Used for greetings on Today.                                                                                               |
| Birth date   | no       | Shows age. Kept for age-based guardrails in later rules.                                                                                    |
| Height       | no       | Stored in metres. Shown in cm or ft/in by unit system.                                                                                      |
| Goal         | no       | Free text, up to 200 characters, e.g. "Sub-90 HYROX Open by May".                                                                           |
| Sex          | no       | Female or male, only to pick population norms ([ADR-0012](../../architecture/decisions/0012-population-norms.md)). Not shown anywhere else. |

- **Create profile:** after the first sign-in, Today shows a short setup: name, units, birth date, height, goal and a first weigh-in (only the name is required). It can be skipped, and the Profile page opens it again.
- **Profile view** (`/profile`, top-right on Today): name, age, height, goal, latest bodyweight and its 30-day change, training totals (workouts, weeks trained, PR count), and links to Settings and photos.
- Birth date and bodyweight used to live in Settings. Migration `0001` moves them to the profile and to a first weigh-in.

## Bodyweight

| Rule        | Detail                                                                                                                                                                                                                                    |
| ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Where       | **Log** tab, Weigh-in card: above the workout buttons, and below a workout in progress (also in profile setup). One tap opens a number field prefilled with the last weigh-in.                                                            |
| One per day | Saving again on the same day replaces that day's value.                                                                                                                                                                                   |
| Units       | Stored in kg; entered and shown in kg or lb per Settings.                                                                                                                                                                                 |
| Range       | 30–300 kg.                                                                                                                                                                                                                                |
| Trend       | **Progress** tab: time-scaled chart with a range picker (1M, 3M, 6M, 1Y, All); weigh-ins as dots, 7-day average as a line over a soft area; latest value, change, low and high for the range; small markers on days with progress photos. |
| Used by     | Profile, Progress, the MCP athlete context. The recommender does not use it yet.                                                                                                                                                          |

Bodyweight is shown neutrally: no colour for up or down, no goal judgement. The athlete's goal decides what "good" means.

## Progress photos

Photos belong to a **plan** (a training block), so before and after line up with the work done in between.

| Rule     | Detail                                                                                                                                                                                                                                                                                                                |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Where    | Taken on the **Plan** tab (Photos card for the active block). Viewed on **Progress** (timeline) and the Profile page (per block).                                                                                                                                                                                     |
| Timeline | **Progress** tab: one carousel per pose (Front, Side, Back tabs), every photo across all blocks, oldest to newest. Swipe or use the arrows. Each photo shows its date, before/after, and the bodyweight on that day (or the nearest earlier weigh-in within 7 days).                                                  |
| Slots    | Phase `before` or `after` × pose `front`, `side`, `back`. Retaking a slot replaces it.                                                                                                                                                                                                                                |
| Compare  | Before and after side by side, per pose, with the dates.                                                                                                                                                                                                                                                              |
| Capture  | Phone camera or gallery. The browser shrinks the photo to at most 1600 px and saves it as JPEG, which removes location and camera data. HEIC photos (Samsung Camera's "High efficiency pictures") can't be read by Android browsers: the app refuses them with the camera setting to change, and nothing is uploaded. |
| Delete   | From the photo view, with confirmation. Removes the file too.                                                                                                                                                                                                                                                         |
| Privacy  | Visible only when signed in. Not cached for offline use, not in the MCP server, and not in exports (exports list dates and poses only).                                                                                                                                                                               |

Storage and its security rules are in [ADR-0010](../../architecture/decisions/0010-progress-photo-storage.md).

## Out of scope

- Body-fat %, girths and other measurements (roadmap).
- Overlay or ghost alignment for photos (roadmap).
- Sharing photos.
