# Security overview

**Status:** Accepted (2026-12-02). Threats and mitigations: [threat model](threat-model.md). Reporting: [SECURITY.md](../../SECURITY.md).

## What we protect

Training history, readiness and health indicators (HR, HRV), the profile (name, birth date, height, goal, and optionally sex, used only for population norms), bodyweight, and **progress photos**. This is personal health data, so it's treated as confidential. Photos are the most sensitive item and get extra rules ([ADR-0010](../architecture/decisions/0010-progress-photo-storage.md)): owner-only, metadata stripped twice, never cached offline, never over MCP, not in exports.

## Controls

| Area                 | Control                                                                                                                                                                                                                                                              |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Transport            | HTTPS end to end for the web app (Cloudflare edge → tunnel). MCP is LAN-only HTTP, never exposed publicly ([ADR-0004](../architecture/decisions/0004-mcp-streamable-http-lan-only.md))                                                                               |
| Authentication (web) | argon2id (`m=19456, t=2, p=1`, OWASP); server-side sessions; `__Host-hx_session` cookie (HttpOnly, Secure, SameSite=Strict, Path=/); 30-day sliding expiry; logout deletes the session row ([ADR-0005](../architecture/decisions/0005-single-user-password-auth.md)) |
| Authentication (MCP) | Bearer token ≥ 32 chars compared with `crypto.timingSafeEqual` on SHA-256 digests; Origin allow-list; 401 before any MCP processing                                                                                                                                  |
| Brute force          | Login: 5 attempts per 15 min per IP (`@fastify/rate-limit`), same response for unknown user and bad password; global API limit 300/min (static files are not counted); photo uploads 30/hour; MCP 120/min                                                            |
| CSRF                 | SameSite=Strict cookie, plus mutating requests must send `Content-Type: application/json` (or `image/jpeg` for the one photo upload endpoint) and the `X-Requested-With: hybridx` header (a cross-site form can't do either)                                         |
| Input validation     | zod at every boundary; size limits (body 1 MB, photo 5 MB; workout ≤ 100 blocks, ≤ 2,000 sets)                                                                                                                                                                       |
| Output               | React escaping; no `dangerouslySetInnerHTML`; problem+json errors without stack traces in production                                                                                                                                                                 |
| Headers              | `@fastify/helmet`: strict CSP (`default-src 'self'`), HSTS, `frame-ancestors 'none'`, `Referrer-Policy: no-referrer`, `Permissions-Policy` minimal                                                                                                                   |
| Secrets              | Only in `deploy/homelab/.env` (gitignored), baked into the private image; validated at startup; never logged (pino redaction of `authorization`, `cookie`, `password`)                                                                                               |
| Database             | Dedicated least-privilege role that owns only the `hybridx` database; `CONNECT` revoked from PUBLIC                                                                                                                                                                  |
| Containers           | Non-root user, read-only root filesystem, `cap_drop: ALL`, `no-new-privileges`, memory and PID limits, healthchecks                                                                                                                                                  |
| AI writes            | MCP write tools default to dry-run; real writes create drafts or review items that a person accepts; no delete tools                                                                                                                                                 |
| Supply chain         | Lockfile, `pnpm audit` in CI, dependabot (npm, actions, docker), actions pinned by SHA, gitleaks over the full history, husky pre-commit blocks `.env`                                                                                                               |
| Backups              | See [backup and restore](../operations/backup-and-restore.md)                                                                                                                                                                                                        |

## Proxy trust

Fastify trusts `X-Forwarded-For` only from the Docker network (`TRUST_PROXY` = Zoraxy's subnet), so rate limits key on the real client IP. Cloudflare's `CF-Connecting-IP` is preferred when present and trusted.
