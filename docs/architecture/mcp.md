# MCP server

**Status:** Accepted (2026-12-02). Code: `apps/mcp`. Decision: [ADR-0004](decisions/0004-mcp-streamable-http-lan-only.md). Threats: [threat model](../security/threat-model.md).

hybridx exposes its data and its rule engine to **any MCP client** (Claude Desktop, Claude Code, or any LLM that speaks MCP). The app has no LLM dependency. MCP is how intelligence gets in.

## Transport and auth

|              |                                                                                                                                                                                                                       |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Transport    | Streamable HTTP, stateless (no server-side MCP session), path `/mcp`                                                                                                                                                  |
| Port         | `8770`, published on the NAS LAN only; never routed through Cloudflare or Zoraxy                                                                                                                                      |
| Auth         | `Authorization: Bearer <MCP_AUTH_TOKEN>` (≥ 32 chars), compared in constant time. Missing or wrong token → 401, before any MCP handling                                                                               |
| Origin check | Requests with an `Origin` header not in `MCP_ALLOWED_ORIGINS` are rejected (DNS-rebinding defence)                                                                                                                    |
| Rate limit   | 120 requests/min per IP                                                                                                                                                                                               |
| Acting user  | The single owner account, whatever its username. The token is the MCP server's own credential: it never uses the owner's username or password. Until exactly one account exists, the server waits and does not listen |

Client setup:

```bash
# Claude Code
claude mcp add hybridx --transport http http://192.168.4.29:8770/mcp \
  --header "Authorization: Bearer $HYBRIDX_MCP_TOKEN"
```

Claude Desktop, in `claude_desktop_config.json`, through the `mcp-remote` bridge:

```json
{
  "mcpServers": {
    "hybridx": {
      "command": "npx",
      "args": [
        "-y",
        "mcp-remote",
        "http://192.168.4.29:8770/mcp",
        "--allow-http",
        "--header",
        "Authorization: Bearer ${HYBRIDX_MCP_TOKEN}"
      ],
      "env": { "HYBRIDX_MCP_TOKEN": "<token>" }
    }
  }
}
```

## Design rules

