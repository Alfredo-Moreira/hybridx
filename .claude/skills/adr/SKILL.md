---
name: adr
description: Writes, accepts, rejects, deprecates or supersedes an Architecture Decision Record in docs/architecture/decisions/ in MADR format, and updates the ADR index and every doc the decision affects. Use when a change adds or replaces a language, framework, library, database or external service; changes a public contract (REST API, MCP tools, database schema, data export); changes what personal or health data is collected, stored or exposed, or how the app is deployed or reached from the network; or when the user asks to record, propose, accept or supersede a decision.
argument-hint: "[decision title | accept NNNN | reject NNNN | deprecate NNNN | supersede NNNN]"
allowed-tools: Bash(python3 ${CLAUDE_PROJECT_DIR}/.claude/skills/docs-audit/scripts/check_docs.py *)
---

# Architecture Decision Records

One decision per ADR, in [MADR](https://adr.github.io/madr/) format, with the rest of the docs left consistent with it. A new ADR is **Proposed** until the user says it's agreed. Never delete an ADR, and never rewrite the decision of an Accepted one.

## Input

`$ARGUMENTS` is one of:

- a decision title or short description → write a new ADR
- `accept NNNN`, `reject NNNN` or `deprecate NNNN` → change that ADR's status
- `supersede NNNN` plus the new decision → write a new ADR that replaces NNNN

If it's empty, infer the decision from the conversation and confirm the title with the user before writing.

## Read first

1. `docs/architecture/decisions/README.md`: the index table. If it doesn't exist yet, create it with the table header `| ADR | Title | Status | Date |` and a line pointing to the template.
2. `docs/architecture/decisions/template.md`: the only allowed format. If it doesn't exist yet, copy [template.md](template.md) from this skill there first.
3. Related ADRs: scan the index titles and `grep -ril "<keyword>" docs/architecture/decisions`.
4. The docs the decision touches (architecture, product, security, operations). CLAUDE.md, if it has a file map, says which doc owns which topic.

## Is an ADR needed?

Write one only if the change matches a trigger in this skill's description (or in CONTRIBUTING.md's "when to write an ADR", if it has one). Otherwise, say so and update the relevant doc instead.

- Product behaviour (what a feature does) is settled in `docs/product/`, not in an ADR. How it's built, stored or exposed can be.
- If the decision conflicts with an Accepted ADR, the new ADR must **supersede** it.
- Don't record a choice the user hasn't made. Put undecided points in the relevant doc's open questions instead.

## Write a new ADR

1. **Number:** one more than the highest existing file (`ls docs/architecture/decisions`), 4 digits. Never reuse a number, even a rejected one. If `gh` is available, check open PRs for a number already taken: `gh pr list --search "docs/architecture/decisions in:files"`.
2. **File:** `docs/architecture/decisions/NNNN-short-kebab-title.md`, around 3–6 words. No YAML front matter.
3. **Header**, exactly as the template:
   ```markdown
   # NNNN. Title in sentence case

   - **Status:** Proposed
   - **Date:** YYYY-MM-DD
   - **Deciders:** {who was involved}
   ```
   When superseding, add `- **Supersedes:** [MMMM](MMMM-….md)` after the Date line.
4. **Sections**, in the template's order:
   - **Context and problem statement:** the situation and the question, in two or three sentences, linking the docs that state the constraints. No decision here.
   - **Decision drivers:** the constraints that decide it (for example: runs on the home NAS, single user, offline-first logging, LLM access over MCP).
   - **Considered options:** at least two real options. Include "do nothing" if it's plausible.
   - **Decision outcome:** `Chosen option: **X**, because …` tied to the drivers, then `### Consequences` with Good and Bad bullets.
   - **Pros and cons of the options:** Good/Bad bullets per option.
   - **More information:** links, follow-up work, and the conditions under which to revisit.
   - Keep it short. Details belong in the architecture and product docs; the ADR links them.
   - Use a Mermaid diagram only when it makes the options clearer than prose (for example, two deployment topologies).
5. **Index:** add a row to the table in `docs/architecture/decisions/README.md`: `| [NNNN](NNNN-….md) | Short title | Proposed | YYYY-MM-DD |`.
6. **Propagate in the same change:**
   - Put the details in the architecture, product, security or operations doc and link the ADR from its Status line or text.
   - Update any Mermaid diagram the decision changes (components, containers, tables, flows).
   - Remove any open questions this decision answers.
   - Update CLAUDE.md if a source of truth moved, CONTRIBUTING.md if the workflow changed, and the glossary for new terms.

## Change a status

- **Accept:** set `Accepted` in the file and in the index. Leave the date and text alone.
- **Reject:** set `Rejected` in both places and keep the file.
- **Deprecate:** set `Deprecated` in both places when the decision no longer applies and nothing replaces it.
- **Supersede:** in the old ADR, change only the Status line. Leave its body unchanged.
  - Use `Superseded by [NNNN](NNNN-….md)` if it was Accepted.
  - Use `Rejected — superseded by [NNNN](NNNN-….md)` if it was never accepted.
  - Update both index rows.

## Check

Run the docs check and fix every error it reports:

```bash
python3 ${CLAUDE_PROJECT_DIR}/.claude/skills/docs-audit/scripts/check_docs.py "${CLAUDE_PROJECT_DIR}"
```

## Report

In a few lines:

- the ADR path, number and status
- whether it supersedes anything
- the docs you updated, and any you think need a follow-up
- the open questions left for the user
- a suggested commit title such as `docs(adr): NNNN short title`

Don't commit.
