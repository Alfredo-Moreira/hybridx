---
name: docs-audit
description: Audits the project's documentation for YAML front matter, broken relative links and anchors, missing Status lines, missing or broken Mermaid diagrams, ADR format and index drift, and contradictions between documents (ADR vs topic doc, data model vs diagrams, glossary drift). Use after editing anything in docs/, CLAUDE.md, CONTRIBUTING.md, README.md or a project skill, before opening a docs pull request, or when the user asks to check, lint, sync or tidy the docs.
argument-hint: "[path or area — default: all docs]"
allowed-tools: Bash(python3 ${CLAUDE_SKILL_DIR}/scripts/check_docs.py *)
---

# Docs audit

Two passes: a mechanical check by script, then a reading pass for contradictions. **Fix mechanical problems directly. Never resolve a contradiction by picking a side.** Quote both statements and ask the user.

## Input

`$ARGUMENTS`: an optional path or area (`docs/architecture`, `ADRs`, `product`). The script always checks everything. The reading pass focuses on the area given, or on the docs changed on this branch if none is given:

```bash
git diff --name-only main...HEAD -- '*.md'; git status --short -- '*.md'
```

## Pass 1: mechanical

```bash
python3 ${CLAUDE_SKILL_DIR}/scripts/check_docs.py "$(git rev-parse --show-toplevel)"
```

It reports `ERROR`/`WARN` lines for:

- YAML front matter in docs (docs are plain Markdown; metadata goes in the Status line)
- broken relative links and missing `#anchors` (GitHub slug rules)
- docs under `docs/` without a `**Status:**` line right after the `# Title`
- docs expected to carry a diagram (`docs/architecture/*.md`) with no ```` ```mermaid ```` fence, and empty or unclosed Mermaid fences anywhere
- ADRs in `docs/architecture/decisions/`: `NNNN-kebab-title.md` naming, `# NNNN. Title`, `- **Status:**` and `- **Date:**` lines, MADR sections, leftover `{placeholders}`, `Superseded by` links, and index rows in `README.md` that disagree with the files
- docs missing from `docs/README.md`, if that index exists

Third-party skills listed in `skills-lock.json` are skipped.

Fix every `ERROR`. For each `WARN`, either fix it or ask whether the file should be exempt. Exemptions go in the script's `*_EXEMPT` sets (or `MERMAID_EXPECTED`) with a comment. Re-run until no errors remain.

A broken link to an ADR that hasn't been written yet is a real error: either write the ADR (`adr` skill) or remove the link and note the decision under the doc's open questions.

## Pass 2: contradictions

Read the docs in scope and check the invariants in [invariants.md](invariants.md). Typical problems:

- the same entity, endpoint, MCP tool, env var, phase or term named or valued differently in two places
- a doc treating a **Proposed** ADR as decided, or restating an ADR's reasoning at length instead of linking it
- decision fallout that didn't land: an ADR introduces a table, endpoint, MCP tool, role or threat that is missing from the data model, API, MCP, security or roadmap doc
- Mermaid diagrams that name components, tables or phases the prose no longer has (or omit ones it does)
- an Accepted ADR whose Decision was rewritten instead of superseded (`git diff` on `docs/architecture/decisions/`). Report it, don't revert it.

For each finding, record both locations as `file:line`, quote both sentences, and propose which doc should change. Don't edit until the user chooses.

When you find a new kind of drift worth checking every time, propose adding it to [invariants.md](invariants.md).

## Report

A table: `severity | where | problem | proposed fix | fixed?`. Then a one-line summary of the checker output before and after your fixes. Don't commit.