These come from the [MCP research](../research/fitness-apps.md#fitness-mcp-servers):

1. **Few tools, each shaped around a task.** No one-to-one wrapping of REST endpoints.
2. **Compact by default.** List tools return summaries; `detail: true` adds more.
3. **Explain.** Suggestions include the `rules` that fired.
4. **Safe writes:**
   - Every mutating tool takes `dry_run` (default **true**) and an `idempotency_key`, and is annotated `destructiveHint: false, idempotentHint: true`.
   - A dry run validates and returns a preview.
   - A real run stores the result. Plans and workouts proposed by the assistant become **drafts**; exercises go into a **review** status. A person accepts them in the web UI.
5. **Errors are values.** Tools return `{ ok: false, error }` instead of throwing, so the model can recover.
6. **No delete tools.** Deleting only happens in the web UI.

## Resources

| URI                           | Content                                                                                      |
| ----------------------------- | -------------------------------------------------------------------------------------------- |
| `hybridx://athlete/context`   | Settings, goals, current e1RMs, benchmarks, 7/28-day load, readiness trend, active plan week |
| `hybridx://methodology`       | The recommender rules (this repo's [recommender.md](recommender.md), shipped as text)        |
| `hybridx://exercises/catalog` | Compact catalogue: slug, name, pattern, modality, tracking type, equipment                   |

## Tools

### Read

| Tool                         | Input                                                    | Returns                                                                                                                    |
| ---------------------------- | -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `get_athlete_context`        | –                                                        | Same as the context resource                                                                                               |
| `get_training_summary`       | `weeks` 1–12                                             | Per week: sessions by type, strength vs aerobic minutes, hard-set counts by muscle, load, 80/20 split, PRs                 |
| `get_workouts`               | `from`, `to`, `detail?`, `limit` ≤ 50                    | Workout summaries, or full blocks and sets                                                                                 |
| `get_exercise_history`       | `exercise` (slug or name), `limit`                       | Sets per exposure, best e1RM per day                                                                                       |
| `get_personal_records`       | `exercise?`, `kind?`                                     | PR list                                                                                                                    |
| `get_training_load`          | `days` 7–180                                             | Daily load, acute/chronic, monotony, strain, ACWR trend                                                                    |
| `get_readiness_trend`        | `days` 7–90                                              | Entries plus the rolling mean                                                                                              |
| `get_reviews`                | `limit` 1–10                                             | Recent reviews with each suggestion's status and the athlete's replies (read this before writing a new one)                |
| `get_bodyweight_trend`       | `days` 7–730                                             | Weigh-ins (kg) with a 7-day mean, latest value and 30-day change                                                           |
| `get_muscle_recovery`        | –                                                        | Recovery per muscle group (0–100%), hours since trained, ready at ≥ 60% ([ADR-0013](decisions/0013-two-training-paths.md)) |
| `suggest_workout`            | `date?`, `time_available_min?`, `equipment?`, `focus?`   | Rule-based suggestion for the active training path, plus fired rules and each load's `why` (no side effects)               |
| `get_progression_suggestion` | `exercise`, `rep_range?`                                 | Next load and reps, the rule, load guards and `why` lines                                                                  |
| `search_exercises`           | `query?`, `pattern?`, `modality?`, `equipment?`, `limit` | Matches                                                                                                                    |

### Write (dry-run by default)

| Tool               | Effect when `dry_run=false`                                                                                                                                                                      |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `create_exercise`  | Inserts an exercise with `source=assistant`, `status=review`                                                                                                                                     |
| `propose_workout`  | Creates a `workout` draft for a date. Accepting it puts it on the plan for that day, so it becomes Today's session                                                                               |
| `propose_plan`     | Creates a `plan` draft (1–8 weeks of planned sessions), validated against the recommender's week invariants for the active training path; violations come back as warnings                       |
| `log_workout`      | Records a completed workout from structured JSON, e.g. to backfill training done elsewhere. Validated like the API                                                                               |
| `record_readiness` | Upserts today's (or a given day's) readiness entry                                                                                                                                               |
| `post_review`      | Stores a review: period, title, summary, highlights, 1–8 suggestions (category, title, detail, optional exercise, target and pending draft id) ([ADR-0011](decisions/0011-assistant-reviews.md)) |
| `record_weigh_in`  | Upserts a day's bodyweight (kg) with `source=assistant`                                                                                                                                          |
| `add_note`         | Appends a note to a workout or a day                                                                                                                                                             |

Progress photos are never exposed over MCP: no tools, no resources ([ADR-0010](decisions/0010-progress-photo-storage.md)). The athlete context includes the profile (name, age, height, goal), the latest bodyweight, and the population comparison (VO2max and resting HR percentiles for the athlete's sex and age ±3 years, [ADR-0012](decisions/0012-population-norms.md)).

### Prompts

| Prompt              | Purpose                                                                                                  |
| ------------------- | -------------------------------------------------------------------------------------------------------- |
| `weekly-review`     | Analyse the last 1–4 weeks: balance, load, PRs, red flags → recommendations, optionally a `propose_plan` |
| `pre-workout-check` | Readiness + today's suggestion → a go/modify decision                                                    |
| `plan-hyrox-block`  | Build an 8–12 week HYROX block from benchmarks, as a draft                                               |
| `deload-check`      | Decide whether a deload is due, with evidence                                                            |

## Request flow

```mermaid
sequenceDiagram
    participant C as MCP client
    participant G as Auth guard
    participant T as MCP transport
    participant H as Tool handler
    participant S as core service
    C->>G: POST /mcp (Bearer)
    alt bad token / origin
        G-->>C: 401 / 403
    else ok
        G->>T: forward
        T->>H: tools/call propose_plan
        H->>H: zod validate input
        H->>S: idempotency lookup (key)
        alt seen before
            S-->>H: stored response
        else new
            H->>S: validate plan against rules
            opt dry_run=false
                S->>S: insert draft
            end
        end
        H-->>T: { ok, preview | draft_id, warnings }
        T-->>C: result
    end
```
