# Roadmap

**Status:** Draft (2026-12-02). Ordered by value. Nothing here is committed until it gets an ADR or a feature doc.

```mermaid
timeline
    title hybridx roadmap
    MVP : Strength + conditioning logging : Readiness check-in : Rule-based recommender : Analytics : MCP server : NAS deploy
    Phase 2 : FIT/GPX file import : Samsung Health via Health Connect : Intervals.icu wellness sync : Passkeys
    Phase 3 : HYROX race-plan builder and pacing : Benchmark re-test scheduler : Program templates library : Exercise media
    Later : Multi-user : Public free hosting
```

## Phase 2: data in

- **FIT/GPX import:** upload Garmin or Coros files and map them to steady or interval blocks. Garmin's FIT SDK licence allows this.
- **Samsung Health via Health Connect:** resting HR, HRV, sleep, weight, VO2max and Galaxy Watch workouts. A PWA can't read Health Connect, so this needs a small companion (an Android app or an automation app posting to the API) or Samsung Health's data export ([ADR-0013](../architecture/decisions/0013-android-samsung-first.md)). Needs its own ADR.
- **Intervals.icu:** HRV, resting HR and sleep over its open API, feeding readiness.
- **Passkeys (WebAuthn)** in place of the password.
- **Not the Strava API:** its terms forbid using its data with AI ([research](../research/fitness-apps.md#integrations-for-later)).

## Phase 3: coaching depth

- HYROX race-plan builder: target splits per station and per run from benchmarks.
- Automatic benchmark re-test scheduling every 4–6 weeks.
- Library of program templates: hybrid base, HYROX 12-week, strength-biased hybrid.
- Exercise images and cues (free-exercise-db images are public domain).

## Later

- Body measurements: body-fat %, waist and other girths next to bodyweight.
- Photo overlay (ghost the before photo while taking the after photo) for consistent framing.
- S3-compatible photo store (Garage on the NAS) if hybridx becomes multi-user ([ADR-0010](../architecture/decisions/0010-progress-photo-storage.md)).

- Multiple users, invites.
- Free public hosting. Revisit hosting, auth, privacy and backups first.
