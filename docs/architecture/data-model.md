# Data model

**Status:** Accepted (2026-12-02). Source of truth is `packages/db/src/schema.ts`; keep this diagram in sync.

## Entity relationships

```mermaid
erDiagram
    USER ||--o{ SESSION : has
    USER ||--|| USER_SETTINGS : has
    USER ||--o{ WORKOUT : logs
    USER ||--o{ READINESS_ENTRY : records
    USER ||--o{ PLAN : owns
    USER ||--o{ DRAFT : reviews
    USER ||--o{ PERSONAL_RECORD : earns
    USER ||--o{ EXERCISE : "creates (user/assistant)"
    WORKOUT ||--o{ WORKOUT_BLOCK : contains
    WORKOUT_BLOCK ||--o{ SET_LOG : contains
    EXERCISE ||--o{ SET_LOG : "performed as"
    PLAN ||--o{ PLANNED_SESSION : schedules
    PLANNED_SESSION ||--o| WORKOUT : "fulfilled by"
    EXERCISE ||--o{ PERSONAL_RECORD : for
    USER ||--o{ IDEMPOTENCY_KEY : uses
    USER ||--o{ DAY_NOTE : writes
    USER ||--o| PROFILE : has
    USER ||--o{ WEIGH_IN : records
    USER ||--o{ FITNESS_TEST : records
    USER ||--o{ PROGRESS_PHOTO : takes
    PLAN ||--o{ PROGRESS_PHOTO : "before/after"
    USER ||--o{ REVIEW : receives
    REVIEW ||--|{ REVIEW_SUGGESTION : contains
    REVIEW_SUGGESTION }o--o| DRAFT : "may apply"
    REVIEW_SUGGESTION }o--o| EXERCISE : about

    USER {
        uuid id PK
        text username UK
        text password_hash "argon2id"
        timestamptz created_at
    }
    SESSION {
        text id PK "sha256 of the cookie token"
        uuid user_id FK
        timestamptz expires_at
        timestamptz created_at
    }
    USER_SETTINGS {
        uuid user_id PK
        text timezone
        text unit_system "metric|imperial"
        jsonb training "days, rest day, long day, emphasis, hyrox, equipment, time budget"
    }
    EXERCISE {
        uuid id PK
        text slug UK
        text name
        text modality
        text movement_pattern
        text tracking_type
        text[] equipment
        text[] primary_muscles
        text[] secondary_muscles
        text level
        text mechanic
        text impact
        jsonb fatigue "legs, upper_push, upper_pull, aerobic"
        int default_rest_s
        text[] instructions
        text source "free-exercise-db|hybridx|user|assistant"
        text status "active|review|archived"
        uuid created_by FK "null for seed"
    }
    PROFILE {
        uuid user_id PK
        text display_name
        date birth_date
        numeric height_m
        text goal
        text sex_for_norms "female|male, only for population comparison"
        timestamptz updated_at
    }
    FITNESS_TEST {
        uuid id PK
        uuid user_id FK
        date day
        text kind "vo2max"
        numeric value
        text source "watch|lab|other"
        timestamptz created_at
    }
    WEIGH_IN {
        uuid id PK
        uuid user_id FK
        date day UK "unique per user"
        numeric weight_kg
        text source "app|assistant"
        timestamptz created_at
    }
    PROGRESS_PHOTO {
        uuid id PK
        uuid user_id FK
        uuid plan_id FK "null when the plan is deleted"
        text phase "before|after"
        text pose "front|side|back"
        date taken_on
        text storage_key "user id/photo id.jpg"
        int bytes
        int width
        int height
        timestamptz created_at
    }
    REVIEW {
        uuid id PK
        uuid user_id FK
        date period_start
        date period_end
        text title
        text summary
        jsonb highlights "win|watch + text"
        text author "client name, e.g. Claude"
        timestamptz created_at
        timestamptz read_at
    }
    REVIEW_SUGGESTION {
        uuid id PK
        uuid review_id FK
        int position
        text category
        text title
        text detail
        uuid exercise_id FK
        jsonb target "metric, from, to, unit"
        uuid draft_id FK
        text status "pending|accepted|dismissed|done"
        text athlete_note
        timestamptz decided_at
    }
    WORKOUT {
        uuid id PK "client-generated v7"
        uuid user_id FK
        text title
        timestamptz started_at
        timestamptz ended_at
        numeric session_rpe "0-10"
        int duration_s
        text notes
        uuid planned_session_id FK
        text source "app|assistant"
        int version "optimistic concurrency"
        timestamptz updated_at
    }
    WORKOUT_BLOCK {
        uuid id PK
        uuid workout_id FK
        int position
        text kind "straight|superset|circuit|emom|amrap|for_time|intervals|steady"
        jsonb prescription
        jsonb result "rounds, reps, time_s, score"
        text notes
    }
    SET_LOG {
        uuid id PK
        uuid block_id FK
        uuid exercise_id FK
        int position
        int round
        text set_type "warmup|working|drop|failure"
        numeric weight_kg
        int reps
        numeric distance_m
        int duration_s
        int calories
        numeric rpe
        int rir
        int avg_hr
        boolean completed
        timestamptz completed_at
    }
    READINESS_ENTRY {
        uuid id PK
        uuid user_id FK
        date day UK "unique per user"
        int sleep "1-5"
        int soreness "1-5"
        int energy "1-5"
        int resting_hr
        int hrv_ms
        int score "0-100"
        text note
    }
    PLAN {
        uuid id PK
        uuid user_id FK
        date start_date
        int weeks
        int deload_week "e.g. 4"
        text status "active|archived"
        text source "rules|assistant|manual"
        jsonb meta
    }
    PLANNED_SESSION {
        uuid id PK
        uuid plan_id FK
        date day
        text session_type "lower_heavy|upper|intervals|zone2|hyrox|easy|rest|..."
        jsonb blocks "same shape as workout blocks, as prescriptions"
        text[] rules "rule ids that produced it"
    }
    DRAFT {
        uuid id PK
        uuid user_id FK
        text kind "plan|workout|exercise"
        jsonb payload
        text rationale
        jsonb warnings "rule violations found when proposed"
        text status "pending|accepted|rejected"
        text source "assistant"
        timestamptz created_at
        timestamptz decided_at
    }
    PERSONAL_RECORD {
        uuid id PK
        uuid user_id FK
        uuid exercise_id FK
        text kind "e1rm|rep_max_N|best_time_distance|station"
        numeric value
        uuid set_id FK
        uuid workout_id FK
        timestamptz achieved_at
    }
    DAY_NOTE {
        uuid id PK
        uuid user_id FK
        date day
        text note
        text source "app|assistant"
    }
    IDEMPOTENCY_KEY {
        text key PK
        uuid user_id FK
        text tool
        jsonb response
        timestamptz created_at
    }
```

