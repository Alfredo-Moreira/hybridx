# Cross-doc invariants

Facts that must read the same everywhere they appear. Check each one during Pass 2 of the docs audit. Add to this list when a new kind of drift turns up; remove an entry only when its source of truth is gone.

- **ADR status:** a doc may call something "decided" only if its ADR is Accepted. Check the index in `docs/architecture/decisions/README.md` for ADRs still marked Proposed.
- **Superseded ADRs:** a `Superseded by` ADR links its replacement, the replacement mentions what it supersedes, and no topic doc still links the old ADR as the current decision.
- **Data model:** every table or entity named in an ADR, the API, the MCP doc or a feature doc appears in `docs/architecture/data-model.md`, both in prose and in its ER diagram, with matching names.
- **API and MCP surface:** endpoint paths, MCP tool names and their inputs agree between the architecture docs, the feature docs and any ADR that introduced them.
- **Tech stack:** versions and tool names (React, Vite, Tailwind, Fastify, zod, Drizzle, Postgres, MCP SDK, Vitest, Playwright, Docker) read the same in the tech-stack doc, CONTRIBUTING.md and any ADR.
- **Phases and scope:** phase names, numbers and MVP scope match between the roadmap, the MVP doc and the feature docs.
- **Security rules:** limits and settings (session cookie flags, rate limits, password hashing, network exposure such as LAN-only services) state the same values wherever they appear.
- **Diagrams vs prose:** every Mermaid diagram's nodes and edges match the components the surrounding prose describes.
- **Glossary:** if `GLOSSARY.md` or `docs/glossary.md` exists, docs use its terms and don't contradict its definitions.
- **CLAUDE.md:** any "where things are decided" or file-map rows point at files that exist and really are the source of truth.
