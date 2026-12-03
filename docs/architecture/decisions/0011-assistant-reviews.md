# 0011. Assistant reviews as stored records with an athlete feedback loop

- **Status:** Accepted
- **Date:** 2026-12-02
- **Deciders:** Owner, Claude

## Context and problem statement

The athlete wants an LLM (over MCP) to review the training log every week and leave tips: add weight, add time, change volume, recover more. They want to see those reviews in the app and act on them. Today an LLM can read everything, but its only write for commentary is `add_note`, which the app never shows, and there is no way to answer back. How should reviews be stored, shown and answered?

## Decision drivers

- The app must stay useful and deterministic without an LLM (ADR-0006). Reviews are advice, not the plan.
- MCP writes are dry-run by default, idempotent, and land as drafts or review items. There are no delete tools.
- LLM text is untrusted. It must never run as markup in the app, and it must never change the plan without the athlete's say-so.
- The athlete's reactions should reach the next review, so the advice improves over time.

## Considered options

1. A `review` record with structured suggestions, each with a status and an athlete note. Suggestions can link to an existing workout or plan draft.
2. Free-text day notes (`add_note`) shown in the app.
3. Suggestions written straight into the plan or the progression targets.

## Decision outcome

Chosen option: **1, structured review records with a feedback loop**, because it makes every tip something the athlete can act on or dismiss. It reuses the draft flow for changes to the plan, and it gives the next review the athlete's answers.

- MCP `post_review` (dry-run by default, idempotency key) stores a review with a summary, highlights (wins and things to watch) and up to 8 suggestions. Each suggestion has a category, a title, detail, and optionally an exercise, a target (`metric`, `from`, `to`, `unit`) and a pending draft id.
- The app shows unread reviews on Today and all reviews from Progress. For each suggestion the athlete chooses **I'll do it**, **Not now** or **Done**, and can add a reply. Accepting a suggestion that has a draft accepts the draft; dismissing it rejects the draft.
- MCP `get_reviews` returns recent reviews with each suggestion's status and the athlete's replies. The `weekly-review` prompt reads it first.
- Review text is shown as plain text (React escaping, no Markdown, no links), with length limits on every field.

### Consequences

- **Good:** advice is visible, actionable and auditable. The plan changes only through drafts the athlete accepts.
- **Good:** the athlete's feedback steers the next review without any model running inside the app.
- **Bad:** one more table pair and two more MCP tools to maintain.
- **Bad:** reviews are only as good as the LLM client. The app does not generate reviews itself (the rule-based suggestions on Today remain).

## Pros and cons of the options

### Structured review records

- Good, because statuses and replies are explicit and queryable.
- Bad, because the LLM has to fill a schema (zod validates it, and errors come back as values).

### Day notes shown in the app

- Good, because it is tiny to build.
- Bad, because free text cannot be accepted, dismissed or tracked, so there is no feedback loop.

### Writing suggestions straight into the plan

- Good, because there are no extra clicks.
- Bad, because it breaks the "LLM output is a draft" rule (ADR-0006) and the athlete's control.

## More information

- Feature: [assistant reviews](../../product/features/reviews.md). Tools: [MCP](../mcp.md). Threats: [threat model](../../security/threat-model.md) T18.