## Notes

- **The workout is a document.** The PWA sends the whole workout (blocks and sets) with `PUT`. The server replaces that workout's blocks and sets inside one transaction. That keeps offline sync idempotent and simple ([ADR-0008](decisions/0008-pwa-offline-first-logging.md)).
- **Prescriptions and results are JSONB** because their shape depends on the block kind. Each block kind has a zod schema in `packages/shared` that validates them.
- **Set fields are nullable columns,** not JSON, so analytics (volume, e1RM, PRs) are plain SQL and indexed.
- **Only finished workouts reach the server.** A workout in progress lives in the browser's IndexedDB until **Finish** ([ADR-0008](decisions/0008-pwa-offline-first-logging.md)).
- **PRs are derived** when a workout is saved. The table caches them for fast display and can be rebuilt from `set_log`.
- **Indexes:**
  - `set_log(exercise_id, completed_at)`
  - `workout(user_id, started_at desc)`
  - `readiness_entry(user_id, day)` (unique)
  - `exercise` name trigram, for search (`pg_trgm`)
- **Deletion:** deleting a workout cascades to its blocks and sets.
- **Training path:** `user_settings.settings.training.path` (`hybrid` | `bodybuilding`, null until onboarding) and `pathSince`, plus the bodybuilding settings `bbSets`, `bbCardio`, `variety` and the equipment limits `dumbbellMaxKg`, `kettlebellMaxKg`. A plan stores the path it was built for in `plan.meta.path`; switching path archives the active plan ([ADR-0013](decisions/0013-two-training-paths.md)). Session types `bb_*` are plain text in `planned_session.session_type` and `workout.session_type`, so no migration was needed. Muscle recovery is computed from the log and never stored.
- **Settings vs profile:** `user_settings.settings` (JSONB) is how the athlete trains; `profile` is who they are. Migration `0001` moved `bodyweightKg` and `birthDate` out of the settings JSON into `profile` and a first `weigh_in`.
- **Photos:** the row holds metadata; the JPEG lives in the photo store under `storage_key` ([ADR-0010](decisions/0010-progress-photo-storage.md)). One photo per plan, phase and pose (unique); retaking replaces it.
