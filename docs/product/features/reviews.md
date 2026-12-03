# Feature: assistant reviews

**Status:** Accepted (2026-12-02) · Story 19 in [MVP](../mvp.md) · Decision: [ADR-0011](../../architecture/decisions/0011-assistant-reviews.md)

An LLM connected over MCP reviews the log (usually weekly) and posts a review. The athlete reads it in the app, reacts to each suggestion, and can reply. The next review reads those reactions.

```mermaid
sequenceDiagram
    participant A as Athlete (app)
    participant H as hybridx
    participant L as LLM (MCP client)
    L->>H: get_reviews (last reviews + my reactions)
    L->>H: get_athlete_context, get_training_summary, get_exercise_history, get_bodyweight_trend
    L->>H: propose_workout / propose_plan (optional, drafts)
    L->>H: post_review dry_run=true, then dry_run=false
    H-->>A: Today: "New review" card
    A->>H: I'll do it / Not now / Done + reply
    Note over H: Accepting a suggestion with a draft accepts the draft
    L->>H: next week: get_reviews sees the reactions
```

## What a review holds

| Part        | Limits                                             |
| ----------- | -------------------------------------------------- |
| Period      | `from`–`to` dates (usually a week)                 |
| Title       | ≤ 120 characters                                   |
| Summary     | ≤ 4,000 characters, plain text                     |
| Highlights  | ≤ 6, each `win` or `watch` with ≤ 200 characters   |
| Suggestions | 1–8                                                |
| Author      | The client's name (e.g. "Claude"), ≤ 60 characters |

### Suggestion

| Field    | Rule                                                                                                                                      |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Category | `weight`, `reps`, `time`, `distance`, `pace`, `volume`, `intensity`, `frequency`, `recovery`, `bodyweight`, `technique`, `other`          |
| Title    | ≤ 120 characters, the action ("Add 2.5 kg to back squat")                                                                                 |
| Detail   | ≤ 1,000 characters: why, with the evidence from the log                                                                                   |
| Exercise | Optional, by slug or name; must exist                                                                                                     |
| Target   | Optional `{ metric, from, to, unit }`, e.g. weight 100 → 102.5 kg, or Zone 2 time 40 → 50 min                                             |
| Draft    | Optional id of a pending workout or plan draft made with `propose_workout` or `propose_plan`. Accepting the suggestion applies the draft. |
| Status   | `pending` → `accepted` ("I'll do it") → `done`, or `dismissed` ("Not now"). The athlete can change their mind until it is done.           |
| Reply    | The athlete's note to the assistant, ≤ 500 characters                                                                                     |

## In the app

- **Today:** a card for the newest unread review (title, number of suggestions) that opens it.
- **Progress:** a Reviews card with the latest reviews and how many suggestions are still open; **All reviews** opens the list.
- **Review page:** summary, wins and things to watch, then one card per suggestion with its category, target (e.g. "100 → 102.5 kg"), exercise, and buttons. A suggestion with a draft says "Adds to your plan".
- Opening a review marks it read.

## Rules

- A review never changes the plan by itself. Only an accepted draft does (ADR-0006).
- Review text is plain text. No Markdown, links or HTML is rendered.
- Reviews and replies are part of the JSON export.
- No delete over MCP. The athlete can dismiss suggestions; reviews stay as history.
