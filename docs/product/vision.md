# Vision

**Status:** Accepted (2026-12-02)

## Why

After 35, metabolic health and longevity depend on keeping **both** muscle and aerobic capacity. Classic bodybuilding-style weightlifting leaves cardiorespiratory fitness behind. Running apps ignore the barbell. Hybrid training covers both, but it needs care: done carelessly, endurance work blunts strength (the interference effect), and the extra volume leads to overreaching.

Most apps either track one side well or hand out opaque AI suggestions. See [fitness-apps research](../research/fitness-apps.md).

## What hybridx is

A **self-hosted hybrid-training suggester and tracker**:

- **Track:** strength sets, conditioning blocks (EMOM, AMRAP, For Time, intervals, HYROX), and steady cardio, all in one session model, fast enough to use between sets on a phone.
- **Suggest:** a deterministic, explainable recommender. It proposes today's session and the week's plan from your history, readiness and evidence-based rules, and every suggestion shows _why_.
- **Two paths:** **Hybrid** (strength and endurance in one week) or **Bodybuilding** (a recovery-driven muscle split with optional easy cardio). You pick one at first run and can switch whenever you want ([training paths](features/training-paths.md)).
- **Open to any LLM:** an [MCP server](../architecture/mcp.md) lets Claude Desktop, or any other MCP client, read your training, review it, plan blocks and grow the exercise library. The app works fully without an LLM.

## What hybridx is not

- Not nutrition, meal or calorie tracking.
- Not a marketplace, coaching service or social network.
- Not a medical device. Rules are conservative defaults, and you can always override them.

## Who

The MVP has **one user**: the owner, a 35-year-old hybrid athlete with a gym membership and a home NAS. The design shouldn't prevent multiple users later (every row has a `user_id`), but nothing is built for it yet.

## Principles

1. **The log is the truth; the plan is a suggestion.** Logging is never blocked by what the plan prescribed.
2. **Explain everything.** Every suggestion carries the rule IDs that produced it.
3. **Adjust the session, not the block.** One bad day changes today only.
4. **Fast at the gym.** Logging a set takes one or two taps, works offline, and has undo.
5. **LLM-agnostic.** Intelligence an LLM adds arrives through MCP as _drafts_ that you accept.
6. **Own your data.** Runs on your NAS, exports to JSON/CSV.
