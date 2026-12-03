# Changelog

**Status:** Living document. Format: [Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions follow [SemVer](https://semver.org/).

## [Unreleased]

### Changed

- Android first (ADR-0013): e2e runs as a Samsung Galaxy S24 (360 px); the screen stays on during a workout; Install card on Today and Settings (Chrome and Samsung Internet); `color-scheme: dark` for Samsung Internet's dark mode; HEIC photos are refused with the Samsung Camera setting to change; roadmap targets Samsung Health via Health Connect.
- Plan tab: pick the block's first day from a calendar (today to 12 weeks ahead, with Today, Tomorrow and Next Monday quick picks). The calendar shades the 4 weeks and the deload week. It used to always start next Monday.
- Recommender: a week that starts mid-template now sees the heavy-legs day before it, so intervals the next day still move to an erg (`PREFER-ERG-ON-LEG-DAY`).
- The MCP server no longer takes `MCP_USER`: it authenticates only with its own token and acts on the single owner account, whatever you name it. It waits for that account on a first deploy instead of exiting.
- Deployment and runbook: the owner-account commands use the image's real path (`api/cli.js`) and load `/app/.env`.

### Added

- Brand identity "Night session" (`docs/brand/identity.md`): dark-only tokens, x glyph, wordmark, PWA and maskable icons, CVD-validated chart colours. Made with the `brand-ideation` and `brand-identity` skills.
- Plan tab: this week, the 4-week block with the deload marked, each day's blocks and rule IDs.
- Profile: first-run setup and a profile view (name, age, height, goal, bodyweight, totals).
- Bodyweight: weigh-ins on the Log tab (one per day); Progress chart with a time axis, range picker (1M–All), 7-day average, low/high/change and photo-day markers; MCP `get_bodyweight_trend` and `record_weigh_in`.
- Assistant reviews (ADR-0011): MCP `post_review` and `get_reviews`; reviews on Today and Progress; per suggestion I'll do it / Not now / Done with a reply; accepting applies a linked draft; the `weekly-review` prompt reads past reactions first.
- Weigh-in card also below a workout in progress.
- Population comparison on Progress (ADR-0012): VO2max (Ingle et al. 2020, CC BY 4.0) and resting HR (NHANES 1999–2008) percentiles for the athlete's sex and age ±3 years, with the distribution and a "You" marker. VO2max from a watch/lab value or the best run (VDOT). Optional sex field on the profile; optional resting HR on the daily check-in.
- `API_RATE_LIMIT` setting (default 300 requests/min).
- Progress photo timeline: per-pose (front, side, back) carousel across all blocks with date, before/after and that day's bodyweight.
- Progress photos per plan (before/after × front/side/back) with compare and delete, stored on a private NAS volume behind the API (ADR-0010).

- Documentation set: research, product, architecture (C4, data model, recommender, MCP), ADRs 0001–0009, security, operations.
- Rule-based recommender (`packages/domain`): weekly templates, interference and 80/20 guards, readiness, deloads, double progression, plan validation. Every suggestion lists its rule IDs.
- API (Fastify): argon2id sessions, CSRF header, rate limits, security headers, workouts (idempotent PUT with versions), readiness, suggestions, plans, drafts, analytics, JSON/CSV export.
- MCP server (streamable HTTP, bearer token, Origin allow-list): 21 tools, 3 resources, 4 prompts; writes dry-run by default, idempotent, drafts or review items.
- PWA: Today, logger (previous values, rest timer, block clocks, plates, undo), history, progress, library, settings; offline logging with sync on finish.
- Exercise seed: 876 free-exercise-db items plus 15 HYROX/hybrid items.
- Docker image (one image, two containers), NAS compose, build-and-push and DB scripts, image boot check.
- CI: lint, types, unit + integration tests, docs check, build, audit, Playwright + axe, image checks; gitleaks and dependabot.

### Changed

- Birth date and bodyweight moved from settings to the profile and weigh-ins (migration `0001`).
- The global API rate limit no longer counts static files.
