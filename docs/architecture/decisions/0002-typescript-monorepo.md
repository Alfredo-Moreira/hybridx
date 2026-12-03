# 0002. TypeScript pnpm monorepo with a shared domain package

- **Status:** Accepted
- **Date:** 2026-12-02
- **Deciders:** Alfredo Moreira, Claude

## Context and problem statement

hybridx has three runtimes: a web PWA, an HTTP API, and an MCP server. The API and MCP server must apply **identical** training rules (recommender, progression, load metrics). Which language and repo structure?

## Decision drivers

- One source of truth for the domain rules, used by both the API and MCP
- Fast, typed iteration by one developer plus an AI agent
- Runs on an arm64 NAS with modest RAM
- Matches the owner's existing stacks (nos_raiz plan, BusGuardian, home-lab)

## Considered options

1. TypeScript pnpm monorepo: `apps/{web,api,mcp}` + `packages/{domain,core,db,shared}`
2. Python (FastAPI + FastMCP) back end + React front end (the Trading pattern)
3. Next.js full-stack + a separate MCP process

## Decision outcome

Chosen option: **TypeScript pnpm monorepo**, because the domain, the zod schemas and the services can be imported directly by the API, the MCP server and (for validation) the web app. The official MCP TypeScript SDK is first-class.

### Consequences

- **Good:** one language; shared schemas end to end; the domain is pure and easy to test.
- **Bad:** workspace and build tooling to maintain; Node memory on the NAS is higher than Go or Rust (acceptable at about 100 MB per process).

## Pros and cons of the options

### Python + React

- Good, because Trading proves the MCP pattern works.
- Bad, because the domain would be duplicated or the front end would lose the shared schemas.

### Next.js

- Good, because it's one framework.
- Bad, because server components and the framework's conventions add little to a single-user PWA, and the MCP process would still be separate.
